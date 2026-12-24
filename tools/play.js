// 難度檢查:用模擬的真人(反應慢、按鍵有誤差、搖桿操作)打電腦。
// node tools/play.js [程度 新手|普通|高手] [電腦強度 0~1] [場數] [engine.js 路徑] [我方角色 id 或 -] [打法 後場|網前|小球|混合]
// 後場:守在底線對抽;網前:打完就衝上去截擊;小球:衝上去放小球;混合:機會球就殺,自己在前場而且對手站得遠才放小球,其他打深球
const path = require('path');
const [, , WHO = '普通', AI = '.5', N = '90', ENG = path.join(__dirname, '../engine.js'), ME0, STYLE = '後場'] = process.argv, ME = ME0 && ME0 !== '-' ? ME0 : '', NETTER = STYLE !== '後場';
const { Match, CHARS } = require(path.resolve(ENG)), ids = Object.keys(CHARS), ai = +AI;
// react 反應秒數、err 按鍵誤差秒數、pos 站位誤差公尺、blank 發呆沒按的機率
const H = { 新手: { react: .42, err: .30, pos: .9, blank: .10 }, 普通: { react: .32, err: .19, pos: .5, blank: .04 }, 高手: { react: .24, err: .09, pos: .2, blank: 0 } }[WHO];
let D = null; const g2 = () => Math.random() + Math.random() - 1, S = { n: 0, w: 0, sec: 0, pts: 0, ral: 0, hit: 0, perf: 0, whiff: 0, early: 0, ret: 0, chance: 0, lob: 0, smash: 0, kill: 0, stuck: 0, lost: 0, flub: 0, dive: 0, fake: 0, drop: 0, dropWin: 0, front: 0 };
for (let i = 0; i < +N; i++) {
  const m = new Match({ ids: ME ? [ME, ids[i % 9]] : [ids[i % 9], ids[(i * 4 + 1 + (i / 9 | 0)) % 9]], ai: [null, ai], stick: true }), p = m.p[0]; let flub = '', f = 0, key = -1, go = 0, plan = 0, off = 0, blank = false, pressed = false, sv = 1;
  while (m.state !== 'over' && f++ < 60 * 900) {
    if (m.state === 'serve') { key = -1; if (m.server === 0 && m.st > sv) { p.mx = g2(); m.press(0); sv = .8 + Math.random(); } }
    if (p.meter >= 100 && m.state === 'rally') m.useUlt(0);
    if (p.stun > 0 && f % 9 === 0) m.tap(0);
    if (m.state === 'rally' && m.ball.last === 1 && m.pred) {
      if (key !== m.rally) { key = m.rally; go = m.now + H.react * (.7 + .6 * Math.random()); plan = g2() * H.err; off = g2() * H.pos; blank = Math.random() < H.blank; pressed = false; }
      if (m.now > go) {
        // 高吊球就往落點前面站,其他球站在預測點後面一點
        const lob = m.ball.kind === 'lob', tz = lob ? Math.max(m.pred.lz + 1.5, -12.6) : NETTER ? -4 : Math.max(m.pred.z - .4, -13), tx = (p.meet ? p.meet.x : m.pred.x) - .25 + off, dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz), v = Math.min(1, l * 2);
        p.mx = l < .2 ? 0 : dx / l * v; p.mz = l < .2 ? 0 : dz / l * v;
        if (!blank && !pressed && p.meet && p.meet.t - m.now <= plan + 1 / 60) { pressed = true; p.drag = Math.random() < .6 ? -Math.sign(m.p[1].x || 1) * .7 : g2(); m.press(0, STYLE === '小球' || (STYLE === '混合' && !m.ball.chance && p.z > -7 && Math.abs(m.p[1].z) > 9.5)); }
      }
    } else { p.drag = null; const hz = NETTER ? -4 : -11.5, l = Math.hypot(p.x, p.z - hz); p.mx = l > .4 ? -p.x / l * .8 : 0; p.mz = l > .4 ? (hz - p.z) / l * (NETTER ? 1 : .8) : 0; }
    m.step(1 / 60);
    for (const e of m.ev) {
      if (e.t === 'point') { S.pts++; S.ral += m.rally; if (e.smash && e.side === 0) S.kill++; if (e.side === 0 && e.why === 'winner' && m.ball.kind === 'drop') S.dropWin++; if (e.side === 0 && e.why === 'winner') { S.lost++; S.flub += !!flub; S.dive += flub === 'dive'; } flub = ''; }
      if (process.env.LOG && e.side === 0 && e.kind === 'drop') D = [p.z, m.p[1].z, e.q, m.p[1].wary]; if (D && ((e.t === 'hit' && e.side === 1) || e.t === 'point')) { console.log('D', D.map(v => v.toFixed(1)).join(' '), e.t === 'point' ? (e.side === 0 ? 'win' : 'lose') : m.ball.chance ? 'chance' : 'normal'); D = null; }
      if (e.t === 'whiff' && e.side === 1) flub = e.how; if (e.t === 'hit') { if (e.side === 1 && flub) S.fake++; flub = ''; }
      if (e.t === 'hit' && e.side === 0) { S.hit++; S.perf += e.perfect; S.smash += !!e.smash; S.drop += e.kind === 'drop'; S.front += p.z > -7; }
      if (e.t === 'hit' && e.side === 1 && !e.serve) { S.ret++; S.chance += m.ball.chance === true; S.lob += e.kind === 'lob'; }
      if (e.side === 0 && (e.t === 'whiff' || e.t === 'early')) S[e.t]++;
    }
    m.ev.length = 0;
    if (![m.ball.x, m.ball.y, m.ball.z, p.x, p.z].every(Number.isFinite)) throw Error('NaN ' + m.p.map(q => q.id));
  }
  if (m.state !== 'over') { S.stuck++; continue; }
  S.n++; S.w += m.winner === 0; S.sec += f / 60;
}
const pc = (a, b) => (b ? a / b * 100 : 0).toFixed(0) + '%';
console.log(`${ME ? CHARS[ME].name + ' ' : ''}${WHO}(${STYLE})對電腦 ${ai}:勝率 ${pc(S.w, S.n)}|${(S.sec / S.n).toFixed(0)} 秒/場|來回 ${(S.ral / S.pts).toFixed(1)} 拍|完美 ${pc(S.perf, S.hit)}|揮空 ${(S.whiff / S.n).toFixed(1)}/場|機會球 ${pc(S.chance, S.ret)}(高吊 ${pc(S.lob, S.ret)})|殺球 ${(S.smash / S.n).toFixed(1)}/場,直接得分 ${pc(S.kill, S.smash)}|前場擊球 ${pc(S.front, S.hit)}|小球 ${(S.drop / S.n).toFixed(1)}/場,直接得分 ${pc(S.dropWin, S.drop)}|對手失分有揮空 ${pc(S.flub, S.lost)}(飛撲 ${pc(S.dive, S.lost)}),揮空後又打到 ${S.fake}|卡住 ${S.stuck}`);
