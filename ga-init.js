/* Google Analytics 4: notice-and-opt-out loader (AP Analytics Assessment v1, 2026-11-13).

   - GA4 loads by default unless the visitor has turned analytics off on this browser.
   - The opt-out is stored in localStorage ('ias-analytics-off' = '1'). While it is set, gtag.js is
     never requested, window.gtag is a no-op (so script.js events send nothing), and GA's own
     ga-disable flag is set.
   - Turning analytics off also clears first-party _ga / _ga_* cookies where the browser allows.
   - Google Signals and ad personalization are switched off in the config below. No User-ID.
   - A small notice bar is shown until the visitor presses OK. Pressing OK only hides the notice;
     it is NOT consent and changes nothing about tracking.
   - Any element with [data-analytics-toggle] (footer + notice) turns analytics off / back on.

   Same-origin file so the CSP can stay strict (no inline scripts). gtag.js is injected from
   https://www.googletagmanager.com, which script-src already allows. */
(function () {
  var GA_MEASUREMENT_ID = 'G-LSB3NXXYZD';
  var OFF_KEY = 'ias-analytics-off';
  var NOTICE_KEY = 'ias-analytics-notice-ok';
  var loaded = false;

  function store(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) { /* storage blocked: the choice simply lasts for this page view */ }
  }
  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function isOff() { return read(OFF_KEY) === '1'; }

  function noop() {}

  function start() {
    if (!GA_MEASUREMENT_ID || loaded) return;
    window['ga-disable-' + GA_MEASUREMENT_ID] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    // The page view is queued as an ordinary event (not sent by config) so the exit ping below can
    // hand it over if the visitor leaves before gtag.js loads, without gtag sending it a second time.
    window.gtag('config', GA_MEASUREMENT_ID, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      send_page_view: false
    });
    window.gtag('event', 'page_view');
    loaded = true;
    // gtag.js is about 180KB and 0.4 to 1s of main-thread work on a phone. It is fetched on the
    // visitor's first scroll, tap or key press, or 8 seconds after the page loads if they do none of
    // those, so it never competes with the page loading. Calls made before then (the page view,
    // click events) wait in dataLayer and are sent as soon as it runs. If the visitor leaves first,
    // sendExitPing() delivers them instead.
    var injected = false;
    var triggers = ['scroll', 'pointerdown', 'touchstart', 'keydown'];
    var inject = function () {
      if (injected) return;
      injected = true;
      triggers.forEach(function (t) { window.removeEventListener(t, onFirstInput, listenOpts); });
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_MEASUREMENT_ID);
      document.head.appendChild(s);
    };
    var listenOpts = { passive: true, capture: true };
    var onFirstInput = function () {
      interacted = true;
      if ('requestIdleCallback' in window) window.requestIdleCallback(inject, { timeout: 1000 });
      else window.setTimeout(inject, 200);
    };
    triggers.forEach(function (t) { window.addEventListener(t, onFirstInput, listenOpts); });
    var startTimer = function () { window.setTimeout(inject, 8000); };
    if (document.readyState === 'complete') startTimer();
    else window.addEventListener('load', startTimer, { once: true });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') sendExitPing();
    });
    window.addEventListener('pagehide', sendExitPing);
  }

  /* ---------------- Exit ping ----------------
     Covers visitors who leave (or switch to the phone dialer after tapping Call) before gtag.js has
     loaded. Any queued events, including the page view, are taken out of dataLayer and sent with
     navigator.sendBeacon in the same GA4 format gtag.js uses, so nothing is counted twice if gtag.js
     loads later. The _ga and _ga_<id> cookies are read or written in gtag's own format, so a later
     gtag.js load continues the same visitor and session.
     NOTE: this request format is what gtag.js sends but it is not officially documented by Google.
     If Google changes it, only these quick visits stop being counted; everything else is unaffected.
     Check in GA4 Realtime: open the site, close it within a few seconds, and the visit should appear. */
  var interacted = false;
  var hitSeq = 0;
  var pageId = String(Math.floor(Math.random() * 2147483647));
  var firstPing = true;

  function readCookie(name) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.$?*|{}()[\]\\/+^]/g, '\\$&') + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function writeCookie(name, value) {
    var host = location.hostname.replace(/^www\./, '');
    var domain = host.indexOf('.') > 0 && !/^[\d.]+$/.test(host) ? '; domain=.' + host : '';
    document.cookie = name + '=' + value + '; max-age=63072000; path=/' + domain + '; SameSite=Lax' +
      (location.protocol === 'https:' ? '; Secure' : '');
  }

  function gtagIsRunning() {
    // gtag.js replaces dataLayer.push with its own function once it has processed the queue.
    return !!window.dataLayer && window.dataLayer.push !== Array.prototype.push;
  }

  function sendExitPing() {
    if (!loaded || isOff() || gtagIsRunning() || !navigator.sendBeacon) return;
    var dl = window.dataLayer || [];
    var events = [];
    for (var i = dl.length - 1; i >= 0; i--) {
      var e = dl[i];
      if (e && e[0] === 'event' && typeof e[1] === 'string') { events.unshift(e); dl.splice(i, 1); }
    }
    if (!events.length) return;

    var now = Math.floor(Date.now() / 1000);
    var firstVisit = false;
    var cid = null;
    var gaCookie = readCookie('_ga');
    var m = gaCookie && gaCookie.match(/^GA1\.\d+\.(\d+\.\d+)$/);
    if (m) cid = m[1];
    else {
      cid = Math.floor(Math.random() * 2147483647) + '.' + now;
      firstVisit = true;
      var levels = location.hostname.replace(/^www\./, '').split('.').length - 1;
      writeCookie('_ga', 'GA1.' + levels + '.' + cid);
    }

    var sKey = '_ga_' + GA_MEASUREMENT_ID.replace(/^G-/, '');
    var sCookie = readCookie(sKey) || '';
    var sid = null, sct = 0, last = 0, v2 = true;
    var g2 = sCookie.match(/^GS2\.\d+\.s(\d+)\$o(\d+)\$g\d+\$t(\d+)/);
    var g1 = sCookie.match(/^GS1\.\d+\.(\d+)\.(\d+)\.\d+\.(\d+)/);
    var g = g2 || g1;
    if (g1 && !g2) v2 = false;
    if (g) { sid = g[1]; sct = parseInt(g[2], 10) || 0; last = parseInt(g[3], 10) || 0; }
    var newSession = !sid || now - last > 1800;
    if (newSession) { sid = String(now); sct += 1; }
    var seg = interacted ? 1 : 0;
    writeCookie(sKey, v2
      ? 'GS2.1.s' + sid + '$o' + sct + '$g' + seg + '$t' + now + '$j0$l0$h0'
      : 'GS1.1.' + sid + '.' + sct + '.' + seg + '.' + now + '.0.0.0');

    events.forEach(function (e) {
      var q = {
        v: '2', tid: GA_MEASUREMENT_ID, _p: pageId, cid: cid, sid: sid, sct: String(sct), seg: String(seg),
        _s: String(++hitSeq), ul: (navigator.language || '').toLowerCase(),
        sr: screen.width + 'x' + screen.height, npa: '1',
        dl: location.href, dt: document.title, en: e[1]
      };
      if (firstPing) {
        if (document.referrer) q.dr = document.referrer;
        if (newSession) q._ss = '1';
        if (firstVisit) q._fv = '1';
        firstPing = false;
      }
      var params = e[2] || {};
      for (var k in params) {
        if (!Object.prototype.hasOwnProperty.call(params, k)) continue;
        var val = params[k];
        if (typeof val === 'number') q['epn.' + k] = String(val);
        else if (typeof val === 'string') q['ep.' + k] = val;
      }
      var qs = Object.keys(q).map(function (key) {
        return encodeURIComponent(key) + '=' + encodeURIComponent(q[key]);
      }).join('&');
      navigator.sendBeacon('https://www.google-analytics.com/g/collect?' + qs);
    });
  }

  function clearGaCookies() {
    var names = document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
      .filter(function (n) { return n === '_ga' || n.indexOf('_ga_') === 0 || n === '_gid'; });
    var parts = location.hostname.split('.');
    var domains = [''];
    for (var i = 0; i < parts.length - 1; i++) domains.push('; domain=.' + parts.slice(i).join('.'));
    names.forEach(function (n) {
      domains.forEach(function (d) {
        document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
      });
    });
  }

  function turnOff() {
    store(OFF_KEY, '1');
    if (GA_MEASUREMENT_ID) window['ga-disable-' + GA_MEASUREMENT_ID] = true;
    window.gtag = noop;
    clearGaCookies();
    render();
  }

  function turnOn() {
    store(OFF_KEY, null);
    if (loaded) {
      // gtag.js is already on the page: re-enable it without loading it twice.
      window['ga-disable-' + GA_MEASUREMENT_ID] = false;
      window.gtag = function () { window.dataLayer.push(arguments); };
    } else {
      start();
    }
    render();
  }

  if (isOff()) {
    if (GA_MEASUREMENT_ID) window['ga-disable-' + GA_MEASUREMENT_ID] = true;
    window.gtag = noop;
  } else {
    start();
  }
  if (!GA_MEASUREMENT_ID) window.gtag = noop;

  window.IASAnalytics = { isOff: isOff, turnOff: turnOff, turnOn: turnOn };

  /* ---------------- Notice bar + toggles ---------------- */
  var bar = null;

  function render() {
    var off = isOff();
    var toggles = document.querySelectorAll('[data-analytics-toggle]');
    for (var i = 0; i < toggles.length; i++) {
      toggles[i].textContent = off ? 'Turn on analytics' : 'Turn off analytics';
      toggles[i].setAttribute('aria-pressed', off ? 'true' : 'false');
    }
    var status = document.getElementById('analytics-status');
    if (status) status.textContent = off ? 'Analytics is off on this browser.' : 'Analytics is on.';
  }

  function buildBar() {
    if (read(NOTICE_KEY) === '1' || isOff()) return;
    bar = document.createElement('section');
    bar.className = 'analytics-notice';
    bar.setAttribute('aria-label', 'Analytics notice');
    bar.innerHTML =
      '<p class="analytics-notice-text">We use analytics to understand how visitors use this site. ' +
      '<a href="/privacy#analytics">Privacy Policy</a> · ' +
      '<button type="button" class="link-button" data-analytics-toggle>Turn off analytics</button></p>' +
      '<button type="button" class="btn btn-blue analytics-notice-ok">OK</button>';
    document.body.appendChild(bar);
    document.body.classList.add('has-analytics-notice');
    bar.querySelector('.analytics-notice-ok').addEventListener('click', function () {
      store(NOTICE_KEY, '1');
      closeBar();
    });
  }

  function closeBar() {
    if (!bar) return;
    bar.remove();
    bar = null;
    document.body.classList.remove('has-analytics-notice');
  }

  function init() {
    buildBar();
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-analytics-toggle]') : null;
      if (!t) return;
      e.preventDefault();
      if (isOff()) turnOn(); else turnOff();
      // Once the visitor has made a choice from the notice, it has done its job.
      if (bar && bar.contains(t)) { store(NOTICE_KEY, '1'); closeBar(); }
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
