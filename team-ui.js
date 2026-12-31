// 團隊模式的畫面、按鈕、音效和選單;規則在 team.js。game.js 把共用的工具(G)交過來。
window.TeamUI = function (G) {
  'use strict';
  const { $, view, CHARS, btn, img, screen, say, SFX, tone, hiss, buzz, save, store } = G, { TRICKS } = Team, { SIZE, INK } = Draw, ART = window.TEAM_ART || {}, TAU = Math.PI * 2, IM = {};
  const RED = '#ff4a3d', BLUE = '#4d8df0', clamp = (v, a, b) => v < a ? a : v > b ? b : v, PR = ART.props, ids = Object.keys(CHARS);
  // 用到才載入
  function load(k) { const M = ART[k]; if (!M || IM[k]) return; const i = IM[k] = new Image(); i.src = M.src; if (i.decode) i.decode().catch(() => { }); }
  const ok = i => i && i.complete && i.naturalWidth;

  /* ---------- 畫 ---------- */
  const shade = (c, q, h) => { c.fillStyle = 'rgba(20,8,4,.38)'; c.beginPath(); c.ellipse(q.x, q.y, h * .26, h * .095, 0, 0, TAU); c.fill(); };
  // 道具:w 是最長那一邊的公尺數,底部中間對準 (x,y,z);mid 改成對準正中央(飛在空中時);up 再往上移,跟雞的身高同一個比例
  function prop(v, c, k, x, y, z, w, o = {}) {
    const f = PR && PR.f[k], i = IM.props, q = v.pj(x, y, z); if (!f || !ok(i)) { c.fillStyle = '#ffc531'; c.beginPath(); c.arc(q.x, q.y - q.s * w * .3, q.s * w * .3, 0, TAU); c.fill(); return q; }
    const C = PR.c, s = w * q.s / Math.max(f[2], f[3]); c.save(); c.translate(q.x, q.y - q.s * (o.up || 0)); if (o.rot) c.rotate(o.rot); c.scale((o.flip ? -1 : 1) * (o.sx || 1), o.sy || 1); if (o.a !== undefined) c.globalAlpha = o.a;
    c.drawImage(i, f[0] * C + (C - f[2]) / 2, (f[1] + 1) * C - 4 - f[3], f[2], f[3], -f[2] * s / 2, o.mid ? -f[3] * s / 2 : -f[3] * s, f[2] * s, f[3] * s); c.restore(); return q;
  }
  const ring = (v, c, x, z, r, col, w, a) => { const q = v.pj(x, 0, z); c.globalAlpha = a; c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.ellipse(q.x, q.y, q.s * r, q.s * r * .52, 0, 0, TAU); c.stroke(); c.globalAlpha = 1; return q; };
  const flying = t => { const u = 1 - clamp(t.fly / Math.max(.15, t.full || .35), 0, 1); return { x: t.sx + (t.x - t.sx) * u, z: t.sz + (t.z - t.sz) * u, y: 1.2 * (1 - u) + Math.sin(Math.PI * u) * 2.2, u }; };
  const WIDE = { alarm: 1.7, yarn: 1.1, board: 2.9, pit: 3, cage: 2, coal: 2, band: 2, bento: 1.7, fake: .66 }, PIC = { cage: 'snare' };
  const walk = [{ d: 0 }, { d: 0 }]; let goo = null, wipes = 0;
  // 會動、會淡出的道具圖:倒下的立牌、屁雲、幽靈……。o:w 大小、vy 上升、grow 長大、spin 旋轉、lean 倒下、life 秒數
  const puffs = [], pop = (k, x, y, z, o) => puffs.push(Object.assign({ k, x, y, z, w: 1.5, t: 0, life: .7, grow: 0, vy: 0, spin: 0, lean: 0, mid: 1 }, o));

  // 踩在地上的:隊伍顏色圈、洞、毛線、彈力帶、範圍圈
  function under(v, c, m) {
    for (const p of m.p) ring(v, c, p.x, p.z, .95, p.side === m.my ? RED : BLUE, 3, .75);
    for (const p of m.p) if (p.guard > 0 && p.guard < Team.REST) { c.setLineDash([7, 7]); c.lineDashOffset = -v.t * 40; ring(v, c, p.x, p.z, 1.3, '#d9f2ff', 3, Math.min(.8, p.guard)); c.setLineDash([]); } // 剛中過招,這段時間不會再中
    for (const s of m.s) if (s.out <= 0) ring(v, c, s.x, s.z, .8, s.team === m.my ? RED : BLUE, 3, .75);
    for (const t of m.traps) {
      if (t.fly > 0) continue; const T = t.T, g = clamp(t.age / t.arm, 0, 1);
      if (t.k === 'pit') prop(v, c, 'pit', t.x, 0, t.z - .55, WIDE.pit * (.35 + .65 * g));
      if (t.k === 'band') prop(v, c, 'band', t.x, 0, t.z - .4, WIDE.band);
      if (t.k === 'alarm') { const k = t.age / T.fuse, q = ring(v, c, t.x, t.z, T.r, '#ff4a3d', 3, .9); c.globalAlpha = .1 + .22 * k; c.fillStyle = '#ff4a3d'; c.beginPath(); c.ellipse(q.x, q.y, q.s * T.r * k, q.s * T.r * .52 * k, 0, 0, TAU); c.fill(); c.globalAlpha = 1; }
      if (t.k === 'bento') { const q = ring(v, c, t.x, t.z, T.r, '#ffb347', 2, .5); c.globalAlpha = .1; c.fillStyle = '#ffb347'; c.fill(); c.globalAlpha = 1; void q; }
      if (t.k === 'yarn') { const a = v.pj(t.x - t.dx, .12, t.z - t.dz), b = v.pj(t.x + t.dx, .12, t.z + t.dz); c.lineCap = 'round'; for (const [w, col] of [[7, INK], [3.5, '#ff7fb4']]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo((a.x + b.x) / 2 + 7, (a.y + b.y) / 2 + 5, b.x, b.y); c.stroke(); } for (const q of [a, b]) { c.lineWidth = 7; c.strokeStyle = INK; c.beginPath(); c.moveTo(q.x, q.y + 3); c.lineTo(q.x, q.y - q.s * .5); c.stroke(); c.lineWidth = 3.5; c.strokeStyle = '#c08a4e'; c.stroke(); } }
    }
    for (const p of m.p) if (p.band) { const a = v.pj(p.band.x, .1, p.band.z), b = v.pj(p.x, .35, p.z), k = clamp(Math.hypot(p.x - p.band.x, p.z - p.band.z) / 2.3, 0, 1); c.lineCap = 'round'; for (const [w, col] of [[10 - 4 * k, INK], [5.5 - 3 * k, `hsl(${200 - 200 * k},90%,55%)`]]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); } }
    for (const q of m.shots) if (q.k === 'slipper') { const k = q.t / q.T, a = .55 + .45 * Math.sin(v.t * 30); ring(v, c, q.x, q.z, .95, '#ff2d20', 5, a); ring(v, c, q.x, q.z, .95 * (1 - k) + .15, '#ff2d20', 4, 1); }
  }

  // 站著的東西,依遠近排序
  function list(v, c, m, dt) {
    const L = [];
    for (const t of m.traps) {
      const pic = PIC[t.k] || t.k, w = WIDE[t.k];
      if (t.fly > 0) { const f = flying(t); if (t.k !== 'fake' && t.k !== 'pit') L.push({ z: f.z, f: () => prop(v, c, pic, f.x, f.y, f.z, w * .8, { mid: 1, rot: f.u * 6 }) }); continue; }
      if (t.k === 'pit') { L.push({ z: t.z + .2, f: () => sign(v, c, t.x + (t.x > 0 ? -1.55 : 1.55), t.z + .2) }); if (t.age < t.arm && Math.random() < .5) v.add({ k: 'd', x: t.x + (Math.random() - .5) * 1.6, z: t.z, vx: 0, r: 1.3, col: '#8a4f24', life: .3 }); }
      else if (t.k === 'fake') for (const e of t.eggs) L.push({ z: e.z, f: () => prop(v, c, 'fake', e.x, e.y + .3, e.z, w, { mid: 1, rot: v.t * 5 + e.vx }) });
      else if (t.k === 'yarn') L.push({ z: t.z - t.dz - .1, f: () => prop(v, c, 'yarn', t.x - t.dx, 0, t.z - t.dz - .1, w) });
      else if (t.k !== 'band') L.push({ z: t.z, f: () => {
        const left = t.T.fuse - t.age, rush = t.k === 'alarm' && left < 1.1, q = prop(v, c, pic, t.x, rush ? Math.abs(Math.sin(v.t * 30)) * .25 : 0, t.z, w, { rot: rush ? Math.sin(v.t * 60) * .16 : 0, sy: Math.min(1, .3 + t.age * 5) });
        if (t.k === 'alarm') v.label(c, String(Math.max(1, Math.ceil(left))), q.x, q.y - q.s * 1.95, 24 + (rush ? 6 : 0), rush ? '#ff6a5a' : '#fff8e7');
        if (t.k === 'coal' && Math.random() < .3) v.add({ k: 'p', x: t.x + (Math.random() - .5) * 1.4, y: .5, z: t.z, vx: 0, vy: 4, vz: 0, col: '#ff8a1f', life: .45, r: .07 });
        if (t.k === 'bento') { c.strokeStyle = 'rgba(255,236,190,.85)'; c.lineWidth = 3; c.lineCap = 'round'; for (const i of [-1, 0, 1]) { c.beginPath(); for (let j = 0; j <= 6; j++) c.lineTo(q.x + i * q.s * .42 + Math.sin(v.t * 5 + j * 1.1 + i) * 4, q.y - q.s * (1.15 + j * .16)); c.stroke(); } }
      } });
    }
    for (const s of m.s) L.push({ z: s.z, f: () => sneaker(v, c, m, s, dt) });
    for (let i = puffs.length - 1; i >= 0; i--) { const f = puffs[i]; if ((f.t += dt) >= f.life) { puffs.splice(i, 1); continue; } const u = f.t / f.life; L.push({ z: f.z, f: () => prop(v, c, f.k, f.x, f.y + f.vy * f.t, f.z, f.w * (1 + f.grow * u), { mid: f.mid, rot: f.spin * f.t + f.lean * Math.min(1, u * 1.8) ** 2 * 1.5, a: Math.min(1, (1 - u) * 2.5) }) }); }
    for (const q of m.shots) { const u = clamp(q.t / q.T, 0, 1), x = q.x0 + (q.x - q.x0) * u, z = q.z0 + (q.z - q.z0) * u, y = 1.7 + Math.sin(Math.PI * u) * (q.k === 'slipper' ? 2.4 : 1); L.push({ z, f: () => { prop(v, c, q.k, x, y, z, q.k === 'slipper' ? 1.25 : 1, { mid: 1, rot: u * (q.k === 'slipper' ? 11 : 6) }); if (q.k === 'pepper') v.add({ k: 'p', x, y, z, vx: 0, vy: 1, vz: 0, col: '#e8dcc4', life: .3, r: .12 }); } }); }
    return L;
  }
  function sign(v, c, x, z) { const q = prop(v, c, 'sign', x, 0, z, 1.75), n = Math.max(9, q.s * .4); c.font = `900 ${n}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`; c.textAlign = 'center'; c.fillStyle = INK; c.fillText('施工中', q.x, q.y - q.s * 1.06); }

  // 搗蛋雞:墊腳尖走、丟東西、被撞飛
  function sneaker(v, c, m, s, dt) {
    const M = ART[s.id], i = IM[s.id], q = v.pj(s.x, 0, s.z), h = q.s * (s.z > 0 ? 3.15 : 3.3) * (SIZE[s.id] || 1) * .86, w = walk[s.team], fly = s.out > 0, sp = Math.hypot(s.vx, s.vz); let k = 'a', lift = 0, rot = 0, sx = 1, sy = 1;
    if (fly) { const u = clamp((Team.OUT - s.out) / .8, 0, 1); if (s.out < Team.OUT - .8 && s.out > .01 && s.away !== 0) return; k = 'd'; lift = Math.sin(Math.PI * u) * h * 1.3; rot = u * 9 * Math.sign(s.vx || 1); }
    else if (s.act && s.act.k === 'cling' && s.act.done) { k = 'c'; lift = Math.abs(Math.sin(v.t * 18)) * 3; }
    else if (s.act) { k = s.act.go || s.act.done || s.act.k === 'lay' ? 'c' : Math.floor(v.t * 16) & 1 ? 'a' : 'b'; if (s.act.done) sy = 1 + .06 * Math.sin(v.t * 30); }
    else if (sp > .3) { w.d += sp * dt; const n = w.d / .62; k = Math.floor(n) & 1 ? 'b' : 'a'; lift = Math.abs(Math.sin(n * Math.PI)) * h * .045; }
    else { sy = 1 + Math.sin(v.t * 5 + s.team) * .02; sx = 2 - sy; }
    if (!fly || lift < h) shade(c, q, h);
    c.save(); c.translate(q.x, q.y - lift - (fly ? h * .45 : 0)); c.rotate(rot); c.scale((s.face < 0 ? -1 : 1) * sx, sy); if (s.safe > 0 && !s.act && Math.floor(v.t * 14) & 1) c.globalAlpha = .55;
    if (M && ok(i)) { const f = M.f[k], z = h / window.ART[s.id].fi.h / M.k; c.drawImage(i, f[0], f[1], f[2], f[3], -f[4] * z, fly ? -f[3] * z / 2 : -f[5] * z, f[2] * z, f[3] * z); }
    c.restore();
    if (!fly && s.team === m.my) v.label(c, s === m.hand ? '你' : '隊友', q.x, q.y - lift - h * 1.05, 15, '#ffb0a6');
  }

  // 打球的雞中招時的樣子
  function player(v, c, m, p, dt) {
    const q = v.pj(p.x, 0, p.z), h = q.s * (p.side ? 3.15 : 3.3) * (SIZE[p.id] || 1), t = v.t; let k = 0;
    c.save();
    if (p.pit > 0) { k = clamp(p.pit * 6, 0, 1); shadeOff(v, () => { prop(v, c, 'pit', p.x, 0, p.z - .55, WIDE.pit * 1.1); c.beginPath(); c.rect(q.x - h, q.y - h * 2, h * 2, h * 2 + q.s * .1); c.clip(); c.translate(Math.sin(t * 40) * 1.5, h * .6 * k); v.player(c, m, p, dt); }); }
    else if (p.trip > 0) { k = clamp(Math.min(p.trip * 6, (p.fell - p.trip) * 9), 0, 1); shade(c, q, h); shadeOff(v, () => { c.translate(q.x, q.y - h * .1 * k); c.rotate(p.lean * 1.45 * k); c.translate(-q.x, -q.y); v.player(c, m, p, dt); }); }
    else if (p.hop > 0) { shade(c, q, h); shadeOff(v, () => { c.translate(0, -Math.sin(Math.PI * (1 - p.hop / .34)) * h * .4); v.player(c, m, p, dt); }); }
    else { if (p.tickle > 0 || p.limp > 0 || p.scare > 0) c.translate(Math.sin(t * 50) * 2.2, 0); if (p.kick && p.achoo > 0) { c.translate(q.x, q.y); c.rotate((p.side ? 1 : -1) * .16); c.translate(-q.x, -q.y); } v.player(c, m, p, dt); }
    c.restore();
    if (p.cage > 0) prop(v, c, 'cage', p.x + .1 + Math.sin(t * 45) * .06, -.15, p.z - .35, 4.7 * Math.max(.82, SIZE[p.id] || 1), { a: .93, sy: 1 - .5 * clamp((.28 - p.fell + p.cage) * 9, 0, .5) });
    if (p.swap > 0) { const hand = Math.abs(p.vx) > 1 ? Math.sign(p.vx) : (Draw.LEFTY[p.id] ? -1 : 1) * (p.side ? -1 : 1), z = SIZE[p.id] || 1; prop(v, c, 'swap', p.x + hand * 1.05 * z, 0, p.z - .1, 1.75 * z, { mid: 1, flip: hand < 0, up: 2.1 * z + Math.sin(t * 9) * .08 }); }
    if (p.flip > 0) for (let i = 0; i < 2; i++) v.label(c, i ? '⇄' : '?', q.x + Math.cos(t * 6 + i * Math.PI) * h * .3, q.y - h * 1.02 + Math.sin(t * 6 + i * Math.PI) * 6, 20, '#c9a2ff');
    if (p.halt > 0 && !p.pit && p.why === 'whistle') v.label(c, '?', q.x + h * .22, q.y - h * 1.02, 26, '#ffe14a');
    if (p.tickle > 0) v.label(c, '哈', q.x + Math.sin(t * 7) * h * .32, q.y - h * (.95 + .12 * Math.abs(Math.sin(t * 5))), 17, '#ffd6f2');
    if (p.limp > 0) v.label(c, '手軟…', q.x + Math.sin(t * 5) * 3, q.y - h * 1.02, 16, '#ffd6f2');
    if (p.sneeze > 0 && p.achoo <= 0) v.label(c, '哈…', q.x + h * .26, q.y - h * .95, 15, '#e8dcc4');
    // 告訴玩家怎麼脫身
    if (p === m.me) { const s = p.stun > 0 ? '狂點螢幕!' : p.cling > 0 ? '左右甩搖桿!' : p.flip > 0 ? '左右顛倒!' : ''; if (s) v.label(c, s, clamp(q.x, 78, v.W - 78), q.y + h * .3, 23 + Math.sin(t * 16) * 2, '#7dff5a'); }
  }
  const shadeOff = (v, f) => { v.bare = true; f(); v.bare = false; };

  // 蛋黃糊在螢幕上,手指滑過就擦掉
  function over(v, c, m) {
    const p = m.p[0]; if (!goo || !m.me) return; if (p.egg <= 0) { goo = null; return; }
    goo.y += .12; c.globalAlpha = clamp(p.egg * 1.8, 0, 1); c.drawImage(goo.cv, 0, goo.y, v.W, v.H); c.globalAlpha = 1; if (p.egg > .9) v.label(c, '用手指擦掉!', v.W / 2, Math.max(v.H * .2, v.roof() + 22), 24, '#fff8e7');
  }
  function splat() {
    const cv = document.createElement('canvas'), W = view.W, H = view.H, u = Math.min(W, H * .55), f = PR && PR.f.yolk; cv.width = W; cv.height = H; const g = cv.getContext('2d'); wipes = 0; goo = { cv, g, u, y: 0, last: new Map() }; // u:蛋黃跟著球場的大小,手機橫放時才不會整片蓋住
    for (const [x, y, r, a] of [[.24, .24, .44, 3.6], [.78, .22, .4, .7], [.5, .47, .86, 0], [.2, .36, .5, 1.2], [.82, .38, .54, 2.4]]) {
      g.save(); g.translate(W / 2 + u * (x - .5), H * y); g.rotate(a); const s = u * r;
      if (f && ok(IM.props)) { const C = PR.c, k = s / Math.max(f[2], f[3]); g.drawImage(IM.props, f[0] * C + (C - f[2]) / 2, (f[1] + 1) * C - 4 - f[3], f[2], f[3], -f[2] * k / 2, -f[3] * k / 2, f[2] * k, f[3] * k); }
      else { g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(0, 0, s / 2, 0, TAU); g.fill(); g.fillStyle = '#ffb31f'; g.beginPath(); g.arc(0, 0, s / 4, 0, TAU); g.fill(); } g.restore();
    }
  }
  // 手指按在蛋黃上:只擦螢幕,不會發球或揮拍
  function touch(m, id, x, y) { if (!goo || !m.me || m.p[0].egg <= 0 || y >= view.H * .62) return false; goo.last.set(id, [x, y]); wipe(m, id, x, y); return true; }
  function wipe(m, id, x, y) {
    const a = goo && goo.last.get(id); if (!a) return; const g = goo.g; // 只有特地按在蛋黃上的手指才算,推搖桿和打擊的不算
    g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round'; g.lineWidth = 74; g.beginPath(); g.moveTo(a[0], a[1] - goo.y); g.lineTo(x + .01, y - goo.y); g.stroke();
    wipes += Math.hypot(x - a[0], y - a[1]); goo.last.set(id, [x, y]); if (wipes > goo.u * 3) { m.p[0].egg = 0; goo = null; view.text(m.p[0].x, m.p[0].z, '擦乾淨了!', '#7dff5a', 26, m.p[0].id); }
  }

  /* ---------- 音效 ---------- */
  const seq = (n, gap, f) => { for (let i = 0; i < n; i++) f(i, i * gap); };
  const S = {
    toss: () => hiss('bandpass', 500, 1900, .2, .5), land: () => tone(190, 90, .09, 'triangle', .3), boot: () => { tone(420, 1500, .3, 'sine', .3); SFX.thud(); }, dodge: () => tone(620, 930, .12, 'triangle', .2),
    alarm: () => seq(9, .055, (i, a) => tone(i % 2 ? 2093 : 1760, i % 2 ? 2093 : 1760, .05, 'square', .22, a)), whistle: () => { seq(7, .045, (i, a) => tone(i % 2 ? 2500 : 2320, i % 2 ? 2500 : 2320, .05, 'square', .09, a)); hiss('highpass', 3000, 3400, .3, .2); },
    yarn: () => { tone(900, 180, .3, 'sine', .3); SFX.thud(); }, slipper: () => { hiss('bandpass', 2600, 700, .08, 1.2); tone(320, 80, .14, 'triangle', .6); }, fake: () => { tone(280, 1300, .32, 'sine', .28); hiss('lowpass', 900, 200, .12, .5); }, wash: () => { hiss('lowpass', 1100, 180, .2, .9); tone(230, 60, .16, 'sine', .5); },
    board: () => { tone(210, 110, .14, 'triangle', .7); hiss('bandpass', 900, 300, .1, .5); }, tickle: () => seq(6, .07, (i, a) => tone(760 + (i % 3) * 170, 900 + (i % 2) * 220, .06, 'triangle', .22, a)), pit: () => { tone(760, 110, .42, 'sine', .32); hiss('lowpass', 700, 120, .25, .5, .3); }, cling: () => seq(3, .09, (i, a) => tone(1300 + i * 180, 1700, .07, 'sawtooth', .2, a)),
    cage: () => [1190, 1870, 2430, 3120].forEach(f => tone(f, f * .985, .34, 'square', .07)), pepper: () => hiss('highpass', 2600, 5200, .22, .45), achoo: () => { hiss('highpass', 1400, 5200, .13, .9); tone(640, 210, .13, 'sawtooth', .14); }, coal: () => { hiss('highpass', 3000, 6400, .34, .6); tone(520, 1250, .16, 'square', .1); },
    spook: () => { tone(260, 940, .5, 'sine', .3); tone(268, 910, .5, 'sine', .22, .02); }, band: () => tone(80, 210, .34, 'sawtooth', .22), snap: () => { tone(300, 70, .2, 'sawtooth', .3); hiss('bandpass', 1800, 500, .07, .7); }, swap: () => { tone(150, 70, .18, 'triangle', .7); tone(1240, 1180, .16, 'square', .06); }, bento: () => seq(3, .12, (i, a) => hiss('bandpass', 1500, 500, .06, .7, a)),
    fart: () => seq(6, .05, (i, a) => tone(118 - i * 7, 74 - i * 4, .06, 'sawtooth', .34, a)), pop: () => hiss('lowpass', 1200, 200, .1, .6), dig: () => seq(3, .16, (i, a) => hiss('lowpass', 900, 220, .1, .6, a)),
  };

  /* ---------- 事件 ---------- */
  const WORD = { alarm: '鈴鈴鈴!', whistle: '咦?', yarn: '絆倒!', slipper: '啪!', fake: '滑倒!', wash: '蛋洗!', board: '撞到了!', tickle: '好癢!', pit: '掉下去了!', cling: '放開我!', cage: '抓到了!', pepper: '哈…哈…', coal: '燙燙燙!', spook: '嚇!', band: '勾住了!', swap: '我的球拍?', bento: '好香!', fart: '好臭!' };
  // 處理團隊模式才有的事件;回傳 true 表示 game.js 不用再處理
  function event(m, e) {
    const p = e.side !== undefined ? m.p[e.side] : null, mine = e.team === m.my, puff = (x, z, col, n = 10, y = .4) => view.burst(x, y, z, col, n);
    if (e.t === 'trick') { const s = m.s[e.team]; s.away = 1; if (e.k === 'whistle') { S.whistle(); pop('whistle', s.x + s.face * .5, 3.2, s.z - .1, { w: 1.3, life: .6, vy: .8 }); } else if (e.k === 'pit') S.dig(); else S.toss(); if (mine) buzz(10); view.text(s.x, s.z, m.trick(s, e.j).name + '!', mine ? '#ffb0a6' : '#a9c8ff', 21, s.id); return true; }
    if (e.t === 'land') { S.land(); view.add({ k: 'd', x: e.x, z: e.z, vx: 0, r: 2, col: '#f6dcb4', life: .35 }); return true; }
    if (e.t === 'ring') { S.alarm(); pop('alarm', e.x, .8, e.z, { w: WIDE.alarm, vy: 6, spin: 16, life: .6 }); for (const r of [1.6, 3, 4.4]) view.add({ k: 'r', x: e.x, y: .5, z: e.z, r, col: '#ffe14a', life: .2 + r * .06 }); view.shake = Math.max(view.shake, 4); if (!e.hit) view.text(e.x, e.z, '鈴鈴鈴!', '#ffe14a', 24); return true; }
    if (e.t === 'gotcha') {
      const you = p === m.me; p.why = e.k; if (e.k !== 'whistle' && e.k !== 'alarm' && S[e.k]) S[e.k](); view.text(p.x, p.z, WORD[e.k], mine ? '#ffc531' : '#ff9a8f', 30, p.id); if (you) { buzz([40, 30, 60]); view.shake = Math.max(view.shake, 7); }
      if (e.k === 'wash') { puff(p.x, p.z, '#ffc531', 16, 2); if (you) splat(); }
      if (e.k === 'whistle' && you) { say('出界!', '……騙你的'); } if (e.k === 'fart') { const s = m.s[e.team]; pop('fart', (p.x + s.x) / 2, 1.3, p.z - .1, { w: 2.2, grow: .7, life: 1.1, vy: .5 }); for (let i = 0; i < 9; i++) view.add({ k: 'd', x: p.x + (Math.random() - .5) * 3, z: p.z + (Math.random() - .5) * 2, vx: 0, r: 2.2, col: '#b3a33a', life: .4 + Math.random() * .5 }); }
      if (e.k === 'pepper') { puff(p.x, p.z, '#e8dcc4', 14, 2.2); pop('puff', p.x, 2.4, p.z - .1, { w: 1.6, grow: .6, life: .5 }); }
      if (e.k === 'tickle') for (const i of [-1, 1]) pop('tickle', p.x + i * .8, 1.6, p.z - .1, { w: 1.3, life: .9, spin: i * 5 }); if (e.k === 'slipper') { puff(p.x, p.z, '#fff8e7', 12, 2.6); view.shake = Math.max(view.shake, you ? 9 : 4); } if (e.k === 'coal') puff(p.x, p.z, '#ff8a1f', 16); if (e.k === 'spook') { pop('spook', p.x - m.s[e.team].face * .9, 1.8, p.z - .1, { w: 2, grow: .5, vy: 1.1, life: .8 }); puff(p.x, p.z, '#a06be0', 12, 1.6); for (const r of [2, 3.6]) view.add({ k: 'r', x: p.x, y: 1.4, z: p.z, r, col: '#a06be0', life: .4 }); }
      if (e.k === 'yarn' || e.k === 'pit' || e.k === 'board') view.add({ k: 'd', x: p.x, z: p.z, vx: 0, r: 3, col: '#f6dcb4', life: .5 }); return true;
    }
    if (e.t === 'achoo') { S.achoo(); pop('puff', e.x, 2.3, e.z + (e.side ? -.6 : .6), { w: .9, grow: .7, life: .35 }); puff(e.x, e.z, '#d9f2ff', 6, 2.4); view.text(e.x, e.z, '哈啾!', '#d9f2ff', 22, p.id); return true; }
    if (e.t === 'dodge') { S.dodge(); view.text(e.x, e.z, '看穿了!', '#a9f0ff', 22, p.id); return true; }
    if (e.t === 'boot') { S.boot(); buzz(25); puff(e.x, e.z, '#fff8e7', 14, 1.4); m.s[e.team].away = 1; view.shake = Math.max(view.shake, 6); view.text(e.x, e.z, '走開!', mine ? '#ff9a8f' : '#7dff5a', 28); return true; }
    if (e.t === 'shaken') { S.boot(); m.s[e.team].away = 0; view.text(e.x, e.z, '甩掉了!', '#7dff5a', 24); return true; }
    if (e.t === 'snap') { S.snap(); view.text(e.x, e.z, '彈回去!', mine ? '#ff9a8f' : '#ffc531', 26, p.id); return true; }
    if (e.t === 'pop') { S.pop(); puff(e.x, e.z, '#ffc531', 10); return true; }
    if (e.t === 'miss') { if (e.k === 'slipper') { S.land(); view.text(e.x, e.z, '丟空了', '#fff8e7', 20); } return true; }
    if (e.t === 'flop') { view.text(e.x, e.z, '撲空!', '#fff8e7', 20); return true; }
    if (e.t === 'fade') { view.add({ k: 'd', x: e.x, z: e.z, vx: 0, r: 2, col: '#fff8e7', life: .4 }); return true; }
    if (e.t === 'spent') { // 踩過的東西:立牌倒下、便當被吃光、毛線飛走
      if (e.k === 'board') pop('board', e.x, 0, e.z, { w: WIDE.board, lean: e.dir || 1, life: .75, mid: 0 }); if (e.k === 'bento') pop('bento', e.x, .3, e.z, { w: WIDE.bento, grow: -.7, life: .6, vy: 2 }); if (e.k === 'yarn') pop('yarn', e.x, .5, e.z, { w: WIDE.yarn, vy: 5, spin: 14, life: .5 });
      return true;
    }
    return e.t === 'back';
  }

  /* ---------- 兩顆陰招鍵 ---------- */
  const keys = ['trap', 'prank'].map((id, j) => {
    const b = document.createElement('button'); b.id = id; b.className = 'sk'; b.dataset.hold = ''; b.hidden = true; b.innerHTML = '<i></i><b></b><u></u>'; $('#hud').insertBefore(b, $('#msg'));
    b.addEventListener('pointerdown', e => { e.preventDefault(); G.wake(); cast(j); }); return b;
  });
  const WHY = { far: '再靠近一點', guard: '牠還在提防', out: '搗蛋雞被打飛了' };
  function cast(j) { const m = G.m(); if (!m || !m.team || !(m.hand || m.order) || !G.running()) return; const w = m.use(m.my, j), b = keys[j]; b.classList.remove('hit', 'no'); void b.offsetWidth; b.classList.add(w === 'ok' ? 'hit' : 'no'); if (WHY[w]) { const s = m.s[m.my], at = w === 'guard' ? m.p[1 - m.my] : s; view.text(at.x, at.z, WHY[w], '#fff8e7', 19, at.id); } }
  function face(m) {
    if (!m.hand && !m.order) return; const s = m.s[m.my]; keys.forEach((b, j) => {
      const T = m.trick(s, j), cd = s.out > 0 ? Math.max(s.out, s.cd[j]) : s.cd[j], w = m.can(m.my, j), st = cd > 0 ? 'wait' : w === 'ok' ? 'ready' : 'dim', n = cd > 0 ? String(Math.ceil(cd)) : '', k = st + n; b.style.setProperty('--p', clamp(cd / T.cd, 0, 1).toFixed(2)); if (b.dataset.k === k) return; b.dataset.k = k; b.classList.toggle('ready', st === 'ready'); b.classList.toggle('dim', st === 'dim'); b.lastChild.textContent = n;
    });
  }
  const icon = (e, k) => { const f = PR && PR.f[k]; if (!f) return; e.style.backgroundImage = `url(${PR.src})`; e.style.backgroundSize = `${PR.cols * 100}% ${PR.rows * 100}%`; e.style.backgroundPosition = `${f[0] / (PR.cols - 1) * 100}% ${PR.rows > 1 ? f[1] / (PR.rows - 1) * 100 : 0}%`; };
  function show(m) { // 開賽時換上這隻雞的兩招;m 是空的、或隊友是真人(他自己出招)就收起來
    view.crowd = !!m;
    keys.forEach((b, j) => { b.hidden = !m || !(m.hand || m.order); if (b.hidden) return; const T = m.trick(m.s[m.my], j); icon(b.firstChild, PIC[T.k] || T.k); b.children[1].textContent = T.tag; b.setAttribute('aria-label', T.name); b.dataset.k = ''; });
    $('#hud').classList.toggle('sab', !!m && !!m.hand); goo = null; puffs.length = 0; walk[0].d = walk[1].d = 0;
  }

  /* ---------- 開賽 ---------- */
  function match(c) {
    if (c.net) { const m = new TeamLink.TeamNet({ ...c.team.net, me: c.team.sid }); load('props'); for (const s of m.s) load(s.id); return m; } // 跟朋友連線(team-net.js)
    const t = c.team, mine = t.role === 'sab' ? 1 : 0, two = (a, b) => mine ? [b, a] : [a, b], foe = c.ai; load('props'); load(t.sab); load(t.osab); // two(我方, 對手)
    const m = new Team.TeamMatch({ ids: two(t.hit, t.ohit), ai: mine ? [foe, t.mate] : [null, foe], stick: !mine, first: c.first, sab: two(t.sab, t.osab), sai: mine ? [.3 + .6 * foe, null] : [.8, .3 + .6 * foe], auto: two(false, true), my: mine });
    m.hand = mine ? m.s[1] : null; m.order = !mine; return m; // order:按鍵是叫隊友使壞
  }

  /* ---------- 選單 ---------- */
  const T0 = Object.assign({ role: 'hit', hit: 'rooster', sab: 'chick', ai: .5, th: 'farm' }, save.team), pair = () => { const L = ids.filter(i => i !== T0.hit && i !== T0.sab), a = L.splice(Math.random() * L.length | 0, 1)[0]; return [a, L[Math.random() * L.length | 0]]; };
  let foes = pair();
  const tricks = id => TRICKS[id].map((T, j) => `<div class="tk"><i data-ic="${PIC[T.k] || T.k}"></i><p><b>${j ? '暗招' : '陷阱'}:${T.name}</b>(等 ${T.cd} 秒)<br>${T.desc}</p></div>`).join('');
  const icons = d => d.querySelectorAll('[data-ic]').forEach(e => icon(e, e.dataset.ic));
  const info = id => `<h3>${CHARS[id].name}<em>跑得${CHARS[id].spd > 6.8 ? '很快' : CHARS[id].spd > 5.9 ? '普通快' : '比較慢'}</em></h3>${tricks(id)}`;
  const mug = i => `<i class="mug" data-ic="m_${i}"></i>`, sabPick = { info, after: icons, img: mug };
  function menu() {
    load('props'); const go = r => () => { T0.role = r; save.team = T0; store(); r === 'hit' ? pickHit(() => pickSab(setup)) : pickSab(() => pickHit(setup)); };
    screen('', `<h2>團隊模式</h2><p>2 打 2。每隊一隻雞打球,另一隻跑到對面的場地搗蛋。你想當哪一隻?</p>${btn('a', '我來打球', 'blue', '隊友在對面待命,你按按鈕叫牠使壞')}${btn('b', '我來搗蛋', 'vio', '你跑到對面放陷阱、偷襲,隊友幫你打球')}${btn('c', '跟朋友一起玩', 'green', '2 到 4 支手機連線,同一隊或對打都可以')}<div class="info"><h3>怎麼玩</h3><p><b>陷阱</b>放在地上,對手踩到才中。<b>暗招</b>直接對人使,有些要靠近才行。</p><p>每招用完要等幾秒,越狠的招等越久。</p><p>對方的搗蛋雞也在你們這邊搗蛋。牠靠近打球的雞時,<b>揮拍就能把牠打飛</b>,幾秒後才回得來。</p></div><div class="row push">${btn('t', '返回', 'sub mid')}</div>`, { a: go('hit'), b: go('sab'), c: () => G.friend('', true), t: G.title });
  }
  const mark = r => T0.role === r ? '(你)' : '(隊友)';
  function pickHit(next) { G.pick(`選打球的雞${mark('hit')}`, ids, id => { T0.hit = id; if (T0.sab === id) T0.sab = ids.find(i => i !== id); next(() => pickHit(next)); }, menu, { cur: T0.hit }); }
  function pickSab(next) { G.pick(`選搗蛋的雞${mark('sab')}`, ids, id => { T0.sab = id; if (T0.hit === id) T0.hit = ids.find(i => i !== id); next(() => pickSab(next)); }, menu, { cur: T0.sab, ...sabPick }); }
  const seg = (k, l) => `<div class="row seg">${l.map(([v, t]) => `<button data-act="${k}" data-v="${v}" class="${String(T0[k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  function setup() {
    save.team = T0; store(); if (foes.includes(T0.hit) || foes.includes(T0.sab)) foes = pair(); const [oh, os] = foes, duo = (h, s, me) => `<div class="duo"><div>${img(h)}<em>打球${me && T0.role === 'hit' ? '・你' : ''}</em></div><div>${mug(s)}<em>搗蛋${me && T0.role === 'sab' ? '・你' : ''}</em></div><b>${CHARS[h].name}+${CHARS[s].name}</b></div>`;
    load(T0.sab); load(os); Draw.load(T0.hit); Draw.load(oh); const again = () => setup();
    screen('', `<h2>團隊模式</h2><div class="vs">${duo(T0.hit, T0.sab, true)}<span>VS</span>${duo(oh, os)}</div>${btn('re', '換一組對手', 'sub mid')}<p>對手強度</p>${seg('ai', [[.25, '輕鬆'], [.5, '普通'], [.8, '凶猛']])}<p>球場</p>${seg('th', Object.entries(Draw.THEMES).map(([k, v]) => [k, v.name]))}<div class="info"><p><b>小心${CHARS[os].name}</b>:${TRICKS[os][0].name}(${TRICKS[os][0].tip})、${TRICKS[os][1].name}(${TRICKS[os][1].tip})。</p></div><div class="row push">${btn('back', '返回', 'sub mid')}${btn('ok', '開打', 'gold mid')}</div>`, {
      re: () => { foes = pair(); setup(); }, ai: v => { T0.ai = +v; setup(); }, th: v => { T0.th = v; setup(); }, back: menu, ok: () => {
        const c = { me: T0.hit, op: oh, ai: T0.ai, th: T0.th, team: { role: T0.role, hit: T0.hit, sab: T0.sab, ohit: oh, osab: os, mate: .28 + .6 * T0.ai }, quit: G.title };
        const done = win => () => { const m = G.m(), s = m.s[m.my], o = m.s[1 - m.my]; screen('dim', `<h2 style="font-size:40px;color:${win ? 'var(--gold)' : '#ffb3a8'}">${win ? '勝利!' : '落敗…'}</h2><p>${CHARS[T0.hit].name}和${CHARS[T0.sab].name}${win ? '合作無間,對手到現在還沒搞懂發生什麼事。' : `輸給了${CHARS[oh].name}和${CHARS[os].name}。`}</p><div class="info"><p>我方使壞得逞 <b>${s.hits}</b> 次,被打飛 ${s.boots} 次</p><p>對手使壞得逞 <b>${o.hits}</b> 次,被打飛 ${o.boots} 次</p><p>最長來回 ${m.longest} 拍</p></div>${btn('r', '再打一場', 'gold mid')}${btn('n', '換一組對手', 'mid')}${btn('s', '換角色', 'sub mid')}${btn('b', '回主選單', 'sub mid')}`, { r: () => G.startMatch(c), n: () => { foes = pair(); again(); }, s: menu, b: G.title }); };
        c.win = done(true); c.lose = done(false); G.startMatch(c);
      } }); icons($('#ui').lastChild);
  }
  view.team = { under, list, player, over };
  return { menu, match, show, face, event, touch, wipe, cast, load, icons, mug, sabPick, sfx: S, get goo() { return goo; } };
};
