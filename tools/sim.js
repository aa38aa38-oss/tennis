// 平衡檢查:電腦互打。node tools/sim.js [每組場數] [技術 0~1]
const { Match, CHARS } = require('../engine.js');
const N = +process.argv[2] || 12, SK = +process.argv[3] || .6, ids = Object.keys(CHARS);
const win = {}, play = {}; let dur = 0, rally = 0, pts = 0, n = 0, stuck = 0, ults = 0; const why = {};
for (const a of ids) for (const b of ids) if (a !== b) for (let i = 0; i < N; i++) {
  const m = new Match({ ids: [a, b], ai: [SK, SK] }); let g = 0;
  while (m.state !== 'over' && g++ < 60 * 900) {
    m.step(1 / 60);
    for (const e of m.ev) { if (e.t === 'point') { pts++; rally += m.rally; why[e.why] = (why[e.why] || 0) + 1; } if (e.t === 'ult') ults++; }
    m.ev.length = 0;
    if (![m.ball.x, m.ball.y, m.ball.z].every(Number.isFinite)) throw Error('NaN ' + a + ' ' + b);
  }
  if (m.state !== 'over') { stuck++; continue; }
  n++; dur += g / 60; play[a] = (play[a] || 0) + 1; play[b] = (play[b] || 0) + 1; const w = [a, b][m.winner]; win[w] = (win[w] || 0) + 1;
}
console.log(`場數 ${n} 卡住 ${stuck} 平均 ${(dur / n).toFixed(0)} 秒/場 來回 ${(rally / pts).toFixed(1)} 拍 大絕 ${(ults / n).toFixed(1)} 次/場`, why);
for (const i of ids) console.log(CHARS[i].name.padEnd(5, ' '), ((win[i] || 0) / play[i] * 100).toFixed(0) + '%');
// 難度檢查:高低技術對打
for (const [x, y] of [[.3, .6], [.6, .9]]) { let w = 0; for (let i = 0; i < 100; i++) { const m = new Match({ ids: ['rooster', 'rooster'], ai: [x, y] }); let g = 0; while (m.state !== 'over' && g++ < 54000) { m.step(1 / 60); m.ev.length = 0; } if (m.winner === 1) w++; } console.log(`技術 ${y} 對 ${x} 勝率 ${w}%`); }
