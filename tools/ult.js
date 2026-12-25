// 大招強度檢查:每一分開始時放招方能量就是滿的,看「放過大招的那一分」放招方贏多少。
// node tools/ult.js [角色 id,多個用逗號分開,或 all] [場數] [程度 新手|普通|高手] [電腦強度 0~1]
// 太強或太弱時改 engine.js 最上面的 OIL、AIR、SAVES,或 curse()。2026-12-25 跟朋友打(普通):多數 50~60%,炸雞 64%,小雞 74%
const { Match, CHARS } = require('../engine.js'), { Phone, LV } = require('./net.js'), ids = Object.keys(CHARS), DT = 1 / 120;
const [, , WHO = 'all', N = '30', LEVEL = '普通', AI = '.6'] = process.argv, H = LV[LEVEL], pc = r => `${(r[1] / r[0] * 100).toFixed(0)}%(${r[0]} 分)`;

// 記錄 side 這一邊放過大招的分數:r = [幾分, 贏幾分]
function watch(m, side, r) {
  const emit = m.emit.bind(m); let on = false;
  m.emit = (t, d) => { if (t === 'hit' && d.ult && d.side === side) on = true; if (t === 'point') { if (on) { r[0]++; r[1] += d.side === side; } on = false; } emit(t, d); };
}
// 兩支手機連線;A 每分都有大招,B 不放
function friend(id, op, first, r) {
  const net = [], A = new Phone({ ids: [id, op], first }, H), B = new Phone({ ids: [op, id], first: 1 - first }, H); A.net = B.net = net; A.peer = B; B.peer = A; A.net4 = B.net4 = false; watch(A.m, 0, r);
  for (let t = 0; (A.m.state !== 'over' || B.m.state !== 'over') && t < 900; t += DT) {
    if (A.m.state === 'serve') A.m.p[0].meter = 100; B.m.p[0].meter = Math.min(B.m.p[0].meter, 60);
    for (let j = 0; j < net.length; j++) if (net[j].at <= t) { const k = net.splice(j--, 1)[0]; k.to.got(k, t); }
    A.frame(t); B.frame(t);
  }
}
// 跟電腦打;side 0 = 我放招,1 = 電腦放招
function solo(id, op, first, side, r) {
  const P = new Phone({ ids: [id, op] }, H), m = P.m = new Match({ ids: side ? [op, id] : [id, op], ai: [null, +AI], stick: true, first }); P.net4 = false; watch(m, side, r);
  for (let t = 0; m.state !== 'over' && t < 900; t += DT) {
    if (m.state === 'serve') m.p[side].meter = 100; m.p[1 - side].meter = 0;
    if (side && m.state === 'rally' && Math.random() < .01) m.useUlt(1);
    P.human(); m.step(DT); m.ev.length = 0;
  }
}
for (const id of WHO === 'all' ? ids : WHO.split(',')) {
  const R = [[0, 0], [0, 0], [0, 0]], foes = ids.filter(x => x !== id);
  for (let i = 0; i < +N; i++) { friend(id, foes[i % 8], i & 1, R[0]); solo(id, foes[i % 8], i & 1, 0, R[1]); solo(id, foes[i % 8], i & 1, 1, R[2]); }
  console.log(`${CHARS[id].name}(${LEVEL}):跟朋友打 ${pc(R[0])}|我對電腦放 ${pc(R[1])}|電腦對我放 ${pc(R[2])}`);
}
