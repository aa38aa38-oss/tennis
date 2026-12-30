// 跟朋友連線:兩支手機直接互傳(WebRTC)。Link 是 1 對 1,Party 是團隊模式最多四個人的房間。
// 一開始的牽線,以及直連不成時的轉送,走免費公用的 MQTT 轉接站;內容都先用房號加密,轉接站看不到。
(function (root) {
  'use strict';
  const HUBS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const VER = 4, ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', enc = new TextEncoder(), dec = new TextDecoder(), now = () => performance.now(); // 房號不用容易看錯的 0 O 1 I L
  const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => ABC[v % ABC.length]).join('');
  // 房號:1 對 1 是 6 碼,團隊模式是 T 開頭的 7 碼,看房號就知道要進哪一種房間
  const code = team => { if (team) return 'T' + rand(6); let c; do c = rand(6); while (c[0] === 'T'); return c; }, isTeam = c => c.length === 7;
  const clean = s => { s = String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); return (s.length === 6 || (s.length === 7 && s[0] === 'T')) && [...s].every(c => ABC.includes(c)) ? s : ''; };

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
  const RTC = root.RTCPeerConnection; // 沒有就只走轉接站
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

  /* ---------- 最多四個人的房間 ----------
     每個人把同一份訊息送給大家:事件統一編號,每個人都確認收到了才收掉,所以掉包也不會漏。
     兩兩之間能直連就直連,連不成的走轉接站(送一次,其他人都收得到)。
     名單由房主決定,寫在房主送出的每一包裡;有人重新整理網頁(inst 會變)或離開再回來,都會自己接上。 */
  const TEAM = 1, ROOM = 4;
  class Party {
    // on: list() 名單變了、join(sid) 有人進來或重新整理回來、msg(o, sid) 事件、state(p, sid) 位置、lost(sid, bool) 斷線或恢復、gap(sid) 漏了他的事件、bye(sid, 幾號) 離開、host() 找到房主、closed() 房主關了房間、full()、old()、fail(e)
    constructor(code, host, on, sid) {
      Object.assign(this, { code, host, on, sid: sid || rand(10), inst: rand(4), boss: '', slots: [], peers: new Map(), un: [], sn: 0, cn: 0, hubs: [], state: null, dead: false, no: 0, keepAt: 0, askAt: now(), relayAt: 0, noRTC: !RTC, past: new Set() }); // past:說過再見的人,遲到的訊息不理
      if (host) { this.boss = this.sid; this.slots = [this.sid]; } this.begin().catch(e => { if (on.fail) on.fail(e); });
    }
    async begin() {
      const v = this.v = await vault(this.code), top = `wct/${v.room}/t`; if (this.dead) return;
      this.hubs = HUBS.map(u => new Hub(u, top, top, async (d, hub) => { let o; try { o = JSON.parse(await v.open(d)); } catch (e) { return; } this.got(o, hub); }, () => this.relay()));
      this.tm = setInterval(() => this.tick(), 50);
    }
    get online() { return this.hubs.some(h => h.ok); }
    get mates() { return [...this.peers.values()]; }
    get inside() { return this.slots.includes(this.sid); } // 房主把我寫進名單了沒
    no1(sid) { return this.slots.indexOf(sid) + 1; } // 幾號
    live(x, t = now()) { return !!x.rtc && t - x.rtc.seen < 2200; }
    away(sid) { const x = this.peers.get(sid); return sid !== this.sid && (!x || x.away); }
    delay(sid) { const x = this.peers.get(sid); return !x || x.rtt === null ? .12 : (x.rtt + x.jit) / 1000; } // 一來一回幾秒

    add(sid) { const x = { sid, inst: '', old: new Set(), ack: this.sn, rtc: null, pc: null, dials: 0, dialAt: 0, last: now(), away: false, hubs: new Map() }; this.renew(x, ''); this.peers.set(sid, x); return x; }
    renew(x, inst) { Object.assign(x, { inst, rx: -1, later: new Map(), cs: 0, echo: null, rtt: null, jit: 0 }); }
    drop(sid) { const x = this.peers.get(sid); if (x) { this.hang(x); this.peers.delete(sid); } }
    // 房主:請走很久沒消息的人
    kick(sid) { const i = this.slots.indexOf(sid); if (i > 0) { this.slots[i] = ''; this.drop(sid); this.relay(); this.on.list(); } }

    /* 送出 */
    send(m, to) { if (this.dead) return; this.un.push([++this.sn, m, to || '']); this.burst(); }
    burst() { const t = now(); let rest = false; for (const x of this.mates) this.live(x, t) ? this.direct(x) : rest = true; if (rest) this.relay(); }
    // b:還留著的最早一則,比它早的都不會再送了
    pack(list) {
      const t = now(), m = {}, on = list.filter(x => !x.away), least = Math.min(this.sn, ...(on.length ? on : list).map(x => x.ack)), e = this.un.filter(u => u[0] > least).slice(0, 60).map(u => !u[2] ? [u[0], u[1]] : list.some(x => x.sid === u[2]) ? u : [u[0]]); // 給某個人的事件,第三格寫是誰
      for (const x of list) m[x.sid] = [x.inst, x.rx, x.echo ? x.echo[0] : 0, x.echo ? Math.round(t - x.echo[1]) : 0];
      const o = { v: TEAM, s: this.sid, i: this.inst, b: this.un.length ? this.un[0][0] : this.sn + 1, e, c: ++this.cn, q: Math.round(t), m, p: this.state ? this.state() : 0 }; if (this.host) { o.h = 1; o.l = this.slots; } return o;
    }
    direct(x) { x.sentAt = now(); x.rtc.send(JSON.stringify(this.pack([x]))); }
    // 走轉接站:平常挑一個大家都收得到的站;all 是每一站都送
    relay(few) {
      if (this.dead || !this.v) return; const t = this.relayAt = now(), L = this.mates, rest = L.filter(x => !this.live(x, t)), one = few && this.hubs.find(h => h.ok && rest.every(x => t - (x.hubs.get(h) || -9e9) < 4000));
      this.post(this.pack(L), one ? [one] : this.hubs);
    }
    post(o, hubs) { this.v.seal(JSON.stringify(o)).then(u => { for (const h of hubs) h.send(u); }); }
    tick() {
      const t = now(); if (t - this.keepAt > 1000) { this.keepAt = t; this.trim(); for (const x of this.mates) if (this.live(x, t)) this.direct(x); this.relay(); } // 每秒在每條路上都報平安
      else {
        let rest = false; for (const x of this.mates) { const due = this.un.some(u => u[0] > x.ack) ? Math.max(200, x.rtt * 1.5 || 0) : 1e9; if (this.live(x, t)) { if (t - (x.sentAt || 0) >= Math.min(this.state ? 45 : 1e9, due)) this.direct(x); } else if (!x.away || t - x.last < 12000) rest = rest || t - this.relayAt >= Math.min(this.state ? 120 : 1e9, due); }
        if (rest) this.relay(!!this.state);
      }
      const quiet = this.mates.some(x => x.away) || !this.mates.length; if (t - this.askAt > (quiet ? 3000 : 20000)) { this.askAt = t; this.hubs.forEach(h => h.check(t)); } else this.hubs.forEach(h => { if (h.asked) h.check(t); });
      const me = this.slots.indexOf(this.sid);
      for (const x of this.mates) {
        const gone = t - x.last > 3500; if (gone !== x.away) { x.away = gone; this.on.lost(x.sid, gone); if (this.dead) return; }
        if (x.rtc && t - x.rtc.seen > 8000) this.hang(x);
        if (me >= 0 && this.slots.indexOf(x.sid) > me && x.inst && !x.away && !x.rtc && !this.noRTC && x.dials < 5 && t - x.dialAt > (x.dials ? 4000 + x.dials * 6000 : 0)) this.dial(x); // 號碼小的人負責打給號碼大的
      }
    }
    // 大家都收到的事件就收掉;斷線超過 12 秒的人不等了,他回來會發現漏了訊息,再跟房主要一次
    trim() { const t = now(), L = this.mates.filter(x => t - x.last < 12000); this.un = this.un.filter(u => L.some(x => x.ack < u[0] && (!u[2] || u[2] === x.sid))); }

    /* 收到 */
    got(o, path) {
      if (this.dead || !o || typeof o.s !== 'string' || o.s === this.sid || this.past.has(o.s + o.i)) return; const t = now();
      if (o.v !== TEAM) { if (this.host || o.h) this.on.old(); return; }
      if (this.host) { if (!this.peers.has(o.s) && !this.admit(o)) return; }
      else if (o.h) {
        if (o.full === this.sid) { this.no = this.no || t; if (t - this.no > 4500) this.on.full(); return; }
        if (o.s !== this.boss) { const b = this.peers.get(this.boss); if (b && t - b.last < 2500) return; for (const x of this.mates) this.drop(x.sid); this.boss = o.s; this.slots = []; this.add(o.s); this.on.host(); if (this.dead) return; }
      }
      const x = this.peers.get(o.s); if (!x) return; let fresh = false; // 不在名單上的人先不理
      if (o.i !== x.inst) { if (x.old.has(o.i)) return; if (x.inst) { x.old.add(x.inst); this.hang(x); x.dials = 0; x.dialAt = 0; } this.renew(x, o.i); fresh = true; x.ack = this.un.length ? this.un[0][0] - 1 : this.sn; }
      x.last = t; path.rtc ? path.seen = t : x.hubs.set(path, t);
      const mine = o.m && o.m[this.sid], known = mine && mine[0] === this.inst; if (known && mine[1] > x.ack) { x.ack = mine[1]; this.trim(); }
      let gap = false; if (x.rx < 0) x.rx = o.b - 1; else if (o.b - 1 > x.rx) { x.rx = o.b - 1; gap = true; for (const n of [...x.later.keys()]) if (n <= x.rx) x.later.delete(n); }
      if (fresh) { this.on.join(x.sid); if (this.dead || this.peers.get(o.s) !== x) return; } if (gap) this.on.gap(x.sid);
      const had = x.rx; for (const [n, m, to] of o.e || []) if (n > x.rx) x.later.set(n, !to || to === this.sid ? m : 0);
      while (x.later.has(x.rx + 1)) { const m = x.later.get(++x.rx); x.later.delete(x.rx); if (m) this.take(x, m); if (this.dead || this.peers.get(o.s) !== x) return; }
      if (o.c > x.cs) {
        x.cs = o.c; if (o.l) this.roll(o.l); if (this.dead || this.peers.get(o.s) !== x) return;
        if (path.rtc || !this.live(x, t)) { // 只用最快的那條路量來回時間
          x.echo = [o.q, t]; if (known && mine[2]) { const v = Math.max(0, t - mine[2] - mine[3]); if (x.rtt === null) x.rtt = v; else { x.jit += (Math.abs(v - x.rtt) - x.jit) * .1; x.rtt += (v - x.rtt) * (v < x.rtt ? .5 : .15); } }
        }
        if (o.p) this.on.state(o.p, x.sid);
      }
      if (x.rx > had && !this.state) this.live(x, t) ? this.direct(x) : this.relay(); // 沒在比賽時馬上回覆收到
    }
    // 房主:有新的人來。還有空位就收;客滿時,位子讓給重新整理網頁或已經斷線的人
    admit(o) {
      let i = [1, 2, 3].find(k => !this.slots[k]); const old = i === undefined && this.slots.findIndex((k, j) => j && this.peers.get(k).away); if (i === undefined && old > 0) { i = old; const k = this.slots[old]; this.drop(k); this.slots[old] = ''; this.on.bye(k, old + 1); }
      if (i === undefined) { this.post({ v: TEAM, s: this.sid, i: this.inst, h: 1, full: o.s, b: 0, c: 0 }, this.hubs); return false; }
      while (this.slots.length < i) this.slots.push(''); this.slots[i] = o.s; this.add(o.s); this.on.list(); return true;
    }
    // 其他人:照房主的名單增減
    roll(l) {
      if (!Array.isArray(l) || l.length > ROOM || l.join() === this.slots.join()) return; this.slots = l.map(String); if (this.inside) this.no = 0;
      for (const k of this.slots) if (k && k !== this.sid && !this.peers.has(k)) this.add(k); for (const x of this.mates) if (!this.slots.includes(x.sid) && x.sid !== this.boss) this.drop(x.sid); this.on.list();
    }
    take(x, m) {
      if (m.$ === 'bye') { if (x.sid === this.boss) return this.on.closed(); if (this.host) { const i = this.slots.indexOf(x.sid); if (i > 0) this.slots[i] = ''; this.past.add(x.sid + x.inst); this.drop(x.sid); this.relay(); this.on.bye(x.sid, i + 1); this.on.list(); } return; }
      if (m.$ === 'offer') return this.answer(x, m).catch(() => { });
      if (m.$ === 'answer') { if (x.pc && x.pc.did === m.id) x.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => { }); return; }
      if (m.$ === 'ice') { if (x.pc && x.pc.did === m.id) x.pc.addIceCandidate(m.c).catch(() => { }); return; }
      this.on.msg(m, x.sid);
    }

    /* 直連:每兩個人一條 */
    hang(x) { const p = x.pc; x.pc = x.rtc = null; if (p) p.close(); }
    make(x, id) { this.hang(x); const pc = x.pc = new RTC({ iceServers: ICE }); pc.did = id; pc.onicecandidate = e => { if (pc.sent && e.candidate && pc === x.pc) this.send({ $: 'ice', id, c: e.candidate.toJSON() }, x.sid); }; return pc; }
    wire(x, ch, pc) {
      const path = { rtc: true, seen: now(), send: s => { if (ch.readyState === 'open') ch.send(s); } };
      ch.onopen = () => { if (pc !== x.pc) return; path.seen = now(); x.rtc = path; x.rtt = null; x.jit = 0; x.dials = 0; this.direct(x); };
      ch.onclose = () => { if (x.rtc === path) x.rtc = null; };
      ch.onmessage = e => { let o; try { o = JSON.parse(e.data); } catch (q) { return; } if (o.s === x.sid) this.got(o, path); };
    }
    async dial(x) {
      x.dialAt = now(); x.dials++; const id = rand(4), pc = this.make(x, id); this.wire(x, pc.createDataChannel('g', { ordered: false, maxRetransmits: 0 }), pc);
      await pc.setLocalDescription(await pc.createOffer()); await settle(pc); if (pc === x.pc) { pc.sent = true; this.send({ $: 'offer', id, sdp: pc.localDescription.sdp }, x.sid); }
    }
    async answer(x, m) {
      if (this.noRTC) return; const pc = this.make(x, m.id); pc.ondatachannel = e => this.wire(x, e.channel, pc); await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      await pc.setLocalDescription(await pc.createAnswer()); await settle(pc); if (pc === x.pc) { pc.sent = true; this.send({ $: 'answer', id: m.id, sdp: pc.localDescription.sdp }, x.sid); }
    }

    wake() { if (this.dead) return; this.hubs.forEach(h => h.wake()); for (const x of this.mates) x.dials = 0; if (this.v) this.relay(); }
    close() { if (this.dead) return; this.state = null; this.send({ $: 'bye' }); this.relay(); this.dead = true; clearInterval(this.tm); setTimeout(() => { for (const x of this.mates) this.hang(x); this.hubs.forEach(h => h.close()); }, 500); }
  }

  const api = { Link, Party, code, clean, isTeam };
  if (typeof module !== 'undefined') module.exports = api; else root.Net = api;
})(typeof window !== 'undefined' ? window : globalThis);
