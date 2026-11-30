(function () {
  'use strict';

  var APP = window.APP;
  var T = APP.t;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var state = { pairs: [], quota: null, hard: null, history: [], running: false };
  var FLAGS = { EUR: '🇪🇺', USD: '🇺🇸', GBP: '🇬🇧', JPY: '🇯🇵', CHF: '🇨🇭', CAD: '🇨🇦', AUD: '🇦🇺', NZD: '🇳🇿' };
  var NAMES = {
    en: { EUR: 'Euro', USD: 'US Dollar', GBP: 'Pound', JPY: 'Yen', CHF: 'Franc', CAD: 'Canadian Dollar', AUD: 'Australian Dollar', NZD: 'NZ Dollar' },
    ru: { EUR: 'Евро', USD: 'Доллар США', GBP: 'Фунт', JPY: 'Иена', CHF: 'Франк', CAD: 'Канадский доллар', AUD: 'Австралийский доллар', NZD: 'Новозел. доллар' },
    hy: { EUR: 'Եվրո', USD: 'ԱՄՆ դոլար', GBP: 'Ֆունտ', JPY: 'Իեն', CHF: 'Ֆրանկ', CAD: 'Կանադական դոլար', AUD: 'Ավստրալիական դոլար', NZD: 'Նորզելանդական դոլար' },
  };
  var ICON = {
    go: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M7 17L17 7M9 7h8v8"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 9v8H9"/></svg>',
    wave: '<svg viewBox="0 0 24 24"><path d="M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
    alert: '<svg viewBox="0 0 24 24"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  };

  // ---------- helpers ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fill(text, vars) { return String(text).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; }); }
  function digits(pair) { return /JPY$/.test(pair) ? 3 : 5; }
  function price(pair, v) { return Number(v).toFixed(digits(pair)); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function flags(pair) { var p = pair.split('/'); return '<span class="flags" aria-hidden="true"><span>' + (FLAGS[p[0]] || '') + '</span><span>' + (FLAGS[p[1]] || '') + '</span></span>'; }
  function pairNames(pair) { var n = NAMES[APP.lang] || NAMES.en; var p = pair.split('/'); return (n[p[0]] || p[0]) + ' / ' + (n[p[1]] || p[1]); }
  /** 2:41:10 / 4:05 */
  function countdown(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    var mm = (h ? String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
    return h ? h + ':' + mm : mm;
  }
  function localTime(iso) {
    var d = new Date(iso);
    return d.toLocaleString(APP.lang === 'hy' ? 'hy-AM' : APP.lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function api(method, path, body) {
    return fetch('/app/api' + path, {
      method: method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    }).then(function (res) {
      if (res.status === 401) { location.href = '/app/login'; throw new Error(T.sessionExpired); }
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) { var err = new Error(data.message || 'error'); err.status = res.status; err.data = data; throw err; }
        return data;
      });
    });
  }

  // ---------- static text ----------
  $('#hello').textContent = fill(T.hello, { name: APP.user.name });
  $('#pairsTitle').textContent = T.pairsTitle;
  $('#pairsSub').textContent = T.pairsSub;
  $('#historyTitle').textContent = T.history;
  $('#disclaimer').textContent = T.disclaimer;
  $('#hardTitle').textContent = T.hardTitle;
  $('#hardRun').textContent = T.hardRun;
  $('#board').innerHTML = '<div class="board-skel"></div>';

  // ---------- quota ----------
  function blockedFor() {
    var q = state.quota;
    if (!q || !q.blocked || !q.nextAvailableAt) return 0;
    return Math.max(0, new Date(q.nextAvailableAt).getTime() - Date.now());
  }

  function renderQuota() {
    var q = state.quota;
    if (!q) return;
    $('#quota').hidden = false;
    // One dot per signal reads well for small limits; bigger limits are shown as text only.
    var dots = '';
    if (q.signalsPerDay <= 6) for (var i = 0; i < q.signalsPerDay; i++) dots += '<i class="' + (i < q.left ? 'on' : '') + '"></i>';
    $('#quotaDots').innerHTML = dots;
    $('#quotaShort').textContent = q.left + '/' + q.signalsPerDay;
    $('#quotaText').textContent = fill(T.left, { n: q.left, total: q.signalsPerDay });
    $('#quota').title = fill(T.left, { n: q.left, total: q.signalsPerDay });
    renderLock();
  }

  function renderLock() {
    var left = blockedFor();
    var locked = left > 0;
    if (!locked && state.quota && state.quota.blocked) { state.quota.blocked = null; refreshMe(); }
    $('#lockBanner').hidden = !locked;
    if (locked) {
      var daily = state.quota.blocked === 'daily_limit';
      $('#lockTitle').textContent = daily ? T.dailyLimit : T.cooldown;
      $('#lockText').textContent = fill(daily ? T.dailyLimitText : T.cooldownText, { t: countdown(left) });
    }
    Array.prototype.forEach.call(document.querySelectorAll('.pair'), function (b) {
      b.disabled = locked || state.running;
      $('.pair-go', b).innerHTML = locked ? '<span class="num">' + countdown(left) + '</span>' + ICON.lock : '<span>' + esc(T.analyze) + '</span>' + ICON.go;
    });
  }

  // ---------- hard analytics card ----------
  function hardBlockedFor() {
    var h = state.hard;
    if (!h || !h.blocked || !h.nextAvailableAt) return 0;
    return Math.max(0, new Date(h.nextAvailableAt).getTime() - Date.now());
  }
  function renderHard() {
    var h = state.hard;
    if (!h || !h.hardPerDay) { $('#hard').hidden = true; return; }
    $('#hard').hidden = false;
    $('#hardSub').textContent = fill(T.hardSub, { n: state.pairs.length || 17 });
    var left = hardBlockedFor();
    if (!left && h.blocked) { h.blocked = null; refreshMe(); }
    $('#hard').classList.toggle('locked', left > 0);
    $('#hardLeft').textContent = left > 0 ? fill(T.hardLocked, { t: countdown(left) }) : fill(T.hardLeft, { n: h.left, total: h.hardPerDay });
    $('#hardRun').disabled = left > 0 || state.running;
  }
  $('#hardRun').addEventListener('click', function () { if (!this.disabled) runHard(); });

  function refreshMe() {
    return api('GET', '/me').then(function (r) { state.quota = r.quota; state.hard = r.hard; renderQuota(); renderHard(); }).catch(function () {});
  }

  // ---------- pairs ----------
  function renderPairs() {
    $('#board').innerHTML = state.pairs.map(function (p) {
      return '<button class="pair" type="button" data-id="' + p.id + '" data-symbol="' + esc(p.symbol) + '">' +
        flags(p.symbol) +
        '<span class="pair-sym">' + esc(p.symbol) + '<small>' + esc(pairNames(p.symbol)) + '</small></span>' +
        '<span class="pair-go"></span></button>';
    }).join('');
    renderLock();
  }
  $('#board').addEventListener('click', function (e) {
    var b = e.target.closest('.pair');
    if (b && !b.disabled) analyze({ id: Number(b.dataset.id), symbol: b.dataset.symbol });
  });

  // ---------- history ----------
  function renderHistory() {
    var list = state.history;
    $('#history').innerHTML = list.length ? list.map(function (s) {
      return '<li class="' + s.direction + '"><div class="h-main"><b>' + esc(s.pair) + (s.kind === 'hard' ? ' <span class="hard-badge">HARD</span>' : '') + '</b><span>' + esc(localTime(s.createdAt)) + ' · <span class="num">' + price(s.pair, s.entry) + '</span> · ' + s.confidence + '%</span></div>' +
        '<span class="h-dir ' + s.direction + '">' + esc(s.direction === 'BUY' ? T.buy : T.sell) + '</span>' +
        '<span class="badge ' + s.status + '">' + esc(T.status[s.status] || s.status) + '</span></li>';
    }).join('') : '<li class="empty">' + esc(T.historyEmpty) + '</li>';
  }
  function loadHistory() {
    return api('GET', '/signals').then(function (list) { state.history = list; renderHistory(); }).catch(function () {});
  }

  // ---------- analysis ----------
  var R = 46, C = 2 * Math.PI * R;

  function openStage(html) {
    $('#stageInner').innerHTML = html;
    $('#stage').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#stage').scrollTop = 0;
  }
  function closeStage() {
    $('#stage').hidden = true;
    document.body.style.overflow = '';
    $('#stageInner').innerHTML = '';
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !state.running && !$('#stage').hidden) closeStage(); });
  $('#stage').addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeStage(); });

  function scanView(pair) {
    return '<div class="scan">' +
      '<div class="dial">' +
        '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b98d3c"/><stop offset=".5" stop-color="#f1d58f"/><stop offset="1" stop-color="#c9a04f"/></linearGradient></defs>' +
          '<circle class="ticks" cx="50" cy="50" r="40"/>' +
          '<circle class="track" cx="50" cy="50" r="' + R + '"/>' +
          '<g class="sweep"><circle cx="50" cy="50" r="' + R + '" fill="none" stroke="rgba(226,193,124,.55)" stroke-width="3" stroke-dasharray="6 ' + (C - 6) + '" stroke-linecap="round"/></g>' +
          '<circle class="fill" id="dialFill" cx="50" cy="50" r="' + R + '" stroke-dasharray="' + C + '" stroke-dashoffset="' + C + '"/>' +
        '</svg>' +
        '<div class="dial-core">' + flags(pair) + '<div class="dial-pair">' + esc(pair) + '</div><div class="dial-pct" id="dialPct">0%</div></div>' +
      '</div>' +
      '<div><h2 class="scan-title" id="stageTitle">' + esc(fill(T.analyzing, { pair: pair })) + '</h2>' +
        '<ol class="steps" id="steps">' + T.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>' +
    '</div>';
  }

  function setProgress(done, total) {
    var pct = Math.round((done / total) * 100);
    var fillEl = $('#dialFill');
    if (fillEl) fillEl.style.strokeDashoffset = String(C * (1 - done / total));
    var p = $('#dialPct');
    if (p) p.textContent = pct + '%';
  }

  /**
   * Walks the steps over at least minAnalysisSeconds; the last step keeps spinning until the real analysis answers.
   */
  function runSteps(request) {
    var items = Array.prototype.slice.call(document.querySelectorAll('#steps li'));
    var n = items.length;
    var total = Math.max(3, APP.pace || 12) * 1000;
    // How "heavy" each step feels: quick checks pass in a blink, the deep ones make the AI think. Shuffled a bit each run.
    var WEIGHTS = [0.5, 1.1, 1.4, 2.3, 2.7, 0.8, 3.4, 1.0, 1.6];
    var weights = items.map(function (_, i) { return (WEIGHTS[i] || 1.2) * (0.55 + Math.random() * 0.9); });
    var sum = weights.reduce(function (a, b) { return a + b; }, 0);
    var waits = weights.map(function (w) { return Math.max(350, (w / sum) * total); });
    var answered = false;
    request.then(function () { answered = true; }, function () { answered = true; });
    var chain = Promise.resolve();
    items.forEach(function (li, i) {
      chain = chain.then(function () {
        li.classList.add('run');
        var last = i === n - 1;
        return sleep(waits[i]).then(function () {
          if (!last) return;
          // Hold the last step until the server is done.
          return request.then(function () {}, function () {});
        }).then(function () {
          li.classList.remove('run');
          li.classList.add('ok');
          setProgress(i + 1, n);
        });
      });
    });
    return chain.then(function () { return sleep(answered ? 450 : 0); }).then(function () { return request; });
  }

  function analyze(pair) {
    if (state.running) return;
    state.running = true;
    renderLock();
    openStage(scanView(pair.symbol));
    var request = api('POST', '/analyze', { pairId: pair.id });
    runSteps(request).then(function (r) {
      if (r.quota) { state.quota = r.quota; renderQuota(); }
      if (r.result === 'signal') { showSignal(r.signal); loadHistory(); }
      else if (r.result === 'closed') showNotice(ICON.moon, T.closed, T.closedText);
      else showNotice(ICON.wave, fill(T.noSignal, { pair: pair.symbol }), T.noSignalText);
    }).catch(function (err) {
      if (err.data && err.data.quota) { state.quota = err.data.quota; renderQuota(); }
      if (err.status === 429) {
        var daily = err.message === 'daily_limit';
        showNotice(ICON.clock, daily ? T.dailyLimit : T.cooldown, fill(daily ? T.dailyLimitText : T.cooldownText, { t: countdown(blockedFor()) }));
      } else if (err.status === 409) showNotice(ICON.clock, T.busy, '');
      else showNotice(ICON.alert, T.failed, T.failedText);
    }).finally(function () {
      state.running = false;
      renderLock();
      renderHard();
    });
  }

  // ---------- hard analytics: the slide ----------
  var CARD_W = 148, CARD_GAP = 12, COPIES = 3;

  function hardView() {
    var cards = '';
    for (var c = 0; c < COPIES; c++) {
      cards += state.pairs.map(function (p) {
        return '<div class="hcard"><div class="hcard-top">' + flags(p.symbol) + '<span class="hcard-ok" aria-hidden="true">✓</span></div>' +
          '<b>' + esc(p.symbol) + '</b><span class="hcard-status">' + esc(T.scanning) + '</span><i class="hcard-bar"><i></i></i></div>';
      }).join('');
    }
    return '<div class="hscan">' +
      '<h2 class="scan-title" id="stageTitle">' + esc(T.hardScanning) + '</h2>' +
      '<div class="hscan-meta"><span id="hardCount"></span><span id="hardPhase"></span></div>' +
      '<div class="hscan-progress"><i id="hardProgress"></i></div>' +
      '<div class="hstrip-window"><div class="hstrip-frame" aria-hidden="true"></div><div class="hstrip" id="hstrip">' + cards + '</div></div>' +
      '<p class="hscan-winner" id="hardWinner" aria-live="polite"></p>' +
    '</div>';
  }

  function runHard() {
    if (state.running || !state.pairs.length) return;
    state.running = true;
    renderLock();
    renderHard();
    openStage(hardView());
    var request = api('POST', '/hard');
    var n = state.pairs.length;
    var total = Math.max(3, APP.pace || 12) * 1000;
    var strip = $('#hstrip');
    var cards = Array.prototype.slice.call(strip.children);
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var done = null;
    request.then(function (r) { done = { ok: true, r: r }; }, function (err) { done = { ok: false, err: err }; });

    function centre(i, animate) {
      var win = strip.parentElement.clientWidth;
      strip.style.transition = animate && !reduce ? 'transform .45s cubic-bezier(.3,.7,.3,1)' : 'none';
      strip.style.transform = 'translateX(' + (win / 2 - (i * (CARD_W + CARD_GAP) + CARD_W / 2)) + 'px)';
    }
    function count(k) {
      $('#hardCount').textContent = fill(T.hardChecked, { n: Math.min(k, n), total: n });
      $('#hardProgress').style.width = Math.min(100, (k / n) * 100) + '%';
    }
    // Each pair dwells a different time in the frame, like a real check would.
    var weights = state.pairs.map(function () { return 0.5 + Math.random() * 0.9; });
    var sum = weights.reduce(function (a, b) { return a + b; }, 0);
    var dwell = weights.map(function (w) { return Math.max(320, (w / sum) * total); });

    count(0);
    centre(0, false);
    var i = 0, checked = 0;
    function step() {
      var card = cards[i];
      card.classList.add('on');
      var ms = checked < n ? dwell[i % n] : 420;
      card.querySelector('.hcard-bar i').style.transition = 'width ' + ms + 'ms linear';
      requestAnimationFrame(function () { card.querySelector('.hcard-bar i').style.width = '100%'; });
      return sleep(ms).then(function () {
        card.classList.remove('on');
        card.classList.add('ok');
        card.querySelector('.hcard-status').textContent = T.checked;
        checked++;
        count(checked);
        if (checked >= n && done) return land();
        if (checked === n) $('#hardPhase').textContent = T.hardDeep;
        i++;
        // Out of copies: jump back to the same pair in the first copy without animating.
        if (i >= cards.length - 2) {
          i = i % n;
          cards.forEach(function (c) { c.classList.remove('ok', 'on'); c.querySelector('.hcard-bar i').style.transition = 'none'; c.querySelector('.hcard-bar i').style.width = '0'; c.querySelector('.hcard-status').textContent = T.scanning; });
          centre(i, false);
        } else centre(i, true);
        return sleep(reduce ? 0 : 460).then(step);
      });
    }

    function land() {
      if (!done.ok) return finishHard(done);
      var r = done.r;
      if (r.result !== 'signal') return finishHard(done);
      var target = -1;
      for (var k = i; k < cards.length; k++) if (state.pairs[k % n].symbol === r.pair) { target = k; break; }
      if (target < 0) for (var k2 = 0; k2 < cards.length; k2++) if (state.pairs[k2 % n].symbol === r.pair) { target = k2; break; }
      $('#hardPhase').textContent = '';
      if (target >= 0) {
        centre(target, true);
        cards[target].classList.add('win', 'ok');
        cards[target].querySelector('.hcard-bar i').style.width = '100%';
        cards[target].querySelector('.hcard-status').textContent = (r.signal.direction === 'BUY' ? T.buy : T.sell) + ' · ' + r.signal.confidence + '%';
      }
      $('#hardWinner').textContent = fill(T.hardWinner, { pair: r.pair });
      return sleep(reduce ? 600 : 1600).then(function () { return finishHard(done); });
    }

    sleep(350).then(step).catch(function () { return finishHard(done || { ok: false, err: {} }); });
  }

  function finishHard(d) {
    if (d.ok) {
      var r = d.r;
      if (r.hard) state.hard = r.hard;
      if (r.result === 'signal') { showSignal(r.signal); loadHistory(); }
      else showNotice(ICON.moon, T.closed, T.closedText);
    } else {
      var err = d.err || {};
      if (err.data && err.data.hard) state.hard = err.data.hard;
      if (err.status === 429) showNotice(ICON.clock, T.hardTitle, fill(T.hardLimitText, { t: countdown(hardBlockedFor()) }));
      else if (err.status === 409) showNotice(ICON.clock, T.busy, '');
      else showNotice(ICON.alert, T.failed, T.failedText);
    }
    state.running = false;
    renderLock();
    renderHard();
  }

  function showNotice(icon, title, text) {
    openStage('<div class="notice"><div class="notice-icon">' + icon + '</div><h2 id="stageTitle">' + esc(title) + '</h2>' +
      (text ? '<p>' + esc(text) + '</p>' : '') +
      '<button type="button" class="btn-gold" data-close>' + esc(T.tryAnother) + '</button></div>');
  }

  var expiryTimer = null;
  function showSignal(s) {
    var buy = s.direction === 'BUY';
    var expiry = s.style === 'expiry';
    var cr = 24, cc = 2 * Math.PI * cr;
    var chartUrl = '/app/api/signals/' + s.id + '/chart';
    var levels = expiry
      ? '<div><span>' + esc(T.entry) + '</span><b>' + price(s.pair, s.entry) + '</b></div>' +
        '<div><span>' + esc(T.expiry) + '</span><b>' + esc(fill(T.minutes, { n: s.expiryMinutes })) + '</b></div>'
      : '<div><span>' + esc(T.entry) + '</span><b>' + price(s.pair, s.entry) + '</b></div>' +
        '<div class="sl"><span>' + esc(T.stopLoss) + '</span><b>' + price(s.pair, s.stopLoss) + '</b></div>' +
        '<div class="tp"><span>' + esc(T.tp1) + '</span><b>' + price(s.pair, s.takeProfit1) + '</b></div>' +
        '<div class="tp"><span>' + esc(T.tp2) + '</span><b>' + price(s.pair, s.takeProfit2) + '</b></div>';
    openStage('<div class="result">' +
      '<div class="result-head">' + flags(s.pair) +
        '<div class="result-title"><h2 id="stageTitle">' + esc(s.pair) + '</h2><p>' + (s.kind === 'hard' ? '<span class="hard-badge">' + esc(T.hardBadge) + '</span> ' : '') + esc(T.signalReady) + ' · ' + esc(s.timeframe) + '</p></div>' +
        '<button type="button" class="btn-line result-close" data-close>' + esc(T.done) + '</button></div>' +
      '<article class="ticket ' + s.direction + '">' +
        '<div class="ticket-side">' +
          '<div class="call"><div class="call-arrow">' + (buy ? ICON.up : ICON.down) + '</div><div><div class="call-word">' + esc(buy ? T.buy : T.sell) + '</div><div class="call-pair">' + esc(pairNames(s.pair)) + '</div></div></div>' +
          '<div class="conf"><svg class="conf-ring" viewBox="0 0 58 58" aria-hidden="true"><circle class="bg" cx="29" cy="29" r="' + cr + '"/><circle class="fg" id="confFg" cx="29" cy="29" r="' + cr + '" stroke-dasharray="' + cc + '" stroke-dashoffset="' + cc + '"/></svg>' +
            '<div class="conf-text"><b>' + s.confidence + '%</b><span>' + esc(T.confidence) + '</span></div>' +
            '<div class="conf-bar" aria-hidden="true"><i id="confBar"></i></div></div>' +
          (expiry ? '<div class="countdown" id="expiryLeft" role="timer"></div>' : '') +
          '<div class="levels">' + levels + '</div>' +
        '</div>' +
        '<div class="ticket-main">' +
          '<a class="chart-link" href="' + chartUrl + '" target="_blank" rel="noopener" title="' + esc(T.openChart) + '"><img src="' + chartUrl + '" alt="' + esc(T.chart + ' ' + s.pair) + '" width="1920" height="1080" decoding="async" /></a>' +
          (s.reasoning ? '<div class="reason" id="reason"><h3>' + esc(T.reasoning) + '</h3><p>' + esc(s.reasoning) + '</p>' +
            '<button type="button" class="more" id="reasonMore" hidden>' + esc(T.more) + '</button></div>' : '') +
        '</div>' +
      '</article>' +
      '<div class="result-actions"><button type="button" class="btn-gold" data-close>' + esc(T.done) + '</button></div>' +
    '</div>');
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      var fg = $('#confFg');
      if (fg) fg.style.strokeDashoffset = String(cc * (1 - s.confidence / 100));
      var bar = $('#confBar');
      if (bar) bar.style.width = s.confidence + '%';
      // "More" only when the reasoning is actually cut off.
      var reason = $('#reason p'), more = $('#reasonMore');
      if (reason && more && reason.scrollHeight > reason.clientHeight + 2) {
        more.hidden = false;
        more.addEventListener('click', function () {
          var open = $('#reason').classList.toggle('open');
          more.textContent = open ? T.less : T.more;
        });
      }
    }); });
    clearInterval(expiryTimer);
    if (expiry && s.expiresAt) {
      var tick = function () {
        var left = new Date(s.expiresAt).getTime() - Date.now();
        var el = $('#expiryLeft');
        if (!el) return clearInterval(expiryTimer);
        el.innerHTML = left > 0
          ? '<span>' + esc(T.timeLeft) + '</span><b class="num">' + countdown(left) + '</b>'
          : '<b>' + esc(T.expired) + '</b>';
        if (left <= 0) { clearInterval(expiryTimer); setTimeout(loadHistory, 8000); }
      };
      tick();
      expiryTimer = setInterval(tick, 1000);
    }
  }

  // ---------- deterrents ----------
  // Not security (the server enforces limits); just keeps casual users out of the page source and dev tools.
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    var mod = e.ctrlKey || e.metaKey;
    if (e.key === 'F12' || (mod && e.shiftKey && (k === 'i' || k === 'j' || k === 'c')) || (mod && e.altKey && (k === 'i' || k === 'j' || k === 'c' || k === 'u')) || (mod && k === 'u')) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  document.addEventListener('dragstart', function (e) { if (e.target.tagName === 'IMG') e.preventDefault(); });

  // ---------- boot ----------
  Promise.all([api('GET', '/pairs'), api('GET', '/me')]).then(function (res) {
    state.pairs = res[0];
    state.quota = res[1].quota;
    state.hard = res[1].hard;
    renderPairs();
    renderQuota();
    renderHard();
  }).catch(function () {});
  loadHistory();
  setInterval(function () {
    if (blockedFor() || (state.quota && state.quota.blocked)) renderLock();
    if (state.hard && state.hard.blocked) renderHard();
  }, 1000);
  // Open signals get their result a few minutes later.
  setInterval(function () { if (state.history.some(function (s) { return s.status === 'OPEN' && s.style === 'expiry'; })) loadHistory(); }, 30000);
})();
