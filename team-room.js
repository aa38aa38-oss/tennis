// 團隊模式連線版的房間畫面:選位子、選雞、開打,還有比賽中的斷線提示。
// 連線在 net.js 的 Party,座位和換人規則在 team-net.js 的 Crew。game.js 把共用的工具(G)交過來。
window.TeamRoom = function (G) {
  'use strict';
  const { $, CHARS, btn, img, screen, say, save, store, pick, TU } = G, THEMES = Draw.THEMES, ids = Object.keys(CHARS), LEVEL = [[.25, '輕鬆'], [.5, '普通'], [.8, '凶猛']], now = () => performance.now();
  // 目前的房間:{ code, host, party, crew, note 提示, picking 正在選雞, auto 大家準備好就開打, seat 上次看到的位子, moved 是我自己要換的, html 畫面內容, since 進房時間, end 比賽結果 }
  let r = null;
  const label = n => n === 1 ? '房主' : n ? `${n} 號` : '朋友', name = sid => label(r.crew.no(sid)), inMatch = () => !!r && r.crew.view === 'match';
  const names = L => { const a = L.map(k => r.crew.no(k)).sort(), b = a.filter(k => k > 1); return (a[0] === 1 ? '房主' + (b[0] ? '、' : '') : '') + (b[0] ? b.join('、') + ' 號' : ''); }; // 房主、2、3 號

  /* ---------- 進出 ---------- */
  function enter(code, host) {
    if (r) close(); const h = history.state, on = {}, set = Object.assign({ ai: .5, th: 'farm' }, save.room), q = r = { code, host, note: '', picking: false, auto: false, seat: -1, moved: false, html: '', since: now(), end: null };
    q.party = new Net.Party(code, host, on, h && h.r === code ? h.sid : ''); // 重新整理網頁後還是同一個人
    q.crew = new TeamLink.Crew({ party: q.party, id: ids.includes(save.last) ? save.last : 'rooster', th: THEMES[set.th] ? set.th : 'farm', ai: set.ai, themes: Object.keys(THEMES) }, { show, begin, stop });
    const out = s => () => { leave(); G.friend(s, true); }, old = '有人的遊戲版本不同,請大家都重新整理網頁再試。';
    const W = Object.assign(q.crew.wires, { host() { }, closed: out('房主離開了,這個房間已經關閉。'), full: out('這個房間已經有四個人了。'), old: host ? () => { if (q.note !== old) { q.note = old; show(); } } : out(old), fail: out('這個瀏覽器不支援連線,請改用 Chrome 或 Safari 開啟。') });
    for (const k in W) on[k] = (...a) => { if (r === q) W[k](...a); };
    try { host ? sessionStorage.setItem('room', code) : sessionStorage.removeItem('room'); } catch (e) { }
    history.replaceState({ r: code, sid: q.party.sid }, '', location.pathname + (host ? '' : '?r=' + code)); G.awake(); TU.load('props'); show();
  }
  function close() { if (inMatch()) G.halt(); r.party.close(); r = null; $('#wait').hidden = true; }
  function leave() { if (r) close(); try { sessionStorage.removeItem('room'); } catch (e) { } history.replaceState(null, '', location.pathname); G.sleep(); G.title(); }

  /* ---------- 比賽 ---------- */
  function begin(g, why, held) {
    const c = r.crew, i = g.seats.findIndex(q => q.who === r.party.sid), t = i >> 1, id = k => g.seats[k].id; Object.assign(r, { note: '', picking: false, auto: false, html: '', seat: i, moved: false });
    G.startMatch({ me: id(t * 2), op: id(2 - t * 2), th: g.th, net: true, why, team: { net: g, sid: r.party.sid }, win: () => end(true), lose: () => end(false), quit: leave }); c.attach(G.m());
    if (why) { const [k, n] = why.split(':'), me = c.no(r.party.sid) === +n, w = label(+n); k === 're' ? say('這一分重打', me ? '你連回來了' : `${w}連回來了`) : k === 'in' ? say(me ? '換你上場' : '換人上場', me ? '' : `${w}來了`) : say('電腦接手', w + (k === 'bye' ? '離開了' : '不在')); }
    if (held || document.hidden) G.pause(); notice();
  }
  function end(win) {
    const m = G.m(), s = m.s[m.my], o = m.s[1 - m.my], [a, b] = [m.games[m.my], m.games[1 - m.my]]; r.html = '';
    r.end = `<h2 style="font-size:40px;color:${win ? 'var(--gold)' : '#ffb3a8'}">${win ? '勝利!' : '落敗…'}</h2><p>我隊 ${a} 比 ${b} 對手</p><div class="info"><p>我隊使壞得逞 <b>${s.hits}</b> 次,被打飛 ${s.boots} 次</p><p>對手使壞得逞 <b>${o.hits}</b> 次,被打飛 ${o.boots} 次</p><p>最長來回 ${m.longest} 拍</p></div>`; r.crew.over(); show(); notice();
  }
  function stop(note) { G.halt(); r.note = note; r.html = ''; notice(); show(); } // 比賽中斷,回房間
  // 場上有人斷線或暫停時的提示
  function notice() {
    const e = $('#wait'), c = r && r.crew; let s = ''; if (inMatch()) {
      const p = c.paused, w = c.waiting, boss = r.party.boss, L = r.party.mates, cut = L.length && L.every(x => x.away) && (L.length > 1 || !r.party.online), // cut:誰都聽不到,是自己的網路斷了
        left = (a, b) => Math.max(1, Math.ceil((a - b) / 1000)), x = w && r.party.peers.get(w);
      if (cut) s = '你的網路斷了,正在重新連線…';
      else if (p) s = `${name(p)}暫停中` + (p === boss ? '…' : `,${left(c.pause.get(p) + TeamLink.IDLE, now())} 秒後電腦接手`);
      else if (w === boss) s = x && now() - x.last > 15000 ? '房主還沒回來,想離開請按右上角的暫停' : '房主斷線了,等候連回來…'; else if (w) s = `${name(w)}斷線了,${left(x ? x.last + TeamLink.WAIT : 0, now())} 秒後電腦接手`;
    }
    e.hidden = !s; if (e.textContent !== s) e.textContent = s;
  }

  /* ---------- 房間 ---------- */
  // 座位、準備狀態或連線有變:重畫現在的畫面
  function show() {
    const c = r.crew, s = c.seat; if (c.R) c.R.seats.forEach((q, i) => i & 1 ? TU.load(q.id) : Draw.load(q.id));
    if (s !== r.seat) { if (r.seat >= 0 && s >= 0 && !r.moved && c.view !== 'match') r.note = '朋友跟你換了位子。'; r.seat = s; r.moved = false; }
    if (c.halted && c.view === 'lobby' && c.R && !c.R.on) c.halt(false); // 比賽已經打完,不用再請人等我
    if (r.auto && c.view === 'lobby' && c.start()) return; if (!c.others.length) r.auto = false; if (r.picking) return; if (c.view === 'lobby') lobby(); if (c.view === 'result') after();
  }
  // 內容沒變就不重畫,手指按到一半的按鈕才不會被換掉;重畫時留在原來捲到的地方
  function put(cls, html, acts, then) { if (r.html === html) return; const old = $('#ui').lastChild, y = r.html && old ? old.scrollTop : 0; r.html = html; screen(cls, html, acts); const d = $('#ui').lastChild; if (then) then(d); d.scrollTop = y; }
  const seg = (k, l, v) => `<div class="row seg">${l.map(([a, t]) => `<button data-act="${k}" data-v="${a}" class="${String(v) === String(a) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  function lobby() {
    const c = r.crew, R = c.R, sid = r.party.sid, me = c.seat, T = me < 0 ? 0 : me >> 1, n = c.others.length, S = R ? R.seats : [], bots = S.some(q => !q.who), full = R && !bots, even = [0, 2].some(i => S[i] && !S[i].who && S[i + 1].who && S[2 - i].who), // even:電腦補打球的位子、對面是真人,強度會看比分調整(team-net.js 的 fill)
      lack = R ? c.lack : [], mine = R && R.ok[sid], go = o => { r.note = ''; r.auto = false; c.want(o); };
    const card = i => { const q = S[i], you = q.who === sid, gone = q.who && !you && r.party.away(q.who); return `<button class="seat${you ? ' you' : q.who ? '' : ' bot'}" data-act="seat" data-v="${i}">${i & 1 ? TU.mug(q.id) : img(q.id)}<span><b>${i & 1 ? '搗蛋' : '打球'}</b><em>${CHARS[q.id].name}</em><em>${q.who ? (you ? '你・' : '') + name(q.who) : '電腦'}</em>${gone ? '<em class="bad">斷線中</em>' : q.who && R.ok[q.who] ? '<em class="ok">準備好了</em>' : ''}</span></button>`; };
    const side = (t, h, k) => `<div class="tm ${k}"><h3>${h}</h3>${card(t * 2)}${card(t * 2 + 1)}</div>`;
    const wait = R && R.on && !c.halted ? '<div class="info"><p><b>比賽進行中,這一分打完就換你上場。</b></p></div>' : '', act = !R || wait ? '' : R.on ? btn('back', '回到比賽', 'gold mid', '電腦先幫你打,下一分換你上場')
      : r.host ? (!n ? '' : btn('start', '開打', 'gold mid', r.auto ? `等 ${names(lack)}準備好,就會自動開打` : lack.length ? `還在等 ${names(lack)}按「準備好了」` : '大家都準備好了')) : btn('ok', mine ? '取消準備' : '準備好了', mine ? 'sub mid' : 'gold mid', mine ? '等房主按「開打」' : '');
    const alone = r.host && !n, share = !R || full ? '' : `<div class="row">${btn('share', n ? '再找朋友' : '傳連結給朋友', n ? 'sub mid' : 'gold mid')}${btn('copy', '複製連結', 'sub mid')}</div>`, set = !R || R.on ? '' : r.host ? `<div class="set">${bots ? `<p>電腦</p>${seg('ai', LEVEL, R.ai)}` : ''}<p>球場</p>${seg('th', Object.entries(THEMES).map(([k, v]) => [k, v.name]), R.th)}</div>` : `<p>球場:${THEMES[R.th].name}${bots ? `,電腦強度:${(LEVEL.find(l => l[0] === R.ai) || LEVEL[1])[1]}` : ''}(房主選的)</p>`;
    put('room', `<h2>房號<b class="code">${r.code}</b></h2>${R ? `<div class="crew">${side(T, '我隊', 'me')}${side(1 - T, '對手', 'op')}</div><p class="tip">點別的位子換過去,點自己的換雞${bots ? ',空位由電腦上場' + (even ? ',強度會看比分調整' : '') : ''}。</p>` : ''}<p id="net"></p>${r.note ? `<div class="info"><p><b>${r.note}</b></p></div>` : ''}${wait}${set}${alone ? '' : share}<div class="foot push">${alone ? share : act}<div class="row">${btn('b', '離開', 'sub mid')}${R && r.host && bots && !R.on ? btn('mix', '換電腦的雞', 'sub mid') : R && !R.on ? btn('own', '換我的雞', 'sub mid') : ''}</div></div>`, {
      seat: v => { v = +v; if (v === me) return choose(); if (R.on && S[v].who) return; r.moved = true; go({ seat: v }); }, own: choose, ok: () => go({ ok: mine ? 0 : 1 }), mix: () => { r.auto = false; c.mix(true); c.push(); }, back: () => { r.note = ''; c.halt(false); r.html = ''; show(); },
      start: () => { r.note = ''; if (!c.start()) { r.auto = true; show(); } }, ai: v => { save.room = { ...save.room, ai: +v }; store(); c.set({ ai: +v }); }, th: v => { save.room = { ...save.room, th: v }; store(); c.set({ th: v }); },
      share: () => { const o = { title: '野雞網球隊', text: text(), url: url() }; if (!navigator.share) return copy(); navigator.share(o).catch(e => { if (e.name !== 'AbortError') copy(); }); }, copy, b: leave,
    }, TU.icons); netLine();
  }
  const url = () => `${location.origin}${location.pathname}?r=${r.code}`, text = () => `來跟我玩「野雞網球隊」2 打 2!點開連結就能加入,房號 ${r.code}`;
  async function copy() {
    const s = text() + '\n' + url(), q = r; let ok = false; try { await navigator.clipboard.writeText(s); ok = true; } catch (e) { const t = document.createElement('textarea'); t.value = s; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch (x) { } t.remove(); }
    if (r === q) { r.note = ok ? '已複製邀請連結,貼給朋友就可以了。' : '沒辦法自動複製,請把房號告訴朋友。'; show(); }
  }
  // 選自己的雞;搗蛋的位子看的是陷阱和暗招
  function choose() {
    const c = r.crew, q = r, sab = c.seat & 1; if (c.seat < 0) return; r.picking = true; r.html = ''; if (c.R.ok[r.party.sid]) c.want({ ok: 0 }); const back = () => { if (r !== q) return; r.picking = false; show(); };
    pick(sab ? '選搗蛋的雞' : '選打球的雞', ids, id => { if (r !== q) return; save.last = id; store(); c.want({ id }); back(); }, back, { cur: c.R.seats[c.seat].id, ...(sab ? TU.sabPick : {}) });
  }
  function netLine() {
    const e = $('#net'); if (!e) return; const p = r.party, L = p.mates.filter(x => x.inst && !x.away), wait = now() - r.since, ms = L.map(x => x.rtt).filter(v => v !== null), hop = L.some(x => !p.live(x)); let s;
    if (!p.online && !L.length) s = wait > 9000 ? '連不上網路,請檢查網路,或換成手機行動網路再試。' : '正在連上網路…';
    else if (!r.host && !p.inside) s = wait > 6000 ? '還沒找到房主。請房主打開遊戲、停在房間畫面。' : '正在找房主…';
    else if (!L.length) s = r.host && !p.mates.length ? '房間開好了,等朋友加入。這個畫面要開著。' : '朋友斷線了,等候連回來…';
    else s = `${L.length + 1} 個人連上了` + (!ms.length || wait < 6000 ? '。' : `,訊息來回${L.length > 1 ? '最慢' : ''} ${Math.round(Math.max(...ms))} 毫秒${hop ? '(有人經轉接站,會慢一點)' : ''}。`);
    if (e.textContent !== s) e.textContent = s;
  }

  /* ---------- 打完 ---------- */
  function after() {
    const c = r.crew, R = c.R, ok = R ? c.others.filter(k => R.ok[k]) : [], back = again => () => { r.html = ''; c.lobby(); if (again) r.host ? r.auto = true : c.want({ ok: 1 }); show(); };
    put('dim', `${r.end}${btn('r', '再打一場', 'gold mid', ok.length ? `${names(ok)}準備好了` : '')}<div class="row">${btn('s', '回房間換位子', 'sub mid')}${btn('b', '離開', 'sub mid')}</div>`, { r: back(true), s: back(false), b: leave });
  }

  let at = 0;
  return {
    enter, leave, get on() { return !!r; }, get room() { return r; }, get paused() { return !!r && !!r.crew.paused; }, hint: '大家會等你,超過 30 秒就由電腦先幫你打。', send: g => r && r.party.send(g), halt: on => r && r.crew.halt(!!on),
    wake() { if (r) { r.party.wake(); G.awake(); } }, tick(t) { if (!r || t < at) return; at = t + 500; r.crew.tick(); if (r) { netLine(); notice(); } },
  };
};
