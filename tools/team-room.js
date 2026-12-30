// 四人房間檢查:進房、換位子、開打、斷線、重新整理、離開、晚到,全部用假的時鐘和假的網路跑,幾分鐘的比賽幾秒就跑完。
// node tools/team-room.js [情境,或 all] [場數]。情境:一般 斷線 暫停 房主 晚到 離開 亂來
/* ---------- 假的時鐘 ---------- */
let clock = 0, seq = 0; const Q = [], real = { imm: setImmediate, now: performance.now.bind(performance) };
const put = t => { let i = Q.length; Q.push(t); while (i && (Q[(i - 1) >> 1].at > t.at || (Q[(i - 1) >> 1].at === t.at && Q[(i - 1) >> 1].n > t.n))) { Q[i] = Q[(i - 1) >> 1]; i = (i - 1) >> 1; } Q[i] = t; };
const pop = () => { const top = Q[0], t = Q.pop(); if (Q.length) { let i = 0; for (; ;) { let k = 2 * i + 1; if (k >= Q.length) break; if (k + 1 < Q.length && (Q[k + 1].at < Q[k].at || (Q[k + 1].at === Q[k].at && Q[k + 1].n < Q[k].n))) k++; if (Q[k].at > t.at || (Q[k].at === t.at && Q[k].n > t.n)) break; Q[i] = Q[k]; i = k; } Q[i] = t; } return top; };
Object.defineProperty(performance, 'now', { value: () => clock, configurable: true });
Date.now = () => 1.8e12 + clock; global.setTimeout = (f, ms) => { const t = { at: clock + Math.max(0, ms || 0), n: ++seq, f }; put(t); return t; }; global.setInterval = (f, ms) => { const t = { at: clock + ms, n: ++seq, f, every: ms }; put(t); return t; }; global.clearTimeout = global.clearInterval = t => { if (t) t.off = true; };
const flush = () => new Promise(r => real.imm(r)); // 讓加密那些等待中的工作先做完
async function pass(ms, stop) { const end = clock + ms; while (Q.length && Q[0].at <= end) { const t = pop(); if (t.off) continue; clock = t.at; t.f(); if (t.every && !t.off) { t.at += t.every; t.n = ++seq; put(t); } if (busy) { busy = 0; await flush(); } if (stop && stop()) return true; } clock = end; return !!(stop && stop()); }
/* ---------- 假的加密、轉接站、直連 ---------- */
let busy = 0; const as = v => { busy = 1; return Promise.resolve(v); };
Object.defineProperty(global, 'crypto', { configurable: true, value: { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = Math.random() * 256; return a; }, subtle: { importKey: (f, k) => as(k), deriveBits: (o, k) => { const b = new Uint8Array(48); k.forEach((v, i) => b[i % 48] ^= v + i); return as(b.buffer); }, encrypt: (o, k, d) => as(d), decrypt: (o, k, d) => as(d) } } });
const NET = { relay: 70, direct: 30, jit: 20, loss: .03, block: [], down: new Set() }, SUB = new Map(); let WHO = '';
global.WebSocket = class {
  constructor(url) { this.url = url; this.readyState = 0; this.who = WHO; this.q = 0; setTimeout(() => { if (this.readyState) return; this.readyState = 1; this.onopen && this.onopen(); }, NET.relay); }
  out(a) { this.q = Math.max(this.q, clock + NET.relay / 2 + Math.random() * NET.jit); setTimeout(() => { if (this.readyState === 1 && !NET.down.has(this.who) && this.onmessage) as0(this.who, () => this.onmessage({ data: Uint8Array.from(a).buffer })); }, this.q - clock); }
  send(u) { if (NET.down.has(this.who)) return; const h = u[0] >> 4; let j = 1; while (u[j++] & 128); const b = u.subarray(j), l = b[2] << 8 | b[3]; if (h === 1) this.out([32, 2, 0, 0]); if (h === 8) { this.sub = Buffer.from(b.slice(4, 4 + l)).toString(); if (!SUB.has(this.url)) SUB.set(this.url, new Set()); SUB.get(this.url).add(this); this.out([144, 3, 0, 1, 0]); } if (h === 12) this.out([208, 0]); if (h === 3) { const n = b[0] << 8 | b[1], top = Buffer.from(b.slice(2, 2 + n)).toString(); for (const s of SUB.get(this.url) || []) if (s.sub === top) setTimeout(() => s.out(u), NET.relay / 2); } }
  close() { this.readyState = 3; if (SUB.has(this.url)) SUB.get(this.url).delete(this); setTimeout(() => this.onclose && as0(this.who, () => this.onclose()), 1); }
};
const as0 = (who, f) => { const w = WHO; WHO = who; try { return f(); } finally { WHO = w; } }, PC = new Map();
class Chan { constructor(pc) { this.pc = pc; this.readyState = 'connecting'; } send(s) { if (Math.random() < NET.loss || NET.down.has(this.pc.who)) return; const o = this.peer; setTimeout(() => { if (o && o.readyState === 'open' && !NET.down.has(o.pc.who)) as0(o.pc.who, () => o.onmessage && o.onmessage({ data: s })); }, NET.direct + Math.random() * NET.jit); } shut() { if (this.readyState === 'closed') return; this.readyState = 'closed'; setTimeout(() => this.onclose && this.onclose(), 1); } }
global.RTCPeerConnection = class {
  constructor() { this.id = 'pc' + ++seq; PC.set(this.id, this); this.who = WHO; this.iceGatheringState = 'complete'; } addEventListener() { } createDataChannel() { return this.ch = new Chan(this); } createOffer() { return as({ type: 'offer', sdp: this.id }); } createAnswer() { return as({ type: 'answer', sdp: this.id }); } setLocalDescription(d) { this.localDescription = d; return as(); } addIceCandidate() { return as(); }
  setRemoteDescription(d) { const b = this.far = PC.get(d.sdp); if (d.type === 'answer' && b && !NET.block.includes([this.who, b.who].sort().join(''))) { b.ch = new Chan(b); this.ch.peer = b.ch; b.ch.peer = this.ch; b.ondatachannel && b.ondatachannel({ channel: b.ch }); setTimeout(() => { for (const c of [this.ch, b.ch]) if (c.readyState === 'connecting') { c.readyState = 'open'; c.onopen && as0(c.pc.who, () => c.onopen()); } }, 60); } return as(); }
  close() { PC.delete(this.id); if (this.ch) { const p = this.ch.peer; this.ch.shut(); setTimeout(() => p && p.shut(), 40); } }
};
/* ---------- 一支手機:真的房間、真的比賽、模擬真人 ---------- */
const { Party, code } = require('../net.js'), { TeamNet, Crew } = require('../team-net.js'), { CHARS } = require('../engine.js'), { Seat, sneaky } = require('./team-net.js'), { Phone, LV } = require('./net.js'), { bot } = require('./team.js'), ids = Object.keys(CHARS), DT = 1 / 120;
class App {
  constructor(name, room, host) { this.name = name; this.room = room; this.isHost = host; this.log = {}; this.notes = []; this.wins = []; this.turn = 0; this.open(); }
  open() { WHO = this.name; const on = {}, p = this.party = new Party(this.room, this.isHost, on, this.name.repeat(10)); this.crew = new Crew({ party: p, id: ids[Math.random() * 9 | 0], th: 'farm', ai: .5, themes: ['farm', 'market', 'oven'] }, { show: () => { }, begin: (g, why, held) => this.begin(g, why, held), stop: s => { this.m = null; this.notes.push(s); } }); const W = this.crew.wires; for (const k in W) on[k] = (...a) => { if (this.party === p) W[k](...a); }; on.closed = () => { this.notes.push('房主離開'); this.closed = true; this.m = null; }; on.full = () => this.notes.push('客滿'); on.old = on.host = () => { }; this.half = setInterval(() => as0(this.name, () => this.crew.tick()), 500); this.fr = setInterval(() => as0(this.name, () => this.frame()), 1000 / 60); }
  begin(g, why, held) {
    this.turn = (this.turn || 0) + 1; this.why = why; if (why) this.notes.push(why); const m = this.m = new TeamNet({ ...g, me: this.party.sid }), em = m.emit; m.emit = (t, o) => em.call(m, t, t === 'point' ? { ...o, score: m.score } : o); /* 比分要記當下的,暫停時事件會積著 */ this.hold = this.slow = this.half2 = 0; this.S = { trick: 0, got: 0, boot: 0 }; this.P = null; this.at = this.pressAt = this.ask = 0; if (!m.hand) { this.P = new Phone({ ids: [m.p[0].id, m.p[1].id] }, LV['普通']); this.P.m = m; this.P.net4 = false; bot(this.P); } this.crew.attach(m); if (held) this.crew.halt(true); // m 要先接好,留著的訊息才會補播
  }
  frame() {
    const m = this.m; if (!m) return; if (this.crew.paused || this.paused) return;
    for (let i = 0; i < 2 && this.m === m; i++) { if (this.P) { this.P.human(); if (m.order && m.now > (this.ask || 0) && m.state === 'rally') { this.ask = m.now + .6; if (Math.random() < .5) m.use(0, Math.random() < .5 ? 0 : 1); } } else sneaky(this); if (this.hold > 0) { this.hold -= DT; continue; } if (this.slow > 0) { this.slow -= DT; if (this.half2 ^= 1) continue; } m.step(DT); if (m.ev.length) this.events(m); }
  }
  events(m) {
    for (const e of m.ev.splice(0)) {
      const g = m.pack(e); if (g) this.party.send(JSON.parse(JSON.stringify(g)));
      if (e.t === 'hit') { const me = e.side === 0 && !m.hand; this.hold = e.smash ? (e.perfect ? .15 : .12) : e.ult ? .1 : me ? (e.perfect ? .075 : .045) : .025; this.slow = e.smash ? .28 : 0; if (m.p[1 - e.side].remote) m.waitFor(this.hold, e.smash || e.ult ? this.hold : .025); }
      if (e.t === 'point') { const w = e.score; this.log[m.mid + '.' + e.turn] = [e.side ^ m.flip, e.why, ...w.pts, ...w.games, w.server].join(); }
      if (e.t === 'over') { this.wins.push(m.mid + ':' + (e.side ^ m.flip) + ':' + m.score.games.join('-')); this.m = null; this.crew.over(); return; }
    }
  }
  // 進背景:計時器和網路都停;回來:照遊戲的做法叫醒
  sleep() { NET.down.add(this.name); clearInterval(this.party.tm); clearInterval(this.half); clearInterval(this.fr); } wake() { NET.down.delete(this.name); const p = this.party; as0(this.name, () => { p.tm = setInterval(() => p.tick(), 50); this.half = setInterval(() => as0(this.name, () => this.crew.tick()), 500); this.fr = setInterval(() => as0(this.name, () => this.frame()), 1000 / 60); p.wake(); }); }
  kill() { const p = this.party; p.dead = true; clearInterval(p.tm); clearInterval(this.half); clearInterval(this.fr); p.hubs.forEach(h => h.close()); p.mates.forEach(x => p.hang(x)); this.m = null; }
  reload() { this.kill(); NET.down.delete(this.name); this.open(); } bye() { as0(this.name, () => this.party.close()); clearInterval(this.half); clearInterval(this.fr); this.m = null; this.closed = true; }
}
const patch = P => { for (const k of ['tick', 'got', 'dial', 'answer', 'begin']) { const f = P.prototype[k]; P.prototype[k] = function (...a) { return as0(this.sid[0], () => f.apply(this, a)); }; } }; patch(Party);
const min = s => `${Math.floor(s / 60)}分${Math.round(s % 60)}秒`, people = L => L.filter(p => !p.closed), ok = (n, v, x) => { console.log(`${v ? '✔' : '✘'} ${n}${x ? '|' + x : ''}`); if (!v) process.exitCode = 1; return v; };
async function party(n, extra) { const c = code(true), L = []; for (let i = 0; i < n; i++) { L.push(new App('ABCD'[i], c, !i)); await pass(300 + Math.random() * 900); } await pass(9000, () => L.every(p => p.crew.R && p.crew.R.seats.filter(q => q.who).length === n && p.party.inside)); return L; }
const everyone = L => people(L).filter(p => !NET.down.has(p.name));
async function start(L) { const A = L[0]; await pass(6000, () => everyone(L).every(p => p.crew.view !== 'match')); for (const p of L) if (!p.closed && p.crew.view === 'result') p.crew.lobby(); for (const p of everyone(L)) if (p !== A) as0(p.name, () => p.crew.want({ ok: 1 })); await pass(8000, () => !A.crew.lack.length && A.crew.others.length && !A.crew.R.on); return as0('A', () => A.crew.start()); }
// 同一場的同一分,每支手機記到的都要一樣
const agree = L => { const all = {}; let bad = 0; for (const p of L) for (const k in p.log) { if (all[k] === undefined) all[k] = p.log[k]; else if (all[k] !== p.log[k]) { bad++; if (bad < 4) console.log('  不一致', k, all[k], '≠', p.name, p.log[k]); } } return bad; };
const state = L => L.map(p => p.closed ? p.name + ' 走了' : `${p.name}:${p.crew.view} mid${p.crew.mid}${p.m ? ` ${p.m.state} n${p.m.n} r${p.m.rally} 裁判${p.m.judge.map(k => k[0])} ${p.m.score.pts}/${p.m.score.games}` : ''}${NET.down.has(p.name) ? ' 睡' : ''}${p.crew.paused ? ' 停' : ''}${p.paused ? ' 自己停' : ''}${p.fr.off ? ' 畫面停了' : ''}${p.party.tm.off ? ' 計時停了' : ''}${p.party.dead ? ' 死了' : ''} 轉接${p.party.hubs.map(h => h.ok ? 1 : 0).join('')} 沒送到${p.party.un.length} 收到${p.party.mates.map(x => `${x.sid[0]}${x.rx}/${x.ack}${x.away ? '斷' : ''}${p.party.live(x) ? '' : '轉'}`)}`).join('\n    ');
const finish = async (L, sec = 700, each) => { const t0 = clock, beat = setInterval(() => { }, 500); let next = clock + 1000; const done = await pass(sec * 1000, () => { if (each && clock > next) { next = clock + 1000; each(); } return L[0].crew.view === 'result' && everyone(L).every(p => p.crew.view !== 'match'); }); clearInterval(beat); if (!done) console.log('  沒打完', state(L)); return done && (clock - t0) / 1000; };
const S = {
  async 一般(i) {
    const n = 2 + i % 3, L = await party(n), A = L[0]; ok(`${n} 個人進房`, L.every(p => p.crew.seat >= 0), '座位 ' + A.crew.R.seats.map(q => q.who ? q.who[0] : '電腦').join(' ')); const s0 = A.crew.R.seats.map(q => q.who).join();
    const B = L[1], k = A.crew.R.seats.findIndex(q => !q.who); if (k >= 0) { as0('B', () => B.crew.want({ seat: k })); await pass(1500); ok('B 換到空位', L.every(p => p.crew.R.seats[k].who === B.party.sid)); } else { as0('B', () => B.crew.want({ seat: 0 })); await pass(1500); ok('跟房主交換位子', L.every(p => p.crew.R.seats[0].who === B.party.sid) && s0 !== A.crew.R.seats.map(q => q.who).join()); }
    as0('B', () => B.crew.want({ id: 'fat' })); await pass(1000); ok('換雞大家都看到', L.every(p => p.crew.R.seats[p.crew.R.seats.findIndex(q => q.who === B.party.sid)].id === 'fat') && new Set(A.crew.R.seats.filter(q => !q.who).map(q => q.id)).size === A.crew.R.seats.filter(q => !q.who).length); ok('還沒準備好不能開打', !as0('A', () => A.crew.start()));
    for (let g = 0; g < 2; g++) { ok(g ? '再打一場' : '開打', await start(L)); const t = await finish(L); ok('打完了', t && new Set(L.map(p => p.wins[g])).size === 1 && L.every(p => p.wins.length === g + 1), `${t && min(t)},${L[0].wins[g]}`); } ok('每一分都一致', !agree(L), Object.keys(A.log).length + ' 分'); L.forEach(p => p.bye());
  },
  async 斷線(i) {
    const n = 2 + i % 3, L = await party(n), A = L[0], X = L[1 + i % (n - 1)]; await start(L); await pass(15000); X.sleep(); await pass(6000); ok('斷六秒,還在等', A.crew.waiting === X.party.sid && A.turn === 1, state(L)); X.wake(); await pass(4000); ok('回來接著打,沒有重開', A.turn === 1 && !A.crew.waiting);
    X.sleep(); const long = await pass(60000, () => A.turn > 1); ok('斷線太久,電腦接手', long && !A.crew.cast.some(q => q.who === X.party.sid), A.why); await pass(12000); const mid = A.crew.mid; X.wake(); ok('回來後換他上場', await pass(60000, () => A.crew.mid > mid && L.every(p => p.crew.mid === A.crew.mid && p.m)) && A.crew.cast.some(q => q.who === X.party.sid), X.why + ' ' + A.why);
    X.reload(); ok('重新整理網頁也能接著打', await pass(30000, () => X.m && L.every(p => p.crew.mid === A.crew.mid)), X.why); const t = await finish(L); ok('打完了', t && new Set(L.map(p => p.wins[0])).size === 1, `${t && min(t)},${L.map(p => p.wins).join(' ')}`); ok('每一分都一致', !agree(L)); L.forEach(p => p.bye());
  },
  async 暫停(i) {
    const n = 2 + i % 3, L = await party(n), A = L[0], X = L[1 + i % (n - 1)], halt = (p, on) => { p.paused = on; as0(p.name, () => p.crew.halt(on)); }, sum = () => A.m.score.pts.concat(A.m.score.games).join(); await start(L); await pass(15000);
    halt(X, true); await pass(5000); const t0 = A.m.now; ok('有人暫停,大家等他', L.every(p => p === X || p.crew.paused === X.party.sid)); await pass(9000); ok('等的時候比賽停住', A.m.now === t0); halt(X, false); await pass(5000); ok('他回來就繼續', A.turn === 1 && A.m.now > t0);
    halt(X, true); await pass(20000); const s0 = sum(), m0 = A.m.score.m.join(); ok('暫停三十秒,電腦接手', await pass(70000, () => A.turn > 1) && !A.crew.cast.some(q => q.who === X.party.sid), `${A.why},比分 ${s0} → ${sum()},能量 ${m0} → ${A.m.score.m}`); await pass(1000); const turn = A.turn; await pass(25000); ok('還在暫停就不會被叫回來', A.turn === turn && !X.m && X.crew.halted);
    halt(X, false); ok('按繼續,換他上場', await pass(60000, () => A.turn > turn && L.every(p => p.m && p.crew.mid === A.crew.mid)) && A.crew.cast.some(q => q.who === X.party.sid), A.why); await pass(9000);
    halt(A, true); await pass(40000); ok('房主暫停,大家一直等', L.slice(1).every(p => p.crew.paused === A.party.sid)); halt(A, false); const t = await finish(L); ok('打完了', t && new Set(L.map(p => p.wins[0])).size === 1, t && min(t)); ok('每一分都一致', !agree(L)); L.forEach(p => p.bye());
  },
  async 房主(i) {
    const n = 2 + i % 3, L = await party(n), A = L[0]; await start(L); await pass(15000); A.sleep(); await pass(20000); ok('房主斷線,其他人等牠', L.slice(1).every(p => p.crew.waiting === A.party.sid)); A.wake(); ok('房主回來', await pass(40000, () => L.every(p => p.m && p.crew.mid === A.crew.mid && !p.crew.waiting)), state(L)); await pass(8000); const seats = () => A.crew.R.seats.map(q => q.who + q.id).filter((q, i) => A.crew.R.seats[i].who && A.crew.R.seats[i].who !== A.party.sid).sort().join(), at = () => L.slice(1).map(p => p.crew.seat).join(), s1 = seats(), a1 = at();
    A.reload(); ok('房主重新整理:大家回房間', await pass(9000, () => L.every(p => p.crew.view === 'lobby' && p.party.inside && p.crew.R && p.crew.R.seats.filter(q => q.who).length === n)), state(L)); await pass(2500); ok('位子和雞都還在', at() === a1 && seats() === s1, a1 + ' → ' + at()); ok('可以再開一場', await start(L)); const t = await finish(L); ok('打完了', t, t && min(t)); A.bye(); ok('房主離開,大家都知道', await pass(4000, () => L.every(p => p.closed))); L.slice(1).forEach(p => p.bye());
  },
  async 晚到(i) {
    const L = await party(2), A = L[0]; await start(L); await pass(12000); const C = new App('C', A.room, false); L.push(C); ok('晚到的人先看到房間', await pass(5000, () => C.crew.R && C.crew.R.on && C.crew.seat >= 0), state(L)); ok('這一分打完就上場', await pass(90000, () => C.m && L.every(p => p.crew.mid === A.crew.mid)), A.why);
    const D = new App('D', A.room, false); L.push(D); ok('第四個人也上場', await pass(90000, () => D.m && L.every(p => p.crew.mid === A.crew.mid)), A.why); const E = new App('E', A.room, false); ok('第五個人進不來', await pass(12000, () => E.notes.includes('客滿'))); E.bye(); const t = await finish(L); ok('打完了', t && new Set(L.map(p => p.wins[0])).size === 1, `${t && min(t)},${A.wins}`); ok('每一分都一致', !agree(L)); L.forEach(p => p.bye());
  },
  async 離開(i) {
    const n = 3 + i % 2, L = await party(n), A = L[0]; await start(L); await pass(15000); const X = L[1 + i % (n - 1)]; X.bye(); ok('有人離開,電腦接手', await pass(40000, () => A.turn > 1 && people(L).every(p => p.m && p.crew.mid === A.crew.mid)), A.why); for (const p of L.slice(1)) if (!p.closed) { await pass(3000); p.bye(); } ok('只剩房主也能打完', await finish(L), A.notes.join(' ')); ok('只剩自己不能開打', !as0('A', () => A.crew.start())); A.bye();
  },
  // 隨便斷線、重新整理、暫停,最後都要能打完,而且比分一致
  async 亂來(i) {
    const n = 2 + i % 3, L = await party(n), A = L[0]; await start(L); let k = 0; const back = new Map(), t = await finish(L, 1500, () => { for (const [p, at] of back) if (clock > at) { back.delete(p); if (p.paused) { p.paused = false; as0(p.name, () => p.crew.halt(false)); } else p.wake(); } if (Math.random() > .06 || k > 14) return; const p = L[Math.random() * n | 0]; if (back.has(p)) return; k++; const r = Math.random(); if (r < .45) { p.sleep(); back.set(p, clock + (1 + Math.random() * 24) * 1000); } else if (r < .65 && p !== A) p.reload(); else if (p.m) { p.paused = true; as0(p.name, () => p.crew.halt(true)); back.set(p, clock + (1 + Math.random() * 40) * 1000); } });
    ok(`${n} 個人,搗亂 ${k} 次還是打完`, t, `${t && min(t)},重開 ${A.turn - 1} 次,${A.wins}`); ok('每一分都一致', !agree(L)); L.forEach(p => p.closed || p.bye());
  },
};
if (require.main === module) (async () => { const [, , W = 'all', N = '3'] = process.argv; for (const k of W === 'all' ? Object.keys(S) : W.split(',')) for (let i = 0; i < +N; i++) { console.log(`— ${k} ${i + 1}`); NET.down.clear(); await S[k](i); await pass(1500); Q.length = 0; } })().catch(e => { console.error(e); process.exit(1); });
