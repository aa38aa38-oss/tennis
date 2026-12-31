// 團隊模式 18 招的強度檢查:只准一隊用某一招,看那隊得分的比例比 50% 高多少。越接近越公平。
// node tools/team.js [角色 id,多個用逗號分開,或 all] [每招場數] [電腦強度 0~1] [ai|human]
// node tools/team.js play [hit|sab] [場數] [電腦強度] [新手|普通]:照遊戲裡的設定打整場,看玩家的勝率(hit 自己打球、sab 自己搗蛋)
// 試別的數值不用改檔案:SET="pit.t=1.1 fart.cd=8" node tools/team.js chick,fat ai;ONLY=0 只測陷阱、1 只測暗招、2 只測兩招都用
// ai:兩邊都是電腦(自己當搗蛋雞時就是這種);human:中招的是模擬真人(自己打球時,對面的搗蛋雞對你使壞);mate:出招的是模擬真人的隊友(自己打球時,叫隊友使壞)
const { TeamMatch, TRICKS } = require('../team.js'), { CHARS } = require('../engine.js'), { Phone, LV } = require('./net.js'), ids = Object.keys(CHARS);
for (const x of (process.env.SET || '').split(' ').filter(Boolean)) { const [k, v] = x.split('='), [n, f] = k.split('.'), T = Object.values(TRICKS).flat().find(t => t.k === n); if (!T) throw Error('沒有這招:' + n); T[f] = +v; }
const WHICH = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : [0, 1, 2];
const RUN = require.main === module, [WHO = 'all', N = '144', SK = '.5', MODE = 'ai', LEVEL = '新手'] = RUN ? process.argv.slice(2) : [], sk = +SK, DT = 1 / 60;

// 一場:side 1 的打球雞會中招;use = 准用的招(0 陷阱、1 暗招、2 都用、-1 都不用)
function play(a, b, id, use, S) {
  const human = MODE === 'human', man = human || MODE === 'mate', m = new TeamMatch({ ids: human ? [b, a] : [a, b], ai: man ? [null, sk] : [sk, sk], stick: man, first: S.n & 1, sab: human ? [ids[S.n % 9], id] : [id, ids[S.n % 9]], sai: [.7, .7], auto: human ? [false, use >= 0] : [use >= 0, false] });
  const T = human ? 1 : 0, s = m.s[T]; let P = null; if (man) { P = new Phone({ ids: human ? [b, a] : [a, b] }, LV[LEVEL]); P.m = m; P.net4 = false; bot(P); }
  let cur = false; // 真人剛中招,看那顆球打不打得回去
  for (let i = 0; m.state !== 'over' && i < 54000; i++) {
    if (use === 0) s.cd[1] = 9; if (use === 1) s.cd[0] = 9; if (use < 0) s.cd = [9, 9];
    if (P) { if (i & 1) P.human(); m.step(DT / 2); m.step(DT / 2); } else m.step(DT);
    for (const e of m.ev) { if (e.t === 'point') { S.p++; S.w += e.side === T; if (S.on) { S.up++; S.uw += e.side === T; } S.on = false; } if (e.t === 'trick') S.try++; if (e.t === 'gotcha') { S.hit++; S.on = cur = true; } if (human && cur && e.t === 'hit' && e.side === 0) { cur = false; S.fine += e.q >= .6 && !['weak', 'lob'].includes(m.ball.kind); } if (e.t === 'point') cur = false; if (e.t === 'dodge') S.see++; if (e.t === 'boot') S.boot++; }
    m.ev.length = 0; if (![m.ball.x, m.p[0].x, m.p[1].z, m.s[0].x, m.s[1].z].every(Number.isFinite)) throw Error('NaN ' + [a, b, id, use]);
  }
  if (m.state !== 'over') S.stuck++; S.n++;
}
// 模擬真人對陰招的反應:看到陷阱會繞、左右顛倒一下子才會反過來推、狂點掙脫、甩搖桿
function bot(P) {
  const old = P.human.bind(P), H = P.H, sees = new Map(); let flipAt = 0, backAt = 0, wag = 0, wipeAt = 0, blind = false, hands = false;
  P.human = () => {
    const q0 = P.m.p[0]; if (q0.egg > 0) { if (!wipeAt) { wipeAt = P.m.now + 1.2 + Math.random() * .9; } if (P.m.now > wipeAt) q0.egg = 0; hands = P.m.now > wipeAt - .8; if (!blind) { blind = true; P.H = { react: H.react + .12, err: H.err * 2, pos: H.pos * 1.8, blank: H.blank + .1 }; } } else if (blind) { blind = false; wipeAt = 0; hands = false; P.H = H; } // 蛋黃擋住視線:一秒半左右擦掉,這段時間打得比較亂
    old(); const { m } = P, p = m.p[0]; if (hands) p.mx = p.mz = 0; if (p.stun > 0 && Math.random() < .12) m.tap(0); // hands:擦蛋黃的時候,手離開搖桿
    if (p.flip > 0) { if (!flipAt && m.ball.last === 1 && Math.abs(p.mx) > .3) flipAt = m.now + H.react * 1.6; if (flipAt && m.now > flipAt) { p.mx = -p.mx; backAt = m.now + H.react; } } else { flipAt = 0; if (m.now < backAt) p.mx = -p.mx; } // 跑錯邊了才會發現顛倒;結束後手還會多反推一下子
    if (p.cling > 0 && ++wag % 6 < 4) p.mx = (wag / 6 & 1) ? 1 : -1; // 一秒甩五下
    for (const t of m.traps) {
      if (t.team === 0 || t.fly > 0) continue; if (!sees.has(t.uid)) sees.set(t.uid, Math.random() < .65 - H.err); if (!sees.get(t.uid)) continue;
      const dx = t.x - p.x, dz = t.z - p.z, l = Math.hypot(dx, dz), R = Math.min(t.T.r, 2) + .5; if (l > R + 1.2 || dx * p.mx + dz * p.mz <= 0) continue;
      const s = Math.sign(dx * p.mz - dz * p.mx) || 1, k = 1.1 * (1 - Math.max(0, l - R) / 1.2); p.mx += dz / l * -s * -k; p.mz += dx / l * s * -k; const q = Math.hypot(p.mx, p.mz) || 1; if (q > 1) { p.mx /= q; p.mz /= q; }
    }
  };
}
const fresh = () => ({ n: 0, p: 0, w: 0, up: 0, uw: 0, try: 0, hit: 0, see: 0, boot: 0, fine: 0, stuck: 0, on: false }), pc = (a, b) => (b ? a / b * 100 : 0);
module.exports = { bot };
// 照遊戲的設定打整場,雙方都使壞
if (RUN && WHO === 'play') {
  const [, , , role = 'hit', n = 60, ai = .5, lv = '新手'] = process.argv, k = +ai, sab = role === 'sab', R = { n: 0, w: 0, sec: 0, pts: 0, my: 0, stuck: 0, use: [0, 0], got: [0, 0], boot: [0, 0], see: 0, ult: [0, 0], smash: 0 };
  for (let i = 0; i < +n; i++) {
    const L = [0, 2, 4, 7].map((q, j) => ids[(i * (j + 1) + q + (i / 9 | 0)) % 9]); if (L[1] === L[0]) L[1] = ids[(ids.indexOf(L[0]) + 1) % 9]; if (L[3] === L[2]) L[3] = ids[(ids.indexOf(L[2]) + 1) % 9];
    const [hit, mate, oh, os] = L, two = (a, b) => sab ? [b, a] : [a, b], my = sab ? 1 : 0, m = new TeamMatch({ ids: two(hit, oh), ai: sab ? [k, .28 + .6 * k] : [null, k], stick: !sab, first: i & 1, sab: two(mate, os), sai: two(.8, .3 + .6 * k), auto: two(sab, true), my }); let P = null, at = 0;
    if (!sab) { P = new Phone({ ids: [hit, oh] }, LV[lv]); P.m = m; P.net4 = false; bot(P); }
    let t = 0; for (; m.state !== 'over' && t < 900; t += DT) {
      if (P) { if ((t / DT | 0) & 1) P.human(); if (m.now > at && m.state === 'rally' && m.ball.last === 0) { at = m.now + .6; const j = Math.random() < .5 ? 0 : 1; if (Math.random() < .5) m.use(0, j); } } // 玩家想到才按,不會每次都剛好
      m.step(DT / 2); m.step(DT / 2);
      for (const e of m.ev) { const q = e.team === my ? 0 : 1; if (e.t === 'point') { R.pts++; R.my += e.side === my; } if (e.t === 'trick') R.use[q]++; if (e.t === 'gotcha') R.got[q]++; if (e.t === 'boot') R.boot[q]++; if (e.t === 'dodge') R.see++; if (e.t === 'ult') R.ult[e.side === my ? 0 : 1]++; if (e.t === 'hit' && e.smash) R.smash++; } m.ev.length = 0;
    }
    if (m.state !== 'over') R.stuck++; R.n++; R.w += m.winner === my; R.sec += t;
  }
  const f = a => a.map(x => (x / R.n).toFixed(1)).join('/'); console.log(`${sab ? '自己搗蛋' : '自己打球(' + lv + ')'} 電腦 ${k}:勝率 ${(R.w / R.n * 100).toFixed(0)}% 得分率 ${(R.my / R.pts * 100).toFixed(0)}%|${(R.sec / R.n).toFixed(0)} 秒/場,一分 ${(R.sec / R.pts).toFixed(1)} 秒|每場(我/敵)出招 ${f(R.use)} 得逞 ${f(R.got)} 被打飛 ${f(R.boot)} 大招 ${f(R.ult)} 殺球 ${(R.smash / R.n).toFixed(1)}|卡住 ${R.stuck}`); process.exit();
}
if (RUN) {
  const pairs = ids.flatMap(a => ids.filter(b => b !== a).map(b => [a, b])), run = (id, use) => { const S = fresh(); for (let i = 0; i < +N; i++) { const [a, b] = pairs[(i * 7) % 72]; play(a, b, id, use, S); } return S; };
  if (WHO === 'base' || WHO === 'all') { const S = run('hen', -1); console.log(`不使壞:${pc(S.w, S.p).toFixed(1)}%(${S.p} 分)`); }
  if (WHO !== 'base') for (const id of WHO === 'all' ? ids : WHO.split(',')) console.log(CHARS[id].name.padEnd(4, ' ') + WHICH.map(j => { const S = run(id, j), T = TRICKS[id][j]; return `${j < 2 ? T.name : '兩招都用'} ${pc(S.w, S.p).toFixed(1)}%${j < 2 ? `(每分中 ${(S.hit / S.p).toFixed(2)} 次,中的那分贏 ${pc(S.uw, S.up).toFixed(0)}%${MODE === 'human' ? `,中招後照常打回去 ${pc(S.fine, S.hit).toFixed(0)}%` : ''})` : ''}${S.stuck ? ' 卡住 ' + S.stuck : ''}`; }).join('|'));
}
