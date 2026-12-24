/* mobile-guard.js v1 — 讓網頁遊戲在手機上不會被放大、按鍵不會被瀏海擋到
 *
 * 放在 <body> 最前面：<script src="mobile-guard.js"></script>（單一檔案的遊戲就整段貼進 <script>）
 *
 *   data-hold     加在「按住型」的東西上：方向鍵、搖桿區、A/B、整個遊戲畫布。
 *                 這些要用 pointerdown / pointerup 寫，因為會擋掉瀏覽器的 click。
 *   data-native   加在需要捲動或選字的區塊上（輸入框會自動放行）。
 *   --safe-l --safe-r --safe-t --safe-b   要讓開瀏海的寬度，給 CSS 的 padding 用。
 *
 * 為什麼不能只寫 CSS：iPhone 對手機版網頁的「點兩下放大」不看 touch-action，
 * 在沒有 click 功能的地方（畫布、用 pointerdown 的按鍵、空白處）快速點兩下就會放大到 1.6 倍。
 * 只有在觸控事件裡 preventDefault() 才擋得住。
 */
(function () {
  'use strict';
  if (window.__mobileGuard) return;
  var root = document.documentElement;
  var isTop;
  try { isTop = window.top === window; } catch (e) { isTop = false; }

  // ── 1. viewport：Safari 會忽略 user-scalable=no，但「加到主畫面」、App 內建瀏覽器和 Android 都會照做 ──
  var meta = document.querySelector('meta[name="viewport"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'viewport'; document.head.appendChild(meta); }
  meta.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

  var css = document.createElement('style');
  css.textContent =
    'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}' + // 橫放時文字不要自己變大
    'html,body{touch-action:none;overscroll-behavior:none}' +
    '[data-hold]{touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
    '[data-native],input,textarea,select{touch-action:pan-x pan-y}';
  document.head.appendChild(css);

  // ── 2. 觸控 ──
  var TYPING = 'input,textarea,select,[contenteditable=""],[contenteditable="true"]';
  var TAPPABLE = 'a[href],button,label,summary,[role="button"],[onclick],[data-native],' + TYPING;
  var opt = { passive: false, capture: true };
  function elOf(n) { return n && n.nodeType === 3 ? n.parentNode : n; }
  function near(n, sel) { var el = elOf(n); return el && el.closest ? el.closest(sel) : null; }
  function stop(e) { if (e.cancelable) e.preventDefault(); }
  // 按住型：data-hold 和一般按鈕疊在一起時，離手指比較近的那一層說了算
  function isHold(n) {
    var h = near(n, '[data-hold]');
    if (!h) return false;
    var t = near(n, TAPPABLE);
    return !t || t.contains(h);
  }
  function canScroll(n) {
    if (near(n, TYPING)) return true; // 輸入框和拉桿自己處理滑動
    for (var el = elOf(n); el && el !== document.body && el !== root; el = el.parentElement) {
      var s = getComputedStyle(el);
      if (/auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) return true;
      if (/auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) return true;
    }
    return false;
  }

  var start = null, last = null;
  document.addEventListener('touchstart', function (e) {
    var t = e.changedTouches[0];
    start = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
    // 輸入框的字小於 16px，iPhone 一點就會放大整頁，所以在取得焦點之前先補到 16px
    var field = near(e.target, 'input,textarea,select');
    if (field && parseFloat(getComputedStyle(field).fontSize) < 16) field.style.fontSize = '16px';
    if (e.touches.length > 1 || isHold(e.target)) stop(e);
  }, opt);

  document.addEventListener('touchmove', function (e) {
    if (e.touches.length > 1 || (e.scale && e.scale !== 1) || !canScroll(e.target)) stop(e);
  }, opt);

  document.addEventListener('touchend', function (e) {
    var t = e.changedTouches[0], now = e.timeStamp || Date.now(); // 用手指真正按的時間；網頁卡住時 Date.now() 會慢半拍，第二下就漏擋
    var again = last && now - last.at < 500 && Math.hypot(t.clientX - last.x, t.clientY - last.y) < 60;
    last = { at: now, x: t.clientX, y: t.clientY };
    if (isHold(e.target)) return stop(e);
    if (!again || near(e.target, TYPING)) return;
    // 第二下：擋掉放大。擋掉之後瀏覽器不會再送 click，所以自己補一個，連點按鈕才不會沒反應
    var moved = !start || Math.hypot(t.clientX - start.x, t.clientY - start.y) > 12;
    var wasOpen = e.cancelable && !e.defaultPrevented;
    stop(e);
    var el = elOf(e.target);
    if (wasOpen && !moved && el && el.isConnected) {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, clientX: t.clientX, clientY: t.clientY }));
    }
  }, opt);

  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) { document.addEventListener(n, stop, opt); });
  document.addEventListener('dblclick', function (e) { if (!near(e.target, TYPING + ',[data-native]')) stop(e); }, opt);
  document.addEventListener('contextmenu', function (e) { if (isHold(e.target)) stop(e); }, opt);

  // ── 3. 瀏海 ──
  // iPhone 橫放時左右兩側都會回報瀏海寬度，其實只有一側有瀏海；另一側只留 20px，遊戲畫面可以大一點
  var ruler = document.createElement('div');
  ruler.setAttribute('aria-hidden', 'true');
  ruler.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;box-sizing:content-box;' +
    'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  var shown = '';
  function safe() {
    if (!ruler.isConnected) (document.body || root).appendChild(ruler);
    var s = getComputedStyle(ruler);
    var v = { t: parseFloat(s.paddingTop) || 0, r: parseFloat(s.paddingRight) || 0, b: parseFloat(s.paddingBottom) || 0, l: parseFloat(s.paddingLeft) || 0 };
    if (v.l > 30 && v.l === v.r) {
      var a = window.orientation;
      if (a === undefined && window.screen && screen.orientation) a = screen.orientation.angle;
      if (a === 90) v.r = 20; else if (a === -90 || a === 270) v.l = 20;
    }
    var key = [v.t, v.r, v.b, v.l].join();
    if (key === shown) return;
    shown = key;
    for (var k in v) root.style.setProperty('--safe-' + k, v[k] + 'px');
    window.dispatchEvent(new Event('resize')); // 通知遊戲重新排版
  }
  safe();
  window.addEventListener('resize', safe);
  // 手機直接轉 180 度時大小沒變，不會有 resize；有些手機轉完要等一下才量得到新數字
  window.addEventListener('orientationchange', function () { safe(); setTimeout(safe, 300); });
  window.addEventListener('pageshow', safe);
  if (window.ResizeObserver) new ResizeObserver(safe).observe(ruler, { box: 'border-box' });

  // ── 4. 最後一道保險：萬一還是被放大，就把內容等比例縮回去，看起來跟沒放大一樣 ──
  var vv = window.visualViewport, healed = false;
  function heal() {
    var b = document.body;
    if (!b) return;
    if (vv.scale > 1.01 && !near(document.activeElement, TYPING)) {
      healed = true;
      b.style.transformOrigin = '0 0';
      b.style.transform = 'translate(' + vv.pageLeft + 'px,' + vv.pageTop + 'px) scale(' + 1 / vv.scale + ')';
    } else if (healed) {
      healed = false;
      b.style.transform = b.style.transformOrigin = '';
    }
  }
  if (isTop && vv) {
    vv.addEventListener('resize', heal);
    vv.addEventListener('scroll', heal);
    window.addEventListener('pageshow', heal);
    document.addEventListener('focusout', function () { setTimeout(heal, 50); });
  }

  window.__mobileGuard = { version: 1 };
})();
