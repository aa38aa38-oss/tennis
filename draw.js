// 畫面:投影、球場、雞(有 Gemini 圖用圖,沒有就用程式畫的暫代版)、特效
(function () {
  'use strict';
  const { HW, HL, NET, CHARS } = Engine, INK = '#24130c', TAU = Math.PI * 2;
  const COL = {
    rooster: ['#f7efe0', '#f09a2c', '#e03127', '#f09a2c'], hen: ['#b98357', '#8f5d3a', '#e03127', '#8d6bb8'], egg: ['#ffffff', '#f3e3c8', '#e03127', '#4aa3df'],
    turkey: ['#6b3a22', '#c23b2b', '#d94b3a', '#e2792b'], chick: ['#ffd93b', '#ffc400', '#ffd93b', '#ff8a1f'], fried: ['#d98a2b', '#b9661a', '#8a4310', '#ffcf5a'],
    roast: ['#a8501c', '#7c3510', '#7c3510', '#ff6a1f'], muscle: ['#e9b98e', '#f7efe0', '#e03127', '#2f6fd0'], fat: ['#fff0c9', '#f5d58d', '#e03127', '#c04fa0'],
  };
  const SHAPE = { rooster: [22, 1.0], hen: [27, .92], egg: [21, .96], turkey: [28, 1.02], chick: [23, .66], fried: [25, .96], roast: [27, .84], muscle: [31, 1.06], fat: [42, 1.0] };
  const THEMES = {
    farm: { name: '野雞農場', sky: '#ffcf7a', out: '#6fae3f', out2: '#64a236', court: '#d98848', in2: '#cf7c3d' },
    market: { name: '夜市球場', sky: '#1f1b4d', out: '#3d3568', out2: '#372f60', court: '#2f7f8d', in2: '#287583' },
    oven: { name: '烤爐競技場', sky: '#3b0d08', out: '#5e1d12', out2: '#54180e', court: '#b8402a', in2: '#ab3823' },
  };
  const ART = window.ART || {}, IMG = {};
  for (const id in ART) for (const k in ART[id]) if (k !== 'ult') { const i = new Image(); i.src = ART[id][k].src; IMG[id + k] = i; }

  // top:圖中地面開始的高度比例,用來對齊球場後緣
  const CART = window.COURT_ART || {}, CIMG = {}, TOP = { farm: .205, market: .23, oven: .2 };
  for (const k in CART) { CIMG[k] = new Image(); CIMG[k].onload = () => { if (window.__game) window.__game.view.bg = null; }; CIMG[k].src = CART[k]; }

  // 原點在腳底,高度約 100
  function doodle(c, id, back, sw) {
    const [body, neck, comb, acc] = COL[id], [w, hs] = SHAPE[id];
    c.save(); c.scale(hs, hs); c.lineWidth = 2.6 / hs; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round';
    const el = (x, y, rx, ry, f, rot) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fillStyle = f; c.fill(); c.stroke(); };
    const py = (pts, f) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fillStyle = f; c.fill(); c.stroke(); };
    const lw = c.lineWidth, headY = id === 'chick' ? -72 : -84, noHead = id === 'roast';
    if (id === 'turkey') for (let i = -4; i <= 4; i++) el(Math.sin(i * .36) * 44, -46 - Math.cos(i * .36) * 38, 9, 22, i % 2 ? '#e2792b' : '#8a2f1c', i * .36);
    const legs = () => { c.lineWidth = 9; for (const s of [-1, 1]) { c.strokeStyle = INK; c.beginPath(); c.moveTo(s * w * .4, -28); c.lineTo(s * w * .5, -4); c.stroke(); } c.lineWidth = 4; for (const s of [-1, 1]) { c.strokeStyle = '#ffb02e'; c.beginPath(); c.moveTo(s * w * .4, -28); c.lineTo(s * w * .5, -4); c.stroke(); } c.lineWidth = lw; c.strokeStyle = INK; for (const s of [-1, 1]) el(s * w * .56, -4, 9, 5, acc); };
    legs();
    if (id !== 'turkey' && id !== 'roast' && id !== 'chick' && !back) el(-w * .95, -58, 8, 18, comb, -.6);
    // 揮拍手與球拍
    const a = back ? .7 : -.7, arm = a + (back ? -1 : 1) * sw * 1.9, side = back ? 1 : -1;
    const racket = () => { c.save(); c.translate(side * w * .8, -48); c.rotate(arm); c.lineWidth = 10; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -22); c.stroke(); c.lineWidth = 6; c.strokeStyle = body; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -20); c.stroke(); c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -20); c.lineTo(0, -40); c.stroke(); c.beginPath(); c.ellipse(0, -54, 12, 16, 0, 0, TAU); c.fillStyle = 'rgba(255,255,255,.4)'; c.fill(); c.lineWidth = 7; c.stroke(); c.lineWidth = 3; c.strokeStyle = acc; c.stroke(); c.restore(); };
    if (back) racket();
    if (id === 'muscle') { el(-w * .95, -58, 13, 15, body); el(w * .95, -58, 13, 15, body); py([[-w, -68], [w, -68], [w * .55, -24], [-w * .55, -24]], body); if (!back) { el(-10, -58, 11, 8, body); el(10, -58, 11, 8, body); c.beginPath(); c.moveTo(0, -48); c.lineTo(0, -28); c.moveTo(-9, -40); c.lineTo(9, -40); c.stroke(); } }
    else if (id === 'roast') { el(0, -46, w, 27, body); el(-w * .75, -24, 10, 13, body, .5); el(w * .75, -24, 10, 13, body, -.5); c.strokeStyle = 'rgba(255,220,160,.7)'; c.beginPath(); c.arc(-6, -50, 15, 3.4, 4.6); c.stroke(); c.strokeStyle = INK; el(0, -76, 9, 7, '#5b2408'); }
    else el(0, -46, w, id === 'fat' ? 34 : 27, body);
    if (id === 'fried') { c.fillStyle = '#8a4310'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(Math.sin(i * 5.1) * w * .75, -46 + Math.cos(i * 3.7) * 20, 2.6, 0, TAU); c.fill(); } }
    if (id === 'fat' && !back) { c.beginPath(); c.arc(0, -40, 26, .5, 2.64); c.stroke(); }
    if (back && id !== 'roast' && id !== 'chick' && id !== 'turkey') { el(-7, -42, 7, 15, comb, -.3); el(7, -42, 7, 15, comb, .3); }
    if (!noHead) {
      const hw = id === 'chick' ? 19 : 14;
      if (id === 'chick') py([[-3, headY - 17], [0, headY - 29], [4, headY - 17]], comb);
      else { el(-7, headY - 14, 6, 8, comb); el(1, headY - 18, 6, 9, comb); el(8, headY - 13, 5, 7, comb); }
      el(0, headY, hw, hw + 1, id === 'muscle' ? body : id === 'egg' ? body : neck);
      c.fillStyle = acc; c.fillRect(-hw, headY - 13, hw * 2, 7); c.strokeRect(-hw, headY - 13, hw * 2, 7);
      if (!back) {
        c.lineWidth = 1.6; el(-5.5, headY + .5, 4.5, 5, '#fff'); el(5.5, headY + .5, 4.5, 5, '#fff'); c.fillStyle = INK;
        for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 4.7, headY + 1.5, 2, 0, TAU); c.fill(); c.beginPath(); c.moveTo(s * 11, headY - 6); c.lineTo(s * 2, headY - 2); c.stroke(); }
        py([[-5, headY + 6], [5, headY + 6], [0, headY + 14]], '#ffb02e'); if (id !== 'chick') el(0, headY + 17, 3.5, 5, '#e03127');
        if (id === 'hen') { c.beginPath(); c.arc(-6, headY + 1, 7, 0, TAU); c.moveTo(13, headY + 1); c.arc(6, headY + 1, 7, 0, TAU); c.lineWidth = 2.5; c.stroke(); }
      }
    }
    if (!back) racket();
    c.restore();
  }

  function chicken(c, id, back, sw, h) {
    const k = (back ? 'b' : 'f') + (sw > 0 ? 's' : 'i'), a = ART[id] && ART[id][k], i = IMG[id + k];
    if (a && i && i.complete && i.naturalWidth) { const s = h / ART[id].fi.h; c.drawImage(i, -a.ax * s, -a.h * s, a.w * s, a.h * s); }
    else { c.save(); c.scale(h / 108, h / 108); doodle(c, id, back, sw); c.restore(); }
  }
  const pc = {};
  function portrait(id) {
    if (ART[id] && ART[id].fi) return ART[id].fi.src;
    if (!pc[id]) { const e = document.createElement('canvas'); e.width = 300; e.height = 300; const c = e.getContext('2d'); c.translate(155, 285); c.scale(2.35, 2.35); doodle(c, id, false, 0); pc[id] = e.toDataURL(); }
    return pc[id];
  }

  class View {
    constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.fx = []; this.trail = []; this.shake = 0; this.t = 0; this.theme = 'farm'; this.resize(); }
    resize() {
      const r = this.cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
      this.W = r.width || 375; this.H = r.height || 700; this.d = d; this.cv.width = this.W * d; this.cv.height = this.H * d;
      const pad = Math.max(96, Math.min(140, this.H * .16)); // 底部留給搖桿和打擊鍵
      this.f = Math.min(3.3 * this.W, (this.H * .828 - pad) / .494); this.oy = this.H * .172 + .232 * this.f; this.bg = null;
    }
    // 攝影機 (0,34,-26),俯角 55 度
    pj(x, y, z) { const dy = 34 - y, dz = z + 26, D = dz * .5736 + dy * .8192; return { x: this.W / 2 + this.f * x / D, y: this.oy + this.f * (dy * .5736 - dz * .8192) / D, s: this.f / D }; }
    poly(c, pts, f) { c.beginPath(); pts.forEach((p, i) => { const q = this.pj(p[0], 0, p[1]); i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y); }); c.closePath(); c.fillStyle = f; c.fill(); }
    line(c, x1, z1, x2, z2, w) { const n = [x2 - x1, z2 - z1], l = Math.hypot(...n), a = -n[1] / l * w / 2, b = n[0] / l * w / 2; this.poly(c, [[x1 + a, z1 + b], [x2 + a, z2 + b], [x2 - a, z2 - b], [x1 - a, z1 - b]], '#fff8e7'); }
    court() {
      const e = document.createElement('canvas'); e.width = this.cv.width; e.height = this.cv.height; const c = e.getContext('2d'), T = THEMES[this.theme]; c.scale(this.d, this.d);
      const pic = CIMG[this.theme], ok = pic && pic.complete && pic.naturalWidth;
      if (ok) { const iw = pic.naturalWidth, ih = pic.naturalHeight, k = TOP[this.theme], y = this.pj(0, 0, 14.8).y; c.drawImage(pic, 0, 0, iw, ih * k, 0, 0, this.W, y + 1); c.drawImage(pic, 0, ih * k, iw, ih * (1 - k), 0, y, this.W, this.H - y); this.lines(c); this.bg = e; return; }
      c.fillStyle = T.out; c.fillRect(0, 0, this.W, this.H);
      for (let z = -22; z < 17; z += 4) this.poly(c, [[-20, z], [20, z], [20, z + 2], [-20, z + 2]], T.out2);
      const hy = this.pj(0, 0, 16.5).y; c.fillStyle = T.sky; c.fillRect(0, 0, this.W, hy);
      c.strokeStyle = INK; c.lineWidth = 4; c.lineJoin = 'round';
      if (this.theme === 'farm') {
        c.fillStyle = '#c8321f'; const x = this.W * .78, b = hy; c.beginPath(); c.moveTo(x - 46, b); c.lineTo(x - 46, b - 42); c.lineTo(x - 28, b - 66); c.lineTo(x, b - 80); c.lineTo(x + 28, b - 66); c.lineTo(x + 46, b - 42); c.lineTo(x + 46, b); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff3d6'; c.fillRect(x - 15, b - 32, 30, 32); c.strokeRect(x - 15, b - 32, 30, 32);
        c.fillStyle = '#fff3d6'; for (let i = -4; i < this.W; i += 26) { c.fillRect(i, hy - 20, 10, 26); c.strokeRect(i, hy - 20, 10, 26); } c.fillRect(-9, hy - 13, this.W + 18, 7); c.strokeRect(-9, hy - 13, this.W + 18, 7);
      } else if (this.theme === 'market') {
        for (let i = 0; i < 5; i++) { const w = this.W / 5, x = i * w; c.fillStyle = ['#e03127', '#2f6fd0', '#ffc531', '#3a9d5d', '#c04fa0'][i]; c.beginPath(); c.moveTo(x + 3, hy - 30); c.lineTo(x + 12, hy - 50); c.lineTo(x + w - 12, hy - 50); c.lineTo(x + w - 3, hy - 30); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#ffe7a3'; c.fillRect(x + 8, hy - 30, w - 16, 30); c.strokeRect(x + 8, hy - 30, w - 16, 30); }
        for (let x = 12; x < this.W; x += 34) { c.fillStyle = '#ff5a36'; c.beginPath(); c.ellipse(x, hy - 68 + Math.sin(x) * 4, 8, 10, 0, 0, TAU); c.fill(); c.stroke(); }
      } else {
        for (let x = -10; x < this.W + 20; x += 24) { const h = 38 + Math.sin(x * 1.7) * 18; for (const [k, col] of [[1, '#ff6a1f'], [.55, '#ffc531']]) { c.fillStyle = col; c.beginPath(); c.moveTo(x - 17 * k, hy); c.quadraticCurveTo(x - 14 * k, hy - h * k * .6, x, hy - h * k); c.quadraticCurveTo(x + 14 * k, hy - h * k * .6, x + 17 * k, hy); c.fill(); } }
        c.lineWidth = 7; for (let x = 20; x < this.W; x += 52) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hy); c.stroke(); }
      }
      c.fillStyle = INK; c.fillRect(0, hy - 2, this.W, 5);
      this.poly(c, [[-5.7, -14.6], [5.7, -14.6], [5.7, 14.6], [-5.7, 14.6]], T.in2); this.poly(c, [[-HW, -HL], [HW, -HL], [HW, HL], [-HW, HL]], T.court);
      this.lines(c); this.bg = e;
    }
    lines(c) {
      const w = .13; for (const s of [-1, 1]) { this.line(c, -HW, s * HL, HW, s * HL, w * 1.5); this.line(c, s * HW, -HL, s * HW, HL, w); this.line(c, -HW, s * 6.4, HW, s * 6.4, w); } this.line(c, 0, -6.4, 0, 6.4, w);
    }
    add(o) { this.fx.push(Object.assign({ t: 0, life: .5 }, o)); }
    burst(x, y, z, col, n) { for (let i = 0; i < n; i++) this.add({ k: 'p', x, y, z, vx: (Math.random() - .5) * 9, vy: Math.random() * 7, vz: (Math.random() - .5) * 9, col, life: .35 + Math.random() * .3, r: .1 + Math.random() * .13 }); }
    text(x, z, s, col) { this.add({ k: 't', x, y: 2.6, z, s, col, life: .8 }); }

    draw(m, dt) {
      const c = this.c, W = this.W, H = this.H; this.t += dt; if (!this.bg) this.court();
      c.setTransform(this.d, 0, 0, this.d, 0, 0); this.shake = Math.max(0, this.shake - dt * 22);
      const sh = this.shake; c.translate((Math.random() - .5) * sh, (Math.random() - .5) * sh); c.drawImage(this.bg, 0, 0, W, H);
      const b = m.ball, me = m.p[0];
      for (const p of m.p) if (p.oil > 0) { c.globalAlpha = Math.min(.75, p.oil); const d = p.side ? 1 : -1; for (let i = 0; i < 9; i++) { const q = this.pj(Math.sin(i * 2.4) * 4, 0, d * (3 + i * 1.25)); c.fillStyle = i % 2 ? '#e0a01e' : '#c98412'; c.beginPath(); c.ellipse(q.x, q.y, q.s * (1.3 + Math.sin(this.t * 4 + i) * .1), q.s * .75, 0, 0, TAU); c.fill(); } c.globalAlpha = 1; }
      // 擊球時機圈
      if (m.state === 'rally' && b.last === 1 && m.pred && !m.pred.out && !m.decoys.length && me.blind <= 0 && me.ai === null && (!me.manual || me.meet)) {
        const g = me.manual ? me.meet : m.pred, left = g.t - m.now, q = this.pj(g.x, 0, Math.max(g.z, -13)), R = q.s * .75, ok = Math.abs(left) < .1;
        c.lineWidth = 4; c.strokeStyle = '#fff8e7'; c.beginPath(); c.ellipse(q.x, q.y, R, R * .6, 0, 0, TAU); c.stroke();
        const k = 1 + Math.max(0, left) * 3; c.lineWidth = ok ? 8 : 5; c.strokeStyle = ok ? '#7dff5a' : left < .45 ? '#ffc531' : 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(q.x, q.y, R * k, R * .6 * k, 0, 0, TAU); c.stroke();
      }
      const list = [{ z: 0, f: () => this.net(c) }, ...m.p.map(p => ({ z: p.z, f: () => this.player(c, m, p) })), { z: b.z, f: () => this.ball(c, b, true) }, ...m.decoys.map(d => ({ z: d.z, f: () => this.ball(c, d, false) }))];
      for (const p of m.p) for (let i = 0; i < p.chicks; i++) { const z = p.side ? 13.6 : -13.6; list.push({ z, f: () => { const q = this.pj((i - 1) * 2.4 + Math.sin(this.t * 5 + i) * .4, 0, z); c.save(); c.translate(q.x, q.y - Math.abs(Math.sin(this.t * 11 + i)) * 7); chicken(c, 'chick', !p.side, 0, q.s * 1.7); c.restore(); } }); }
      // 影子先畫;分身蛋沒有影子
      { const q = this.pj(b.x, 0, b.z); c.fillStyle = 'rgba(20,8,4,.5)'; c.beginPath(); c.ellipse(q.x, q.y, q.s * .3, q.s * .17, 0, 0, TAU); c.fill(); }
      list.sort((a, z) => z.z - a.z).forEach(o => o.f());
      for (let i = this.fx.length - 1; i >= 0; i--) {
        const e = this.fx[i]; e.t += dt; if (e.t > e.life) { this.fx.splice(i, 1); continue; } const k = e.t / e.life;
        if (e.k === 'p') { e.vy -= 14 * dt; e.x += e.vx * dt; e.y = Math.max(0, e.y + e.vy * dt); e.z += e.vz * dt; const q = this.pj(e.x, e.y, e.z); c.globalAlpha = 1 - k; c.fillStyle = e.col; c.beginPath(); c.arc(q.x, q.y, q.s * e.r, 0, TAU); c.fill(); }
        if (e.k === 'r') { const q = this.pj(e.x, e.y || 0, e.z); c.globalAlpha = 1 - k; c.lineWidth = 6; c.strokeStyle = e.col; c.beginPath(); c.ellipse(q.x, q.y, q.s * e.r * k, q.s * e.r * k * .6, 0, 0, TAU); c.stroke(); }
        if (e.k === 't') { const q = this.pj(e.x, e.y, e.z); c.globalAlpha = Math.min(1, (1 - k) * 3); this.label(c, e.s, Math.max(60, Math.min(W - 60, q.x)), q.y - q.s * 2 - k * 26, 26, e.col); }
        c.globalAlpha = 1;
      }
      if (me.blind > 0) this.fan(c, W / 2, H * .5, H * .5, Math.min(1, me.blind * 3));
      const o = m.p[1]; if (o.blind > 0) { const q = this.pj(o.x, 0, o.z - 1); this.fan(c, q.x, q.y, q.s * 2.6, Math.min(.9, o.blind * 3)); }
      for (const p of m.p) if (p.slow > 0) { const q = this.pj(p.x, 0, p.z); ['吃飽沒?', '穿外套!', '早點睡!', '坐有坐相!', '又在滑手機!'].forEach((s, i) => { const a = this.t * 1.6 + i * TAU / 5; this.label(c, s, Math.max(48, Math.min(W - 48, q.x + Math.cos(a) * W * .24)), q.y - q.s * 1.8 + Math.sin(a) * q.s * 1.9, 17, '#ffd6f2'); }); }
      if (m.state === 'serve' && m.server === 0 && me.ai === null) { const q = this.pj(me.x, 0, me.z), g = m.gauge(), x = q.x > W * .5 ? q.x - q.s * 2.4 : q.x + q.s * 2.2, y = q.y; c.fillStyle = INK; c.fillRect(x - 9, y - 112, 26, 116); c.fillStyle = '#5b3b2b'; c.fillRect(x - 4, y - 107, 16, 106); c.fillStyle = g > .93 ? '#7dff5a' : '#ffc531'; c.fillRect(x - 4, y - 1 - 106 * g, 16, 106 * g); }
    }
    label(c, s, x, y, z, col) { c.font = `900 ${z}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`; c.textAlign = 'center'; c.lineWidth = z * .28; c.lineJoin = 'round'; c.strokeStyle = INK; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }
    fan(c, x, y, r, al) { c.save(); c.globalAlpha = al; c.translate(x, y); c.strokeStyle = INK; c.lineWidth = 4; for (let i = -6; i <= 6; i++) { c.save(); c.rotate(i * .25 + Math.sin(this.t * 7) * .03); c.fillStyle = i % 2 ? '#ff7a1f' : '#c8321f'; c.beginPath(); c.ellipse(0, -r * .55, r * .15, r * .5, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#ffd34d'; c.beginPath(); c.ellipse(0, -r * .84, r * .07, r * .1, 0, 0, TAU); c.fill(); c.stroke(); c.restore(); } c.restore(); }
    net(c) { const a = this.pj(-HW - .6, 0, 0), b = this.pj(HW + .6, 0, 0), h = a.s * .95; c.fillStyle = 'rgba(30,18,12,.42)'; c.fillRect(a.x, a.y - h, b.x - a.x, h); c.strokeStyle = 'rgba(255,248,231,.5)'; c.lineWidth = 1; c.beginPath(); for (let x = a.x; x < b.x; x += 9) { c.moveTo(x, a.y - h); c.lineTo(x, a.y); } for (let y = 0; y < h; y += 7) { c.moveTo(a.x, a.y - y); c.lineTo(b.x, a.y - y); } c.stroke(); c.fillStyle = '#fff8e7'; c.fillRect(a.x, a.y - h - 3, b.x - a.x, 6); c.fillStyle = INK; c.fillRect(a.x - 5, a.y - h - 7, 7, h + 9); c.fillRect(b.x - 2, a.y - h - 7, 7, h + 9); }
    ball(c, b, real) {
      const q = this.pj(b.x, b.y, b.z), r = Math.max(6, q.s * .24), fire = b.fx === 'rooster' || b.fx === 'turkey' || b.fx === 'roast' || b.fx === 'muscle';
      if (real) {
        this.trail.push([q.x, q.y]); if (this.trail.length > 11) this.trail.shift();
        this.trail.forEach((t, i) => { const k = i / this.trail.length; c.globalAlpha = k * (fire ? .85 : .35); c.fillStyle = fire ? (b.fx === 'muscle' ? '#6fd3ff' : i % 2 ? '#ff6a1f' : '#ffc531') : '#fff8e7'; c.beginPath(); c.arc(t[0], t[1], r * k * (fire ? 2 : .9), 0, TAU); c.fill(); }); c.globalAlpha = 1;
      }
      c.lineWidth = 3; c.strokeStyle = INK; c.beginPath();
      if (b.fx === 'egg') { c.ellipse(q.x, q.y, r * 1.05, r * 1.4, this.t * 9, 0, TAU); c.fillStyle = '#fff3d6'; } else { c.arc(q.x, q.y, r, 0, TAU); c.fillStyle = '#d8f03a'; }
      c.fill(); c.stroke();
    }
    player(c, m, p) {
      const q = this.pj(p.x, 0, p.z), h = q.s * (p.side ? 3.15 : 3.3) * ({ chick: .74, egg: .97, turkey: 1.05, roast: 1.05, muscle: 1.18, fat: 1.24 }[p.id] || 1), run = Math.min(1, Math.hypot(p.vx, p.vz) / 4);
      const air = p.air > 0 ? Math.sin(Math.PI * (1 - p.air / .85)) * h * .7 : 0;
      c.fillStyle = 'rgba(20,8,4,.38)'; c.beginPath(); c.ellipse(q.x, q.y, h * .27, h * .1, 0, 0, TAU); c.fill();
      if (p.armed) { c.strokeStyle = '#ffc531'; c.lineWidth = 6; c.beginPath(); c.ellipse(q.x, q.y, h * (.36 + Math.sin(this.t * 14) * .04), h * .15, 0, 0, TAU); c.stroke(); }
      c.save(); c.translate(q.x, q.y - air - Math.abs(Math.sin(this.t * 15)) * run * h * .06);
      const sq = Math.sin(this.t * 6) * .02 * (1 - run), sw = p.anim > 0 ? p.anim / .32 : 0; c.rotate(p.vx * .018 + (p.air > 0 ? Math.sin(this.t * 20) * .3 : 0) + (p.stun > 0 ? Math.sin(this.t * 16) * .1 : 0)); c.scale(1 - sq + sw * .06, 1 + sq - sw * .05);
      chicken(c, p.id, p.side === 0, sw, h); c.restore();
      if (p.stun > 0) for (let i = 0; i < 4; i++) { const a = this.t * 6 + i * TAU / 4; this.label(c, '★', q.x + Math.cos(a) * h * .3, q.y - h * 1.02 + Math.sin(a) * 7, 18, '#ffc531'); }
    }
  }
  window.Draw = { View, portrait, chicken, THEMES, COL };
})();
