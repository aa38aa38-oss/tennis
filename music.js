// 熱血配樂:全部即時合成(鼓、破音吉他、貝斯、主旋律),沒有音檔也沒有版權問題
(function () {
  'use strict';
  const hz = n => 440 * Math.pow(2, (n - 69) / 12), _ = null;
  // 每首:bpm、根音走向(每小節一個)、8 分音符旋律(每小節 8 格)、鼓的強度
  const SONGS = {
    menu: { bpm: 126, drive: .55, roots: [45, 41, 48, 43], lead: [
      [69, _, 72, _, 76, _, 74, 72], [72, _, 69, _, 65, _, 69, _], [67, _, 72, _, 76, _, 79, _], [74, _, _, 71, 74, _, 76, _]] },
    match: { bpm: 152, drive: .85, roots: [45, 45, 41, 43, 45, 45, 41, 40], lead: [
      [69, 69, _, 72, _, 74, 76, _], [76, _, 74, 72, 74, _, 69, _], [72, 72, _, 69, _, 72, 77, _], [76, _, 74, _, 71, _, 74, _],
      [81, _, 79, 76, _, 74, 76, _], [79, _, 76, 74, 76, _, 72, _], [77, _, 76, 74, 72, _, 74, _], [76, _, 76, 80, _, 83, _, 80]] },
    clutch: { bpm: 174, drive: 1, roots: [48, 44, 46, 48, 48, 44, 46, 43], lead: [
      [72, 75, 79, 75, 72, 75, 79, 82], [80, _, 79, 75, 72, _, 75, _], [77, _, 74, 77, 82, _, 81, 77], [79, _, _, 79, 82, _, 84, _],
      [84, _, 82, 79, _, 75, 79, _], [80, _, 84, _, 82, 80, 79, _], [77, 79, 82, _, 86, _, 82, _], [83, _, 79, _, 83, _, 86, _]] },
  };
  let ac, master, bus, dist, noise, timer, song = '', want = 'menu', step = 0, next = 0, on = true, level = 1;

  function setup(ctx) {
    ac = ctx; master = ac.createGain(); master.gain.value = 0;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; master.connect(comp).connect(ac.destination);
    bus = ac.createGain(); bus.connect(master);
    const ws = ac.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 9); } ws.curve = cv;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 130; const g = ac.createGain(); g.gain.value = .15;
    dist = ac.createGain(); dist.connect(ws).connect(lp).connect(hp).connect(g).connect(bus);
    noise = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function osc(type, f, t, len, v, out, f2) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.setValueAtTime(v, t + len * .6); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(out || bus); o.start(t); o.stop(t + len + .02); }
  function hiss(t, len, v, freq, type) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = type || 'highpass'; f.frequency.value = freq; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(f).connect(g).connect(bus); s.start(t, Math.random() * .1); s.stop(t + len); }
  const kick = t => osc('sine', 165, t, .16, .75, bus, 42), snare = (t, v) => { hiss(t, .17, .42 * v, 1500); osc('triangle', 230, t, .1, .3 * v, bus, 130); };

  // 一格 = 16 分音符
  function tick(S, i, t) {
    const L = S.roots.length, bar = Math.floor(i / 16) % L, s = i % 16, d16 = 15 / S.bpm, root = S.roots[bar], hot = S.drive > .7;
    if (s % 8 === 0 || (hot && (s === 6 || s === 10)) || (S.drive === 1 && s % 4 === 0)) kick(t);
    if (s % 8 === 4) snare(t, 1);
    if (bar === L - 1 && s >= 12) snare(t, .45 + (s - 12) * .15);
    if (s % 2 === 0) hiss(t, s % 4 === 2 ? .09 : .04, .13, 7500); else if (hot) hiss(t, .025, .06, 8500);
    if (i % (16 * L) === 0) hiss(t, .5, .3, 4200);
    if (s % 2 === 0) osc('sawtooth', hz(root - 12 + (s === 14 ? 7 : 0)), t, d16 * 1.7, .2);
    const chug = hot ? [0, 2, 3, 6, 8, 10, 11, 14] : [0, 6, 8, 14];
    if (chug.includes(s)) { const len = s % 8 === 0 ? d16 * 2 : d16 * 1.1; for (const k of [0, 7, 12]) osc('sawtooth', hz(root + k), t, len, .22, dist); }
    if (s % 2 === 0) { const n = S.lead[bar % S.lead.length][s / 2]; if (n && (hot || i % 128 >= 64)) { osc('square', hz(n), t, d16 * 2.2, .085); osc('sawtooth', hz(n) * 1.006, t, d16 * 2.2, .06); } }
  }
  function pump() {
    if (!ac || ac.state !== 'running') return;
    if (want !== song) { song = want; step = 0; next = ac.currentTime + .06; }
    if (next < ac.currentTime - .2) next = ac.currentTime + .05;
    while (next < ac.currentTime + .16) { if (on) tick(SONGS[song], step, next); next += 15 / SONGS[song].bpm; step++; }
  }
  const vol = (r) => { if (ac) master.gain.setTargetAtTime(on ? .42 * level : 0, ac.currentTime, r || .08); };
  window.Music = {
    SONGS,
    start(ctx) { if (!ac) { setup(ctx); timer = setInterval(pump, 40); } vol(); },
    play(n) { want = n; }, get song() { return want; },
    enable(v) { on = v; vol(); }, level(v) { level = v; vol(); },
    // 大絕:先壓低音樂,衝上去再炸開
    ult() {
      if (!ac || !on) return; const t = ac.currentTime, g = bus.gain; g.cancelScheduledValues(t); g.setValueAtTime(.25, t); g.setValueAtTime(.25, t + 1.25); g.linearRampToValueAtTime(1, t + 1.5);
      const x = ac.createGain(); x.gain.value = .5; x.connect(master); for (const [k, n] of [[0, 57], [.12, 60], [.24, 64], [.36, 69], [.5, 76]]) for (const m of [0, 7]) osc('sawtooth', hz(n + m), t + k, k === .5 ? .9 : .13, .16, x);
      osc('sawtooth', 90, t + .5, .9, .2, x, 900);
    },
    // 殺球:瞬間壓低音樂,讓擊球聲跳出來
    duck() { if (!ac || !on) return; const t = ac.currentTime, g = bus.gain; g.cancelScheduledValues(t); g.setValueAtTime(.3, t); g.setValueAtTime(.3, t + .18); g.linearRampToValueAtTime(1, t + .6); },
    // 測試用:離線算出一段,回傳音量
    async probe(name, sec) { const o = new OfflineAudioContext(1, 44100 * sec, 44100), keep = [ac, master, bus, dist, noise]; setup(o); master.gain.value = .42; let t = 0, i = 0; while (t < sec) { tick(SONGS[name], i++, t); t += 15 / SONGS[name].bpm; } [ac, master, bus, dist, noise] = keep; const b = (await o.startRendering()).getChannelData(0); let p = 0, e = 0; for (const v of b) { p = Math.max(p, Math.abs(v)); e += v * v; } return { peak: +p.toFixed(2), rms: +Math.sqrt(e / b.length).toFixed(3) }; },
  };
})();
