// 跟朋友連線:兩支手機直接互傳(WebRTC)。
// 一開始的牽線,以及直連不成時的轉送,走免費公用的 MQTT 轉接站;內容都先用房號加密,轉接站看不到。
(function (root) {
  'use strict';
  const HUBS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const VER = 2, ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', enc = new TextEncoder(), dec = new TextDecoder(), now = () => performance.now(); // 房號不用容易看錯的 0 O 1 I L
  const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => ABC[v % ABC.length]).join('');
  const clean = s => { s = String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); return s.length === 6 && [...s].every(c => ABC.includes(c)) ? s : ''; };

  // 由房號算出房間位置和加密金鑰,傳出去的東西看不出房號
  async function vault(code) {
    const k = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('wild-chicken-tennis'), iterations: 1e5 }, k, 384)), key = await crypto.subtle.importKey('raw', b.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return {
      room: Array.from(b.slice(32), v => v.toString(16).padStart(2, '0')).join(''),
      seal: async s => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(s))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; },
      open: async u => dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12))),
    };
  }

  /* ---------- 轉接站:最小的 MQTT 3.1.1 ---------- */
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const pkt = (h, body) => { const o = [h]; let n = body.length; do { let d = n % 128; n >>= 7; if (n) d |= 128; o.push(d); } while (n); const r = new Uint8Array(o.length + body.length); r.set(o); r.set(body, o.length); return r; };
  class Hub {
    constructor(url, sub, pub, got, up) { Object.assign(this, { url, sub, got, up, head: str(pub), ok: false, dead: false, wait: 500, seen: 0, asked: 0 }); this.open(); }
    open() {
      clearTimeout(this.tm); if (this.dead) return; let ws, buf = new Uint8Array(0); this.ok = false; this.asked = 0;
      try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch (e) { return this.retry(); }
      this.tm = setTimeout(() => { if (this.ws === ws && !this.ok) { this.ws = null; ws.close(); this.open(); } }, 9000); // 卡住連不上就重來
      ws.binaryType = 'arraybuffer'; ws.onopen = () => ws.send(pkt(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('w' + rand(14))]));
      ws.onclose = () => { if (this.ws === ws) { this.ok = false; this.retry(); } };
      ws.onmessage = e => {
        if (this.ws !== ws) return; const a = new Uint8Array(e.data), b = new Uint8Array(buf.length + a.length); b.set(buf); b.set(a, buf.length); let i = 0;
        while (i < b.length) { // 一次可能收到好幾包,也可能只收到半包
          let j = i + 1, n = 0, k = 0, d = 128; while (d & 128 && j < b.length) { d = b[j++]; n |= (d & 127) << k; k += 7; }
          if (d & 128 || j + n > b.length) break; this.take(b[i], b.slice(j, j + n)); i = j + n;
        }
        buf = b.slice(i);
      };
    }
    take(h, b) {
      h >>= 4; this.asked = 0;
      if (h === 2) b[1] ? this.ws.close() : this.ws.send(pkt(0x82, [0, 1, ...str(this.sub), 0]));
      if (h === 9) { clearTimeout(this.tm); this.ok = true; this.wait = 500; this.up(); }
      if (h === 3) this.got(b.slice(2 + (b[0] << 8) + b[1]), this);
    }
    retry() { clearTimeout(this.tm); if (!this.dead) this.tm = setTimeout(() => this.open(), this.wait = Math.min(8000, this.wait * 2)); }
    send(u) { if (this.ok && this.ws.readyState === 1) this.ws.send(pkt(0x30, [...this.head, ...u])); }
    // 確認連線還活著:問了 4 秒沒回就重連
    check(t) { if (!this.ok) return; if (this.asked && t - this.asked > 4000) { const w = this.ws; this.open(); w.close(); } else if (!this.asked) { this.asked = t; this.ws.send(Uint8Array.of(0xc0, 0)); } }
    wake() { if (!this.ws || this.ws.readyState > 1) { this.wait = 500; this.open(); } else this.check(now()); }
    close() { this.dead = true; this.ok = false; clearTimeout(this.tm); try { this.ws.close(); } catch (e) { } }
  }

  /* ---------- 兩人之間的連線 ----------
     事件(擊球、得分…)編號送出,對方確認收到前每包都重複附上,所以掉包也不會漏;
     位置只傳最新的。同時有好幾條路時,優先走直連;走轉接時,事件兩站同時送,先到的先用。 */
  const RTC = root.RTCPeerConnection;
  const settle = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 1500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });
  class Link {
    // on: peer() 朋友進來、msg(o) 事件、state(a) 位置、lost(bool) 斷線或恢復、bye() 離開、full() 客滿、old() 版本不同、fail(e)
    constructor(code, host, on) {
      Object.assign(this, { code, host, on, sid: rand(10), peer: '', hubs: [], rtc: null, pc: null, left: '', no: 0, last: 0, state: null, dead: false, away: false, sentAt: 0, keepAt: 0, askAt: now(), dialAt: 0, dials: 0, noRTC: !RTC }); this.fresh();
      this.begin().catch(e => { if (on.fail) on.fail(e); });
    }
    fresh() { this.un = []; this.sn = this.rx = this.cn = this.cs = 0; this.later = new Map(); this.echo = null; this.rtt = null; this.jit = 0; }
    async begin() {
      const v = this.v = await vault(this.code); if (this.dead) return; const [a, b] = this.host ? ['h', 'g'] : ['g', 'h'];
      this.hubs = HUBS.map(u => new Hub(u, `wct/${v.room}/${a}`, `wct/${v.room}/${b}`, async (d, hub) => { let o; try { o = JSON.parse(await v.open(d)); } catch (e) { return; } this.got(o, hub); }, () => this.flush(true)));
      this.tm = setInterval(() => this.tick(), 50);
    }
    get online() { return this.hubs.some(h => h.ok); }
    get alive() { return !!this.peer && now() - this.last < 3500; }
    get quiet() { return !this.peer || now() - this.last > 2500; } // 還沒有對方,或對方一陣子沒消息了:可以換人
    // 目前最好的路:直連優先,再來是最近有收到對方消息的轉接站
    via() { const t = now(); if (this.rtc && t - this.rtc.seen < 2200) return this.rtc; return this.hubs.find(h => h.ok && t - h.seen < 4000) || null; }
    // 一來一回要多久(秒),含網路抖動的餘裕
    get delay() { return this.rtt === null ? .1 : (this.rtt + this.jit) / 1000; }

    send(m) { this.un.push([++this.sn, m]); const b = this.via(); this.flush(!b || !b.rtc); }
    flush(all) {
      if (this.dead) return; const t = now(), best = this.via(); this.sentAt = t;
      const o = { v: VER, s: this.sid, to: this.peer, h: this.quiet ? 1 : 0, w: all || !best || best.rtc ? 1 : 0, a: this.rx, e: this.un, c: ++this.cn, q: Math.round(t), r: this.echo ? [this.echo[0], Math.round(t - this.echo[1])] : 0, p: this.state ? this.state() : 0 };
      this.post(o, all || !best ? [this.rtc, ...this.hubs] : [best]);
    }
    post(o, list) { const s = JSON.stringify(o), h = list.filter(p => p && !p.rtc); for (const p of list) if (p && p.rtc) p.send(s); if (h.length) this.v.seal(s).then(u => h.forEach(p => p.send(u))); }
    tick() {
      const t = now(), best = this.via(), gap = this.state ? (best && best.rtc ? 50 : 125) : 1e9, late = Math.max(300, (this.rtt || 0) * 2);
      if (t - this.keepAt > 1000) { this.keepAt = t; this.flush(true); } // 每秒在每條路上都報平安
      else if (t - this.sentAt >= gap - 5 || (this.peer && this.un.length && t - this.sentAt > late)) this.flush();
      if (t - this.askAt > (this.away ? 3000 : 20000)) { // 對方沒消息時,也可能是自己換了網路,多問幾次轉接站
        this.askAt = t; this.hubs.forEach(h => h.check(t)); } else this.hubs.forEach(h => { if (h.asked) h.check(t); });
      const gone = !!this.peer && !this.alive; if (gone !== this.away) { this.away = gone; this.on.lost(gone); }
      if (this.rtc && t - this.rtc.seen > 8000) this.hang();
      if (this.host && this.alive && !this.rtc && !this.noRTC && this.dials < 5 && t - this.dialAt > 4000 + this.dials * 6000) this.dial();
    }
    got(o, path) {
      if (this.dead || !o || o.s === this.sid || o.s === this.left) return; const t = now(), mine = o.to === this.sid; // left:剛離開的人,遲到的訊息不理
      if (!mine && o.to && !o.h) return; // 他正和別人連著
      if (o.v !== VER) return this.on.old();
      if (o.full) { this.no = this.no || t; if (t - this.no > 4500) this.on.full(); return; } // 剛重新整理網頁的朋友,房主要幾秒才會發現,所以一直被婉拒才算客滿
      if (o.s !== this.peer) {
        // 房裡已經有人:還在線上就婉拒新來的;沒消息了就換成新來的(任何一方重新整理網頁都會這樣)
        if (!this.quiet) { if (this.host) this.post({ v: VER, s: this.sid, to: o.s, full: 1 }, this.hubs); return; }
        if (!this.host && !mine) return; this.peer = o.s; this.hang(); this.fresh(); this.no = this.dials = 0; this.last = t; this.away = false; this.on.peer(); this.flush(true); if (this.host) this.dial();
      }
      path.seen = this.last = t; if (!mine) return; // 對方還沒認得我,裡面的事件是給上一個人的
      this.un = this.un.filter(x => x[0] > o.a); const had = this.rx;
      for (const [n, m] of o.e || []) if (n > this.rx) this.later.set(n, m);
      while (this.later.has(this.rx + 1)) { const m = this.later.get(++this.rx); this.later.delete(this.rx); this.take(m); if (this.dead) return; }
      if (o.c > this.cs) {
        this.cs = o.c; if (o.w) this.echo = [o.q, t]; // w:走最快的路送來的,用這種訊息量來回時間才準
        if (o.r && o.w) { const v = Math.max(0, t - o.r[0] - o.r[1]); if (this.rtt === null) this.rtt = v; else { this.jit += (Math.abs(v - this.rtt) - this.jit) * .1; this.rtt += (v - this.rtt) * (v < this.rtt ? .5 : .15); } }
        if (o.p) this.on.state(o.p);
      }
      if (this.rx > had && !this.state) this.flush(); // 沒在比賽時馬上回覆收到
    }
    take(m) {
      if (m.$ === 'bye') { this.left = this.peer; this.peer = ''; this.away = false; this.hang(); this.fresh(); return this.on.bye(); }
      if (m.$ === 'offer') return this.answer(m).catch(() => { });
      if (m.$ === 'answer') { if (this.pc && this.pc.did === m.id) this.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => { }); return; }
      if (m.$ === 'ice') { if (this.pc && this.pc.did === m.id) this.pc.addIceCandidate(m.c).catch(() => { }); return; }
      this.on.msg(m);
    }

    /* 直連 */
    hang() { const p = this.pc; this.pc = this.rtc = null; if (p) p.close(); }
    make(id) { this.hang(); const pc = this.pc = new RTC({ iceServers: ICE }); pc.did = id; pc.onicecandidate = e => { if (pc.sent && e.candidate && pc === this.pc) this.send({ $: 'ice', id, c: e.candidate.toJSON() }); }; return pc; }
    wire(ch, pc) {
      const path = { rtc: true, seen: now(), send: s => { if (ch.readyState === 'open') ch.send(s); } };
      ch.onopen = () => { if (pc !== this.pc) return; path.seen = now(); this.rtc = path; this.rtt = null; this.jit = 0; this.dials = 0; this.flush(true); };
      ch.onclose = () => { if (this.rtc === path) this.rtc = null; };
      ch.onmessage = e => { let o; try { o = JSON.parse(e.data); } catch (x) { return; } this.got(o, path); };
    }
    async dial() { // 由房主發起
      if (this.noRTC) return; this.dialAt = now(); const id = rand(4), pc = this.make(id); this.dials++; this.wire(pc.createDataChannel('g', { ordered: false, maxRetransmits: 0 }), pc);
      await pc.setLocalDescription(await pc.createOffer()); await settle(pc); if (pc === this.pc) { pc.sent = true; this.send({ $: 'offer', id, sdp: pc.localDescription.sdp }); }
    }
    async answer(m) {
      if (this.noRTC) return; const pc = this.make(m.id); pc.ondatachannel = e => this.wire(e.channel, pc); await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      await pc.setLocalDescription(await pc.createAnswer()); await settle(pc); if (pc === this.pc) { pc.sent = true; this.send({ $: 'answer', id: m.id, sdp: pc.localDescription.sdp }); }
    }

    // 從背景切回來時,馬上檢查每條連線
    wake() { if (this.dead) return; this.hubs.forEach(h => h.wake()); this.dials = 0; this.flush(true); }
    close() { if (this.dead) return; if (this.peer) { this.send({ $: 'bye' }); this.flush(true); } this.dead = true; clearInterval(this.tm); setTimeout(() => { this.hang(); this.hubs.forEach(h => h.close()); }, 500); }
  }

  const api = { Link, code: () => rand(6), clean };
  if (typeof module !== 'undefined') module.exports = api; else root.Net = api;
})(typeof window !== 'undefined' ? window : globalThis);
