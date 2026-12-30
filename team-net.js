// 團隊模式連線版:最多四支手機一起打。玩法規則在 team.js。
// TeamNet 管比賽:誰的手機算什麼、怎麼告訴別人;Crew 管房間:誰坐哪裡、什麼時候開打、有人斷線就換電腦上場。
// 不碰畫面,可在 node 直接模擬(node tools/team-net.js)。
//
// 座位用「世界座標」編號:0 = 0 隊打球、1 = 0 隊搗蛋、2 = 1 隊打球、3 = 1 隊搗蛋;沒有人坐的位子由電腦上場。
// 每支手機看到的場地可能前後相反(自己打球時,自己的半場在下方;自己搗蛋時,站著的那半場在下方),
// 所以送出去的訊息一律換成世界座標,收到再換回自己的方向。
//
// 每個半場只有一支手機當裁判:球有沒有打到、陷阱有沒有踩到、搗蛋雞有沒有被打飛,都由它決定再告訴大家。
// 順序:在那邊打球的真人 > 站在那邊搗蛋的真人 > 對面打球的真人 > 對面搗蛋的真人。
// 真人搗蛋雞的位置和出招由自己的手機決定;電腦搗蛋雞跟著牠站的那半場走。
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined', E = node ? require('./engine.js') : root.Engine, { TeamMatch, TRICKS, OUT } = node ? require('./team.js') : root.Team, { CHARS, clamp } = E;
  const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, num = v => +v || 0;

  // 訊息前後左右對調(陣列裡的位置也是);對調兩次就變回來
  const NEG = ['x', 'z', 'vx', 'vz', 'fx', 'fz', 'dir', 'fc'], SIDE = ['s', 'tm', 'w'], neg = (a, ...i) => a.map((v, j) => i.includes(j) ? -v : v);
  function mirror(g) {
    const o = { ...g }; for (const k of NEG) if (o[k]) o[k] = -o[k]; for (const k of SIDE) if (o[k] !== undefined) o[k] = 1 - o[k];
    if (o.b) o.b = neg(o.b, 0, 2, 3, 5, 6); if (o.d) o.d = o.d.map(a => neg(a, 0, 2, 3, 5, 6)); if (o.pts) { o.pts = [o.pts[1], o.pts[0]]; o.games = [o.games[1], o.games[0]]; }
    if (o.sh) o.sh = neg(o.sh, 0, 1, 2, 3); if (o.tr) o.tr = { ...o.tr, p: neg(o.tr.p, 0, 1, 2, 3, 4, 5), e: o.tr.e && o.tr.e.map(a => neg(a, 1, 2, 3, 4)) }; return o;
  }
  // 座位表 → 每個世界半場的裁判(sid)
  const judgeOf = (seats, half) => [half * 2, (1 - half) * 2 + 1, (1 - half) * 2, half * 2 + 1].map(i => seats[i].who).find(Boolean) || '';

  class TeamNet extends TeamMatch {
    // o: me 我的 sid、seats [{ who: sid 或 ''(電腦), id: 雞 } ×4]、ai 電腦強度、first 先發球的隊伍(世界)、mid 第幾場、back 從哪一分接著打(就是別場的 score)
    constructor(o) {
      const at = o.seats.findIndex(q => q.who === o.me), sab = at & 1, f = (at >> 1) ^ sab, H = i => o.seats[(i ^ f) * 2], S = i => o.seats[(i ^ f) * 2 + 1], duel = !!(H(0).who && H(1).who); // f:我的方向和世界座標是不是相反
      super({ ids: [H(0).id, H(1).id], ai: [0, 1].map(i => H(i).who ? null : o.ai), stick: !sab, net: true, first: o.first ^ f, sab: [S(0).id, S(1).id], sai: [0, 1].map(i => S(i).who ? null : H(i).who ? .8 : .3 + .6 * o.ai), auto: [0, 1].map(i => !S(i).who && !H(i).who), my: sab ? 1 : 0, rng: o.rng });
      Object.assign(this, { flip: f, mid: o.mid || 0, sid: o.me, seats: o.seats, duel, uid: (at + 1) * 1e5, late: [], far: [0, 0], gap: null, judge: [0, 1].map(i => judgeOf(o.seats, i ^ f)) });
      this.hand = sab ? this.s[1] : null; this.me = sab ? null : this.p[0];
      this.p.forEach((p, i) => { p.who = H(i).who; p.remote = this.judge[i] !== o.me; });
      this.s.forEach((s, t) => { s.human = !!S(t).who; s.who = S(t).who || this.judge[1 - t]; s.remote = s.who !== o.me; s.asked = [-9, -9]; s.hitAt = -9; s.goal = null; });
      this.order = !sab && !S(0).who; // 我打球、隊友是電腦:由我按鍵叫牠使壞
      // 補位的電腦打球雞:隊友是真人、對面打球的也是真人時,落後就打得更認真,領先就放鬆,才不會一面倒。每支手機看到的比分一樣,算出來也一樣
      this.fill = [0, 1].findIndex(i => !H(i).who && S(i).who && H(1 - i).who); this.level = this.fill < 0 ? 0 : clamp(num(o.back && o.back.lv) || o.ai + .2, .25, .95); if (this.fill >= 0) this.p[this.fill].ai = this.level;
      if (o.back) { const B = f ? mirror(o.back) : o.back; this.pts = B.pts.slice(); this.games = B.games.slice(); this.server = B.server ^ f; this.n = B.n - 1; this.longest = num(B.long); this.p.forEach((p, i) => { p.meter = clamp(num((B.m || [])[i ^ f]), 0, 100); }); this.s.forEach((s, t) => { const a = (B.st || [])[t ^ f] || []; s.hits = num(a[0]); s.boots = num(a[1]); }); this.startServe(); }
    }
    get score() { const g = { pts: this.pts, games: this.games }, w = this.flip ? mirror(g) : g; return { n: this.n, pts: w.pts.slice(), games: w.games.slice(), server: this.server ^ this.flip, m: [0, 1].map(i => Math.round(this.p[i ^ this.flip].meter)), st: [0, 1].map(t => { const s = this.s[t ^ this.flip]; return [s.hits, s.boots]; }), long: this.longest, lv: this.level }; }

    /* ---------- 時間差 ---------- */
    // a 發生的事,b 處理完再傳給我,比我直接看到 a 的時間晚幾秒
    trail(a, b) { const { sid } = this, L = (x, y) => x === y ? 0 : (x === sid ? this.delay(y) : y === sid ? this.delay(x) : this.gap === null ? (this.delay(x) + this.delay(y)) / 2 : this.gap) / 2; return Math.max(0, L(a, b) + L(b, sid) - L(a, sid)); }
    delay() { return .1; } // 我和某人一來一回幾秒;由房間換成真的數字
    trip() { const l = this.ball.last; return this.trail(this.judge[l], this.judge[1 - l]); }
    // 走轉接站時訊息偶爾會頓一下:球飛過對面那隻、卻還沒收到結果,就飄在牠身後等一秒,不要一路飛遠又跳回來
    waitFor(here, there) { super.waitFor(here, there); const j = this.judge[1 - this.ball.last]; if (j !== this.sid && this.delay(j) > .15) this.hang = 1; }

    /* ---------- 送出 ---------- */
    // 把一件事變成要告訴大家的訊息;不歸我管的事回傳 null
    emit(t, o) { super.emit(t, { ...o, turn: this.n }); } // turn:第幾分發生的;要送出去時可能已經換下一分了
    pack(e) { const g = this.note(e); if (!g) return null; g.i = this.mid; g.n = e.turn; return this.flip ? mirror(g) : g; }
    note(e) {
      const p = e.side === undefined ? null : this.p[e.side], s = e.team === undefined ? null : this.s[e.team], at = { x: r2(num(e.x)), z: r2(num(e.z)) };
      switch (e.t) {
        case 'point': { const l = 1 - this.ball.last; return e.far ? null : { t: 'pt', s: l, w: e.side, why: e.why, pts: this.pts.slice(), games: this.games.slice(), m: this.p[l].meter }; }
        case 'trick': return s.remote ? null : { t: 'trick', tm: e.team, j: e.j, ...at, fc: s.face, tr: e.trap ? this.box(e.trap) : 0 };
        case 'shot': { const q = e.shot; return s.remote ? null : { t: 'shot', tm: e.team, sh: [q.x0, q.z0, q.x, q.z].map(r2).concat(q.T0 || q.T) }; }
        case 'zap': case 'ask': return { t: e.t, tm: e.team, j: e.j };
        case 'gotcha': return p.remote ? null : { t: 'got', s: e.side, c: e.k, ...at, fx: r2(e.from.x), fz: r2(e.from.z), dir: Math.sign(p.lean) };
        case 'ring': case 'spent': case 'pop': return !s || this.p[1 - e.team].remote ? null : { t: 'gone', c: e.t, u: e.uid, e: e.i, h: e.hit ? 1 : 0, ...at, dir: e.dir };
        case 'boot': return p.remote ? null : { t: 'boot', tm: e.team, ...at, vx: r2(e.vx), vz: r2(e.vz) };
        case 'shaken': case 'flop': return s.remote ? null : { t: 'ev', c: e.t, tm: e.team, ...at };
        case 'dodge': case 'snap': return p.remote ? null : { t: 'ev', c: e.t, s: e.side, ...at };
        case 'miss': return this.p[1 - e.team].remote ? null : { t: 'ev', c: 'miss', tm: e.team, ...at };
        case 'hit': case 'ult': case 'whiff': case 'pass': case 'early': case 'swing': case 'dive': case 'knock': case 'block': case 'chicksave': { if (p.remote) return null; const g = this.pack1(e); return g && { ...mirror(g), s: e.side }; }
      }
      return null;
    }
    pack1(e) { return super.pack(e, e.side); }
    box(t) { return { u: t.uid, c: t.k, p: [t.x, t.z, t.sx, t.sz, t.dx || 0, t.dz || 0].map(r2), f: r2(t.fly), n: t.seen ? 1 : 0, e: t.eggs && t.eggs.map(e => [e.i, e.x, e.z, e.vx, e.vz, e.y, e.vy].map(r2)) }; }
    unbox(k, b) { const s = this.s[k], T = TRICKS[s.id][0], p = b.p.map(num), t = { uid: b.u, k: T.k, id: s.id, team: k, T, x: p[0], z: p[1], sx: p[2], sz: p[3], fly: num(b.f), age: 0, arm: T.arm || .25, seen: !!b.n, n: 0 }; if (T.k === 'yarn') { t.dx = p[4]; t.dz = p[5]; } if (T.k === 'fake') t.eggs = (b.e || []).slice(0, 3).map(a => ({ i: a[0], x: num(a[1]), z: num(a[2]), vx: num(a[3]), vz: num(a[4]), y: num(a[5]), vy: num(a[6]) })); return t; }

    /* ---------- 收到 ---------- */
    recv(m) {
      if (this.state === 'over') return; const g = this.flip ? mirror(m) : m;
      if (g.n > this.n) { this.late.push(g); if (this.state === 'point' && this.winner < 0 && g.n === this.n + 1) this.startServe(); return; } // 別人已經開始下一分
      if (g.n === this.n) this.take(g);
    }
    point(w, why, far) { super.point(w, why, far); if (this.fill >= 0) this.level = Math.round(clamp(this.level + (w === this.fill ? -.1 : .12), .25, .95) * 100) / 100; }
    startServe() { super.startServe(); if (this.fill >= 0) this.p[this.fill].ai = this.level; const L = this.late; if (!L || !L.length) return; this.late = []; for (const g of L) this.recvLocal(g); }
    recvLocal(g) { if (g.n === this.n) this.take(g); else if (g.n > this.n) this.late.push(g); }
    take(g) {
      const p = g.s === undefined ? null : this.p[g.s], s = g.tm === undefined ? null : this.s[g.tm], at = { x: num(g.x), z: num(g.z) };
      switch (g.t) {
        case 'hit': if (this.state === 'point' || (this.state === 'rally' && g.r <= this.rally)) return; super.recv(g, g.s); p.tickle = p.swap = 0; p.c.reach = CHARS[p.id].reach; return; // 四支手機的訊息可能先後顛倒:只收比較新的球
        case 'pt': if (this.state === 'point') return; this.state = 'rally'; super.recv(g, g.s); if (this.winner < 0 && this.late.some(q => q.n === this.n + 1)) this.startServe(); return;
        case 'ult': case 'miss': case 'air': case 'sw': case 'tag': return super.recv(g, g.s);
        case 'trick': {
          const j = g.j ? 1 : 0, T = this.trick(s, j); s.face = g.fc || s.face; if (g.tr) this.plant(this.unbox(g.tm, g.tr)); else if (j) s.act = { k: T.k, t: 0, go: T.near && T.near < 5 ? 0 : .28, done: false };
          return this.emit('trick', { team: g.tm, j, id: s.id, k: T.k, ...at });
        }
        case 'shot': { const v = this.foe(s), a = g.sh.map(num); this.shots.push({ k: this.trick(s, 1).k, team: g.tm, x0: a[0], z0: a[1], x: a[2], z: a[3], t: 0, T: a[4] + (v.remote ? this.trail(s.who, this.judge[v.side]) : 0) }); return; }
        case 'zap': { const v = this.foe(s); if (!v.remote && s.out <= 0) this.hurt(v, this.trick(s, 1).k, this.trick(s, 1), s); return; }
        case 'got': { const o = this.s[1 - g.s], T = TRICKS[o.id].find(t => t.k === g.c); if (!T) return; this.afflict(p, g.c, T, { x: num(g.fx), z: num(g.fz) }); if (g.dir) p.lean = g.dir; return; }
        case 'gone': {
          const t = this.traps.find(q => q.uid === g.u), drop = () => { if (t) this.traps.splice(this.traps.indexOf(t), 1); }, d = { ...at, uid: g.u };
          if (g.c === 'ring') { drop(); return this.emit('ring', { ...d, hit: !!g.h }); }
          if (g.c === 'pop') { if (t && t.eggs) t.eggs = t.eggs.filter(e => e.i !== g.e); return this.emit('pop', d); }
          drop(); return t && this.emit('spent', { ...d, k: t.k, dir: g.dir || 1 });
        }
        case 'boot': return this.boot(s, this.foe(s), num(g.vx), num(g.vz));
        case 'ask': if (!s.remote && !s.human) this.use(g.tm, g.j ? 1 : 0); return;
        case 'ev':
          if (g.c === 'shaken') return this.shaken(s); if (g.c === 'flop') { s.act = null; return this.emit('flop', { team: g.tm, ...at }); }
          if (g.c === 'dodge') { p.hop = .34; return this.emit('dodge', { side: g.s, ...at }); } if (g.c === 'snap') return this.snap(p, at.x, at.z);
          if (g.c === 'miss') return this.emit('miss', { team: g.tm, k: this.trick(s, 1).k, ...at });
      }
    }

    /* ---------- 位置(每秒傳很多次,掉了也沒關係) ---------- */
    pose() {
      const f = this.flip, q = f ? -1 : 1, P = [], S = [];
      for (const p of this.p) if (!p.remote) P.push([p.side ^ f, r2(q * p.x), r2(q * p.z), r2(q * p.vx), r2(q * p.vz), r2(p.stun), r2(p.slow), r2(p.oil), r2(p.air), r2(p.blind), p.chicks, p.meter, p.armed ? 1 : 0, r2(p.cling)]);
      for (const s of this.s) if (!s.remote) S.push([s.team ^ f, r2(q * s.x), r2(q * s.z), r2(q * s.vx), r2(q * s.vz), q * s.face, r2(s.out), r2(s.safe), r2(s.cd[0]), r2(s.cd[1]), !s.act ? 0 : s.act.k === 'lay' ? 1 : s.act.done ? 4 : s.act.go ? 2 : 3]);
      const o = { i: this.mid, n: this.n, p: P, s: S }, [A, B] = this.judge; if (A !== B && (A === this.sid || B === this.sid)) o.d = Math.round(this.delay(A === this.sid ? B : A) * 1000); return o;
    }
    see(o) {
      if (o.i !== this.mid) return; if (o.d !== undefined) this.gap = clamp(num(o.d), 0, 3000) / 1000; if (o.n !== this.n || this.state === 'over') return; const f = this.flip, q = f ? -1 : 1;
      for (const a of o.p || []) { const p = this.p[a[0] ^ f]; if (!p || !p.remote) continue; const v = a.map(num); super.see([this.n, q * v[1], q * v[2], q * v[3], q * v[4], ...v.slice(5, 13)], p.side); p.vx = q * v[3]; p.vz = q * v[4]; p.cling = v[13]; }
      for (const a of o.s || []) {
        const s = this.s[a[0] ^ f]; if (!s || !s.remote) continue; const v = a.map(num), out = v[6]; if (out <= 0 && s.out > 0 && this.now - s.hitAt < 1) continue; // 剛被我打飛,對方還沒收到消息
        const x = q * v[1], z = q * v[2]; if (s.out > 0 && out <= 0) { s.x = x; s.z = z; this.emit('back', { team: s.team }); }
        s.goal = { x, z, vx: q * v[3], vz: q * v[4], age: 0 }; s.face = q * v[5] || s.face; s.out = out; s.safe = v[7]; s.vx = q * v[3]; s.vz = q * v[4];
        for (const j of [0, 1]) s.cd[j] = this.now - s.asked[j] < .7 ? Math.max(v[8 + j], s.cd[j]) : v[8 + j]; // 剛請牠出招:先照我算的倒數
        const k = v[10], T = this.trick(s, 1); s.act = k ? { k: k === 1 ? 'lay' : T.k, t: s.act ? s.act.t : 0, go: k === 2 ? .28 : 0, done: k === 1 || k === 4 } : null;
      }
    }

    /* ---------- 別人的手機在算的部分 ---------- */
    sneak(s, dt) {
      if (!s.remote) return super.sneak(s, dt); const v = this.foe(s); for (const j of [0, 1]) s.cd[j] = Math.max(0, s.cd[j] - dt); s.safe = Math.max(0, s.safe - dt); if (s.act) s.act.t += dt;
      if (s.out > 0) { s.out = Math.max(.02, s.out - dt); s.x += s.vx * dt; s.z += s.vz * dt; s.vx *= 1 - 2 * dt; s.vz *= 1 - 2 * dt; return; } // 飛出去;什麼時候回來由牠的主人決定
      if (s.act && s.act.k === 'cling' && s.act.done && v.cling > 0) { s.x = v.x - .42 * s.face; s.z = v.z - .2; return; } // 抱在腳上,跟著人走
      const g = s.goal; if (g) { g.age += dt; const k = Math.min(.2, g.age), f = 1 - Math.exp(-dt * 18), d = s.team === 0 ? 1 : -1; s.x += (clamp(g.x + g.vx * k, -5.2, 5.2) - s.x) * f; s.z += (d * clamp((g.z + g.vz * k) * d, 1.4, 13.2) - s.z) * f; }
      this.bump(s, v, dt);
    }
    boot(s, v, vx, vz) { super.boot(s, v, vx, vz); if (s.remote) s.hitAt = this.now; }
    // 暗招用在別人算的雞身上:告訴牠的手機,有沒有中由那邊決定
    hurt(v, k, T, from) { if (!v.remote) return super.hurt(v, k, T, from); this.emit('zap', { team: 1 - v.side }); return true; }
    fire(s, v, a) { const n = this.shots.length; super.fire(s, v, a); if (v.remote && this.shots.length > n) { const q = this.shots[n]; q.T0 = q.T; q.T += this.trail(s.who, this.judge[v.side]); } } // 飛久一點,落地時剛好收到結果
    // 我打球、隊友是電腦,但牠歸別人的手機算:請那支手機讓牠出招
    use(team, j) {
      const s = this.s[team]; if (!s.remote) return super.use(team, j); const w = this.can(team, j); if (w !== 'ok') return w;
      s.cd[j] = this.trick(s, j).cd; s.asked[j] = this.now; this.emit('ask', { team, j }); return 'ok';
    }
  }

  /* ---------- 房間 ----------
     房主說了算:其他人送出要求(want),房主改好,再把整份座位表 R 告訴大家。
     比賽中有人斷線、離開、回來或晚到,房主就發一份新的名單(go),大家從同一個比分重開這一分。 */
  const WAIT = 12e3, IDLE = 30e3, now = () => performance.now(), IDS = Object.keys(CHARS); // 斷線 12 秒、暫停 30 秒,就換電腦上場
  class Crew {
    // o: { party, id 我的雞, th 球場, ai 電腦強度, themes 可選的球場 };ui: show() 要重畫、begin(名單, 原因, 我是不是還在暫停) 開打或接著打、stop(說明) 比賽中斷回房間
    constructor(o, ui) {
      // mid:第幾場。用時間起算,房主重新整理網頁後也不會跟之前的場次重複
      Object.assign(this, { party: o.party, id: o.id, themes: o.themes, ui, R: null, view: 'lobby', mid: o.party.host ? Math.floor(Date.now() / 1000) : 0, m: null, cast: null, held: [], pause: new Map(), force: '', end: 0, was: false });
      if (this.party.host) { this.R = { th: o.th, ai: o.ai, seats: [0, 1, 2, 3].map(i => ({ who: i ? '' : this.sid, id: i ? '' : o.id })), ok: {}, on: 0 }; this.mix(); }
    }
    get sid() { return this.party.sid; }
    get host() { return this.party.host; }
    get seat() { return this.R ? this.R.seats.findIndex(q => q.who === this.sid) : -1; }
    get others() { return this.R ? this.R.seats.filter(q => q.who && q.who !== this.sid).map(q => q.who) : []; }
    no(sid) { return this.party.no1(sid); }
    // 人還在不在:斷線太久、暫停太久都算不在
    here(sid) { const x = this.party.peers.get(sid), t = now(), p = this.pause.get(sid); return sid === this.sid || (!!x && t - x.last < WAIT && !(p && t - p > IDLE)); }
    get halted() { return this.pause.has(this.sid); } // 我按了暫停
    get paused() { for (const k of this.pause.keys()) if (k !== this.sid && (k === this.party.boss || this.here(k))) return k; return ''; } // 要等誰暫停;房主沒有人能代替,會一直等
    get waiting() { const q = (this.cast || []).find(q => q.who && q.who !== this.sid && this.party.away(q.who)); return q ? q.who : ''; } // 場上誰斷線了

    /* 房主:座位 */
    mix(all) { // 電腦的雞:跟別人不重複;all 是全部重抽
      const S = this.R.seats; for (const q of S) if (!q.who && all) q.id = ''; for (const q of S) if (!q.who && (!IDS.includes(q.id) || S.some(k => k !== q && k.id === q.id))) { const L = IDS.filter(i => !S.some(k => k.id === i)); q.id = L[Math.random() * L.length | 0]; }
    }
    // 新來的人先坐哪:人比較少的那一隊,先補打球的位子
    place(sid) { const S = this.R.seats, n = t => S.filter((q, i) => i >> 1 === t && q.who).length, L = [0, 1, 2, 3].filter(i => !S[i].who).sort((a, b) => n(a >> 1) - n(b >> 1) || (a & 1) - (b & 1)); if (L.length) S[L[0]].who = sid; }
    apply(sid, w) {
      const R = this.R, S = R.seats, i = S.findIndex(q => q.who === sid); if (i < 0) return;
      if (IDS.includes(w.id) && S[i].id !== w.id) S[i].id = w.id;
      if (Number.isInteger(w.seat) && w.seat >= 0 && w.seat < 4 && w.seat !== i && !(R.on && S[w.seat].who)) { const k = w.seat; if (S[k].who) delete R.ok[S[k].who]; delete R.ok[sid];[S[i], S[k]] = [S[k], S[i]]; } // 有人坐就跟他交換(比賽中不行)
      if (w.ok !== undefined) w.ok ? R.ok[sid] = 1 : delete R.ok[sid]; this.mix(); this.push();
    }
    push() { this.party.send({ t: 'room', R: this.R }); this.ui.show(); }
    set(o) { if (!this.host) return; Object.assign(this.R, o); this.push(); }
    want(w) { if (w.id) this.id = w.id; if (this.host) this.apply(this.sid, w); else if (this.party.boss) this.party.send({ t: 'want', ...w }, this.party.boss); }
    // 還差誰就能開打
    get lack() { return this.others.filter(k => !this.R.ok[k] || this.party.away(k)); }
    start() { if (!this.host || !this.others.length || this.lack.length || this.R.on) return false; this.R.ok = {}; this.go({ first: Math.random() < .5 ? 0 : 1 }, ''); return true; }
    list() { return this.R.seats.map(q => ({ who: q.who && this.here(q.who) ? q.who : '', id: q.id })); }
    go(o, why) {
      this.force = ''; const g = { t: 'go', mid: (this.R.on || this.mid) + 1, seats: this.list(), th: this.R.th, ai: this.R.ai, first: 0, ...o, why }; this.R.on = g.mid; this.push(); this.party.send(g); this.begin(g);
    }
    // 每半秒看一次:要不要換人
    tick() {
      if (!this.R) return; const t = now(), R = this.R;
      if (!this.host) { if (this.view === 'match' && this.end && t - this.end > 3000) { this.lobby(); this.ui.stop('這場已經打完了。'); } return; } // 房主那邊早就結束了,我卻還在打
      if (!R.on) { for (const k of this.others) { const x = this.party.peers.get(k); if (x && t - x.last > 20e3) { this.out(k); this.party.kick(k); } } return; } // 在房間裡斷線太久,把位子空出來
      const m = this.m; if (this.view !== 'match' || !m || m.state === 'over' || m.winner >= 0) return; const L = this.list(), C = this.cast, odd = L.findIndex((q, i) => q.who !== C[i].who);
      if (odd < 0 && !this.force) return; const dead = C.some(q => q.who && !this.here(q.who) && m.judge.includes(q.who)), calm = m.state === 'serve' && m.st < 1; if (!dead && !calm && !this.force) return; // 裁判不見了要馬上換;不然等這一分打完
      const k = odd < 0 ? this.force : L[odd].who || C[odd].who, why = odd < 0 ? 're' : L[odd].who ? 'in' : this.party.peers.has(k) ? 'out' : 'bye'; this.go({ back: m.score }, `${why}:${this.no(k) || this.lastNo || ''}`); // re 有人連回來、in 有人上場、out 斷線或暫停太久、bye 離開
    }
    out(sid) { const q = this.R.seats.find(k => k.who === sid); if (q) q.who = ''; delete this.R.ok[sid]; this.pause.delete(sid); }

    /* 大家:開打 */
    begin(g) { const held = this.halted; this.mid = g.mid; this.cast = g.seats; for (const q of g.seats) this.pause.delete(q.who); this.m = null; this.end = 0; this.party.state = null; this.view = 'match'; this.ui.begin(g, g.why, held); } // held:我還在暫停中
    attach(m) { this.m = m; m.delay = k => this.party.delay(k); this.party.state = () => m.pose(); const L = this.held; this.held = []; for (const o of L) this.play(o); }
    play(o) { if (o.i > this.mid) { this.held.push(o); return; } if (o.i === this.mid && this.m) this.m.recv(o); }
    over() { this.party.state = null; this.view = 'result'; this.m = null; if (this.host) { this.R.on = 0; this.R.ok = {}; this.push(); } }
    halt(on) { on ? this.pause.set(this.sid, now()) : this.pause.delete(this.sid); this.party.send({ t: 'pause', on: on ? 1 : 0 }); }
    lobby() { this.view = 'lobby'; this.m = null; this.party.state = null; }

    /* 房間連線的消息(接到 Party 的 on) */
    get wires() {
      return {
        list: () => { if (this.host) { for (const q of this.R.seats) if (q.who && q.who !== this.sid && !this.party.slots.includes(q.who)) this.out(q.who); for (const k of this.party.slots) if (k && !this.R.seats.some(q => q.who === k)) this.place(k); this.mix(); this.push(); } else { const i = this.party.inside; if (i && !this.was) this.party.send({ t: 'want', id: this.id }, this.party.boss); this.was = i; this.ui.show(); } },
        join: sid => { // 第一次連上,或對方重新整理了網頁
          if (this.host) { this.push(); if (this.R.on && this.cast && this.cast.some(q => q.who === sid)) this.force = sid; return; }
          if (sid !== this.party.boss) return; if (this.view === 'match' || this.view === 'result') { this.lobby(); this.ui.stop('房主重新整理了網頁,請再準備一次。'); } this.party.send({ t: 'want', id: this.id, seat: this.seat }, sid); // 坐回原來的位子
        },
        gap: sid => { if (this.host) this.force = this.force || sid; else if (this.party.boss) this.party.send({ t: 'again' }, this.party.boss); },
        lost: sid => { if (sid && this.host) this.push(); else this.ui.show(); },
        bye: (sid, n) => { this.lastNo = n; if (this.R) this.out(sid); },
        state: p => { if (this.m && this.view === 'match') this.m.see(p); },
        msg: (o, sid) => {
          const boss = sid === this.party.boss;
          if (o.t === 'want') { if (this.host) this.apply(sid, o); }
          else if (o.t === 'again') { if (this.host) { this.push(); if (this.R.on) this.force = this.force || sid; } }
          else if (o.t === 'pause') { o.on ? this.pause.set(sid, now()) : this.pause.delete(sid); }
          else if (o.t === 'room') { if (boss && this.fine(o.R)) { this.R = o.R; if (this.view === 'match' && !this.R.on) this.end = now(); this.ui.show(); } }
          else if (o.t === 'go') { if (boss && this.fine(o) && o.mid > this.mid) { if (o.seats.some(q => q.who === this.sid)) this.begin(o); else { this.mid = o.mid; if (this.view === 'match') { this.lobby(); this.ui.stop(this.halted ? '你暫停太久,電腦先幫你打。' : '連線中斷過,電腦先幫你打,下一分就換你回來。'); } } } }
          else if (o.i) try { this.play(o); } catch (e) { console.warn(e); }
        },
      };
    }
    fine(o) { return !!o && Array.isArray(o.seats) && o.seats.length === 4 && o.seats.every(q => q && typeof q.who === 'string' && IDS.includes(q.id)) && this.themes.includes(o.th) && o.ai >= 0 && o.ai <= 1; }
  }

  const api = { TeamNet, Crew, judgeOf, mirror, WAIT, IDLE };
  if (node) module.exports = api; else root.TeamLink = api;
})(typeof window !== 'undefined' ? window : globalThis);
