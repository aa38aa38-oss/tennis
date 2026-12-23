// 流程:選單、劇情、8 強賽、操作、音效
(function () {
  'use strict';
  const { Match, CHARS, perfectWin } = Engine, { View, portrait, THEMES } = Draw, ART = window.ART || {}, SA = window.STORY_ART || {};
  const $ = s => document.querySelector(s), ids = Object.keys(CHARS), ui = $('#ui'), hud = $('#hud'), cut = $('#cutin'), cv = $('#cv');
  const view = new View(cv);

  /* ---------- 存檔 ---------- */
  let save = { stage: 0, last: 'rooster', cups: 0, mute: false, music: true, vibe: true };
  try { Object.assign(save, JSON.parse(localStorage.getItem('wildchicken') || '{}')); } catch (e) { }
  const store = () => { try { localStorage.setItem('wildchicken', JSON.stringify(save)); } catch (e) { } };

  /* ---------- 劇情 ---------- */
  const INTRO = [
    ['story1', '清晨的野雞農場,有一座用雞飼料袋補過網子的破球場。大家每天打球、下蛋、鬥嘴,日子過得很快樂。'],
    ['story2', '直到「香酥集團」的老闆開著推土機來了:「三十天後,這裡要改建成全世界最大的炸雞店!」'],
    ['story3', '唯一的希望是「雞王盃」。冠軍的獎金,剛好夠買下整座農場。但參賽的,全是怪物級的選手……'],
    ['story4', '公雞背起球拍:「想吃我?先接得住我的發球再說!」野雞網球隊,出發!'],
  ];
  const ENDING = [['story5', '雞王盃到手!老闆哭著跑走,推土機留下來整地。農場蓋起了真正的球場,連烤雞都決定留下來,雖然沒有人知道他是怎麼點頭的。']];
  const STAGES = [
    { id: 'chick', ai: .2, th: 'farm', a: '嘰!要出門比賽,先過我這關!', b: '我跟你去!我可以坐在你的雞冠上。' },
    { id: 'egg', ai: .3, th: 'farm', a: '我一天只下一顆蛋,今天為你破例下三顆。', b: '好啦,我加入。便當我帶,都是蛋。' },
    { id: 'hen', ai: .4, th: 'farm', a: '打什麼球?你吃飽沒?外套穿了沒?', b: '不放心你們,阿嬤一起去。' },
    { id: 'turkey', ai: .5, th: 'market', a: '每年十一月我都活下來了,你算老幾?', b: '你比感恩節還可怕。算我一份!' },
    { id: 'muscle', ai: .58, th: 'market', a: '雞胸肉,我自己練的。', b: '你的心,比我的胸還硬。兄弟,走!' },
    { id: 'fat', ai: .65, th: 'market', a: '等我吃完這碗……好,吃完了,地震要來了。', b: '冠軍宴有吃到飽嗎?有?我加入。' },
    { id: 'fried', ai: .72, th: 'oven', a: '老闆說贏了就讓我當招牌。我外酥,內也很狠!', b: '原來我只是菜單上的 3 號餐……我要換隊!' },
    { id: 'roast', ai: .8, th: 'oven', a: '(他沒有頭,但你感覺到他在瞪你)', b: '(他沒有頭,但你感覺到他哭了)' },
  ];

  /* ---------- 音效 ---------- */
  let ac, out, nz; Music.enable(save.music);
  const wake = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (!out) mixer(ac); if (ac.state === 'suspended') ac.resume(); Music.start(ac); } catch (e) { } };
  // 音效都經過壓縮器和柔性限幅,疊很多層也不會破音
  function mixer(c) { out = c.createDynamicsCompressor(); out.threshold.value = -12; out.ratio.value = 6; out.attack.value = .002; out.release.value = .12; const pre = c.createGain(), lim = c.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) cv[i] = Math.tanh((i / 512 - 1) * 3) * .88; pre.gain.value = 1 / 3; lim.curve = cv; out.connect(pre).connect(lim).connect(c.destination); nz = c.createBuffer(1, c.sampleRate * .5, c.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  function hiss(type, f, f2, d, v, at) { if (!ac || save.mute) return; const t = ac.currentTime + (at || 0), s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nz; q.type = type; q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(q).connect(g).connect(out); s.start(t, Math.random() * .1); s.stop(t + d); }
  function tone(f, f2, d, type, v, at) { if (!ac || save.mute) return; const t = ac.currentTime + (at || 0), o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'square'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d); g.gain.setValueAtTime(v || .12, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d); }
  const SFX = {
    // 擊球聲分層:拍線的「啪」、球的悶響,完美再加清脆的尾音
    hit: q => { const p = q >= .95; hiss('bandpass', p ? 2800 : 2000, 800, p ? .07 : .05, p ? .9 : .6); tone(p ? 480 : 250 + q * 110, 110, .11, 'triangle', p ? .55 : .42); tone(105, 55, .08, 'sine', .4); if (p) { hiss('highpass', 3600, 2600, .05, .4); tone(1568, 1760, .24, 'sine', .14, .01); tone(2349, 2637, .18, 'sine', .07, .02); } },
    smash: p => { hiss('highpass', 1300, 4200, .09, 1); hiss('bandpass', 1900, 420, .14, 1.2); tone(185, 36, .42, 'sine', 1); tone(950, 100, .18, 'sawtooth', .2); hiss('lowpass', 1100, 140, .4, .5, .03); if (p) { tone(1760, 2093, .34, 'sine', .15, .03); tone(2637, 3136, .26, 'sine', .08, .05); } },
    swing: () => hiss('bandpass', 480, 2300, .14, .75), chance: () => { tone(988, 988, .07, 'square', .09); tone(1319, 1319, .14, 'square', .09, .08); }, thud: () => { tone(140, 40, .2, 'sine', .7); hiss('lowpass', 800, 180, .12, .5); },
    bounce: () => { tone(170, 80, .07, 'sine', .25); hiss('lowpass', 900, 300, .04, .15); },
    crow: () => { [[520, 640, .14, 0], [700, 760, .12, .16], [640, 980, .3, .3], [980, 520, .5, .6]].forEach(n => tone(n[0], n[1], n[2], 'sawtooth', .13, n[3])); },
    cluck: () => { [0, .12, .24].forEach((a, i) => tone(500 + i * 90, 300, .08, 'sawtooth', .09, a)); }, win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .16, 'square', .1, i * .11)), lose: () => [392, 330, 262].forEach((f, i) => tone(f, f * .94, .22, 'square', .09, i * .17)),
    boom: () => tone(110, 28, .5, 'sawtooth', .35), ui: () => tone(620, 820, .06, 'square', .05),
  };

  /* ---------- 震動 ---------- */
  const canBuzz = 'vibrate' in navigator && navigator.maxTouchPoints > 0; // iPhone 的瀏覽器不支援
  const buzz = p => { if (canBuzz && save.vibe) navigator.vibrate(p); };

  /* ---------- 比賽 ---------- */
  // hold:擊中瞬間停格的秒數,slow:殺球後慢動作的秒數
  let room = null; // 跟朋友對打的房間
  let m = null, running = false, acc = 0, prev = 0, ctx = null, hold = 0, slow = 0, face = '';
  const HINTS = { 0: '點「打擊」發球', 1: '左手搖桿跑位,右手點打擊' };
  function say(s, small) { const e = $('#msg'); e.classList.remove('go'); e.textContent = s; if (small) { const k = document.createElement('small'); k.textContent = small; e.append(k); } void e.offsetWidth; e.classList.add('go'); }
  // c: { me, op, ai, th, win(), lose(), quit() }
  function startMatch(c) {
    ctx = c; save.last = c.me; store(); view.theme = c.th; view.resize(); view.reset(); hold = slow = 0;
    for (const i of [c.me, c.op]) if (ART[i] && ART[i].cut) new Image().src = ART[i].cut;
    Draw.load(c.me); Draw.load(c.op); m = new Match({ ids: [c.me, c.op], ai: [null, c.net ? null : c.ai], stick: true, net: c.net, first: c.first }); release(); ui.replaceChildren(); hud.hidden = false; cut.replaceChildren();
    $('#n0').textContent = CHARS[c.me].name; $('#n1').textContent = CHARS[c.op].name; $('#ultname').innerHTML = CHARS[c.me].ult.replace(/^(.{2,3}?)(..)$/, '$1<br>$2'); hudUp(); running = true; Music.play('match'); Music.level(1); say('開打!', HINTS[m.server]);
  }
  const P = ['0', '15', '30', '40'];
  function hudUp() { for (const i of [0, 1]) { $('#p' + i).textContent = P[m.pts[i]]; $('#g' + i).textContent = '●'.repeat(m.games[i]) + '○'.repeat(Math.max(0, m.need - m.games[i])); $('#m' + i).style.width = m.p[i].meter + '%'; } const u = $('#ult'), p = m.p[0]; u.className = p.armed ? 'armed' : p.meter >= 100 ? 'ready' : ''; hitFace(); }
  // 打擊鍵:輪到發球、可以殺球、完美時機都直接顯示在按鍵上
  function hitFace() {
    const p = m.p[0], serve = m.state === 'serve' && m.server === 0, mine = m.state === 'rally' && m.ball.last === 1 && p.meet, kill = mine && m.ball.chance && !p.armed, now = mine && !p.swing && m.pred && !m.pred.out && Math.abs(p.meet.t - m.now) < perfectWin(p);
    const f = (kill ? 'kill' : '') + (now ? ' now' : '') + (hitBtn.classList.contains('on') ? ' on' : ''), t = serve ? '發球' : kill ? '殺球!' : '打擊'; if (f + t === face) return; face = f + t; hitBtn.className = f.trim(); hitBtn.textContent = t;
  }
  const over = (p, s, col, n) => view.text(p.x, p.z, s, col, n, p.id);
  function events() {
    for (const e of m.ev) {
      const p = e.side !== undefined ? m.p[e.side] : null; if (m.net && room) { const g = m.pack(e); if (g) room.link.send(g); }
      if (e.t === 'hit') {
        const me = e.side === 0; view.impact(e, p); if (e.smash || e.ult) view.trail = [];
        // 擊中瞬間停格,打得越好停越久;殺球再接一小段慢動作
        hold = e.smash ? (e.perfect ? .15 : .12) : e.ult ? .1 : me ? (e.perfect ? .075 : .045) : .025; slow = e.smash ? .28 : 0; if (m.net && me) m.waitFor(hold, e.smash || e.ult ? hold : .025);
        if (e.smash) { SFX.smash(e.perfect); Music.duck(); } else SFX.hit(e.q); if (e.ult) SFX.boom();
        if (me) buzz(e.smash || e.ult ? 45 : e.perfect ? 22 : 12);
        if (me && !e.ult) e.smash ? over(p, e.perfect ? '完美殺球!' : '殺球!', '#ffc531', 38) : over(p, e.perfect ? '完美!' : e.q > .6 ? '不錯' : '勉強', e.perfect ? '#7dff5a' : '#fff8e7', e.perfect ? 30 : 24);
        if (!me && m.ball.chance) { SFX.chance(); if (m.rally > 1 && e.kind) over(p, e.kind === 'lob' ? '高吊球!' : '弱球!', '#ffc531'); }
      }
      if (e.t === 'swing' && e.side === 0) SFX.swing();
      if (e.t === 'block') over(p, '擋回來了!', '#6fd3ff');
      if (e.t === 'bounce') { const k = m.ball.kind === 'smash' && m.ball.bounces === 1; k ? SFX.thud() : SFX.bounce(); view.burst(e.x, .1, e.z, '#f6d7a5', k ? 18 : 6); if (k) { view.shake = Math.max(view.shake, 8); for (const r of [2.4, 4.2]) view.add({ k: 'r', x: e.x, y: 0, z: e.z, r, col: '#ffc531', life: r / 10 }); } }
      if (e.t === 'eggbreak') { view.burst(e.x, .1, e.z, '#ffc531', 10); view.text(e.x, e.z, '假的!', '#fff3d6'); }
      if (e.t === 'ult') { showCut(e.id, e.side); view.power(p); Music.ult(); }
      if (e.t === 'quake') { view.shake = 26; SFX.boom(); }
      if (e.t === 'knock') { over(p, '轟退!', '#6fd3ff'); view.shake = 12; }
      if (e.t === 'whiff') { over(p, e.how === 'dive' ? '撲空!' : '揮空!', '#ffb3a8'); if (e.side) { SFX.swing(); view.burst(p.x, 2.6, p.z, '#9fe0ff', 7); } }
      if (e.t === 'early' && e.side === 0) over(p, '太早', '#ffb3a8');
      if (e.t === 'dive') over(p, '撲救!', '#ffc531');
      if (e.t === 'chicksave') { SFX.cluck(); view.text(e.x, e.z, '嘰!救到了', '#ffd93b'); }
      if (e.t === 'point') { (e.side === 0 ? SFX.win : SFX.lose)(); say(e.match ? (e.side === 0 ? '勝利!' : '落敗…') : e.game ? (e.side === 0 ? '拿下一局' : '丟掉一局') : e.why === 'out' ? '出界!' : e.side === 0 ? (e.smash ? '殺球得分!' : '得分!') : '失分', e.golden ? '40 平,下一球決勝' : ''); if (!e.match) Music.play(e.golden || [0, 1].some(i => m.pts[i] === 3 && m.games[i] === m.need - 1) ? 'clutch' : 'match'); }
      if (e.t === 'over') { running = false; Music.play('menu'); hud.hidden = true; const c = ctx; if (e.side === 0) SFX.crow(); (e.side === 0 ? c.win : c.lose)(); }
    }
    m.ev.length = 0;
  }
  // 大絕小圖:從出招那一側的場邊滑進來,球場一直看得到
  function showCut(id, side) {
    const d = document.createElement('div'), k = side ? 'op' : 'me', old = cut.querySelector('.' + k); if (old) old.remove();
    d.className = 'cut ' + k; d.style.setProperty('--c', Draw.COL[id][3]); d.innerHTML = `<i><img src="${ART[id] && ART[id].cut || portrait(id)}" alt=""></i><b>${CHARS[id].ult}!</b>`;
    cut.append(d); setTimeout(() => d.remove(), 1300); id === 'rooster' ? SFX.crow() : SFX.cluck();
  }
  function frame(t) {
    const far = m && m.net && room, dt = Math.min(far ? .3 : .05, (t - prev) / 1000 || 0); prev = t; // 連線時畫面卡頓要追上進度,不然兩邊會差一截
    if (room) { if (far) m.rtt = room.link.delay; if (t > (room.tick || 0)) { room.tick = t + 500; netLine(); notice(); } }
    if (running && m) {
      if (far && room.paused); // 朋友暫停,一起停
      else if (hold > 0) { hold -= dt; if (far && hold < 0) acc -= hold; }
      else { acc += dt * (slow > 0 ? .5 : 1); slow -= dt; while (acc >= 1 / 120 && running && hold <= 0) { m.step(1 / 120); acc -= 1 / 120; if (m.ev.length) events(); } }
      view.held = hold > 0; hudUp(); view.draw(m, dt);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- 操作:左手搖桿跑位,右手點擊擊球 ---------- */
  const stick = $('#stick'), knob = $('#knob'), hitBtn = $('#hit'), SR = 46;
  let sp = null, hp = null; const keys = new Set();
  // 搖桿向量:中間一小圈不動作,推到底是全速
  function steer(dx, dy) {
    const l = Math.hypot(dx, dy) || 1, r = Math.min(1, l / SR), v = r < .18 ? 0 : Math.min(1, (r - .18) / .6), p = m.p[0];
    p.mx = dx / l * v; p.mz = -dy / l * v; knob.style.transform = `translate(${dx / l * r * SR}px,${dy / l * r * SR}px)`;
  }
  function stickOff() { sp = null; stick.classList.remove('on'); stick.style.left = stick.style.top = ''; knob.style.transform = ''; if (m) { m.p[0].mx = m.p[0].mz = 0; keyMove(); } }
  function hitOff() { hp = null; hitBtn.classList.remove('on'); if (m) m.p[0].drag = null; }
  function release() { keys.clear(); stickOff(); hitOff(); }
  function press() { hitBtn.classList.add('on'); m.press(0); }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); wake(); if (!running) return; const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < r.width / 2) {
      if (sp) return; m.tap(0);
      // 手指按在哪,搖桿就出現在哪(不超出畫面)
      const cx = Math.max(66, Math.min(r.width / 2, x)), cy = Math.min(r.height - 66, y); sp = { id: e.pointerId, x: r.left + cx, y: r.top + cy };
      stick.style.left = cx + 'px'; stick.style.top = cy + 'px'; stick.classList.add('on'); steer(e.clientX - sp.x, e.clientY - sp.y);
    } else { if (hp) hitOff(); hp = { id: e.pointerId, x: e.clientX }; press(); }
    try { cv.setPointerCapture(e.pointerId); } catch (x) { }
  });
  cv.addEventListener('pointermove', e => {
    if (!running) return;
    if (sp && e.pointerId === sp.id) steer(e.clientX - sp.x, e.clientY - sp.y);
    if (hp && e.pointerId === hp.id) { const dx = e.clientX - hp.x; if (Math.abs(dx) > 14) m.p[0].drag = Math.max(-1, Math.min(1, dx / 50)); }
  });
  const end = e => { if (sp && e.pointerId === sp.id) stickOff(); if (hp && e.pointerId === hp.id) hitOff(); };
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(k, end);
  $('#app').addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  const fire = e => { e.preventDefault(); wake(); if (running && m.useUlt(0)) hudUp(); };
  $('#ult').addEventListener('pointerdown', fire);
  // 電腦鍵盤:方向鍵或 WASD 移動,空白鍵擊球,X 大絕
  const KM = { ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, 1], w: [0, 1], ArrowDown: [0, -1], s: [0, -1] }, kn = e => e.key.length === 1 ? e.key.toLowerCase() : e.key;
  function keyMove() { if (!m || sp) return; let x = 0, z = 0; for (const k of keys) { x += KM[k][0]; z += KM[k][1]; } x = Math.sign(x); z = Math.sign(z); const l = Math.hypot(x, z) || 1; m.p[0].mx = x / l; m.p[0].mz = z / l; }
  addEventListener('keydown', e => { if (!running || e.repeat) return; const k = kn(e); if (KM[k]) { e.preventDefault(); keys.add(k); keyMove(); } if (k === ' ') { e.preventDefault(); wake(); m.press(0); } if (k === 'x' || k === 'Enter') fire(e); });
  addEventListener('keyup', e => { if (keys.delete(kn(e)) && running) keyMove(); });
  addEventListener('blur', release);
  addEventListener('resize', () => { view.resize(); if (m && !running) view.draw(m, 0); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running) pause(); if (room && !document.hidden) { room.link.wake(); awake(); } if (ac) document.hidden ? ac.suspend() : ac.resume(); });

  /* ---------- 畫面 ---------- */
  let acts = {};
  function screen(cls, html, a) { acts = a || {}; ui.innerHTML = `<div class="scr ${cls}">${html}</div>`; }
  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; wake(); SFX.ui(); if (b.dataset.act === 'pause') return pause(); const f = acts[b.dataset.act]; if (f) f(b.dataset.v); });
  const btn = (act, txt, cls, sub, v) => `<button class="btn ${cls || ''}" data-act="${act}" ${v !== undefined ? `data-v="${v}"` : ''}>${txt}${sub ? `<small>${sub}</small>` : ''}</button>`;
  const img = id => `<img src="${portrait(id)}" alt="${CHARS[id].name}">`;

  function pause() {
    if (!running) return; running = false; release(); Music.level(.35); const far = m.net && room; if (far) room.link.send({ t: 'pause', on: 1 });
    screen('dim', `<h2>暫停中</h2>${far ? '<p>朋友會等你回來。</p>' : ''}${btn('go', '繼續比賽', 'gold mid')}<div class="row">${btn('music', save.music ? '關閉音樂' : '開啟音樂', 'sub mid')}${btn('mute', save.mute ? '開啟音效' : '關閉音效', 'sub mid')}</div>${canBuzz ? btn('vibe', save.vibe ? '關閉震動' : '開啟震動', 'sub mid') : ''}${btn('quit', far ? '離開對戰' : '放棄這場', 'sub mid')}`, {
      go: () => { ui.replaceChildren(); running = true; Music.level(1); if (far) room.link.send({ t: 'pause', on: 0 }); }, music: () => { save.music = !save.music; store(); Music.enable(save.music); running = true; pause(); }, mute: () => { save.mute = !save.mute; store(); running = true; pause(); }, vibe: () => { save.vibe = !save.vibe; store(); buzz(30); running = true; pause(); }, quit: () => { hud.hidden = true; cut.replaceChildren(); Music.play('menu'); Music.level(1); ctx.quit(); } });
  }
  function title() {
    const done = save.stage >= STAGES.length;
    screen('title', `<h1>野雞網球隊</h1><div class="menu">${btn('story', '劇情模式', '', done ? '已破關,可以重新挑戰' : save.stage ? `第 ${save.stage + 1} 關:對戰${CHARS[STAGES[save.stage].id].name}` : '拯救農場,奪下雞王盃')}${btn('single', '單打', 'blue', '自由挑選選手、對手和球場')}${btn('cup', '8 強賽', 'gold', save.cups ? `三連勝奪冠,已奪冠 ${save.cups} 次` : '三連勝就是冠軍')}${btn('friend', '跟朋友對打', 'green', '兩支手機連線,傳連結就能打')}</div>`, { friend: () => friend(), story: done ? storyDone : save.stage ? storyMap : () => cards(INTRO, storyMap), single: () => single(), cup: () => pick('8 強賽:選你的選手', ids, cupStart, title) });
    if (SA.story4) ui.firstChild.style.backgroundImage = `linear-gradient(transparent 45%,rgba(36,19,12,.88)),url(${SA.story4})`;
  }
  function cards(list, next) {
    const last = list === ENDING ? '回主選單' : '出發';
    let i = 0; const show = () => { const [k, t] = list[i]; screen('story', `<div class="pic"></div><div class="txt"><p>${t}</p><div class="row">${i < list.length - 1 ? btn('skip', '略過', 'sub mid') : ''}${btn('next', i < list.length - 1 ? '下一頁' : last, 'gold mid')}</div></div>`, { next: () => ++i < list.length ? show() : next(), skip: next }); if (SA[k]) ui.querySelector('.pic').style.backgroundImage = `url(${SA[k]})`; };
    list.forEach(l => { if (SA[l[0]]) new Image().src = SA[l[0]]; }); show();
  }
  const info = id => { const c = CHARS[id], b = (n, v) => `<span>${n}</span><div><i style="width:${Math.round(v * 100)}%"></i></div>`; return `<h3>${c.name}<em>${c.role}</em></h3><div class="st">${b('速度', c.spd / 7.6)}${b('力量', c.pow)}${b('控球', c.ctl)}${b('範圍', c.reach / 1.8)}</div><p><b>${c.ult}</b>:${c.desc}</p>`; };
  function pick(head, open, next, back) {
    let cur = open.includes(save.last) ? save.last : open[0];
    const show = () => screen('', `<h2>${head}</h2><div class="grid">${ids.map(i => `<button class="card ${i === cur ? 'on' : ''}" data-act="sel" data-v="${i}" ${open.includes(i) ? '' : 'disabled'}>${img(i)}${open.includes(i) ? CHARS[i].name : '未加入'}</button>`).join('')}</div><div class="info">${info(cur)}</div><div class="row push">${btn('back', '返回', 'sub mid')}${btn('ok', '選這隻', 'gold mid')}</div>`, { sel: v => { cur = v; show(); }, ok: () => next(cur), back });
    show();
  }
  function versus(c, head, quote, back) {
    const o = CHARS[c.op]; Draw.load(c.me); Draw.load(c.op);
    screen('', `<h2>${head}</h2><div class="vs"><div>${img(c.me)}${CHARS[c.me].name}</div><span>VS</span><div>${img(c.op)}${o.name}</div></div>${quote ? `<div class="info"><p>${o.name}:${quote}</p></div>` : ''}<div class="info"><h3>怎麼打</h3><p><b>左手</b>:按住左半邊推搖桿,前後左右跑位。</p><p><b>右手</b>:跑到光圈旁,外圈縮到內圈時點「打擊」,就是「完美」。擊球時搖桿往左或右推,可以控制方向。</p><p><b>殺球</b>:對手打出高吊球或弱球時,按鍵會變成「殺球!」,抓準時機點下去,就會跳起來重砲反擊。</p><p>集滿黃色能量後,點「打擊」上方的按鈕放大絕。</p><p><b>小心${o.ult}</b>:${o.tip}。</p></div><div class="row push">${btn('back', '返回', 'sub mid')}${btn('go', '上場', 'mid')}</div>`, { go: () => startMatch(c), back });
  }
  function result(win, head, text, html, a) { screen('dim', `<h2 style="font-size:40px;color:${win ? 'var(--gold)' : '#ffb3a8'}">${head}</h2><p>${text}</p><p>最長來回 ${m.longest} 拍,完美擊球 ${m.p[0].perfects} 次,殺球 ${m.p[0].smashes} 次</p>${html}`, a); }

  /* 劇情模式 */
  const team = () => ['rooster', ...STAGES.slice(0, save.stage).map(s => s.id)];
  function storyMap() {
    if (save.stage >= STAGES.length) return storyDone();
    const n = save.stage, s = STAGES[n];
    pick(`第 ${n + 1} 關 / 共 ${STAGES.length} 關,派誰上場?`, team(), me => {
      const c = { me, op: s.id, ai: s.ai, th: s.th, quit: storyMap };
      c.win = () => { save.stage = n + 1; store(); result(true, '勝利!', `${CHARS[s.id].name}:「${s.b}」`, `<div class="vs" style="grid-template-columns:1fr">${img(s.id)}</div><p><b>${CHARS[s.id].name}加入了野雞網球隊!</b></p>${btn('n', n + 1 < STAGES.length ? '下一關' : '前往頒獎典禮', 'gold mid')}`, { n: () => n + 1 < STAGES.length ? storyMap() : cards(ENDING, title) }); };
      c.lose = () => result(false, '再來一次!', `破解${CHARS[s.id].ult}:${CHARS[s.id].tip}。`, btn('r', '重新挑戰', 'gold mid') + btn('b', '換隻雞', 'sub mid'), { r: () => startMatch(c), b: storyMap });
      versus(c, `${THEMES[s.th].name}`, s.a, storyMap);
    }, title);
  }
  function storyDone() { screen('dim', `<h2>農場已經得救了</h2><p>重新開始會清除劇情進度,單打和 8 強賽不受影響。</p>${btn('e', '重看結局', 'gold mid')}${btn('r', '從第一關重新開始', 'mid')}${btn('b', '返回', 'sub mid')}`, { e: () => cards(ENDING, title), r: () => { save.stage = 0; store(); cards(INTRO, storyMap); }, b: title }); }

  /* 單打 */
  let so = { ai: .5, th: 'farm' };
  function single() {
    pick('單打:選你的選手', ids, me => pick('選對手', ids, op => {
      const seg = (k, l) => `<div class="row seg">${l.map(([v, t]) => `<button data-act="${k}" data-v="${v}" class="${String(so[k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
      const show = () => screen('', `<h2>比賽設定</h2><p>對手強度</p>${seg('ai', [[.25, '輕鬆'], [.5, '普通'], [.85, '凶猛']])}<p>球場</p>${seg('th', Object.entries(THEMES).map(([k, v]) => [k, v.name]))}<div class="row push">${btn('back', '返回', 'sub mid')}${btn('ok', '下一步', 'gold mid')}</div>`, {
        ai: v => { so.ai = +v; show(); }, th: v => { so.th = v; show(); }, back: single, ok: () => {
          const c = { me, op, ai: so.ai, th: so.th, quit: title }, again = btn('r', '再打一場', 'gold mid') + btn('s', '換選手', 'sub mid') + btn('b', '回主選單', 'sub mid'), a = { r: () => startMatch(c), s: single, b: title };
          c.win = () => result(true, '勝利!', `${CHARS[op].name}被打到掉毛。`, again, a); c.lose = () => result(false, '落敗…', `下次記得:${CHARS[op].tip}。`, again, a); versus(c, '單打', '', show);
        } }); show();
    }, single), title);
  }

  /* 8 強賽 */
  const RN = ['8 強', '4 強', '決賽'], RA = [.35, .58, .8], RT = ['farm', 'market', 'oven'];
  const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
  function cupStart(me) { const f = shuf([me, ...shuf(ids.filter(i => i !== me)).slice(0, 7)]); bracket({ me, rounds: [f], r: 0 }); }
  function bracket(k) {
    const N = i => CHARS[i].name;
    const body = k.rounds.map((f, r) => { const nx = k.rounds[r + 1]; let s = `<h3>${RN[r]}</h3>`; for (let i = 0; i < f.length; i += 2) { const c = x => (x === k.me ? 'me ' : '') + (nx && !nx.includes(x) ? 'l' : ''); s += `<div class="mt"><span class="${c(f[i])}">${N(f[i])}</span><b>VS</b><span class="${c(f[i + 1])}">${N(f[i + 1])}</span></div>`; } return s; }).reverse().join('');
    const f = k.rounds[k.r], at = f.indexOf(k.me), op = f[at ^ 1];
    screen('', `<h2>雞王盃 ${RN[k.r]}</h2><p>下一場:${N(k.me)}對${N(op)}</p><div class="brk">${body}</div><div class="row push">${btn('b', '退賽', 'sub mid')}${btn('g', '準備上場', 'gold mid')}</div>`, { b: title, g: () => {
      const c = { me: k.me, op, ai: RA[k.r], th: RT[k.r], quit: title };
      c.win = () => { if (k.r === 2) { save.cups++; store(); result(true, '雞王誕生!', `${N(k.me)}三連勝,捧起雞王盃!`, `${SA.story3 ? `<img src="${SA.story3}" alt="雞王盃" style="width:100%;max-height:44vh;object-fit:cover">` : ''}${btn('b', '回主選單', 'gold mid')}`, { b: title }); return; }
        const nx = []; for (let i = 0; i < f.length; i += 2) nx.push(i === (at & ~1) ? k.me : f[i + (Math.random() < .5 ? 0 : 1)]); k.rounds.push(nx); k.r++; result(true, '晉級!', `下一站:${RN[k.r]}`, btn('n', '看對戰表', 'gold mid'), { n: () => bracket(k) }); };
      c.lose = () => result(false, `止步 ${RN[k.r]}`, `破解${CHARS[op].ult}:${CHARS[op].tip}。`, btn('r', '重新報名', 'gold mid') + btn('b', '回主選單', 'sub mid'), { r: () => cupStart(k.me), b: title });
      versus(c, `雞王盃 ${RN[k.r]}`, '', () => bracket(k));
    } });
  }

  /* ---------- 跟朋友對打 ---------- */
  let lock = null;
  async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } catch (e) { } } // 等朋友的時候不要讓螢幕關掉
  const notice = () => { const e = $('#wait'), r = room, s = !r || r.view !== 'match' ? '' : r.lost && performance.now() - r.lostAt > 15000 ? '朋友還沒回來,想離開請按右上角的暫停' : r.paused ? (r.lost ? '朋友離開畫面了,等候回來…' : '朋友暫停中…') : r.lost ? '朋友斷線了,等候連回來…' : ''; e.hidden = !s; if (e.textContent !== s) e.textContent = s; };
  function netLine() {
    const e = $('#net'); if (!e || !room) return; const l = room.link, v = l.via(), ms = Math.round(l.rtt || 0), wait = performance.now() - room.since; let s;
    if (!l.peer) s = !l.online ? (wait > 9000 ? '連不上網路,請檢查網路,或換成手機行動網路再試。' : '正在連上網路…') : room.host ? '房間開好了,等朋友加入。這個畫面要開著。' : wait > 5000 ? '還沒找到房主。請朋友打開遊戲、停在房間畫面。' : '正在找房主…';
    else s = room.lost ? '朋友斷線了,等候連回來…' : v && v.rtc && l.rtt !== null ? `兩支手機已直接連線,訊息來回 ${ms} 毫秒。` : performance.now() - room.met < 6000 || l.rtt === null ? '連上朋友了!' : `已連線(經轉接站,會慢一點),訊息來回 ${ms} 毫秒。兩人連同一個 Wi-Fi 通常會更順。`;
    if (e.textContent !== s) e.textContent = s;
  }
  function friend(note) {
    const join = () => { const c = Net.clean($('#code').value); c ? enter(c, false) : friend('房號是 6 碼英文和數字,請再看一次。'); };
    screen('', `<h2>跟朋友對打</h2><p>兩個人各用一支手機,連上網路就能對打,不用註冊。</p>${note ? `<div class="info"><p><b>${note}</b></p></div>` : ''}${btn('mk', '開房間', 'gold', '把連結傳給朋友,點開就能加入')}<div class="info"><h3>朋友已經開好房間</h3><p>點朋友傳來的連結,或在這裡輸入房號。</p><form class="join"><input id="code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="6 碼房號" aria-label="房號"><button type="button" class="btn blue mid" data-act="jn">加入</button></form></div><div class="info"><p>兩支手機會直接互傳資料,彼此的網路位址(IP)對方看得到,請只和認識的人對打。</p></div><div class="row push">${btn('b', '返回', 'sub mid')}</div>`, { mk: () => enter(Net.code(), true), jn: join, b: title });
    ui.querySelector('form').addEventListener('submit', e => { e.preventDefault(); wake(); join(); });
  }
  // 進房間:host 是開房間的人
  function enter(code, host) {
    if (room) { room.link.close(); room = null; }
    const r = room = { code, host, me: { id: ids.includes(save.last) ? save.last : 'rooster', ready: false }, op: null, th: so.th, view: 'lobby', note: '', lost: false, paused: false, since: performance.now() }, on = f => (...a) => { if (room === r) f(...a); }, out = s => () => { leave(); friend(s); };
    try { host ? sessionStorage.setItem('room', code) : sessionStorage.removeItem('room'); } catch (e) { } history.replaceState(null, '', location.pathname + (host ? '' : '?r=' + code)); awake();
    const stop = () => { r.link.state = null; r.lost = r.paused = false; if (r.view === 'match') { running = false; release(); hud.hidden = true; cut.replaceChildren(); Music.play('menu'); Music.level(1); } notice(); };
    r.link = new Net.Link(code, host, {
      peer: on(() => { stop(); r.met = performance.now(); r.op = { id: '', ready: false }; r.me.ready = false; r.note = ''; tell(); if (r.view !== 'pick') lobby(); }),
      msg: on(o => {
        if (o.t === 'me' && ids.includes(o.id)) { r.op = { id: o.id, ready: !!o.ready }; Draw.load(o.id); if (!host && Object.keys(THEMES).includes(o.th)) r.th = o.th; if (r.view === 'lobby') lobby(); if (r.view === 'result') after(); go(); }
        else if (o.t === 'start' && !host && r.op) begin(o.first ? 1 : 0);
        else if (o.t === 'pause') { r.paused = !!o.on; notice(); }
        else if (m && m.net && r.view === 'match') try { m.recv(o); } catch (e) { console.warn(e); }
      }),
      state: on(a => { if (m && m.net && r.view === 'match' && Array.isArray(a)) m.see(a); }),
      lost: on(v => { r.lost = v; r.lostAt = performance.now(); notice(); r.view === 'lobby' ? lobby() : netLine(); }),
      bye: on(() => { stop(); r.op = null; r.me.ready = false; if (!host) return out('房主離開了,這個房間已經關閉。')(); r.note = '朋友離開了,房間還開著,可以再傳連結給朋友。'; if (r.view !== 'pick') lobby(); }),
      full: on(out('這個房間已經有兩個人了。')), old: on(out('兩支手機的遊戲版本不同,請都重新整理網頁再試。')), fail: on(out('這個瀏覽器不支援連線對打,請改用 Chrome 或 Safari 開啟。')),
    });
    lobby();
  }
  function leave() { if (room) { room.link.close(); room = null; } try { sessionStorage.removeItem('room'); } catch (e) { } history.replaceState(null, '', location.pathname); if (lock) lock.release().catch(() => { }), lock = null; notice(); title(); }
  const tell = () => room.link.send({ t: 'me', id: room.me.id, ready: room.me.ready, th: room.th });
  function lobby() {
    const r = room, op = r.op && r.op.id ? r.op : null; r.view = 'lobby';
    const who = (p, n) => `<div>${img(p.id)}${CHARS[p.id].name}<em class="${p.ready ? 'ok' : ''}">${n}${p.ready ? ' 準備好了' : ''}</em></div>`, url = `${location.origin}${location.pathname}?r=${r.code}`, text = `來跟我打「野雞網球隊」!點開連結就能對戰,房號 ${r.code}`;
    const copy = async () => { let ok = false; try { await navigator.clipboard.writeText(text + '\n' + url); ok = true; } catch (e) { const t = document.createElement('textarea'); t.value = text + '\n' + url; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch (x) { } t.remove(); } r.note = ok ? '已複製邀請連結,貼給朋友就可以了。' : '沒辦法自動複製,請把房號告訴朋友。'; if (r.view === 'lobby') lobby(); };
    screen('', `<h2>房號<b class="code">${r.code}</b></h2><div class="vs">${who(r.me, '我')}<span>VS</span>${op ? who(op, '朋友') : `<div class="none">${r.op ? '連線中…' : r.host ? '等朋友加入' : '找房主中'}</div>`}</div><p id="net"></p>${r.note ? `<div class="info"><p><b>${r.note}</b></p></div>` : ''}`
      + (op && !(r.host && r.lost) ? `${btn('ok', r.me.ready ? '取消準備' : '準備好了', r.me.ready ? 'sub mid' : 'gold mid', r.me.ready ? '等朋友按「準備好了」' : op.ready ? '朋友準備好了,就等你' : '')}` : r.host ? `<div class="row">${btn('share', '傳連結給朋友', 'gold mid')}${btn('copy', '複製連結', 'sub mid')}</div>` : '')
      + (r.host ? `<div class="row seg">${Object.entries(THEMES).map(([k, v]) => `<button data-act="th" data-v="${k}" class="${r.th === k ? 'on' : ''}">${v.name}</button>`).join('')}</div>` : op ? `<p>球場:${THEMES[r.th].name}(房主選的)</p>` : '')
      + `<div class="info"><p>打得勉強或撲救時,會回出高吊球或弱球,對方就能<b>殺球</b>。來回越多球越快,雙方的雞也會越喘。</p></div><div class="row push">${btn('b', '離開', 'sub mid')}${btn('swap', '換選手', 'sub mid')}</div>`, {
      share: () => { if (!navigator.share) return copy(); navigator.share({ title: '野雞網球隊', text, url }).catch(e => { if (e.name !== 'AbortError') copy(); }); }, copy, b: leave,
      th: v => { r.th = so.th = v; tell(); lobby(); }, ok: () => { r.me.ready = !r.me.ready; r.note = ''; tell(); lobby(); go(); },
      swap: () => { r.view = 'pick'; if (r.me.ready) { r.me.ready = false; tell(); } pick('選你的選手', ids, id => { r.me.id = save.last = id; store(); if (r.link.peer) tell(); lobby(); }, lobby); } });
    netLine();
  }
  // 兩邊都準備好,由房主決定誰先發球
  function go() { const r = room; if (!r.host || r.view !== 'lobby' || !r.me.ready || !r.op || !r.op.ready) return; const f = Math.random() < .5 ? 0 : 1; r.link.send({ t: 'start', first: 1 - f }); begin(f); }
  function begin(first) {
    const r = room, end = won => () => { r.link.state = null; r.view = 'result'; r.won = won; r.score = `${CHARS[r.me.id].name} ${m.games[0]} 比 ${m.games[1]} ${CHARS[r.op.id].name}`; notice(); after(); }; r.view = 'match'; r.me.ready = r.op.ready = r.paused = false; r.note = '';
    startMatch({ me: r.me.id, op: r.op.id, th: r.th, net: true, first, win: end(true), lose: end(false), quit: leave }); r.link.state = () => m.pose();
  }
  function after() {
    const r = room, back = ready => () => { r.me.ready = ready; tell(); lobby(); go(); };
    result(r.won, r.won ? '你贏了!' : '這場輸了', r.score, btn('r', '再打一場', 'gold mid', r.op && r.op.ready ? '朋友準備好了,就等你' : '') + btn('s', '回房間換選手', 'sub mid') + btn('b', '離開', 'sub mid'), { r: back(true), s: back(false), b: leave });
  }

  window.__game = { get room() { return room; }, get m() { return m; }, view, startMatch, events, title, save, sfx: SFX, set running(v) { running = v; } };
  title(); requestAnimationFrame(frame);
  { const q = new URLSearchParams(location.search).get('r'), c = Net.clean(q); let mine = ''; try { mine = Net.clean(sessionStorage.getItem('room')); } catch (e) { } if (c) enter(c, false); else if (q) friend('邀請連結不完整,請朋友再傳一次,或直接輸入房號。'); else if (mine) enter(mine, true); } // 點邀請連結進來,或房主的網頁被重新載入
})();
