// 比賽核心:物理、計分、大絕、電腦對手。不碰畫面,可在 node 直接模擬。
// 座標(公尺):x 左右、y 高度、z 前後。side 0 = 玩家(z<0,畫面下方),side 1 = 對手(z>0)。
(function (root) {
  'use strict';
  const G = 14, HW = 4.1, HL = 11.9, NET = 1.0, R = 0.12, BACK = 12.6, HIGH = 2.6, JUMP = 3, SMASH = .5; // HIGH 站著搆得到的高度,JUMP 跳起來殺球的高度
  const OIL = 2, AIR = .65, SAVES = 1; // 大絕強度:炸雞的油漬留幾秒、暴肥雞把對手震離地面幾秒(少於 .5 幾乎沒感覺,超過 .8 對手就來不及跑)、小雞自動救幾球

  const CHARS = {
    rooster: { name: '公雞', role: '均衡主角', spd: 6.2, pow: .58, ctl: .60, reach: 1.25, ult: '破曉啼鳴', desc: '啼聲震暈對手,打出日出火球', tip: '被震暈時狂點螢幕可以提早醒來' },
    hen:     { name: '老母雞', role: '控球防守', spd: 6.1, pow: .45, ctl: .95, reach: 1.45, ult: '阿嬤碎念', desc: '碎念滿天飛,對手變超慢', tip: '打出「完美」就能擺脫碎念' },
    egg:     { name: '蛋雞', role: '技巧欺敵', spd: 6.3, pow: .45, ctl: .80, reach: 1.25, ult: '連環蛋', desc: '同時飛出三顆,只有一顆是真球', tip: '真球才有影子' },
    turkey:  { name: '火雞', role: '變化球', spd: 6.3, pow: .70, ctl: .60, reach: 1.45, ult: '烈焰開屏', desc: '尾羽遮住視線,球從火裡竄出', tip: '看地上的影子判斷落點' },
    chick:   { name: '小雞', role: '極速、力量弱', spd: 7.3, pow: .15, ctl: .60, reach: 1.00, ult: '嘰嘰大軍', desc: '小雞鋪滿後場,自動救一球', tip: '牠們回球很軟,等著殺球就對了' },
    fried:   { name: '炸雞', role: '快攻手', spd: 7.2, pow: .75, ctl: .45, reach: 1.25, ult: '熱油地獄', desc: '對方場地變油鍋,打滑 2 秒', tip: '提早移動、小幅修正' },
    roast:   { name: '烤雞', role: '旋轉球', spd: 6.5, pow: .68, ctl: .70, reach: 1.40, ult: '旋風烤爐', desc: '超大弧度的燙手球', tip: '落地後會反向轉彎' },
    muscle:  { name: '肌肉雞', role: '力量、偏慢', spd: 5.6, pow: 1.0, ctl: .50, reach: 1.45, ult: '蛋白質重砲', desc: '硬接會被連人帶拍轟退', tip: '用「完美」時機就能擋下' },
    fat:     { name: '暴肥雞', role: '範圍大、最慢', spd: 4.5, pow: .85, ctl: .50, reach: 1.80, ult: '泰山壓頂', desc: '落地引發地震,把對手震離地面', tip: '先站好位,在空中一樣能揮拍' },
  };

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const dirOf = s => s === 0 ? 1 : -1;
  // 連線用:球的狀態壓成一串數字,前後左右對調(每個人都看到自己在下方)
  const r3 = v => Math.round(v * 1000) / 1000, wire = b => [-b.x, b.y, -b.z, -b.vx, b.vy, -b.vz, -b.ax].map(r3);
  const unwire = (b, a) => { [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.ax] = a.map(v => +v || 0); return b; };

  function ballStep(b, dt) {
    b.vx += b.ax * dt; b.vy -= G * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y <= R && b.vy < 0) {
      const low = b.kind === 'drop'; // 小球帶下旋,落地後彈得低、跑不遠
      b.y = R; b.vy *= low ? -.6 : -.75; b.vx *= .8; b.vz *= low ? .5 : .72; b.ax *= -1.1; b.bounces++;
      return true;
    }
    return false;
  }

  // 預測接球點:落地一次之後,球到底線後方或開始下墜的那一刻
  function predict(b, now) {
    const p = { ...b }, dt = 1 / 120; let t = 0, lx = 0, lz = 0;
    while (t < 5) {
      const bounced = ballStep(p, dt); t += dt;
      if (bounced && p.bounces === 1) { lx = p.x; lz = p.z; }
      if (p.bounces >= 1 && (Math.abs(p.z) >= BACK || (p.vy < 0 && p.y < 1.1) || p.bounces > 1)) break;
    }
    return { x: p.x, y: p.y, z: p.z, t: now + t, lx, lz, out: Math.abs(lx) > HW + R || Math.abs(lz) > HL + R };
  }

  // 搖桿玩家:依目前站位,球什麼時候、在哪裡能打到(球飛到身前、高度搆得著;發球要先落地)
  function meet(b, p, now, serve) {
    const q = { ...b }, dt = 1 / 120, d = dirOf(p.side), top = b.chance ? JUMP : HIGH; let t = 0, r = null;
    while (t < 5) {
      if (q.y <= top && (q.z - p.z) * d <= .4 && (!serve || q.bounces)) return { x: q.x, y: q.y, z: q.z, t: now + t };
      if (q.y > .3 || !r) r = { x: q.x, y: q.y, z: q.z, t: now + t };
      ballStep(q, dt); t += dt;
      if (q.bounces > 1) break;
    }
    return r; // 站得太後面:落地第二次之前的最後機會
  }

  function launch(b, tx, tz, speed) {
    const dist = Math.hypot(tx - b.x, tz - b.z);
    let T = dist / speed, vy = 0;
    for (let i = 0; i < 80; i++) {
      vy = (G * T * T / 2 - b.y) / T;
      const tn = T * Math.abs(b.z) / Math.abs(tz - b.z);
      if (b.y + vy * tn - G * tn * tn / 2 > NET + .3) break;
      T *= 1.03;
    }
    b.vx = (tx - b.x) / T - b.ax * T / 2; b.vy = vy; b.vz = (tz - b.z) / T; b.bounces = 0;
  }

  const perfectWin = p => (.07 + .05 * p.c.ctl) * p.focus; // 完美時機的前後容許秒數

  // 吊球:指定最高點
  function loft(b, tx, tz, top) {
    const vy = Math.sqrt(2 * G * Math.max(.6, top - b.y)), T = (vy + Math.sqrt(vy * vy + 2 * G * (b.y - R))) / G;
    b.vx = (tx - b.x) / T; b.vy = vy; b.vz = (tz - b.z) / T; b.bounces = 0;
  }

  class Match {
    // opts: { ids:[我方,對手], ai:[null 或 0~1, 0~1], stick:我方用搖桿, net:對手是連線的朋友, first:誰先發球, rng, gamesToWin }
    constructor(o) {
      this.rng = o.rng || Math.random; this.need = o.gamesToWin || 2;
      this.now = 0; this.ev = []; this.freeze = 0; this.net = this.duel = !!o.net; this.n = 0; // duel:打球的兩邊都是真人,用對戰的手感(來回越快、打不好就給機會球)
      this.rtt = this.lag = this.hang = 0; this.off = null;
      this.p = [0, 1].map(s => ({
        side: s, id: o.ids[s], c: CHARS[o.ids[s]], ai: o.ai[s], x: 0, z: -dirOf(s) * 12.3, vx: 0, tx: 0,
        meter: 0, armed: false, swing: null, cool: 0, stun: 0, slow: 0, oil: 0, air: 0, blind: 0, weak: 0, chicks: 0, wary: 0,
        anim: 0, manual: s === 0 && !!o.stick, remote: s === 1 && !!o.net, goal: null, mx: 0, mz: 0, vz: 0, drag: null, meet: null, focus: 1, aiDelay: 0, aiErr: 0, aiMiss: false, press: 0, smashT: 0, miss: '', missT: 0, missDir: 1, missAt: 0, missed: false, perfects: 0, smashes: 0, drops: 0, winners: 0,
      }));
      this.me = o.ai[0] === null ? this.p[0] : null; // 這支手機上的玩家打球的那隻(自己當搗蛋雞時沒有)
      this.pts = [0, 0]; this.games = [0, 0]; this.server = o.first === undefined ? (this.rng() < .5 ? 0 : 1) : o.first; this.winner = -1;
      this.rally = 0; this.longest = 0; this.startServe();
    }
    rnd(a, b) { return a + (b - a) * this.rng(); }
    emit(t, d) { this.ev.push(Object.assign({ t }, d)); }

    startServe() {
      this.state = 'serve'; this.st = 0; this.decoys = []; this.pred = null; this.rally = 0; this.n++; this.off = null;
      const right = (this.pts[0] + this.pts[1]) % 2 === 0;
      for (const p of this.p) {
        const sgn = (p.side === 0 ? 1 : -1) * (right ? 1 : -1);
        p.x = p.tx = sgn * (p.side === this.server ? 1.2 : 2.2); p.z = -dirOf(p.side) * 12.3; p.vx = p.vz = 0; p.meet = p.goal = null;
        p.swing = null; p.cool = p.stun = p.slow = p.oil = p.air = p.blind = p.weak = p.chicks = p.press = p.smashT = p.missT = 0; p.missed = false; p.focus = 1;
      }
      const s = this.p[this.server]; this.serveSign = -Math.sign(s.x);
      this.ball = { x: s.x + .5 * dirOf(s.side), y: 1.1, z: s.z + .4 * dirOf(s.side), vx: 0, vy: 0, vz: 0, ax: 0, last: s.side, bounces: 0, fx: '', kind: '', chance: false, heavy: false };
    }
    gauge() { return Math.abs(Math.sin(this.st * 2.6)); }

    // 搖桿玩家的擊球方向:按住打擊鍵滑動 > 搖桿左右 > 自動打向對手空檔
    aimOf(p) { return p.drag !== null ? p.drag : Math.abs(p.mx) > .3 ? p.mx * .9 : this.state === 'serve' ? 0 : -Math.sign(this.p[1 - p.side].x || 1) * .45; }
    press(side, drop) { this.swipe(side, this.aimOf(this.p[side]), drop); } // drop:放小球
    // 玩家輸入
    swipe(side, aim, drop) {
      const p = this.p[side]; aim = clamp(aim, -1, 1);
      if (this.freeze > 0) return;
      if (this.state === 'serve') { if (this.server === side && this.st > .35) this.serve(aim, this.gauge()); return; }
      if (this.state !== 'rally' || p.cool > 0 || p.swing) return;
      if (p.stun > 0) { this.tap(side); return; }
      if (!this.pred || this.ball.last === side) { p.anim = .32; p.cool = .2; this.emit('swing', { side }); return; }
      const tc = (p.manual && p.meet ? p.meet.t : this.pred.t) - this.now;
      if (tc > .55) { p.anim = .32; p.cool = .22; this.emit('early', { side }); return; }
      const win = perfectWin(p), a = Math.abs(tc);
      const q = a <= win ? 1 : clamp(.85 - (a - win) * 2, .15, .85);
      p.swing = { at: this.now + Math.max(0, tc), aim, q, from: this.now, drop: !!drop && !p.armed, smash: this.ball.chance && !drop && !p.armed && q >= SMASH };
      this.emit('swing', { side });
    }
    tap(side) { const p = this.p[side]; if (p.stun > 0) p.stun = Math.max(0, p.stun - .1); }
    useUlt(side) {
      const p = this.p[side];
      if (p.meter < 100 || p.armed || this.state !== 'rally' || this.freeze > 0) return false;
      // 連線時,球正飛向朋友就不停格:朋友那邊可能已經打回來了,只有我停的話兩邊的球會對不上
      const stop = !this.p[1 - side].remote || this.ball.last !== side;
      p.meter = 0; p.armed = true; if (stop) this.freeze = .45; this.emit('ult', { side, id: p.id, stop }); return true;
    }

    serve(aim, q) {
      const p = this.p[this.server], b = this.ball; b.y = 2.6; p.anim = .32;
      const tx = this.serveSign * clamp(2.1 + aim * this.serveSign * 1.6, .4, 3.7);
      launch(b, tx, dirOf(p.side) * (4.6 + q), 15 + 6 * q + 3 * p.c.pow);
      b.last = p.side; this.state = 'rally'; this.afterHit(p, q > .93 ? 1 : q * .8, { serve: true });
    }

    // 電腦被逼得越急(跑得遠、對方打出完美或殺球),越容易回出高吊球或弱球
    pickShot(p) {
      const k = p.ai, o = this.p[1 - p.side];
      if (this.ball.kind === 'drop' && this.rng() < .75 - .35 * k) return this.rng() < .5 ? 'lob' : 'weak'; // 衝上來救小球,只能勉強挑起來
      if (this.rng() < (.05 + .3 * p.press) * (1.3 - .7 * k)) return this.rng() < .45 + .3 * Math.min(1, p.press) ? 'lob' : 'weak';
      return k > .35 && Math.abs(o.z) < 6.5 && this.rng() < .3 ? 'lob' : ''; // 對手在網前就挑高
    }

    hit(p, aim, q, drop) {
      const b = this.ball, o = this.p[1 - p.side], d = dirOf(p.side), c = p.c;
      const ult = p.armed ? p.id : '', far = q <= .35; let perfect = q >= .95, soft = false;
      const smash = (p.ai === null || p.smasher) && b.chance && !ult && !drop && q >= SMASH; // 高吊球和弱球可以殺(smasher:團隊模式的電腦也會殺球)
      if (b.heavy && !perfect && !ult) { p.stun = .6; p.vx = -Math.sign(b.x - p.x || 1) * 6; soft = true; this.emit('knock', { side: p.side }); }
      if (p.weak && !perfect && !ult) soft = true;
      p.weak = 0;
      if (perfect) { p.slow = 0; p.perfects++; }
      if (soft) q = .1;
      if (ult) { q = 1; perfect = true; }
      let speed = (14.5 + 4.5 * c.pow + 6 * q) * (this.duel ? 1 + Math.min(this.rally, 24) * .028 : 1 + Math.min(this.rally, 14) * .018), tz = 8 + 2.6 * q, err = (1 - q) * (1.25 - c.ctl) * 2.6;
      if (p.ai !== null) speed *= 1 + .3 * p.ai * p.ai; // 越強的電腦球越快
      if (soft) speed = 11; // 跟朋友對打時,來回越多球越快(上面的 24 拍、每拍 2.8%)
      let tx = aim * 3.5 + this.rnd(-1, 1) * err;
      if (ult) tx = clamp(tx, -3.6, 3.6);
      b.x = clamp(b.x, p.x - 2, p.x + 2); b.z = clamp(b.z, p.z - 2.4, p.z + 2.4); b.y = Math.max(b.y, .5);
      b.ax = 0; b.heavy = false; b.fx = ''; this.decoys = [];
      const blk = this.duel && b.kind === 'smash' && !smash; if (blk) this.emit('block', { side: p.side });
      // 跟朋友對打:打得勉強、撲救、沒完美擋下殺球,都會回出讓對方殺球的機會球;跑動中沒抓準也很容易
      // 小球沒抓準會浮得又高又深,變成弱球
      const kind = smash ? 'smash' : ult ? '' : drop && !soft ? (q <= .5 || (blk && !perfect) ? 'weak' : 'drop') : p.ai !== null ? (soft ? 'weak' : this.pickShot(p)) : this.botch(p, soft, q, blk, far);
      if (smash) { p.smashes++; p.smashT = .42; b.y = Math.max(b.y, 1.8); tz = 7.6; speed = (33 + 8 * c.pow) * (perfect ? 1.12 : .9 + .1 * q); tx = clamp(tx * 1.05, -3.8, 3.8); }
      if (ult) {
        p.armed = false; b.fx = ult;
        if (ult === 'rooster') speed *= 1.22;
        if (ult === 'turkey') speed *= 1.1;
        if (ult === 'chick') p.chicks = SAVES;
        if (ult === 'fried' || ult === 'fat') speed *= 1.05;
        if (ult === 'roast') b.ax = (tx > 0 ? -1 : 1) * 15;
        if (ult === 'muscle') { speed *= 1.4; b.heavy = true; }
        this.curse(ult, o);
      }
      if (kind === 'lob') loft(b, clamp(tx * .75, -2.8, 2.8), d * this.rnd(7.5, 10), this.rnd(4.8, 6));
      else if (kind === 'weak') loft(b, clamp(tx * .8, -3, 3), d * this.rnd(5, 7.5), this.rnd(2.5, 3.2));
      else if (kind === 'drop') { const z = 2.2 + (1 - q) * 3.4 + this.rnd(0, .8) * (1.2 - c.ctl); launch(b, clamp(tx * .95, -3.4, 3.4), d * z, 8 + .5 * (Math.abs(b.z) + z)); }
      else launch(b, tx, d * tz, speed);
      b.last = p.side; b.kind = kind; b.chance = kind === 'lob' || kind === 'weak';
      if (ult === 'egg') {
        for (const k of [-1, 1]) {
          const e = { ...b, fx: 'egg' }, ex = tx + k * 2.6;
          launch(e, Math.abs(ex) > 3.9 ? tx - k * 4.6 : ex, d * tz, speed); this.decoys.push(e);
        }
      }
      if (kind === 'drop') p.drops++;
      this.afterHit(p, q, { ult, smash, kind, drop: !!drop });
    }

    // 真人打得不好時,回出讓對方殺球的機會球;一個人玩時沒有這條規則
    botch(p, soft, q, blk, far) {
      if (!this.duel) return '';
      return soft ? 'weak' : q < .95 && (q <= .6 || blk || this.rng() < (.9 - q) * 1.2 + (Math.hypot(p.vx, p.vz) > p.c.spd * .5 ? .35 : 0)) ? (far || this.rng() < .5 ? 'lob' : 'weak') : '';
    }

    // 大絕打中對方的效果;朋友身上的效果由朋友自己的手機計算
    curse(ult, o) {
      if (ult === 'fat') this.emit('quake', { side: o.side });
      if (o.remote) return;
      if (ult === 'rooster') o.stun = .8;
      if (ult === 'hen') o.slow = 4.5;
      if (ult === 'turkey') o.blind = 1.7;
      if (ult === 'fried') o.oil = OIL;
      if (ult === 'roast') o.weak = 1;
      if (ult === 'fat') o.air = AIR;
    }

    afterHit(p, q, { serve = false, ult = '', smash = false, kind = '', drop = false } = {}) {
      this.rally++; this.longest = Math.max(this.longest, this.rally);
      const perfect = q >= .95, o = this.p[1 - p.side];
      p.meter = Math.min(100, p.meter + (ult ? 0 : perfect ? 16 : smash ? 12 : 8));
      p.swing = null; p.cool = .12; p.anim = .32; o.swing = null; o.cool = 0; o.missed = false;
      if (this.net) this.waitFor(0, 0); if (this.duel) for (const x of this.p) x.focus = clamp(1.36 - this.rally * .03, .5, 1); // 跟朋友對打:12 拍後雙方都會喘,越來越難抓準、腳步變慢,不會打不完
      this.pred = predict(this.ball, this.now);
      this.emit('hit', { side: p.side, q, perfect, serve, ult, smash, kind, drop, x: this.ball.x, y: this.ball.y, z: this.ball.z });
      if (o.ai !== null) {
        const k = o.ai, drop = kind === 'drop';
        o.press = clamp((Math.abs(this.pred.x - o.x) - 1.2) / 4, 0, .6) + (smash ? .9 : perfect && !serve ? .2 : 0) + (ult ? .4 : 0) + (drop ? clamp((Math.abs(o.z) - Math.abs(this.pred.z) - 3.5) / 6, 0, .7) : 0);
        o.aiDelay = .34 - .24 * k + (o.blind ? .45 : 0) + (smash ? .08 : 0) + (drop ? .12 * (1 - o.wary) : 0);
        o.wary = drop ? Math.min(1, o.wary + .4) : o.wary * .85; // 被小球騙過幾次,就會站前面一點
        o.aiErr = this.rnd(-1, 1) * (1 - k) * .9;
        o.aiMiss = this.rng() < (1 - k) * .14 + (ult ? .08 : 0) + (smash ? .5 * (1.4 - k) : 0) + clamp((Math.abs(this.pred.x - o.x) - 1.5) * .09, 0, .3) * (1.2 - k)
          + clamp((this.rally - 20) * .012, 0, .4); // 超過 20 拍會累,避免無限對打
        o.missAt = o.aiMiss ? this.pred.t + this.rnd(-.13, .05) : Infinity;
        if (this.decoys.length && this.rng() < .5 - .15 * k) o.aiErr = (predict(this.decoys[0], 0).x - this.pred.x);
        if (o.meter >= 100 && this.rng() < .3 + .4 * k) o.aiUlt = .25;
      }
    }

    move(p, dt) {
      const b = this.ball, d = dirOf(p.side), incoming = this.state === 'rally' && b.last !== p.side && this.pred;
      for (const k of ['cool', 'stun', 'slow', 'oil', 'air', 'blind', 'anim', 'smashT', 'missT']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
      if (p.missT > 0 && p.air <= 0) { const f = Math.exp(-dt * (p.miss === 'dive' ? 3 : 9)); p.vx *= f; p.vz *= f; p.x = clamp(p.x + p.vx * dt, -5.6, 5.6); p.z = -d * clamp(-(p.z + p.vz * dt) * d, 1.2, 13.4); return; } // 揮空或撲空,一時站不穩
      if (p.remote) return this.follow(p, dt);
      if (p.ai !== null && this.state === 'rally') {
        if (p.aiDelay > 0) p.aiDelay -= dt;
        else p.tx = incoming ? this.pred.x + p.aiErr - .45 * d * (p.aiErr ? 0 : 1) : p.x + (b.x * .25 - p.x) * .6;
        if (p.aiUlt > 0 && (p.aiUlt -= dt) <= 0) this.useUlt(p.side);
      }
      if (p.manual) return this.steer(p, dt);
      p.tx = clamp(p.tx, -5.4, 5.4);
      const stuck = p.stun > 0 || p.air > 0, spd = p.c.spd * (p.slow > 0 ? .45 : 1);
      const want = stuck ? 0 : clamp((p.tx - p.x) * 12, -spd, spd), acc = (p.oil > 0 ? 7 : 70) * dt;
      p.vx += clamp(want - p.vx, -acc, acc); p.x = clamp(p.x + p.vx * dt, -5.6, 5.6);
      if (!stuck && this.state === 'rally' && !(incoming && b.kind === 'drop' && p.aiDelay > 0)) {
        // 平常守在底線;對手跑到網前,或剛吃過小球的虧,就往前站
        const foe = this.p[1 - p.side], up = p.ai === null || foe.ai !== null ? 0 : (Math.abs(foe.z) < 7 ? 1.1 * p.ai : 0) + p.wary * (.5 + 1.7 * p.ai);
        const tz = -d * (incoming ? clamp(Math.abs(this.pred.z) + .4, b.kind === 'drop' ? 2.4 : 5, 13) : 12.1 - up);
        p.z += clamp(tz - p.z, -spd * dt, spd * dt);
      }
    }

    // 搖桿:前後左右自由跑,自己發球時站定
    steer(p, dt) {
      const stuck = p.stun > 0 || p.air > 0 || (this.state === 'serve' && this.server === p.side), spd = stuck ? 0 : p.c.spd * p.focus * (p.slow > 0 ? .45 : 1) * (p.smashT > .16 ? .3 : 1), acc = (p.oil > 0 ? 7 : 120) * dt, d = dirOf(p.side);
      p.vx += clamp(p.mx * spd - p.vx, -acc, acc); p.vz += clamp(p.mz * spd - p.vz, -acc, acc);
      p.x = p.tx = clamp(p.x + p.vx * dt, -5.6, 5.6);
      const f = clamp(-(p.z + p.vz * dt) * d, 1.2, 13.4); p.z = -d * f;
      if (this.state !== 'rally' || this.ball.last === p.side) { p.meet = null; return; }
      const n = meet(this.ball, p, this.now, this.rally === 1);
      // 球已經到身邊時保留最早的時間,按太晚才會算晚
      if (!p.meet || n.t > this.now + 1e-6 || p.meet.t > this.now) p.meet = n;
      if (p.swing) {
        p.swing.at = p.meet.t;
        // 按下打擊後會自己貼近擊球點,機會球貼得更快
        const gap = p.meet.x - p.x, pull = (this.ball.chance ? 5 : 2.5) * dt; if (!stuck && Math.abs(gap) > .35) p.x += clamp(gap, -pull, pull);
      }
    }

    // 沒打到球:搆得著就揮空轉圈,搆不著就飛撲落空
    flub(p) {
      const dx = this.ball.x - p.x, ahead = (this.ball.z - p.z) * dirOf(p.side), short = ahead > 2.6, l = short ? Math.hypot(dx, ahead) : 1; // short:小球落在前面,搆不到
      p.missed = true; p.swing = null; p.anim = .32; p.missDir = Math.sign(dx) || 1; p.miss = Math.abs(dx) < p.c.reach + .7 && !short ? 'spin' : 'dive'; p.missT = p.miss === 'dive' ? 1.2 : .85; p.vz = 0;
      if (p.miss === 'dive') { p.vx = short ? dx / l * 7 : p.missDir * 7; p.vz = short ? ahead / l * 7 * dirOf(p.side) : 0; }
      this.emit('whiff', { side: p.side, how: p.miss });
    }

    contact(p) {
      const b = this.ball; if (p.remote || b.last === p.side || !this.pred || this.pred.out) return;
      const dx = Math.abs(b.x - p.x), dz = Math.abs(b.z - p.z), reach = p.c.reach + (p.manual && b.chance ? .35 : 0), lunge = reach + (p.ai !== null && b.kind === 'smash' ? .2 : .7); // 殺球太快,電腦來不及飛撲
      if (p.ai !== null && !p.swing && !p.missed && this.now >= this.pred.t && !p.aiMiss && p.stun <= 0 && dx < lunge && dz < 2.4) {
        const o = this.p[1 - p.side];
        const aim = this.rng() < .3 + .5 * p.ai ? -Math.sign(o.x || 1) * this.rnd(.45 + .1 * p.ai, .95 + .1 * p.ai) : this.rnd(-.9, .9);
        const blk = b.kind === 'smash'; if (blk) this.emit('block', { side: p.side }); if (dx > reach) p.press = Math.max(p.press, .8);
        p.swing = { at: this.now, aim, q: clamp(.3 + .5 * p.ai + this.rnd(-.2, .3), .15, 1) * (blk ? .6 : 1) };
      }
      if (p.ai !== null && !p.swing && !p.missed && !p.chicks) {
        // 球過去之前已經追不到了,就在球經過時撲出去
        const left = (2.4 + Math.abs(p.z) - Math.abs(b.z)) / Math.max(1, Math.abs(b.vz)), late = this.now >= this.pred.t && dx - p.c.spd * Math.max(0, left) > lunge;
        // 人在前面,球已經飛過去、退不回去了;或小球快要第二次落地還跑不到
        const over = Math.abs(b.z) - Math.abs(p.z) > 1.2 && Math.abs(this.pred.z) - Math.abs(p.z) - 2.4 > p.c.spd * (this.pred.t + .1 - this.now);
        const sink = b.kind === 'drop' && b.bounces === 1 && (dz > 2.4 || dx > lunge) && b.vy + Math.sqrt(b.vy * b.vy + 2 * G * Math.max(0, b.y - R)) < .16 * G;
        if (late || over || sink || this.now >= p.missAt || (p.stun > 0 && this.now > this.pred.t + .05)) { this.flub(p); return; }
      }
      if (this.net && p.ai === null && !p.missed && !p.swing && !p.chicks && b.bounces && (p.z - b.z) * dirOf(p.side) > 2.4) { p.missed = true; this.emit('pass', { side: p.side }); } // 球已經過去,告訴朋友的手機演出漏接
      const s = p.swing;
      if (s && this.now >= s.at) {
        if (p.manual) s.aim = this.aimOf(p);
        p.swing = null; const deep = p.manual && !b.bounces && b.kind !== 'smash' ? Math.max(2.4, Math.abs(b.vz) * .19) : 2.4; // 在網前球還沒落地、飛得快,按晚一點一樣要打得到
        if (dx < reach && dz < deep) this.hit(p, s.aim, s.q, s.drop);
        else if (dx < lunge && dz < deep + .4) { p.x += Math.sign(b.x - p.x) * .5; this.emit('dive', { side: p.side }); this.hit(p, s.aim, Math.min(s.q, .35), s.drop); }
        else { p.anim = .32; p.cool = .3; this.emit('whiff', { side: p.side }); }
        return;
      }
      if (p.chicks > 0 && !(p.manual && p.swing) && this.now > this.pred.t + .16) {
        p.chicks--; b.y = Math.max(b.y, .6); b.ax = 0; b.heavy = false; b.fx = ''; this.decoys = [];
        loft(b, this.rnd(-2.5, 2.5), dirOf(p.side) * this.rnd(6, 8), 3); b.last = p.side; b.kind = 'weak'; b.chance = true; this.emit('chicksave', { side: p.side, x: b.x, z: b.z });
        this.afterHit(p, .2, { kind: 'weak' });
      }
    }

    // far:朋友的手機判定的
    point(w, why, far) {
      this.state = 'point'; this.st = 0; this.decoys = [];
      const l = 1 - w; if (why === 'winner' && (this.p[l].ai !== null || this.p[l].remote) && !this.p[l].missed) this.flub(this.p[l]);
      this.p[l].meter = Math.min(100, this.p[l].meter + 14); this.p[w].winners++;
      for (const p of this.p) p.armed = false, p.swing = null, p.aiUlt = 0;
      this.pts[w]++; let game = false;
      if (this.pts[w] >= 4) { game = true; this.games[w]++; this.pts = [0, 0]; this.server = 1 - this.server; if (this.games[w] >= this.need) this.winner = w; }
      this.emit('point', { side: w, why, smash: why === 'winner' && this.ball.kind === 'smash', drop: why === 'winner' && this.ball.kind === 'drop', game, match: this.winner >= 0, golden: this.pts[0] === 3 && this.pts[1] === 3, far: !!far });
    }

    /* ---------- 跟朋友連線對打 ----------
       每支手機只裁判飛向自己的球:打到了就把新的球路傳給對方,沒打到就通知對方得分。
       雙方都看到自己即時反應,對方的動作則晚一點點(訊息傳送的時間)。 */
    // 自己這邊(s)發生的事 → 要傳給朋友的訊息,左右前後已經對調(不用傳就回傳 null)
    pack(e, s = 0) {
      const p = this.p[s], n = this.n;
      if (e.t === 'point') return e.far ? null : { t: 'pt', n, w: 1 - e.side, why: e.why, pts: [this.pts[1], this.pts[0]], games: [this.games[1], this.games[0]], m: p.meter };
      if (e.side !== s) return null;
      if (e.t === 'hit') return { t: 'hit', n, b: wire(this.ball), d: this.decoys.map(wire), hv: this.ball.heavy ? 1 : 0, r: this.rally, q: r3(e.q), sv: e.serve ? 1 : 0, u: e.ult, k: e.kind, x: r3(-p.x), z: r3(-p.z), m: p.meter };
      if (e.t === 'ult') return { t: 'ult', n, f: e.stop ? 1 : 0 };
      if (e.t === 'whiff' || e.t === 'pass') return { t: 'miss', n };
      if (e.t === 'early' || (e.t === 'swing' && !p.swing)) return { t: 'air', n };
      if (e.t === 'swing') return { t: 'sw', n, at: r3(p.swing.at - this.now), sm: p.swing.smash ? 1 : 0 };
      if (e.t === 'dive' || e.t === 'knock' || e.t === 'block' || e.t === 'chicksave') return { t: 'tag', n, k: e.t, x: r3(-(e.x || 0)), z: r3(-(e.z || 0)) };
      return null;
    }
    // 收到朋友的訊息;s:朋友在哪一邊
    recv(g, s = 1) {
      const o = this.p[s], me = this.p[1 - s], b = this.ball;
      if (g.n === this.n + 1 && this.state === 'point' && this.winner < 0) this.startServe(); // 朋友已經開始下一分
      if (g.n !== this.n || this.state === 'over') return;
      if (g.t === 'hit') {
        if (this.state === 'point') return;
        this.freeze = 0; const was = [b.x, b.y, b.z], ult = CHARS[g.u] ? g.u : '', smash = g.k === 'smash', q = clamp(+g.q || 0, 0, 1);
        unwire(b, g.b); Object.assign(b, { bounces: 0, last: s, fx: ult, heavy: !!g.hv, kind: ['lob', 'weak', 'smash', 'drop'].includes(g.k) ? g.k : '', chance: g.k === 'lob' || g.k === 'weak' });
        this.off = g.sv ? null : { x: was[0] - b.x, y: was[1] - b.y, z: was[2] - b.z }; // 畫面上的球平順接到新位置
        this.decoys = g.d.slice(0, 2).map(a => unwire({ ...b, fx: 'egg' }, a));
        this.state = 'rally'; this.rally = g.r - 1; o.missT = 0; o.armed = o.armed && !ult; o.goal = { x: +g.x || 0, z: +g.z || 0, vx: 0, vz: 0, age: 0 }; if (smash) o.smashT = .42;
        if (ult === 'chick') o.chicks = SAVES;
        if (ult) this.curse(ult, me);
        this.afterHit(o, q, { serve: !!g.sv, ult, smash, kind: b.kind }); o.meter = +g.m || 0; me.meet = null;
      }
      if (g.t === 'pt' && this.state === 'rally') { this.point(g.w ? 1 : 0, g.why === 'out' ? 'out' : 'winner', true); o.meter = +g.m || 0; this.pts = g.pts.map(v => clamp(v | 0, 0, 3)); this.games = g.games.map(v => clamp(v | 0, 0, this.need)); }
      if (g.t === 'ult') { o.meter = 0; o.armed = true; if (g.f) this.freeze = .45; this.emit('ult', { side: s, id: o.id }); }
      if (g.t === 'miss' && !o.missed && this.state === 'rally') this.flub(o);
      if (g.t === 'air') { o.anim = .32; }
      if (g.t === 'sw') o.swing = { at: this.now + clamp(+g.at || 0, 0, 1), from: this.now, smash: !!g.sm, aim: 0, q: 0 };
      if (g.t === 'tag' && ['dive', 'knock', 'block', 'chicksave'].includes(g.k)) this.emit(g.k, { side: s, x: +g.x || 0, z: +g.z || 0 });
    }
    // 自己的位置與狀態,每秒傳很多次;see() 是收到朋友的
    pose() { const p = this.p[0]; return [this.n, r3(-p.x), r3(-p.z), r3(-p.vx), r3(-p.vz), r3(p.stun), r3(p.slow), r3(p.oil), r3(p.air), r3(p.blind), p.chicks, p.meter, p.armed ? 1 : 0]; }
    see(a, s = 1) {
      const p = this.p[s]; if (a[0] !== this.n || this.state === 'over') return; a = a.map(v => +v || 0);
      p.goal = { x: a[1], z: a[2], vx: a[3], vz: a[4], age: 0 }; [p.stun, p.slow, p.oil, p.air, p.blind, p.chicks, p.meter] = a.slice(5, 12); if (this.state !== 'point') p.armed = !!a[12];
    }
    // 朋友的角色:朝最新收到的位置平順移動
    follow(p, dt) {
      if (p.swing && this.now > p.swing.at + .3) p.swing = null;
      const g = p.goal, d = -dirOf(p.side); if (!g) return; g.age += dt; const k = Math.min(.2, g.age), f = 1 - Math.exp(-dt * 15);
      p.x += (clamp(g.x + g.vx * k, -5.6, 5.6) - p.x) * f; p.z += (d * clamp((g.z + g.vz * k) * d, 1.2, 13.4) - p.z) * f;
    }
    // 等對方回應要多花的時間:訊息來回,加上雙方擊球停格的差別(here 自己停多久,there 對方停多久)
    waitFor(here, there) { const r = this.trip(); this.lag = Math.max(0, r + .01 + there - here); this.hang = r > .15 ? .35 : 0; }
    trip() { return this.rtt; }
    // 打給朋友的球稍微飛慢一點,到達時剛好收到對方的回應,球就不會跳來跳去;
    // 網路慢的時候,球都過了朋友身後還沒收到結果,就慢下來等,免得飛遠了又跳回來
    ease(dt) {
      const b = this.ball, o = this.p[1 - b.last];
      if (this.hang > 0 && !o.missed && this.pred && !this.pred.out && b.bounces === 1 && (b.z - o.z) * dirOf(b.last) > 2.4) { this.hang -= dt; return .1; }
      if (this.lag <= 0) return 1;
      const n = o.ai !== null ? predict(b, 0) : meet(b, o, 0, this.rally === 1), left = this.pred && this.pred.out ? (b.bounces ? 0 : (b.vy + Math.sqrt(b.vy * b.vy + 2 * G * Math.max(0, b.y - R))) / G) : n ? n.t : 0, k = left > .02 ? clamp(left / (left + this.lag), .4, 1) : .5;
      this.lag -= dt * (1 - k); return k;
    }

    step(dt) {
      if (this.freeze > 0) { this.freeze -= dt; return; }
      this.now += dt; this.st += dt;
      const b = this.ball;
      if (this.state === 'over') return;
      this.move(this.p[0], dt); this.move(this.p[1], dt);
      if (this.freeze > 0) return;
      if (this.state === 'serve') {
        const s = this.p[this.server]; b.x = s.x + .5 * dirOf(s.side); b.y = 1.1 + Math.abs(Math.sin(this.st * 5)) * .5;
        if (s.ai !== null && !s.remote && this.st > 1.3) this.serve(this.rnd(-1, 1), clamp(.4 + .5 * s.ai + this.rnd(-.2, .2), .2, 1));
        return;
      }
      if (this.state === 'point') {
        if (b.y > R || Math.abs(b.vy) > .5) ballStep(b, dt);
        b.vx *= .985; b.vz *= .985;
        if (this.st > 1.7) { if (this.winner >= 0) { this.state = 'over'; this.emit('over', { side: this.winner }); } else this.startServe(); }
        return;
      }
      const away = this.p[1 - b.last].remote, k = away ? this.ease(dt) : 1, bounced = ballStep(b, dt * k); // away:飛向朋友那邊的球,由朋友的手機裁判
      if (this.off) { const f = Math.exp(-dt * 14), o = this.off; o.x *= f; o.y *= f; o.z *= f; if (Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) < .02) this.off = null; }
      for (let i = this.decoys.length - 1; i >= 0; i--) if (ballStep(this.decoys[i], dt * k)) { const e = this.decoys[i]; this.emit('eggbreak', { x: e.x, z: e.z }); this.decoys.splice(i, 1); }
      if (bounced) {
        if (b.bounces < 3) this.emit('bounce', { x: b.x, z: b.z });
        if (away) return;
        if (b.bounces === 1) { if (Math.abs(b.x) > HW + R || Math.abs(b.z) > HL + R) return this.point(1 - b.last, 'out'); }
        else return this.point(b.last, 'winner');
      }
      this.contact(this.p[1 - b.last]);
      if (!away && this.state === 'rally' && Math.abs(b.z) > 19) this.point(b.bounces ? b.last : 1 - b.last, b.bounces ? 'winner' : 'out');
    }
  }

  const api = { Match, CHARS, HW, HL, NET, AIR, predict, clamp, perfectWin };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
