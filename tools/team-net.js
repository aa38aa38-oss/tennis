// 團隊模式連線檢查:2 到 4 支「手機」各跑一場,中間是有延遲、抖動、掉封包的模擬網路。
// 每支手機看到的每一分都要一樣,不能卡住。
// node tools/team-net.js [座位,多個用逗號分開,或 all] [場數] [單程毫秒] [抖動毫秒] [掉包率] [電腦強度]
// 座位四個字:0 隊打球、0 隊搗蛋、1 隊打球、1 隊搗蛋;英文字母是哪一支手機,. 是電腦。例:A.B. 各帶電腦隊友、AB.. 同一隊、ABCD 四個人
const { TeamNet } = require('../team-net.js'), { TRICKS } = require('../team.js'), { CHARS } = require('../engine.js'), { Phone, LV } = require('./net.js'), { bot } = require('./team.js'), ids = Object.keys(CHARS), DT = 1 / 120;
const RUN = require.main === module, [WHO = 'all', N = '12', L = '40', J = '15', LOSS = '.02', AI = '.5'] = RUN ? process.argv.slice(2) : [], ALL = ['A.B.', '.A.B', 'A..B', 'AB..', 'ABC.', 'AB.C', 'A.BC', '.ABC', 'ABCD'];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, g2 = () => Math.random() + Math.random() - 1;

// 搗蛋的真人:在對手旁邊繞,太近就躲開球拍;看準對手要跑去哪裡,先把陷阱放在路上,球快到的時候出暗招
function sneaky(P) {
  const m = P.m, s = m.hand, v = m.p[0]; if (!s) return; if (!P.at2 || m.now > P.at2) { P.at2 = m.now + .5 + Math.random() * .8; P.off = (Math.abs(v.x) > 2.2 ? -Math.sign(v.x) : Math.random() < .5 ? -1 : 1) * (2.6 + Math.random() * 1.1); P.dz = .8 + Math.random() * 2; P.wary = Math.random() < P.care; }
  const inc = m.state === 'rally' && m.ball.last === 1 && m.pred, T1 = TRICKS[s.id][1], near = T1.near < 5, d = Math.hypot(s.x - v.x, s.z - v.z) || 1, run = inc ? m.pred.x - v.x : 0; let tx = v.x + P.off, tz = v.z + P.dz, drop = false;
  if (s.cd[0] <= 0 && m.can(1, 0) === 'ok') { if (Math.abs(run) > 2.2) { tx = v.x + run * .7; tz = v.z + .4; drop = true; } else { tx = v.x + Math.sign(P.off) * 2.3; tz = v.z + .5; drop = !inc; } } // 對手要跑一段路,就站到半路上;不然放在他旁邊
  else if (near && s.cd[1] <= 0 && v.guard <= 0) { tx = v.x + Math.sign(P.off) * 2.9; tz = v.z + 1; }
  if (P.wary && d < 2.3 && !s.act) { tx = s.x + (s.x - v.x) / d * 2; tz = s.z + (s.z - v.z) / d * 2; drop = false; }
  const dx = tx - s.x, dz = tz - s.z, l = Math.hypot(dx, dz), k = Math.min(1, l); s.mx = l < .25 ? 0 : dx / l * k; s.mz = l < .25 ? 0 : dz / l * k;
  if (m.now < (P.pressAt || 0)) return; P.pressAt = m.now + .12 + Math.random() * .2;
  if (m.can(1, 0) === 'ok' && (drop && l < .8 || Math.random() < .03)) m.use(1, 0); else if (m.can(1, 1) === 'ok' && Math.random() < (inc ? .6 : .15)) m.use(1, 1);
}
class Seat {
  constructor(sid, o, lv) {
    this.sid = sid; const m = this.m = new TeamNet({ ...o, me: sid }); m.delay = x => this.rtt[x]; this.rtt = {}; this.hold = this.slow = this.half = 0; this.log = []; this.jump = []; this.at = Math.random() * .05; this.out = {}; this.sn = 0; this.un = []; this.rx = {}; this.seen = {}; this.acks = {}; this.cn = 0; this.S = { trick: [0, 0], got: [0, 0], boot: [0, 0] }; this.care = +(process.env.CARE || .75); // care:搗蛋的真人有多常記得躲球拍
    if (!m.hand) { this.P = new Phone({ ids: [m.p[0].id, m.p[1].id] }, LV[lv]); this.P.m = m; this.P.net4 = false; bot(this.P); }
  }
  play() {
    const { m } = this; this.tk = (this.tk | 0) + 1; if (this.P) { if (this.tk & 3) return; this.P.human(); /* 每秒 30 次,跟 tools/team.js 一樣;太勤快的話,狂點掙脫會快得不像真人 */ if (m.order && m.now > (this.ask || 0) && m.state === 'rally') { this.ask = m.now + .6; if (Math.random() < .5) m.use(0, Math.random() < .5 ? 0 : 1); } } else sneaky(this);
  }
  events(t) {
    const { m } = this; for (const e of m.ev) {
      const g = m.pack(e); if (g) { this.un.push([++this.sn, JSON.parse(JSON.stringify(g))]); this.now = true; }
      if (e.t === 'hit') { const me = e.side === 0 && !m.hand; this.hold = e.smash ? (e.perfect ? .15 : .12) : e.ult ? .1 : me ? (e.perfect ? .075 : .045) : .025; this.slow = e.smash ? .28 : 0; if (m.p[1 - e.side].remote) m.waitFor(this.hold, e.smash || e.ult ? this.hold : .025); if (m.p[e.side].remote && m.off) this.jump.push(Math.hypot(m.off.x, m.off.y, m.off.z)); }
      if (e.t === 'point') { const w = m.score; this.log.push([m.n, e.side ^ m.flip, e.why, ...w.pts, ...w.games, w.server, w.lv].join()); if (!e.far) this.S.pt = (this.S.pt || 0) + 1; }
      if (this.S[e.t === 'gotcha' ? 'got' : e.t] && e.team !== undefined) this.S[e.t === 'gotcha' ? 'got' : e.t][e.team ^ m.flip]++;
    } m.ev.length = 0;
  }
  frame(t) {
    this.play(); if (this.hold > 0) { this.hold -= DT; return; } if (this.slow > 0) { this.slow -= DT; if (this.half ^= 1) return; }
    this.m.step(DT); if (this.m.ev.length) this.events(t);
  }
}
// 模擬網路:每 50 毫秒把沒被確認的事件和最新位置送給每個人,事件一發生也馬上送
function run(seats, o, S) {
  const sids = [...new Set(seats.map(q => q.who).filter(Boolean))], P = sids.map(k => new Seat(k, { seats, ...o }, S.lv)), wire = [], lag = {}; let t = 0; for (const a of P) for (const b of P) if (a !== b) { const k = [a.sid, b.sid].sort().join(''); lag[k] = lag[k] || S.L * (.6 + .8 * Math.random()); a.rtt[b.sid] = (2 * lag[k] + S.J) / 1000; a.rx[b.sid] = 0; a.seen[b.sid] = 0; a.acks[b.sid] = 0; }
  const post = a => { const c = ++a.cn, p = a.m.pose(); a.un = a.un.filter(x => P.some(b => b !== a && a.acks[b.sid] < x[0])); for (const b of P) if (b !== a && Math.random() >= S.LOSS) wire.push({ at: t + (lag[[a.sid, b.sid].sort().join('')] + Math.random() * S.J) / 1000, a, b, c, p, e: a.un.filter(x => x[0] > a.acks[b.sid]), k: a.rx[b.sid] }); };
  while (P.some(p => p.m.state !== 'over') && t < 700) {
    t += DT; for (let i = 0; i < wire.length; i++) if (wire[i].at <= t) { const { a, b, c, p, e, k } = wire.splice(i--, 1)[0]; b.acks[a.sid] = Math.max(b.acks[a.sid], k); for (const [n, g] of e) if (n === b.rx[a.sid] + 1) { b.rx[a.sid] = n; b.m.recv(g); if (b.m.ev.length && b.m.state === 'over') b.events(t); } if (c > b.seen[a.sid]) { b.seen[a.sid] = c; b.m.see(p); } }
    for (const p of P) { if (p.m.state !== 'over') p.frame(t); if (p.now || t >= p.at) { p.now = false; p.at = t + .05; post(p); } for (const v of [p.m.ball.x, p.m.ball.z, ...p.m.p.map(q => q.x), ...p.m.s.map(q => q.z)]) if (!Number.isFinite(v)) throw Error('NaN ' + p.sid); }
  }
  return { P, t };
}
module.exports = { run, Seat, sneaky };
if (RUN) for (const W of WHO === 'all' ? ALL : WHO.split(',')) {
  const R = { n: 0, stuck: 0, diff: 0, sec: 0, w: [0, 0], pts: 0, jump: [], trick: [0, 0], got: [0, 0], boot: [0, 0] };
  for (let i = 0; i < +N; i++) {
    const n = i >> 1, L0 = [0, 2, 4, 7].map((q, j) => ids[(n * (j + 1) + q + (n / 9 | 0)) % 9]), L4 = i & 1 ? [L0[2], L0[3], L0[0], L0[1]] : L0, seats = [...W].map((c, j) => ({ who: c === '.' ? '' : c, id: L4[j] })), { P, t } = run(seats, { ai: +AI, first: n & 1, mid: i + 1 }, { L: +L, J: +J, LOSS: +LOSS, lv: '普通' });
    R.n++; R.sec += t; if (t >= 700) { R.stuck++; console.log('卡住', W, i, P.map(p => `${p.sid} ${p.m.state} n${p.m.n} r${p.m.rally} last${p.m.ball.last ^ p.m.flip} 裁判${p.m.judge} 留著${p.m.late.length} 沒送到${p.un.length}`).join(' | ')); continue; }
    const base = P[0].log.join('|'); if (P.some(p => p.log.join('|') !== base)) { R.diff++; if (R.diff < 3) for (const p of P) console.log(p.sid, p.log.slice(0, 12).join(' ; ')); }
    const w = P[0].m.winner ^ P[0].m.flip; R.w[w]++; R.pts += P[0].log.length; for (const p of P) R.jump.push(...p.jump); for (const k of ['trick', 'got', 'boot']) for (const j of [0, 1]) R[k][j] += P[0].S[k][j];
  }
  const q = (a, p) => { a.sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, a.length * p | 0)].toFixed(2) : '-'; };
  const two = a => a.map(x => (x / R.n).toFixed(1)).join('/');
  console.log(`${W} ${R.n} 場:卡住 ${R.stuck},比分不一致 ${R.diff}|0 隊勝 ${R.w[0]}、1 隊勝 ${R.w[1]}|${(R.sec / R.n).toFixed(0)} 秒/場,${(R.pts / R.n).toFixed(1)} 分/場|每場(0 隊/1 隊)出招 ${two(R.trick)} 得逞 ${two(R.got)} 被打飛 ${two(R.boot)}|球位置接合 中位 ${q(R.jump, .5)}m 九成內 ${q(R.jump, .9)}m`);
}
