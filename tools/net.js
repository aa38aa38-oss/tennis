// 連線對打檢查:兩支「手機」各跑一場比賽,中間是有延遲、抖動、掉封包的模擬網路。一半的人會衝到網前放小球。
// node tools/net.js [單程毫秒] [抖動毫秒] [掉包率 0~1] [場數] [主場程度] [客場程度]
const { Match, CHARS } = require('../engine.js'), ids = Object.keys(CHARS);
const RUN = require.main === module, [L = '30', J = '10', LOSS = '.02', N = '60', WA = '普通', WB = '普通'] = RUN ? process.argv.slice(2) : [];
const LV = { 新手: { react: .42, err: .30, pos: .9, blank: .10 }, 普通: { react: .32, err: .19, pos: .5, blank: .04 }, 高手: { react: .24, err: .09, pos: .2, blank: 0 } }, g2 = () => Math.random() + Math.random() - 1, DT = 1 / 120;
const S = { n: 0, w: 0, sec: 0, pts: 0, ral: 0, hit: 0, perf: 0, chance: 0, lob: 0, smash: 0, kill: 0, stuck: 0, diff: 0, ult: 0, whiff: 0, tryDrop: 0, drop: 0, dropWin: 0 }, jump = [], slowK = [], hang = [];

// 一支手機:比賽、停格與慢動作(和 game.js 相同)、模擬真人、收發訊息
class Phone {
  constructor(o, H) { this.m = new Match({ ...o, ai: [null, null], stick: true, net: true }); this.H = H; this.hold = this.slow = this.half = 0; this.sn = this.rx = 0; this.un = []; this.log = []; this.key = -1; this.sv = 1; this.castAt = Math.random() * .05; this.seen = 0; this.cn = 0; this.rate = 1; this.wait = 0; this.net4 = Math.random() < .5; }
  human() {
    const { m, H } = this, p = m.p[0];
    if (m.state === 'serve') { this.key = -1; if (m.server === 0 && m.st > this.sv) { p.mx = g2(); m.press(0); this.sv = .8 + Math.random(); } }
    if (p.meter >= 100 && m.state === 'rally' && Math.random() < .01) m.useUlt(0);
    if (p.stun > 0 && Math.random() < .06) m.tap(0);
    if (m.state === 'rally' && m.ball.last === 1 && m.pred) {
      if (this.key !== m.rally) { this.key = m.rally; this.go = m.now + H.react * (.7 + .6 * Math.random()); this.plan = g2() * H.err; this.off = g2() * H.pos; this.blank = Math.random() < H.blank; this.pressed = false; }
      if (m.now > this.go) {
        const lob = m.ball.kind === 'lob', tz = lob ? Math.max(m.pred.lz + 1.5, -12.6) : this.net4 ? -4 : Math.max(m.pred.z - .4, -13), dx = (p.meet ? p.meet.x : m.pred.x) - .25 + this.off - p.x, dz = tz - p.z, l = Math.hypot(dx, dz), v = Math.min(1, l * 2);
        p.mx = l < .2 ? 0 : dx / l * v; p.mz = l < .2 ? 0 : dz / l * v;
        if (!this.blank && !this.pressed && p.meet && p.meet.t - m.now <= this.plan) { this.pressed = true; p.drag = Math.random() < .6 ? -Math.sign(m.p[1].x || 1) * .8 : g2(); const drop = !m.ball.chance && (p.z > -7 ? m.p[1].z > 9 : Math.random() < .06); S.tryDrop += drop; m.press(0, drop); }
      }
    } else { p.drag = null; const hz = this.net4 ? -4 : -11.5, l = Math.hypot(p.x, p.z - hz); p.mx = l > .4 ? -p.x / l * .8 : 0; p.mz = l > .4 ? (hz - p.z) / l * .8 : 0; }
  }
  events(t) {
    const { m } = this;
    for (const e of m.ev) {
      const g = m.pack(e); if (g) { this.un.push([++this.sn, JSON.parse(JSON.stringify(g))]); this.flush(t); }
      if (e.t === 'hit') { this.hold = e.smash ? (e.perfect ? .15 : .12) : e.ult ? .1 : e.side === 0 ? (e.perfect ? .075 : .045) : .025; this.slow = e.smash ? .28 : 0; if (e.side === 0) { m.waitFor(this.hold, e.smash || e.ult ? this.hold : .025); S.hit++; S.perf += e.perfect; S.smash += !!e.smash; S.chance += m.ball.chance; S.lob += e.kind === 'lob'; S.drop += e.kind === 'drop'; } else if (m.off) jump.push(Math.hypot(m.off.x, m.off.y, m.off.z)); }
      if (e.t === 'point') { this.log.push([e.side, e.why, ...m.pts, ...m.games, m.server, m.p.map(p => Math.round(p.meter)).join('/')]); if (!e.far) { S.pts++; S.ral += m.rally; S.kill += !!e.smash; S.dropWin += e.why === 'winner' && m.ball.kind === 'drop'; } }
      if (e.t === 'ult' && e.side === 0) S.ult++; if (e.t === 'whiff' && e.side === 1) S.whiff++;
    }
    m.ev.length = 0;
  }
  flush(t) { if (Math.random() < +LOSS) return; const at = t + (+L + Math.random() * +J) / 1000; this.net.push({ at, to: this.peer, a: this.rx, e: this.un.slice(), c: ++this.cn, p: this.m.pose() }); }
  got(k, t) { while (this.un.length && this.un[0][0] <= k.a) this.un.shift(); for (const [n, g] of k.e) if (n === this.rx + 1) { this.rx = n; this.m.recv(g); } if (k.c > this.seen) { this.seen = k.c; this.m.see(k.p); } }
  frame(t) {
    this.m.rtt = (2 * +L + +J) / 1000; if (t >= this.castAt) { this.castAt = t + .05; this.flush(t); }
    this.human(); if (this.hold > 0) { this.hold -= DT; return; } if (this.slow > 0) { this.slow -= DT; if (this.half ^= 1) return; }
    const { m } = this, y = m.ball.last === 0 && m.state === 'rally'; const lag = m.lag, hg = m.hang; m.step(DT); if (y && m.lag && m.lag !== lag) slowK.push(1 - (lag - m.lag) / DT); if (y && m.hang < hg) this.hg = (this.hg || 0) + DT; else if (this.hg) { hang.push(this.hg); this.hg = 0; } if (m.ev.length) this.events(t);
  }
}
module.exports = { Phone, LV }; // tools/ult.js 也用同一個模擬真人
if (RUN) for (let i = 0; i < +N; i++) {
  const a = ids[i % 9], b = ids[(i * 4 + 1 + (i / 9 | 0)) % 9], net = [], A = new Phone({ ids: [a, b], first: i & 1 }, LV[WA]), B = new Phone({ ids: [b, a], first: 1 - (i & 1) }, LV[WB]); A.net = B.net = net; A.peer = B; B.peer = A; let t = 0;
  while ((A.m.state !== 'over' || B.m.state !== 'over') && t < 900) {
    t += DT; for (let j = 0; j < net.length; j++) if (net[j].at <= t) { const k = net.splice(j--, 1)[0]; k.to.got(k, t); }
    A.frame(t); B.frame(t);
    for (const P of [A, B]) if (![P.m.ball.x, P.m.ball.y, P.m.ball.z, ...P.m.p.flatMap(p => [p.x, p.z])].every(Number.isFinite)) throw Error('NaN ' + a + ' ' + b);
  }
  if (t >= 900) { S.stuck++; console.log('卡住', a, b, A.m.state, B.m.state, A.m.n, B.m.n, A.m.ball.last, B.m.ball.last, A.un.length, B.un.length); continue; }
  S.n++; S.w += A.m.winner === 0; S.sec += t;
  // 兩邊的每一分都要一樣(左右對調)
  if (A.log.length !== B.log.length) S.diff++; else A.log.forEach((r, k) => { const q = B.log[k], [x, y] = q[7].split('/'); if (r[0] !== 1 - q[0] || r[1] !== q[1] || r[2] !== q[3] || r[3] !== q[2] || r[4] !== q[5] || r[5] !== q[4] || r[6] !== 1 - q[6]) { S.diff++; } });
}
const pc = (a, b) => (b ? a / b * 100 : 0).toFixed(0) + '%', q = (a, p) => { a.sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, a.length * p | 0)].toFixed(2) : '-'; };
if (RUN) console.log(`單程 ${L}~${+L + +J}ms 掉包 ${LOSS}|${WA} 對 ${WB}:主場勝 ${pc(S.w, S.n)}|${(S.sec / S.n).toFixed(0)} 秒/場 來回 ${(S.ral / S.pts).toFixed(1)} 拍|完美 ${pc(S.perf, S.hit)}|機會球 ${pc(S.chance, S.hit)}(高吊 ${pc(S.lob, S.hit)})|殺球 ${(S.smash / S.n).toFixed(1)}/場 直接得分 ${pc(S.kill, S.smash)}|小球 ${(S.drop / S.n).toFixed(1)}/場 直接得分 ${pc(S.dropWin, S.drop)}|大絕 ${(S.ult / S.n).toFixed(1)}/場|漏接演出 ${(S.whiff / S.n).toFixed(1)}/場|球位置接合 中位 ${q(jump, .5)}m 九成內 ${q(jump, .9)}m 最大 ${q(jump, 1)}m|放慢中位 ${q(slowK, .5)} 最慢一成 ${q(slowK, .1)}|球等回應 ${(hang.length / S.n).toFixed(0)} 次/場 中位 ${q(hang, .5)} 秒 九成內 ${q(hang, .9)} 秒|比分不一致 ${S.diff}|卡住 ${S.stuck}`);
