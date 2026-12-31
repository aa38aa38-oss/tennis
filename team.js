// 團隊模式:2 打 2。每隊一隻打球(p),一隻跑到對面場地搗蛋(s,搗蛋雞)。
// 只有規則,不碰畫面,可在 node 直接模擬;1 對 1 用的 Match 完全不受影響。
// s[0] 是 side 0 這隊的搗蛋雞,站在 z>0 那半邊,對付 p[1];s[1] 相反。
// remote 的雞由別人的手機計算(跟朋友連線時,見 team-net.js),這裡只負責畫面上的樣子。
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' ? require('./engine.js') : root.Engine, { Match, CHARS, clamp } = E;
  const dirOf = s => s === 0 ? 1 : -1, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // 每隻雞兩招:[陷阱(放地上), 暗招(直接對人使)]
  // cd 用完要等幾秒;t 效果幾秒(對電腦);h 對真人的秒數(沒寫就跟 t 一樣);r 陷阱踩到的範圍(公尺)
  // 越狠、越難躲的招等越久。改數值後跑 node tools/team.js 看 18 招有沒有一樣有用
  const TRICKS = {
    rooster: [{ k: 'alarm', name: '鬧鐘地雷', tag: '鬧鐘', cd: 8, t: .8, h: 1, r: 2.6, fuse: 2.5, desc: '倒數完大響,旁邊的會嚇到彈起來', tip: '響之前先離開圈圈' },
      { k: 'whistle', name: '假哨音', tag: '哨音', cd: 9, t: .65, h: .8, desc: '學裁判喊「出界!」,騙對手停下腳步', tip: '球還在飛就繼續打,腳停了一樣能揮拍' }],
    hen: [{ k: 'yarn', name: '毛線絆腳', tag: '毛線', cd: 8, t: .85, h: .95, r: 1.7, life: 9, desc: '拉一條毛線,跑過去就摔倒', tip: '從毛線兩端繞過去' },
      { k: 'slipper', name: '飛天拖鞋', tag: '拖鞋', cd: 10, t: .3, h: .8, desc: '瞄準丟過去,打中會眼冒金星', tip: '看到紅圈就離開,拖鞋會丟空' }],
    egg: [{ k: 'fake', name: '假球蛋', tag: '假球', cd: 8, t: 1.5, h: 1.8, r: .7, life: 7, desc: '三顆畫成網球的蛋到處滾,踩到會滑倒', tip: '真球才有影子和尾巴' },
      { k: 'wash', name: '蛋洗', tag: '蛋洗', cd: 10, t: 2, h: 3.8, desc: '蛋黃糊住眼睛,看不清楚', tip: '用手指把螢幕上的蛋黃擦掉' }],
    turkey: [{ k: 'board', name: '人形立牌', tag: '立牌', cd: 8, t: .85, h: .85, r: .95, life: 8, desc: '立一塊自己的紙板,擋路又擋視線', tip: '繞過去,不要直直撞上去' },
      { k: 'tickle', name: '羽毛搔癢', tag: '搔癢', cd: 10, t: 3.5, h: .6, near: 3.6, desc: '笑到跑不動,下一球變成好殺的弱球', tip: '打出「完美」就不會變成弱球' }],
    chick: [{ k: 'pit', name: '嘰嘰施工隊', tag: '挖洞', cd: 9, t: .85, h: 1, r: .9, life: 10, arm: .7, desc: '挖一個洞,掉進去只剩頭露出來', tip: '看到「施工中」的牌子就繞開' },
      { k: 'cling', name: '抱大腿', tag: '抱腿', cd: 10, t: 1.5, h: 2.6, near: 3.6, desc: '抱住腳不放,跑不快', tip: '左右甩搖桿把牠甩掉' }],
    fried: [{ k: 'cage', name: '炸籃捕雞器', tag: '炸籃', cd: 10, t: .9, h: 1.05, r: .82, life: 9, desc: '走進去就被炸籃罩住', tip: '狂點螢幕就能掙脫' },
      { k: 'pepper', name: '胡椒鹽', tag: '胡椒', cd: 9, t: 2, h: 2.1, near: 6, desc: '一直打噴嚏,揮拍被打斷', tip: '抓兩個噴嚏中間的空檔揮拍' }],
    roast: [{ k: 'coal', name: '燒紅木炭', tag: '木炭', cd: 8, t: .52, h: .32, r: .9, life: 9, desc: '「燙燙燙!」踩到會彈開一大步', tip: '繞過去,踩到會被彈回原來的方向' },
      { k: 'spook', name: '背後靈', tag: '嚇人', cd: 10, t: .6, h: .85, near: 3.6, desc: '突然站在背後,嚇到左右不分', tip: '左右會相反一下子,搖桿反著推' }],
    muscle: [{ k: 'band', name: '彈力帶', tag: '彈力帶', cd: 9, t: 2, h: 2.4, r: 1.05, life: 9, desc: '勾住腳,跑太遠就被彈回來', tip: '被勾住時先別跑遠,等它自己鬆開' },
      { k: 'swap', name: '掉包球拍', tag: '掉包', cd: 13, t: 4.5, near: 3.6, desc: '球拍被換成啞鈴,只能把球撈高,讓你們殺球', tip: '啞鈴又短又重,撈完趕快退後,準備擋殺球' }],
    fat: [{ k: 'bento', name: '便當誘餌', tag: '便當', cd: 8, t: .95, h: 1.15, r: 3.2, life: 5, desc: '香味會把對手吸過去', tip: '往反方向推搖桿,五秒就沒味道了' },
      { k: 'fart', name: '臭屁', tag: '臭屁', cd: 9, t: .42, h: .56, near: 3.8, late: true, desc: '把對手熏到退開好幾步', tip: '別讓牠站在你和球的中間' }],
  };
  const FX = ['guard', 'halt', 'pit', 'trip', 'cage', 'slip', 'cling', 'flip', 'tickle', 'swap', 'limp', 'sneeze', 'achoo', 'egg', 'hop', 'scare', 'daze', 'eat'];
  const HELD = ['cage', 'trip', 'daze', 'eat', 'pit']; // 動不了、也不能揮拍的,狂點可以提早掙脫
  const WHACK = 2; // 揮拍打得到搗蛋雞的距離
  const TAP = .06, WAG = 8, LIMP = 2.8; // 真人:狂點一下少定住幾秒、搖桿左右甩幾下才甩得掉抱大腿、被搔癢或掉包後打出弱球還要手軟幾秒
  const REST = 2.5, OUT = 4, LAY = .35, MAX = 2; // 中招後幾秒內不會再中、搗蛋雞被撞飛幾秒、陷阱丟出去幾秒落地、每隊場上最多幾個陷阱

  class TeamMatch extends Match {
    // opts 比 Match 多:sab:[搗蛋雞 id, 搗蛋雞 id], sai:[null 或 0~1, 0~1](null 是真人用搖桿), auto:[電腦搗蛋雞會不會自己出招], my:玩家是哪一隊
    constructor(o) {
      super(o); this.team = true; this.my = o.my || 0; this.traps = []; this.shots = []; this.uid = 0;
      this.p.forEach(p => { p.c = { ...p.c }; if (p.ai !== null) p.smasher = 0; });
      this.s = [0, 1].map(t => ({ team: t, id: o.sab[t], c: CHARS[o.sab[t]], ai: o.sai[t], remote: false, auto: !!(o.auto || [])[t], x: 0, z: 0, vx: 0, vz: 0, mx: 0, mz: 0, face: 1, cd: [2.5, 4], act: null, out: 0, safe: 0, think: 0, tx: 0, tz: 0, plan: null, hits: 0, tries: 0, boots: 0 }));
      this.reset();
    }
    startServe() { super.startServe(); if (this.s) this.reset(); }
    reset() {
      this.traps.length = this.shots.length = 0;
      for (const p of this.p) { for (const k of FX) p[k] = 0; p.kick = p.band = null; p.c.reach = CHARS[p.id].reach; p.shake = p.lean = p.fell = p.airs = 0; p.chase = 0; }
      for (const s of this.s) { const d = dirOf(s.team); if (s.act && !s.act.done) s.cd[1] *= .3; s.x = (this.rng() < .5 ? -1 : 1) * 4.3; s.z = d * 6.5; s.vx = s.vz = 0; s.act = s.plan = null; s.out = 0; s.safe = 1; s.think = 0; s.tx = s.x; s.tz = s.z; }
    }
    foe(s) { return this.p[1 - s.team]; }
    trick(s, j) { return TRICKS[s.id][j]; }
    tap(side) { const p = this.p[side]; if (HELD.some(k => p[k] > 0)) p.stun = Math.max(0, p.stun - TAP); else super.tap(side); }

    /* ---------- 出招 ---------- */
    // 回傳 'ok',或不能出招的原因:wait 還在等、out 被撞飛、far 太遠、guard 對手剛中過招
    can(team, j) {
      const s = this.s[team], T = this.trick(s, j), v = this.foe(s);
      if (this.state !== 'rally' || this.freeze > 0) return 'stop';
      if (s.out > 0) return 'out';
      if (s.cd[j] > 0 || s.act) return 'wait';
      if (j === 1 && v.guard > 0) return 'guard';
      if (j === 1 && s.ai === null && T.near && dist(s, v) > T.near) return 'far';
      return 'ok';
    }
    use(team, j) {
      const w = this.can(team, j); if (w !== 'ok') return w;
      const s = this.s[team], T = this.trick(s, j), v = this.foe(s); s.cd[j] = T.cd; s.tries++; s.plan = null; s.face = Math.sign(v.x - s.x) || s.face;
      let trap = null; if (j === 0) trap = this.lay(s, T); else s.act = { k: T.k, t: 0, go: T.near && T.near < 5 ? 0 : .28, done: false };
      this.emit('trick', { team, j, id: s.id, k: T.k, x: s.x, z: s.z, trap }); return 'ok';
    }
    // 放陷阱:真人放在自己腳邊,電腦丟到對手的必經之路
    lay(s, T) {
      const v = this.foe(s), d = dirOf(s.team), at = s.ai === null ? { x: s.x + s.face * .5, z: s.z } : this.spot(s, v);
      s.act = { k: 'lay', t: 0, go: 0, done: true };
      const t = { uid: ++this.uid, k: T.k, id: s.id, team: s.team, T, x: clamp(at.x, -4.6, 4.6), z: d * clamp(at.z * d, 2.2, 12.9), sx: s.x, sz: s.z, fly: s.ai === null ? .15 : LAY, age: 0, arm: T.arm || .25, seen: false, n: 0 };
      if (T.k === 'yarn') { const a = s.ai === null ? 0 : this.rnd(-.35, .35); t.dx = Math.sin(a) * T.r; t.dz = Math.cos(a) * T.r; } // 對手多半左右跑,毛線就前後拉
      if (T.k === 'fake') t.eggs = [-1, 0, 1].map(i => ({ i, x: t.x + i * .7, z: t.z, vx: i * 1.6 + this.rnd(-.4, .4), vz: this.rnd(-1.2, 1.2), y: 0, vy: 3 + this.rng() * 2 }));
      if (v.ai !== null) t.seen = this.rng() < .18 + .42 * v.ai; // 厲害的電腦比較會看穿
      return this.plant(t);
    }
    // 陷阱放上場;超過數量就收掉最舊的
    plant(t) {
      const n = this.traps.filter(q => q.team === t.team);
      while (n.length >= MAX) { const q = n.shift(); this.traps.splice(this.traps.indexOf(q), 1); this.emit('fade', { k: q.k, x: q.x, z: q.z }); }
      this.traps.push(t); return t;
    }
    // 陷阱放在對手接下來要跑過去的那一側:牠平常站的位置旁邊,不會放在腳下
    spot(s, v) {
      const b = this.ball, k = s.ai, x0 = b.last === s.team && this.pred ? this.pred.x : v.x, side = Math.abs(x0) > .8 ? -Math.sign(x0) : this.rng() < .5 ? -1 : 1, T = this.trick(s, 0), off = T.k === 'alarm' ? this.rnd(.2, 1) : this.rnd(1.5, 2.3);
      return { x: side * off + this.rnd(-1, 1) * (1 - k) * .8, z: Math.sign(v.z) * ((v.ai !== null ? 12.6 : Math.abs(v.z)) + this.rnd(-.35, .2)) }; // 電腦平常守在底線後面
    }

    // 中招:回傳有沒有效
    hurt(v, k, T, from) { if (v.guard > 0 || this.state !== 'rally') return false; this.afflict(v, k, T, from); return true; }
    // 真人中招的秒數用 h;對手是「輕鬆」的電腦時打八折
    afflict(v, k, T, from) {
      const ai = v.ai !== null, foe = this.p[1 - v.side].ai, h = T.h * (foe !== null && foe < .4 ? .8 : 1), t = ai || T.h === undefined || k === 'tickle' ? T.t : h, soft = ai ? 1.15 - .3 * v.ai : 1, s = this.s[1 - v.side], b = this.ball, coming = b.last !== v.side;
      let rest = t;
      if (k === 'alarm') v.air = v.airs = t;
      if (k === 'whistle') { v.halt = t * soft; if (coming && ai) v.aiErr += this.rnd(-.4, .4); }
      if (k === 'yarn') { v.trip = v.stun = t * soft; v.kick = { x: clamp(v.vx, -4, 4) * .7, z: 0, t: .3 }; v.lean = Math.sign(v.vx) || 1; }
      if (k === 'slipper') v.stun = t * soft;
      if (k === 'fake') { v.slip = t; v.trip = v.stun = t * .45 * soft; v.lean = Math.sign(v.vx) || 1; v.kick = { x: clamp(v.vx, -4, 4) * .5, z: 0, t: .2 }; }
      if (k === 'wash') { v.egg = t; if (ai && coming) this.smear(v); }
      if (k === 'board') { v.daze = v.stun = t * soft; v.kick = { x: -Math.sign(v.vx || v.x - from.x) * 4, z: 0, t: .14 }; }
      if (k === 'tickle') { v.tickle = t; v.weak = 1; rest = 0; if (!ai) v.halt = h; } // 真人先笑到彎腰
      if (k === 'pit') v.pit = v.stun = t * soft;
      if (k === 'cling') { v.cling = t * soft; v.shake = 0; v.lean = 0; }
      if (k === 'cage') v.cage = v.stun = t * soft;
      if (k === 'pepper') { v.sneeze = t; v.next = .4; }
      if (k === 'coal') { const l = Math.hypot(v.vx, v.vz) || 1, ux = l > 1 ? v.vx / l : Math.sign(v.x - from.x) || 1, uz = l > 1 ? v.vz / l : 0; v.kick = { x: -ux * 7, z: -uz * 4, t: .3 }; v.halt = t; }
      if (k === 'spook') { v.flip = t; v.scare = ai ? .25 : .35; }
      if (k === 'band') v.band = { x: from.x, z: from.z, t };
      if (k === 'swap') { v.swap = t; v.c.reach = CHARS[v.id].reach * .8; rest = 0; }
      if (k === 'bento') v.eat = v.stun = t * soft;
      if (k === 'fart') { const l = dist(v, from) || 1; v.kick = { x: (v.x - from.x) / l * 7.5, z: (v.z - from.z) / l * 3.5, t }; v.scare = t; }
      v.fell = v.stun; v.guard = rest + REST; s.hits++; const own = this.p[s.team]; own.meter = Math.min(100, own.meter + 5); // 得逞一次,隊友的大招能量多一點
      this.emit('gotcha', { side: v.side, team: s.team, k, x: v.x, z: v.z, from });
    }

    /* ---------- 每一步 ---------- */
    step(dt) {
      if (this.freeze > 0 || this.state === 'over' || !this.s) return super.step(dt);
      for (const s of this.s) this.sneak(s, dt);
      this.ground(dt); this.fly(dt); super.step(dt);
    }
    // 搗蛋雞的移動和動作
    sneak(s, dt) {
      const v = this.foe(s), d = dirOf(s.team), x0 = s.x, z0 = s.z; for (const j of [0, 1]) s.cd[j] = Math.max(0, s.cd[j] - dt);
      s.safe = Math.max(0, s.safe - dt);
      if (s.out > 0) { // 被撞飛:先飛出去,時間到從場邊溜回來
        s.out -= dt; s.x += s.vx * dt; s.z += s.vz * dt; s.vx *= 1 - 2 * dt; s.vz *= 1 - 2 * dt;
        if (s.out <= 0) { s.out = 0; s.x = (v.x > 0 ? -1 : 1) * 5.2; s.z = d * clamp(this.rnd(4, 8), 3, 12); s.vx = s.vz = 0; s.safe = .8; this.emit('back', { team: s.team }); }
        return;
      }
      const spd = 4.4 + .38 * s.c.spd; let mx = s.mx, mz = s.mz, k = 1;
      if (s.act) {
        const a = s.act; a.t += dt;
        if (a.k === 'lay') { if (a.t > .32) s.act = null; mx = mz = 0; }
        else if (a.k === 'cling' && a.done) { s.x = v.x - .42 * s.face; s.z = v.z - .2; s.vx = s.vz = 0; if (v.cling > 0) a.held = true; else if (a.held || !v.remote || a.t > .8) this.shaken(s); return; }
        else if (a.done) { if (a.t > .3) s.act = null; mx = mz = 0; }
        else if (a.go) { mx = mz = 0; if (a.t >= a.go) this.fire(s, v, a); }
        else { // 貼身的招:衝過去
          const l = dist(s, v); mx = (v.x - s.x) / (l || 1); mz = (v.z - s.z) / (l || 1); k = 13 / spd; s.safe = .2;
          if (l < 1.05) this.fire(s, v, a); else if (a.t > .5) { s.act = null; s.cd[1] *= .4; this.emit('flop', { team: s.team, x: s.x, z: s.z }); }
        }
      } else if (s.ai !== null) [mx, mz, k] = this.roam(s, v, dt, spd);
      s.vx = mx * spd * k; s.vz = mz * spd * k; s.x = clamp(s.x + s.vx * dt, -5.2, 5.2); s.z = d * clamp((s.z + s.vz * dt) * d, 1.4, 13.2);
      if (Math.abs(s.x - x0) > .001) s.face = Math.sign(s.x - x0);
      this.bump(s, v, dt);
    }
    // 被打球的雞撞到就飛出去;電腦看到牠靠太近,也會順手揮一拍
    bump(s, v, dt) {
      if (this.state === 'rally' && !v.remote && s.safe <= 0 && v.stun <= 0) { const l = dist(s, v); if (l < .85 || (v.ai !== null && l < 1.7 && this.rng() < dt * (1 + 2.5 * v.ai))) this.boot(s, v); }
    }
    boot(s, v, vx, vz) {
      const l = dist(s, v) || 1; s.out = OUT; s.act = s.plan = null; s.vx = vx || (s.x - v.x) / l * 9 || 9; s.vz = vz === undefined ? (s.z - v.z) / l * 5 : vz; s.boots++; v.anim = Math.max(v.anim, .3); v.meter = Math.min(100, v.meter + 5); this.emit('boot', { team: s.team, side: v.side, x: s.x, z: s.z, vx: s.vx, vz: s.vz });
    }
    // 揮拍時,旁邊的搗蛋雞會被打飛(抱住腳的那隻打不到,要用甩的)
    pest(p) { const s = this.s[1 - p.side]; return this.state === 'rally' && s.out <= 0 && s.safe <= 0 && p.stun <= 0 && p.cling <= 0 && dist(s, p) < WHACK ? s : null; }
    whack(p) { const s = this.pest(p); if (s) this.boot(s, p); }
    // 電腦搗蛋雞平常在對手前面晃,對手靠近就閃開
    roam(s, v, dt, spd) {
      const d = dirOf(s.team), k = s.ai, l = dist(s, v); s.think -= dt;
      if (s.think <= 0) { s.think = this.rnd(.7, 1.6); const side = Math.abs(v.x) > 2.4 ? -Math.sign(v.x) : this.rng() < .5 ? -1 : 1; s.tx = clamp(v.x + side * this.rnd(2.4, 3.6), -4.8, 4.8); s.tz = d * clamp(Math.abs(v.z) - this.rnd(1.4, 3.6), 3, 11.5); }
      if (l < 2.3 && s.safe <= 0) { s.tx = clamp(s.x + (Math.sign(s.x - v.x) || 1) * 2.6, -5.2, 5.2); s.tz = s.z - d * 1.2; s.think = .35; if (this.rng() < .5 + .5 * k) { const g = Math.hypot(s.tx - s.x, s.tz - s.z) || 1; return [(s.tx - s.x) / g, (s.tz - s.z) / g, .72 + .2 * k]; } }
      if (s.plan && this.now >= s.plan.at) { const j = s.plan.j; s.plan = null; this.use(s.team, j); return [0, 0, 1]; }
      const g = Math.hypot(s.tx - s.x, s.tz - s.z); return g < .15 ? [0, 0, 1] : [(s.tx - s.x) / g, (s.tz - s.z) / g, Math.min(1, g) * .55];
    }
    // 貼身的招碰到人,或準備動作做完
    fire(s, v, a) {
      const T = this.trick(s, 1), d = dirOf(s.team); a.done = true; a.t = 0;
      if (a.k === 'slipper') { const e = s.ai === null ? 0 : (1 - s.ai) * 1.1, x = v.x + clamp(v.vx, -7, 7) * .42 + this.rnd(-1, 1) * e, z = v.z + clamp(v.vz, -7, 7) * .42; this.shots.push({ k: a.k, team: s.team, x0: s.x, z0: s.z, x: clamp(x, -5.6, 5.6), z, t: 0, T: .58 }); }
      else if (a.k === 'wash' || a.k === 'pepper') this.shots.push({ k: a.k, team: s.team, x0: s.x, z0: s.z, x: v.x, z: v.z, t: 0, T: .32 });
      else if (a.k === 'whistle') this.hurt(v, a.k, T, s);
      else { if (a.k === 'fart') s.face = Math.sign(s.x - v.x) || 1; if (!this.hurt(v, a.k, T, s)) s.act = null; else if (a.k !== 'cling') s.safe = .5; }
      if (T.k !== 'whistle' && !(T.near < 5)) this.emit('shot', { team: s.team, shot: this.shots[this.shots.length - 1] });
    }
    shaken(s) { s.act = null; s.out = 1.2; s.vx = -s.face * 7 || 7; s.vz = 0; this.emit('shaken', { team: s.team, x: s.x, z: s.z }); }
    // 電腦被蛋黃糊住眼睛:反應慢、跑不準,偶爾揮空
    smear(v) { if (v.remote) return; v.aiDelay = Math.max(0, v.aiDelay) + .3; v.aiErr += this.rnd(-.9, .9); if (!v.aiMiss && this.rng() < .13 - .06 * v.ai) { v.aiMiss = true; v.missAt = this.pred.t + this.rnd(-.13, .05); } }
    // 飛在空中的東西
    fly(dt) {
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const q = this.shots[i], v = this.p[1 - q.team], T = TRICKS[this.s[q.team].id][1]; q.t += dt; if (q.k !== 'slipper') { q.x = v.x; q.z = v.z; }
        if (q.t < q.T) continue; this.shots.splice(i, 1); if (v.remote) continue; // 有沒有中,由被丟的人的手機判定
        if (q.k === 'slipper' && dist(q, v) < .8 && v.ai !== null && v.guard <= 0 && this.rng() < .15 + .35 * v.ai) { v.hop = .34; this.emit('dodge', { side: v.side, x: v.x, z: v.z }); continue; } // 電腦偶爾閃得開
        if ((q.k !== 'slipper' || dist(q, v) < .8) && this.hurt(v, q.k, T, q)) continue; this.emit('miss', { k: q.k, team: q.team, x: q.x, z: q.z });
      }
    }
    // 地上的陷阱
    ground(dt) {
      for (let i = this.traps.length - 1; i >= 0; i--) {
        const t = this.traps[i], T = t.T, v = this.p[1 - t.team], ai = v.ai !== null, free = v.guard <= 0 && v.stun <= 0 && v.air <= 0 && this.state === 'rally'; let hit = false;
        if (t.fly > 0) { t.fly -= dt; if (t.fly <= 0) this.emit('land', { k: t.k, team: t.team, x: t.x, z: t.z }); continue; }
        t.age += dt;
        if (t.eggs) for (const e of t.eggs) { e.vy -= 14 * dt; e.y += e.vy * dt; if (e.y < 0) { e.y = 0; e.vy = e.vy < -1 ? -e.vy * .72 : 2.6; } e.x += e.vx * dt; e.z += e.vz * dt; if (Math.abs(e.x - t.x) > 1.9) e.vx = -Math.sign(e.x - t.x) * Math.abs(e.vx); if (Math.abs(e.z - t.z) > 1.1) e.vz = -Math.sign(e.z - t.z) * Math.abs(e.vz); }
        if (t.k === 'alarm') { if (t.age < T.fuse + (v.remote ? 1 : 0)) continue; hit = !v.remote && dist(t, v) < T.r && !t.seen && this.hurt(v, t.k, T, t); this.emit('ring', { x: t.x, z: t.z, hit, team: t.team, uid: t.uid }); this.traps.splice(i, 1); continue; }
        if (t.age > (T.life || 9)) { this.traps.splice(i, 1); this.emit('fade', { k: t.k, x: t.x, z: t.z }); continue; }
        if (t.age < t.arm || v.remote) continue; // 有沒有踩到,由踩的人的手機判定
        if (t.k === 'bento') { // 香味:慢慢把人吸過去,碰到就停下來吃
          const l = dist(t, v); if (!free || t.seen || l > T.r) continue;
          if (l < .7) hit = this.hurt(v, t.k, T, t); else { const f = 2.7 * dt / l; v.x += (t.x - v.x) * f; v.z += (t.z - v.z) * f * .7; v.lured = this.now; continue; }
        } else {
          let near = false, e = null;
          if (t.k === 'yarn') { const u = clamp(((v.x - t.x) * t.dx + (v.z - t.z) * t.dz) / (T.r * T.r), -1, 1), sx = v.x - t.x - t.dx * u, side = Math.sign((v.x - t.x) * t.dz - (v.z - t.z) * t.dx); near = Math.abs(u) < 1 && (Math.hypot(sx, v.z - t.z - t.dz * u) < .3 || (t.side && side && side !== t.side)); if (Math.abs(u) < 1) t.side = side; else t.side = 0; if (near && Math.hypot(v.vx, v.vz) < 2) near = false; }
          else if (t.eggs) { e = t.eggs.find(q => Math.hypot(q.x - v.x, q.z - v.z) < T.r); near = !!e; }
          else near = dist(t, v) < T.r;
          if (!near) continue;
          if (t.seen) { if (!t.told) { t.told = true; v.hop = .34; this.emit('dodge', { side: v.side, x: v.x, z: v.z }); } continue; } // 電腦看穿了,跳過去
          if (!free) continue; hit = this.hurt(v, t.k, T, t);
          if (hit && e) { t.eggs.splice(t.eggs.indexOf(e), 1); this.emit('pop', { x: e.x, z: e.z, i: e.i, team: t.team, uid: t.uid }); if (t.eggs.length) continue; }
          if (hit && t.k === 'coal' && ++t.n < 2) continue;
        }
        if (hit) { this.emit('spent', { k: t.k, x: t.x, z: t.z, dir: v.lean, team: t.team, uid: t.uid }); this.traps.splice(i, 1); }
      }
    }

    // 打球的雞:先照原本的規則跑,再加上中招的影響
    move(p, dt) {
      if (!this.s) return super.move(p, dt);
      const x0 = p.x, z0 = p.z, d = dirOf(p.side), man = p.manual, mx = p.mx, oil = p.oil, ai = p.ai !== null, was = p.cling, wb = p.tickle;
      for (const k of FX) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
      if (p.stun <= 0) for (const k of HELD) p[k] = 0; else for (const k of HELD) if (p[k] > 0) p[k] = p.stun; // 狂點可以提早掙脫
      if (wb > 0 && p.tickle <= 0) p.weak = 0; if (p.air <= 0) p.airs = 0; // airs、fell:這次飛起來、倒地總共幾秒,給畫面用
      if (p.swap <= 0) p.c.reach = CHARS[p.id].reach;
      p.focus = (p.tickle > 0 ? .42 : p.limp > 0 ? .5 : p.swap > 0 ? .62 : p.egg > 0 ? .75 : 1) * (this.duel ? clamp(1.36 - this.rally * .03, .5, 1) : 1); // 笑到手軟、拿著啞鈴、滿身蛋黃的時候,跑不快,也比較難抓準
      if (p.sneeze > 0 && (p.next -= dt) <= 0) { p.next = .65; p.achoo = ai ? .24 : .28; if (p.swing) p.swing.q *= .6; p.kick = { x: 0, z: -d * (ai ? 2.2 : 3), t: .12 }; this.emit('achoo', { side: p.side, x: p.x, z: p.z }); }
      if (p.slip > 0) p.oil = Math.max(oil, .01 + dt); if (p.flip > 0 && man) p.mx = -mx;
      super.move(p, dt);
      if (p.slip > 0) p.oil = Math.max(0, oil - dt); p.mx = mx;
      if (p.remote) { if (p.band && (p.band.t -= dt) <= 0) p.band = null; return; }
      // 抱大腿:真人左右甩幾下就甩掉
      if (was > 0 && man) { const s = Math.abs(mx) > .5 ? Math.sign(mx) : 0; if (s && s !== p.lean) { p.lean = s; if (++p.shake >= WAG) p.cling = 0; } }
      let x = p.x, z = p.z; const stuck = p.halt > 0 || p.scare > 0;
      if (stuck) { x = x0; z = z0; p.vx = p.vz = 0; }
      else { const k = p.cling > 0 ? ai ? .42 : .36 : 1; x = x0 + (x - x0) * k * (p.flip > 0 && ai ? -.9 : 1); z = z0 + (z - z0) * k; }
      if (p.kick) { x += p.kick.x * dt; z += p.kick.z * dt; if ((p.kick.t -= dt) <= 0) p.kick = null; }
      if (p.band) { // 彈力帶:離勾住的地方越遠越跑不動,拉到底就彈回來
        const b = p.band, l0 = dist(p, b), l = Math.hypot(x - b.x, z - b.z); b.t -= dt;
        if (l > .7 && l > l0) { const k = clamp(1 - (l - .7) / 1.2, .15, 1); x = p.x0 = x0 + (x - x0) * k; z = z0 + (z - z0) * k; }
        if (l > 1.35) { p.kick = { x: (b.x - x) / l * 7.5, z: (b.z - z) / l * 4, t: .26 }; p.lean = Math.sign(x - b.x) || 1; this.snap(p, x, z); } else if (b.t <= 0) p.band = null;
      }
      p.x = clamp(x, -5.6, 5.6); p.z = -d * clamp(-z * d, 1.2, 13.4); if (man) p.tx = p.x;
    }
    snap(p, x, z) { p.trip = p.stun = p.fell = p.ai !== null ? .95 : .7; p.band = null; this.emit('snap', { side: p.side, x, z }); }
    // 打噴嚏的瞬間不能揮拍
    swipe(side, aim, drop) { const p = this.p[side]; if (p.achoo > 0 && this.state === 'rally') { this.emit('early', { side }); return; } if (this.state === 'rally' && p.stun <= 0) this.whack(p); super.swipe(side, aim, drop); }
    contact(p) { if (p.ai !== null && (p.achoo > 0 || p.air > .1)) return; super.contact(p); }
    hit(p, aim, q, drop) {
      const b = this.ball, ai = p.ai !== null;
      if (ai) { // 電腦會殺球(難度越高殺得越勤;「輕鬆」以外會看準手軟的人,往空檔殺),也會把球打到隊友放了陷阱的那一邊
        const o = this.p[1 - p.side]; p.smasher = b.chance && !p.swap && this.rng() < (o.ai === null ? .35 + .8 * p.ai : .4 + .5 * p.ai) ? 1 : 0; if (p.smasher && o.limp > 0 && p.ai > .4) aim = -Math.sign(o.x || 1) * this.rnd(.65, 1); if (p.smasher) q = Math.min(1, q + .2); const t = this.traps.find(t => t.team === p.side && t.k !== 'alarm' && Math.abs(t.x) > .8); if (t && this.rng() < .3 + .4 * p.ai) aim = Math.sign(t.x) * this.rnd(.55, .95);
      }
      if (p.swap > 0) { drop = false; q = Math.min(q, .8); } if (p.sneeze > 0 && q < 1) q *= ai ? .75 : .9; if (p.egg > 0 && ai) { q *= .8; p.press += .6; }
      super.hit(p, aim, q, drop); this.weary(p);
    }
    // 打完這一拍,搔癢和掉包就結束;真人還會手軟、跑不快:打出弱球的撐到對手殺球,打出「完美」的只剩一下子
    weary(p) { if (p.ai === null && (p.tickle > 0 || p.swap > 0)) p.limp = this.ball.chance ? LIMP : Math.min(p.tickle, LIMP / 2); p.tickle = p.swap = 0; p.c.reach = CHARS[p.id].reach; }
    // 用啞鈴只能把球撈高;被搔癢沒力氣,變成弱球
    pickShot(p) { return p.swap > 0 ? 'lob' : super.pickShot(p); }
    botch(p, soft, ...a) { return p.swap > 0 ? 'lob' : this.duel ? super.botch(p, soft, ...a) : soft ? 'weak' : ''; }
    afterHit(p, q, e) {
      super.afterHit(p, q, e); if (!this.s) return; const o = this.p[1 - p.side];
      if (o.ai !== null && o.egg > 0) this.smear(o);
      const wait = this.pred.t - this.now; this.scheme(this.s[p.side], o, 0); this.scheme(this.s[o.side], p, wait);
    }
    // 電腦搗蛋雞挑時機:放陷阱、丟東西在隊友剛擊球時;貼身的招在隊友快擊球時就衝過去(late 的除外,那招要等對手跑到球邊)。ready:隊友再幾秒擊球(0 是剛打完)
    scheme(s, v, ready) {
      if (s.ai === null || s.remote || !s.auto || s.plan || s.out > 0) return; const T = this.trick(s, 1), near = T.near < 5 && !T.late, L = [0, 1].filter(j => s.cd[j] <= ready + .2 && (j === 1 && near) === (ready > 0) && !(j && v.guard > ready + .3));
      if (L.length && this.rng() < .35 + .5 * s.ai) { const j = L[this.rng() * L.length | 0]; s.plan = { j, at: this.now + Math.max(0, ready - this.rnd(.05, .4)) + (ready ? 0 : j ? this.rnd(.05, .45) : this.rnd(0, .3)) }; }
    }
  }

  const api = { TeamMatch, TRICKS, REST, OUT };
  if (typeof module !== 'undefined') module.exports = api; else root.Team = api;
})(typeof window !== 'undefined' ? window : globalThis);
