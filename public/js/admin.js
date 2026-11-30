(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var state = { settings: null, defaultPrompt: '', pairs: [], dashboard: null, signalsPage: 1 };

  // ---------- helpers ----------
  function api(method, path, body) {
    return fetch('/admin/api' + path, {
      method: method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    }).then(function (res) {
      if (res.status === 401) { location.href = '/admin/login'; throw new Error('Session expired'); }
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(Array.isArray(data.message) ? data.message.join(', ') : (data.message || 'Request failed (' + res.status + ')'));
        return data;
      });
    });
  }

  function toast(msg, kind) {
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, 4200);
    setTimeout(function () { el.remove(); }, 4600);
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function digits(pair) { return /JPY$/.test(pair) ? 3 : 5; }
  function price(pair, v) { return Number(v).toFixed(digits(pair)); }
  function pips(pair, d) { return Math.round(Math.abs(d) / (/JPY$/.test(pair) ? 0.01 : 0.0001) * 10) / 10; }
  function time(iso) { return iso ? new Date(iso).toISOString().slice(0, 16).replace('T', ' ') : '—'; }
  function ago(iso) {
    if (!iso) return 'never';
    var s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 0) { s = -s; return 'in ' + (s < 60 ? s + 's' : Math.round(s / 60) + ' min'); }
    return s < 60 ? s + 's ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : Math.round(s / 3600) + ' h ago';
  }
  function busy(btn, on) { if (!btn) return; btn.disabled = on; if (on) { btn.dataset.label = btn.innerHTML; btn.textContent = 'Working…'; } else if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }

  // ---------- routing ----------
  function route() {
    var page = (location.hash || '#dashboard').slice(1);
    if (!$('[data-page="' + page + '"]')) page = 'dashboard';
    $$('.page').forEach(function (p) { p.hidden = p.dataset.page !== page; });
    $$('.side-nav a').forEach(function (a) { a.classList.toggle('active', a.dataset.nav === page); });
    $('#pageTitle').textContent = $('[data-page="' + page + '"]').dataset.title;
    $('#sidebar').classList.remove('open');
    if (page === 'dashboard') loadDashboard();
    if (page === 'pairs') loadPairs();
    if (page === 'signals') loadSignals();
    if (page === 'marketData') updateEstimate();
    if (page === 'bot') loadBot();
    if (page === 'access') loadAccess();
    if (page === 'clients') loadClients();
    if (page === 'visitors') loadVisitors();
    if (page === 'clicks') loadClicks();
    if (page === 'news') loadNews();
    if (page === 'landing') loadLandingNews();
    if (page === 'tiktok') loadTikTok();
    if (page === 'telegram') loadChats();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  $('#menuBtn').addEventListener('click', function () { $('#sidebar').classList.toggle('open'); });

  // ---------- settings forms ----------
  function fillForm(form) {
    var values = state.settings[form.dataset.group] || {};
    $$('[name]', form).forEach(function (el) {
      var v = values[el.name];
      if (v === undefined) return;
      if (el.type === 'checkbox') el.checked = el.hasAttribute('value') ? (v || []).indexOf(el.value) !== -1 : !!v;
      else if (el.type === 'radio') el.checked = String(v) === el.value;
      else el.value = v;
    });
    if (form.dataset.group === 'general') { toggleSignalSchedule(); toggleSignalStyle(); }
    if (form.dataset.group === 'telegram') { renderSigChannels(initialSigChannels(values)); renderTgAccount(values); }
    if (form.dataset.group === 'landing') renderReviews(values.reviews || []);
    if (form.dataset.group === 'news') { renderChannels(initialChannels(values)); renderSlots(values.slots || []); renderTargets(); renderWebsiteChannel(values.websiteChannel || ''); toggleNewsSources(); }
  }

  function readForm(form) {
    var out = {};
    $$('[name]', form).forEach(function (el) {
      if (el.type === 'checkbox' && el.hasAttribute('value')) {
        out[el.name] = out[el.name] || [];
        if (el.checked) out[el.name].push(el.value);
      } else if (el.type === 'checkbox') out[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
      else out[el.name] = el.value;
    });
    return out;
  }

  function saveForm(form) {
    var body = readForm(form);
    if (form.dataset.group === 'telegram') body.channels = readSigChannels();
    if (form.dataset.group === 'landing') body.reviews = readReviews();
    if (form.dataset.group === 'news') {
      try { body.channels = readChannels(); body.slots = readSlots(); } catch (err) { return Promise.reject(err); }
    }
    return api('PUT', '/settings/' + form.dataset.group, body).then(function (res) {
      state.settings = res.settings;
      fillForm(form);
      renderBotPill();
      return res;
    });
  }

  $$('form[data-group]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = $('button[type=submit]', form);
      busy(btn, true);
      saveForm(form)
        .then(function () { toast('Saved ✓', 'ok'); if (form.dataset.group === 'general' || form.dataset.group === 'marketData') updateEstimate(); })
        .catch(function (err) { toast(err.message, 'err'); })
        .finally(function () { busy(btn, false); });
    });
    form.addEventListener('input', function () { if (form.dataset.group === 'marketData') updateEstimate(); });
  });

  function toggleSignalStyle() {
    $('#expiryBlock').hidden = ($('form[data-group=general] [name=signalStyle]:checked') || {}).value !== 'expiry';
  }
  $$('form[data-group=general] [name=signalStyle]').forEach(function (r) { r.addEventListener('change', toggleSignalStyle); });

  function toggleSignalSchedule() {
    var mode = ($('form[data-group=general] [name=scheduleMode]:checked') || {}).value;
    var times = mode === 'times';
    $('#signalTimesBlock').hidden = !times;
    $('#signalEveryBlock').hidden = mode !== 'every';
    $('#sessionsField').hidden = mode !== 'interval';
    $('#scanIntervalHint').textContent = mode !== 'interval'
      ? 'With fixed times or every N minutes this only sets how often open signals are checked for TP/SL hits.'
      : 'How often all pairs are checked. Usually equal to the timeframe (e.g. 15 for M15).';
    var next = state.dashboard && state.dashboard.nextSignalTime;
    $('#signalNextTime').textContent = times && next ? 'Next signal: ' + next.time + ' (' + next.timezone + ').' : '';
  }
  $$('form[data-group=general] [name=scheduleMode]').forEach(function (r) { r.addEventListener('change', toggleSignalSchedule); });

  // Test buttons save the form first so the test uses what is on screen.
  $$('[data-test]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var form = btn.closest('form');
      busy(btn, true);
      saveForm(form)
        .then(function () { return api('POST', '/test/' + btn.dataset.test); })
        .then(function (res) { reportTest(btn.dataset.test, res); })
        .catch(function (err) { toast(err.message, 'err'); })
        .finally(function () { busy(btn, false); });
    });
  });

  function reportTest(kind, res) {
    if (kind === 'signal') {
      toast('Test signal (' + res.direction + ' ' + res.pair + ', ' + (res.style === 'expiry' ? 'expiration' : 'forex') + ' style) sent to ' + res.sent.join(', ') + (res.failed.length ? ' · failed: ' + res.failed.join('; ') : ''), res.failed.length ? 'err' : 'ok');
    }
    if (kind === 'telegram') toast('Test message sent to ' + res.channel + ' by ' + res.bot, 'ok');
    if (kind === 'market-data') {
      var u = res.usage || {};
      toast('Connected ✓ EUR/USD = ' + res.eurUsd + (u.plan_limit ? ' · credits used this minute: ' + u.current_usage + '/' + u.plan_limit : ''), 'ok');
    }
    if (kind === 'claude') fillModels(res);
  }

  function fillModels(res) {
    var list = $('#modelList');
    list.innerHTML = res.models.map(function (m) { return '<option value="' + esc(m) + '">'; }).join('');
    toast('Anthropic key works ✓ ' + res.models.length + ' models available' + (res.selectedAvailable ? '' : ' — selected model NOT available for this key'), res.selectedAvailable ? 'ok' : 'err');
  }

  $('#loadModels').addEventListener('click', function () {
    var btn = this, form = btn.closest('form');
    busy(btn, true);
    saveForm(form).then(function () { return api('POST', '/test/claude'); }).then(fillModels)
      .catch(function (err) { toast(err.message, 'err'); }).finally(function () { busy(btn, false); });
  });

  $('#resetPrompt').addEventListener('click', function () {
    $('[name=systemPrompt]').value = state.defaultPrompt;
    toast('Default prompt restored — press Save to apply');
  });

  // ---------- dashboard ----------
  function renderBotPill() {
    var g = state.settings && state.settings.general;
    if (!g) return;
    var pill = $('#botPill');
    pill.classList.toggle('on', g.botEnabled);
    $('span', pill).textContent = (g.botEnabled ? 'Running' : 'Stopped') + ' · ' + (g.mode === 'AI' ? 'AI mode' : 'Custom mode');
  }

  function loadDashboard() {
    return api('GET', '/dashboard').then(function (d) {
      state.dashboard = d;
      var s = d.stats;
      $('#kBot').textContent = d.scanning ? 'Scanning…' : d.botEnabled ? 'Running' : 'Stopped';
      $('#kBot').className = d.botEnabled || d.scanning ? 'on' : 'off';
      $('#kMode').textContent = (d.mode === 'AI' ? 'AI mode' : 'Custom mode') + ' · ' + d.timeframe + ' · ' + d.enabledPairs + ' pairs';
      $('#kToday').textContent = s.today;
      $('#kTotal').textContent = s.total + ' total';
      $('#kWin').textContent = s.winRate == null ? '—' : s.winRate + '%';
      $('#kWL').textContent = s.wins + ' wins · ' + s.losses + ' losses · ' + (s.pips >= 0 ? '+' : '') + s.pips + ' pips';
      $('#kOpen').textContent = s.open;
      $('#kNext').textContent = d.nextSignalTime ? 'next signal at ' + d.nextSignalTime.time + ' ' + d.nextSignalTime.timezone : d.nextRunAt ? 'next scan ' + ago(d.nextRunAt) : 'auto-scan off';
      if (state.settings) toggleSignalSchedule();
      $('#kLast').textContent = 'last scan ' + ago(d.lastScanAt);

      var setup = [];
      if (!d.setup.marketData) setup.push(['Add your Twelve Data API key to load market candles.', 'marketData']);
      if (!d.setup.claude && d.mode === 'AI') setup.push(['AI mode needs an Anthropic (Claude) API key.', 'ai']);
      if (!d.setup.telegram) setup.push(['Connect the Telegram bot token and channel ID.', 'telegram']);
      if (!d.setup.landing) setup.push(['Set the signals channel and support links shown on the website.', 'landing']);
      if (!d.botEnabled) setup.push(['The bot is stopped, so scheduled scans will not run.', 'general']);
      if (d.pendingAccess) setup.push([d.pendingAccess + ' channel access request' + (d.pendingAccess > 1 ? 's are' : ' is') + ' waiting for your approval.', 'access']);
      renderAccessBadge(d.pendingAccess);
      $('#setupList').innerHTML = setup.map(function (x) { return '<div class="setup-item">⚠ ' + esc(x[0]) + '<a href="#' + x[1] + '">Fix →</a></div>'; }).join('');

      $('#activity').innerHTML = d.activity.length
        ? d.activity.map(function (a) {
            return '<div class="log-row lv-' + a.level + '"><time>' + new Date(a.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '</time><i></i><span>' + esc(a.message) + '</span></div>';
          }).join('')
        : '<p class="muted">No activity yet. Press "Run scan now" or enable the bot.</p>';
    }).catch(function (err) { toast(err.message, 'err'); });
  }
  setInterval(function () { if (!$('[data-page=dashboard]').hidden && !document.hidden) loadDashboard(); }, 5000);

  $('#scanBtn').addEventListener('click', function () {
    var btn = this;
    busy(btn, true);
    api('POST', '/scan').then(function (res) {
      toast(res.message, res.ok ? 'ok' : 'err');
      location.hash = '#dashboard';
      setTimeout(loadDashboard, 600);
    }).catch(function (err) { toast(err.message, 'err'); }).finally(function () { busy(btn, false); });
  });

  // ---------- pairs ----------
  function loadPairs() {
    return api('GET', '/pairs').then(function (pairs) {
      state.pairs = pairs;
      renderPairs();
      fillPairFilter();
    });
  }

  function renderPairs() {
    var on = state.pairs.filter(function (p) { return p.enabled; }).length;
    $('#pairsCount').textContent = on + ' of ' + state.pairs.length + ' enabled';
    $('#pairsGrid').innerHTML = state.pairs.map(function (p) {
      return '<div class="pair-card ' + (p.enabled ? '' : 'off') + '">' +
        '<div><b>' + esc(p.symbol) + '</b><small>' + (p.lastSignalAt ? 'last signal ' + ago(p.lastSignalAt) : 'no signals yet') + '</small></div>' +
        '<div class="acts"><button class="btn btn-ghost btn-sm" data-preview="' + p.id + '">Analyze</button>' +
        '<button class="mini-switch ' + (p.enabled ? 'on' : '') + '" data-toggle="' + p.id + '" aria-label="Toggle ' + esc(p.symbol) + '"></button></div></div>';
    }).join('');
  }

  $('#pairsGrid').addEventListener('click', function (e) {
    var t = e.target.closest('[data-toggle]');
    if (t) {
      var pair = state.pairs.find(function (p) { return p.id === Number(t.dataset.toggle); });
      api('PATCH', '/pairs/' + pair.id, { enabled: !pair.enabled }).then(function (p) {
        pair.enabled = p.enabled; renderPairs(); updateEstimate();
      }).catch(function (err) { toast(err.message, 'err'); });
      return;
    }
    var pv = e.target.closest('[data-preview]');
    if (pv) preview(Number(pv.dataset.preview));
  });

  $$('[data-pairs-all]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      api('POST', '/pairs/all', { enabled: btn.dataset.pairsAll === 'true' }).then(function (pairs) { state.pairs = pairs; renderPairs(); updateEstimate(); });
    });
  });

  function preview(id, mode) {
    var pair = state.pairs.find(function (p) { return p.id === id; });
    var currentMode = mode || state.settings.general.mode;
    openModal('<h3>' + esc(pair.symbol) + ' — analyzing…</h3><div class="spinner"></div><p class="muted" style="text-align:center">Fetching candles' + (currentMode === 'AI' ? ' and asking the AI' : '') + '. This can take up to a minute on the free data plan.</p>');
    api('POST', '/pairs/' + id + '/preview', { mode: currentMode }).then(function (r) {
      var i = r.idea;
      var other = r.mode === 'AI' ? 'CUSTOM' : 'AI';
      var passed = i.direction !== 'NONE' && i.confidence >= r.minConfidence;
      var html = '<h3>' + esc(r.pair) + ' <span class="tag ' + i.direction + '">' + (i.direction === 'NONE' ? 'NO TRADE' : i.direction) + '</span><span class="tag">' + (r.mode === 'AI' ? 'AI mode' : 'Custom mode') + '</span>' +
        (r.marketClosed ? '<span class="tag BE">market closed — preview only</span>'
          : i.direction !== 'NONE' ? '<span class="tag ' + (passed ? 'TP1' : 'BE') + '">' + (passed ? 'would be posted' : 'below ' + r.minConfidence + '% — would be skipped') + '</span>' : '') + '</h3>' +
        '<img src="' + r.chart + '" alt="chart" />';
      if (i.direction !== 'NONE') {
        html += '<div class="modal-kv">' +
          kv('Entry', price(r.pair, i.entry)) +
          kv('TP1', price(r.pair, i.takeProfit1) + ' (+' + pips(r.pair, i.takeProfit1 - i.entry) + ')') +
          kv('TP2', price(r.pair, i.takeProfit2) + ' (+' + pips(r.pair, i.takeProfit2 - i.entry) + ')') +
          kv('Stop loss', price(r.pair, i.stopLoss) + ' (−' + pips(r.pair, i.entry - i.stopLoss) + ')') +
          kv('Confidence', i.confidence + '%') + '</div>';
      }
      html += '<div class="modal-reason">' + esc(i.reasoning) + '</div>' +
        '<div class="form-actions" style="margin-top:16px"><button class="btn btn-ghost" id="pvOther">Try ' + (other === 'AI' ? 'AI' : 'Custom') + ' mode</button></div>';
      openModal(html);
      $('#pvOther').addEventListener('click', function () { preview(id, other); });
    }).catch(function (err) {
      openModal('<h3>' + esc(pair.symbol) + '</h3><div class="alert alert-error" style="margin-top:14px">' + esc(err.message) + '</div>');
    });
  }
  function kv(k, v) { return '<div><small>' + k + '</small><b>' + v + '</b></div>'; }

  // ---------- market data credit estimate ----------
  function updateEstimate() {
    if (!state.settings) return;
    var g = state.settings.general, ai = state.settings.ai;
    var form = $('form[data-group=marketData]');
    var rpm = Number($('[name=requestsPerMinute]', form).value) || state.settings.marketData.requestsPerMinute;
    var pairs = state.pairs.length ? state.pairs.filter(function (p) { return p.enabled; }).length : 17;
    var perPair = g.mode === 'AI' && ai.useHigherTimeframe && g.timeframe !== '4h' ? 2 : 1;
    var perScan = pairs * perPair + Math.min(pairs, 5);
    var sessionHours = g.sessions.length ? Math.min(24, g.sessions.length * 9 - (g.sessions.indexOf('london') > -1 && g.sessions.indexOf('newyork') > -1 ? 4 : 0)) : 24;
    var timesPerDay = g.scheduleMode === 'times' ? (g.signalTimes.match(/\d{1,2}:\d{2}/g) || []).length : 0;
    var perDay = g.scheduleMode === 'times' ? perScan * timesPerDay : Math.round(perScan * (60 / g.scanIntervalMinutes) * sessionHours);
    var scanMinutes = Math.ceil(perScan / rpm);
    $('#estimate').innerHTML =
      '<div>Each scan uses about <b>' + perScan + ' requests</b> (' + pairs + ' pairs × ' + perPair + (perPair > 1 ? ' incl. higher timeframe' : '') + ' + result tracking).</div>' +
      '<div>At ' + rpm + ' req/min one scan takes about <b>' + scanMinutes + ' min</b>' + (g.scheduleMode !== 'times' && scanMinutes >= g.scanIntervalMinutes ? ' <span class="bad">— longer than the scan interval; scans will overlap and be skipped</span>' : '') + '.</div>' +
      '<div>Estimated usage: <b>~' + perDay.toLocaleString() + ' requests/day</b> ' + (g.scheduleMode === 'times' ? 'for ' + timesPerDay + ' signal time(s), more if a time retries' : 'over ~' + sessionHours + ' active hours') + (perDay > 800 ? ' <span class="bad">— more than the free 800/day; reduce pairs, increase the interval or upgrade</span>' : ' ✓ fits the free plan') + '.</div>';
  }

  // ---------- telegram signal channels ----------
  var SIG_LANG_LABEL = { en: 'English', ru: 'Русский', es: 'Español', hy: 'Հայերեն' };
  // Before any are added, the old single channel shows up as "main" so nothing is lost.
  function initialSigChannels(tg) {
    if (tg.channels && tg.channels.length) return tg.channels;
    var lang = (state.settings.general || {}).signalLanguage || 'en';
    return tg.channelId ? [{ key: 'main', name: tg.channelId, chatId: tg.channelId, language: lang, enabled: true }] : [];
  }
  function sigChannelCard(c, i) {
    return '<div class="channel-card" data-key="' + esc(c.key) + '">' +
      '<div class="channel-card-head"><b>' + esc(c.name || 'Channel ' + (i + 1)) + '</b>' +
      '<label class="switch-field mini"><input type="checkbox" data-f="enabled"' + (c.enabled !== false ? ' checked' : '') + ' /><span class="switch"></span><small>Active</small></label>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-test-sig-channel>Send test</button>' +
      '<button type="button" class="btn btn-danger btn-sm" data-del-sig-channel>Remove</button></div>' +
      '<div class="grid-2">' +
      '<label class="field"><span>Name</span><input type="text" data-f="name" placeholder="e.g. MultiAI Signals EN" value="' + esc(c.name || '') + '" /></label>' +
      '<label class="field"><span>Chat id</span><input type="text" data-f="chatId" placeholder="@channel or -100…" value="' + esc(c.chatId || '') + '" /></label>' +
      '<label class="field"><span>Post language</span><select data-f="language">' + options(SIG_LANG_LABEL, c.language || 'en') + '</select></label>' +
      '</div></div>';
  }
  function renderSigChannels(list) {
    $('#sigChannels').innerHTML = list.map(sigChannelCard).join('') || '<p class="muted empty-channels">No channels yet — press "+ Add channel" or "Use" on a detected channel below.</p>';
  }
  function readSigChannels() {
    return $$('#sigChannels .channel-card').map(function (r) {
      return {
        key: r.dataset.key,
        name: $('[data-f=name]', r).value.trim(),
        chatId: $('[data-f=chatId]', r).value.trim(),
        language: $('[data-f=language]', r).value,
        enabled: $('[data-f=enabled]', r).checked,
      };
    }).filter(function (c) { return c.chatId || c.name; });
  }
  function addSigChannel(c) {
    var list = readSigChannels();
    list.push(Object.assign({ key: list.length ? 'ch' + Date.now().toString(36).slice(-6) : 'main', name: '', chatId: '', language: 'en', enabled: true }, c || {}));
    renderSigChannels(list);
    return list;
  }
  $('#addSigChannel').addEventListener('click', function () {
    addSigChannel();
    $$('#sigChannels .channel-card [data-f=name]').pop().focus();
  });
  $('#sigChannels').addEventListener('click', function (e) {
    var row = e.target.closest('.channel-card');
    if (!row) return;
    if (e.target.closest('[data-del-sig-channel]')) {
      row.remove();
      if (!$$('#sigChannels .channel-card').length) renderSigChannels([]);
    } else if (e.target.closest('[data-test-sig-channel]')) {
      var btn = e.target.closest('[data-test-sig-channel]');
      busy(btn, true);
      saveForm($('form[data-group=telegram]'))
        .then(function () { return api('POST', '/test/telegram', { channel: row.dataset.key }); })
        .then(function (r) { toast('Test message sent to ' + r.channel + ' ✓', 'ok'); })
        .catch(function (err) { toast(err.message, 'err'); })
        .finally(function () { busy(btn, false); });
    }
  });

  function loadChats() {
    api('GET', '/telegram/chats').then(function (chats) {
      var used = readSigChannels().map(function (c) { return c.chatId; });
      $('#detectedChats').innerHTML = chats.length ? chats.map(function (c) {
        var isAdmin = c.status === 'administrator' || c.status === 'creator';
        var gone = c.status === 'left' || c.status === 'kicked';
        var inUse = used.indexOf(c.id) !== -1;
        return '<div class="chat-row ' + (inUse ? 'current' : '') + '"><div><b>' + esc(c.title || '(no title)') + '</b><small>' + esc(c.id) + ' · ' + esc(c.type) + ' · ' +
          (isAdmin ? '✅ bot is admin' : gone ? '❌ bot removed' : c.status === 'seen' ? 'post seen' : '⚠ bot is not admin') + '</small></div>' +
          (gone ? '' : inUse ? '<span class="tag TP1">in use</span>' : '<button type="button" class="btn btn-primary btn-sm" data-use-chat="' + esc(c.id) + '" data-title="' + esc(c.title || '') + '">Use</button>') + '</div>';
      }).join('') : '<p class="muted">No channels detected yet. Make sure the bot token is saved, add the bot as admin of your channel, then post any message in the channel and press Refresh.</p>';
    }).catch(function (err) { toast(err.message, 'err'); });
  }
  $('#refreshChats').addEventListener('click', loadChats);
  $('#detectedChats').addEventListener('click', function (e) {
    var b = e.target.closest('[data-use-chat]');
    if (!b) return;
    addSigChannel({ chatId: b.dataset.useChat, name: b.dataset.title || b.dataset.useChat });
    saveForm($('form[data-group=telegram]')).then(function () { toast('Channel added ✓ — pick its language, Save, then "Send test message"', 'ok'); loadChats(); })
      .catch(function (err) { toast(err.message, 'err'); });
  });

  // ---------- telegram premium account ----------
  function renderTgAccount(tg) {
    var on = !!tg.userSession;
    $('#tgAccountOn').hidden = !on;
    $('#tgAccountLogin').hidden = on;
    $('#tgAccountStatus').innerHTML = on
      ? '✅ Logged in as <b>' + esc(tg.userName || 'your account') + '</b>' + (tg.userPosting ? ' — signals are posted from it.' : ' — posting from it is off.')
      : 'Not logged in — signals are posted by the bot.';
  }
  $('#tgSendCode').addEventListener('click', function () {
    var btn = this;
    busy(btn, true);
    saveForm($('form[data-group=telegram]'))
      .then(function () { return api('POST', '/telegram/account/code', { phone: $('#tgPhone').value }); })
      .then(function () { toast('Code sent — check your Telegram app', 'ok'); $('#tgCode').focus(); })
      .catch(function (err) { toast(err.message, 'err'); })
      .finally(function () { busy(btn, false); });
  });
  $('#tgLogin').addEventListener('click', function () {
    var btn = this;
    busy(btn, true);
    api('POST', '/telegram/account/login', { code: $('#tgCode').value, password: $('#tgPassword').value })
      .then(function (res) {
        state.settings = res.settings;
        fillForm($('form[data-group=telegram]'));
        $('#tgCode').value = $('#tgPassword').value = '';
        toast('Logged in as ' + res.name + (res.premium ? ' ✓' : ' — this account has no Premium, custom emoji will not show'), res.premium ? 'ok' : 'err');
      })
      .catch(function (err) { toast(err.message, 'err'); })
      .finally(function () { busy(btn, false); });
  });
  $('#tgLogout').addEventListener('click', function () {
    var btn = this;
    busy(btn, true);
    api('POST', '/telegram/account/logout')
      .then(function (res) { state.settings = res.settings; fillForm($('form[data-group=telegram]')); toast('Logged out — the bot posts signals again', 'ok'); })
      .catch(function (err) { toast(err.message, 'err'); })
      .finally(function () { busy(btn, false); });
  });

  // ---------- bot welcome ----------
  function loadBot() {
    api('GET', '/bot').then(function (b) {
      var st = b.status, langs = { en: 0, ru: 0, es: 0 };
      b.byLang.forEach(function (r) { if (r.language) langs[r.language] = r.count; });
      $('#botKpis').innerHTML =
        '<div class="kpi"><small>Bot chat</small><b class="' + (st.polling ? 'on' : 'off') + '">' + (st.polling ? 'Online' : 'Offline') + '</b><span>' + (st.botUsername ? '@' + esc(st.botUsername) : 'set the bot token in Telegram settings') + '</span></div>' +
        '<div class="kpi"><small>Users</small><b>' + b.total + '</b><span>started the bot</span></div>' +
        '<div class="kpi"><small>Languages</small><b>' + langs.ru + ' / ' + langs.en + ' / ' + langs.es + '</b><span>RU / EN / ES</span></div>';
      $('#botError').hidden = !st.lastError;
      $('#botError').textContent = st.lastError || '';
      $('#botLink').hidden = !st.botUsername;
      if (st.botUsername) $('#botLink').href = 'https://t.me/' + st.botUsername;
      $('#botUsersTotal').textContent = b.total > 20 ? 'latest 20 of ' + b.total : '';
      $('#botUsers').innerHTML = b.recent.length ? b.recent.map(function (u) {
        return '<tr><td>' + esc(u.firstName) + '</td><td>' + (u.username ? '<a href="https://t.me/' + esc(u.username) + '" target="_blank" rel="noopener">@' + esc(u.username) + '</a>' : '—') + '</td><td>' + (u.language ? u.language.toUpperCase() : '—') + '</td><td>' + time(u.createdAt) + '</td></tr>';
      }).join('') : '<tr><td colspan="4" class="empty">Nobody has started the bot yet.</td></tr>';
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  // ---------- news channel ----------
  var NEWS_TYPE_LABEL = { morning: 'Morning', midday: 'Midday', evening: 'Evening' };
  var NEWS_FORMAT_LABEL = { auto: 'Auto format', story: 'Story + chart', bullets: 'Key points', levels: 'Levels to watch', calendar: 'Calendar', movers: 'Top movers', quick: 'Quick take' };
  var NEWS_LANG_LABEL = { ru: 'Русский', en: 'English', es: 'Español', hy: 'Հայերեն' };

  function options(map, selected) {
    return Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === selected ? ' selected' : '') + '>' + map[k] + '</option>'; }).join('');
  }
  /** Checkbox chips for channels; `checked(key)` decides which are ticked. */
  function channelChips(checked) {
    var list = readChannels();
    return list.length ? list.map(function (c) {
      return '<label class="chip"><input type="checkbox" value="' + esc(c.key) + '"' + (checked(c.key) ? ' checked' : '') + ' /><span>' + esc(c.name || c.chatId || 'New channel') + '</span></label>';
    }).join('') : '<span class="muted">Add a channel first</span>';
  }
  function tickedKeys(box) {
    return $$('input[type=checkbox]:checked', box).map(function (i) { return i.value; });
  }

  // Channels: before any are added, the old single channel shows up as "main" so nothing is lost.
  function initialChannels(news) {
    if (news.channels && news.channels.length) return news.channels;
    return news.channelId ? [{ key: 'main', name: news.channelId, chatId: news.channelId, url: news.channelUrl || '', language: news.language || 'ru', enabled: true }] : [];
  }
  function channelCard(c, i) {
    return '<div class="channel-card" data-key="' + esc(c.key) + '">' +
      '<div class="channel-card-head"><b>' + esc(c.name || 'Channel ' + (i + 1)) + '</b>' +
      '<label class="switch-field mini"><input type="checkbox" data-f="enabled"' + (c.enabled !== false ? ' checked' : '') + ' /><span class="switch"></span><small>Active</small></label>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-test-channel>Send test</button>' +
      '<button type="button" class="btn btn-danger btn-sm" data-del-channel>Remove</button></div>' +
      '<div class="grid-2">' +
      '<label class="field"><span>Name</span><input type="text" data-f="name" placeholder="e.g. MultiAI News RU" value="' + esc(c.name || '') + '" /></label>' +
      '<label class="field"><span>Chat id</span><input type="text" data-f="chatId" placeholder="@channel or -100…" value="' + esc(c.chatId || '') + '" /></label>' +
      '<label class="field"><span>Public link</span><input type="url" data-f="url" placeholder="empty = t.me/ + @name" value="' + esc(c.url || '') + '" /></label>' +
      '<label class="field"><span>Post language</span><select data-f="language">' + options(NEWS_LANG_LABEL, c.language || 'ru') + '</select></label>' +
      '</div></div>';
  }
  function renderChannels(list) {
    $('#newsChannels').innerHTML = list.map(channelCard).join('') || '<p class="muted empty-channels">No channels yet — press "+ Add channel".</p>';
  }
  function readChannels() {
    return $$('#newsChannels .channel-card').map(function (r) {
      return {
        key: r.dataset.key,
        name: $('[data-f=name]', r).value.trim(),
        chatId: $('[data-f=chatId]', r).value.trim(),
        url: $('[data-f=url]', r).value.trim(),
        language: $('[data-f=language]', r).value,
        enabled: $('[data-f=enabled]', r).checked,
      };
    }).filter(function (c) { return c.chatId || c.name; });
  }
  /** "Channel shown on the website" select; keeps the current choice. */
  function renderWebsiteChannel(selected) {
    var sel = $('#newsWebsiteChannel');
    var value = selected !== undefined ? selected : sel.value;
    var list = readChannels();
    sel.innerHTML = '<option value="">First channel with a link</option>' + list.map(function (c) {
      return '<option value="' + esc(c.key) + '"' + (c.key === value ? ' selected' : '') + '>' + esc(c.name || c.chatId) + (c.url ? '' : ' (no link)') + '</option>';
    }).join('');
  }
  function channelsChanged() {
    // Keep each slot's and Try it's ticks while names/keys change.
    $$('#newsSlots .slot-row').forEach(function (r) {
      var box = $('.chips', r);
      var had = tickedKeys(box);
      var known = $$('input', box).map(function (i) { return i.value; });
      // New channels start ticked; existing ones keep their tick.
      box.innerHTML = channelChips(function (k) { return had.indexOf(k) !== -1 || known.indexOf(k) === -1; });
    });
    $$('#newsChannels .channel-card').forEach(function (card, i) {
      $('.channel-card-head b', card).textContent = $('[data-f=name]', card).value.trim() || 'Channel ' + (i + 1);
    });
    renderTargets();
    renderWebsiteChannel();
  }

  // Schedule rows: "HH:MM|type|format|key1,key2" (no keys = every channel).
  function slotRow(s) {
    var p = s.split('|');
    var keys = (p[3] || '').split(',').filter(Boolean);
    return '<div class="slot-row"><input type="time" value="' + esc(p[0]) + '" />' +
      '<select data-type>' + Object.keys(NEWS_TYPE_LABEL).map(function (k) { return '<option value="' + k + '"' + (k === p[1] ? ' selected' : '') + '>' + NEWS_TYPE_LABEL[k] + ' post</option>'; }).join('') + '</select>' +
      '<select data-format>' + options(NEWS_FORMAT_LABEL, p[2] || 'auto') + '</select>' +
      '<div class="chips">' + channelChips(function (k) { return !keys.length || keys.indexOf(k) !== -1; }) + '</div>' +
      '<button type="button" class="icon-btn" data-del-slot aria-label="Remove">✕</button></div>';
  }
  function renderSlots(slots) {
    $('#newsSlots').innerHTML = slots.map(slotRow).join('') || '<p class="muted">No posts scheduled — add one.</p>';
  }
  function readSlots() {
    var all = readChannels().map(function (c) { return c.key; });
    return $$('#newsSlots .slot-row').map(function (r) {
      var keys = tickedKeys($('.chips', r));
      // All ticked = every channel, including ones added later.
      var allTicked = all.every(function (k) { return keys.indexOf(k) !== -1; });
      if (!keys.length && all.length) throw new Error('Each scheduled post needs at least one channel ticked');
      return [$('input[type=time]', r).value, $('[data-type]', r).value, $('[data-format]', r).value, allTicked ? '' : keys.join(',')].join('|');
    }).filter(function (s) { return /^\d{2}:\d{2}\|/.test(s); });
  }
  function renderTargets() {
    var box = $('#newsTargets');
    var had = box.dataset.ready ? tickedKeys(box) : null;
    var known = box.dataset.keys ? box.dataset.keys.split(',') : [];
    box.innerHTML = channelChips(function (k) { return !had || had.indexOf(k) !== -1 || known.indexOf(k) === -1; });
    box.dataset.ready = '1';
    box.dataset.keys = readChannels().map(function (c) { return c.key; }).join(',');
  }
  $('#newsFormat').innerHTML = options(NEWS_FORMAT_LABEL, 'auto');

  function toggleNewsSources() {
    var mode = ($('form[data-group=news] [name=sourceMode]:checked') || {}).value;
    $('#newsSourcesField').hidden = mode === 'ai';
  }
  $('#addSlot').addEventListener('click', function () {
    if (!$$('#newsSlots .slot-row').length) $('#newsSlots').innerHTML = '';
    $('#newsSlots').insertAdjacentHTML('beforeend', slotRow('12:00|midday|auto|'));
  });
  $('#newsSlots').addEventListener('click', function (e) {
    if (!e.target.closest('[data-del-slot]')) return;
    e.target.closest('.slot-row').remove();
    if (!$$('#newsSlots .slot-row').length) renderSlots([]);
  });
  $('#addChannel').addEventListener('click', function () {
    var list = readChannels();
    list.push({ key: list.length ? 'ch' + Date.now().toString(36).slice(-6) : 'main', name: '', chatId: '', language: 'en', enabled: true });
    renderChannels(list);
    channelsChanged();
    $$('#newsChannels .channel-card [data-f=name]').pop().focus();
  });
  $('#newsChannels').addEventListener('input', channelsChanged);
  $('#newsChannels').addEventListener('change', channelsChanged);
  $('#newsChannels').addEventListener('click', function (e) {
    var row = e.target.closest('.channel-card');
    if (!row) return;
    if (e.target.closest('[data-del-channel]')) {
      row.remove();
      if (!$$('#newsChannels .channel-card').length) renderChannels([]);
      channelsChanged();
    } else if (e.target.closest('[data-test-channel]')) {
      var btn = e.target.closest('[data-test-channel]');
      busy(btn, true);
      saveForm($('form[data-group=news]'))
        .then(function () { return api('POST', '/news/test', { channel: row.dataset.key }); })
        .then(function (r) { toast('Test message sent to ' + r.channel + ' ✓', 'ok'); })
        .catch(function (err) { toast(err.message, 'err'); })
        .finally(function () { busy(btn, false); });
    }
  });
  $$('form[data-group=news] [name=sourceMode]').forEach(function (r) { r.addEventListener('change', toggleNewsSources); });

  /** Same rule as the website (news-channels.ts): the only channel, else the page language, else the default, else the first. */
  function newsChannelFor(lang, channels, defaultKey) {
    var list = channels.filter(function (c) { return c.enabled && c.url; }); // the server already fills url from @name
    if (list.length === 1) return list[0];
    return list.filter(function (c) { return c.language === lang; })[0] || list.filter(function (c) { return c.key === defaultKey; })[0] || list[0] || null;
  }
  // ---------- landing: member reviews ----------
  function reviewCard(r, i) {
    var img = r.image ? '<img src="/media/reviews/' + esc(r.image) + '" alt="" />' : '';
    return '<div class="channel-card review-card" data-key="' + esc(r.key) + '" data-image="' + esc(r.image || '') + '">' +
      '<div class="channel-card-head"><b>' + esc(r.name || 'Review ' + (i + 1)) + '</b>' +
      '<label class="switch-field mini"><input type="checkbox" data-f="enabled"' + (r.enabled !== false ? ' checked' : '') + ' /><span class="switch"></span><small>Shown</small></label>' +
      '<button type="button" class="btn btn-danger btn-sm" data-del-review>Remove</button></div>' +
      '<div class="grid-2">' +
      '<label class="field"><span>Name</span><input type="text" data-f="name" maxlength="60" placeholder="e.g. Arman K." value="' + esc(r.name || '') + '" /></label>' +
      '<label class="field"><span>Review</span><textarea data-f="text" rows="3" maxlength="600" placeholder="What the member wrote">' + esc(r.text || '') + '</textarea></label>' +
      '<div class="field review-thumb"><span>Screenshot</span>' + img +
      '<label class="btn btn-ghost btn-sm">' + (r.image ? 'Replace' : 'Upload') + '<input type="file" accept="image/jpeg,image/png,image/webp" data-review-file hidden /></label>' +
      (r.image ? '<button type="button" class="btn btn-ghost btn-sm" data-review-noimg>Remove image</button>' : '') + '</div>' +
      '</div></div>';
  }
  function renderReviews(list) {
    $('#landingReviews').innerHTML = list.map(reviewCard).join('') || '<p class="muted empty-channels">No reviews yet — press "+ Add review".</p>';
  }
  function readReviews() {
    return $$('#landingReviews .review-card').map(function (r) {
      return { key: r.dataset.key, name: $('[data-f=name]', r).value.trim(), text: $('[data-f=text]', r).value.trim(), image: r.dataset.image, enabled: $('[data-f=enabled]', r).checked };
    }).filter(function (r) { return r.text || r.image || r.name; });
  }
  $('#addReview').addEventListener('click', function () {
    var list = readReviews();
    list.push({ key: 'r' + Date.now().toString(36), name: '', text: '', image: '', enabled: true });
    renderReviews(list);
    $$('#landingReviews .review-card [data-f=name]').pop().focus();
  });
  $('#landingReviews').addEventListener('click', function (e) {
    var card = e.target.closest('.review-card');
    if (!card) return;
    if (e.target.closest('[data-del-review]')) { card.remove(); if (!$('#landingReviews .review-card')) renderReviews([]); }
    if (e.target.closest('[data-review-noimg]')) {
      card.dataset.image = '';
      renderReviews(readReviews());
    }
  });
  $('#landingReviews').addEventListener('change', function (e) {
    var input = e.target.closest('[data-review-file]');
    if (!input || !input.files.length) return;
    var card = input.closest('.review-card');
    var fd = new FormData();
    fd.append('file', input.files[0]);
    toast('Uploading screenshot…');
    fetch('/admin/api/landing/reviews/image', { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(data.message || 'Upload failed (' + res.status + ')' + (res.status === 413 ? ' — the image is too big' : ''));
        return data;
      });
    }).then(function (data) {
      card.dataset.image = data.image;
      renderReviews(readReviews());
      toast('Screenshot added — press "Save landing settings" to publish it', 'ok');
    }).catch(function (err) { toast(err.message, 'err'); });
  });

  function loadLandingNews() {
    api('GET', '/news').then(function (n) {
      var news = state.settings.news;
      $('#landingNews').innerHTML = ['ru', 'en', 'es'].map(function (lang) {
        var c = newsChannelFor(lang, n.channels, news.websiteChannel);
        var url = c ? c.url : news.channelUrl;
        return '<div class="news-link-row"><span class="tag">' + lang.toUpperCase() + ' page</span><span>→</span>' +
          (url ? '<b>' + esc(c ? c.name : 'News channel') + '</b><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url) + '</a>' : '<span class="muted">no channel link — add one on the News channel page</span>') + '</div>';
      }).join('');
    }).catch(function (err) { toast(err.message, 'err'); });
  }
  function channelName(key) {
    var c = (state.newsChannels || []).filter(function (x) { return x.key === key; })[0];
    return c ? c.name : key;
  }
  function loadNews() {
    api('GET', '/news').then(function (n) {
      state.newsPosts = n.posts;
      state.newsChannels = n.channels;
      var filter = $('#newsChannelFilter');
      var picked = filter.value;
      filter.innerHTML = '<option value="">All channels</option>' + n.channels.map(function (c) { return '<option value="' + esc(c.key) + '"' + (c.key === picked ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('');
      var on = n.channels.filter(function (c) { return c.enabled; });
      $('#newsKpis').innerHTML =
        '<div class="kpi"><small>Auto-posting</small><b class="' + (n.enabled ? 'on' : 'off') + '">' + (n.enabled ? 'On' : 'Off') + '</b><span>' + (on.length ? on.length + ' channel' + (on.length > 1 ? 's' : '') + ': ' + esc(on.map(function (c) { return c.name; }).join(', ')) : 'no channel set') + '</span></div>' +
        '<div class="kpi"><small>Next post</small><b>' + (n.next ? esc(n.next.time) : '—') + '</b><span>' + (n.next ? NEWS_TYPE_LABEL[n.next.type] + ' · ' + esc(NEWS_FORMAT_LABEL[n.next.format] || '') + ' · ' + esc(state.settings.news.timezone) : 'add a time to the schedule') + '</span></div>' +
        '<div class="kpi"><small>Posted today</small><b>' + n.today + '</b><span>' + state.settings.news.slots.length + ' scheduled per day</span></div>';
      renderNewsPosts();
    }).catch(function (err) { toast(err.message, 'err'); });
  }
  function renderNewsPosts() {
    var key = $('#newsChannelFilter').value;
    var rows = state.newsPosts.map(function (p, i) { return { p: p, i: i }; }).filter(function (x) { return !key || x.p.channel === key; });
    $('#newsBody').innerHTML = rows.length ? rows.map(function (x) {
      var p = x.p;
      return '<tr data-news="' + x.i + '"><td>' + esc(p.day) + '</td><td>' + esc(p.slot.replace('now-', 'now ').slice(0, 9)) + '</td><td>' + esc(channelName(p.channel)) + '</td><td>' + (NEWS_TYPE_LABEL[p.type] || esc(p.type)) + '</td>' +
        '<td>' + esc(NEWS_FORMAT_LABEL[p.format] || p.format || '—') + '</td><td>' + esc(p.pair || '—') + '</td>' +
        '<td><span class="tag ' + esc(p.status) + '" ' + (p.error ? 'title="' + esc(p.error) + '"' : '') + '>' + esc(p.status) + '</span></td><td class="muted">' + esc((p.text || p.error || '').slice(0, 70)) + '…</td></tr>';
    }).join('') : '<tr><td colspan="8" class="empty">' + (key ? 'No posts in this channel yet.' : 'No posts yet. Press Preview to see one.') + '</td></tr>';
  }
  $('#newsChannelFilter').addEventListener('change', renderNewsPosts);
  $('#newsBody').addEventListener('click', function (e) {
    var row = e.target.closest('[data-news]');
    if (!row) return;
    var p = state.newsPosts[Number(row.dataset.news)];
    openModal('<h3>' + (NEWS_TYPE_LABEL[p.type] || '') + ' post · ' + esc(channelName(p.channel)) + ' · ' + esc(p.day) + ' <span class="tag ' + esc(p.status) + '">' + esc(p.status) + '</span></h3>' +
      (p.error ? '<div class="alert alert-error" style="margin-top:14px">' + esc(p.error) + '</div>' : '') + '<div class="news-text">' + esc(p.text) + '</div>');
  });
  /** Post HTML from the server, with only <b>/<i> let through (everything else stays escaped). */
  function telegramHtml(html) {
    return esc(html).replace(/&lt;(\/?)(b|i)&gt;/g, '<$1$2>');
  }

  // Preview / Post now run as a background job on the server (AI web search can take a minute or two):
  // start it, then poll until it is done.
  function waitForJob(jobId, onTick, base) {
    return new Promise(function (resolve, reject) {
      var started = Date.now();
      (function poll() {
        api('GET', (base || '/news') + '/jobs/' + jobId).then(function (j) {
          if (j.status === 'done') return resolve(j.result);
          if (j.status === 'failed') return reject(new Error(j.error || 'Failed'));
          if (Date.now() - started > 300000) return reject(new Error('Still not finished after 5 minutes — check Recent posts later'));
          if (onTick) onTick(j.seconds, j.note);
          setTimeout(poll, 3000);
        }).catch(reject);
      })();
    });
  }
  // Create a post: AI or the admin's own text → preview exactly as each channel gets it → publish that draft.
  var NEWS_LANG_SHORT = { ru: 'RU', en: 'EN', es: 'ES', hy: 'HY' };
  function newsModeChanged() {
    var mode = ttRadio('newsMode');
    $('#newsAiBox').hidden = mode !== 'ai';
    $('#newsOwnBox').hidden = mode !== 'own';
    $('#newsStatsBox').hidden = mode !== 'stats';
    var img = ttRadio('newsOwnImage');
    $('#newsOwnUploadField').hidden = img !== 'upload';
    $('#newsOwnPairField').hidden = img !== 'chart';
    $('#newsOwnCount').textContent = $('#newsOwnText').value.length + '/3500';
  }
  $$('input[name=newsMode], input[name=newsOwnImage]').forEach(function (r) { r.addEventListener('change', newsModeChanged); });
  $('#newsOwnText').addEventListener('input', newsModeChanged);
  function fillNewsPairs() {
    $('#newsOwnPair').innerHTML = (state.pairs || []).map(function (p) { return '<option>' + esc(p.symbol) + '</option>'; }).join('') || '<option>EUR/USD</option>';
  }

  function newsWaitModal(title, text) {
    openModal('<h3>' + esc(title) + '</h3><div class="spinner"></div><p class="muted" style="text-align:center">' + esc(text) + ' <span id="newsElapsed"></span></p>');
    return function (s, note) { var el = $('#newsElapsed'); if (el) el.textContent = '(' + s + 's' + (note ? ' · ' + note : '') + ')'; };
  }

  $('#newsPreview').addEventListener('click', function () {
    var btn = this;
    var channels = tickedKeys($('#newsTargets'));
    if (!channels.length) { toast('Tick at least one channel', 'err'); return; }
    if (ttRadio('newsMode') === 'stats') {
      busy(btn, true);
      saveForm($('form[data-group=news]'))
        .then(function () { return api('POST', '/news/stats', { period: $('#newsStatsPeriod').value, channels: channels }); })
        .then(function (r) { showNewsDraft(r.draft, true); })
        .catch(function (err) { toast(err.message, 'err'); })
        .finally(function () { busy(btn, false); });
      return;
    }
    var own = ttRadio('newsMode') === 'own';
    if (own && !$('#newsOwnText').value.trim()) { toast('Write the post text first', 'err'); return; }
    if (own && ttRadio('newsOwnImage') === 'upload' && !$('#newsOwnUpload').files.length) { toast('Choose an image file', 'err'); return; }
    busy(btn, true);
    var onTick = own
      ? newsWaitModal('Preparing the preview…', 'Styling your post' + ($('#newsOwnTranslate').checked || $('#newsOwnPolish').checked ? ', polishing and translating it where needed.' : '.'))
      : newsWaitModal('Writing a post…', 'The AI is researching today\'s news. This usually takes 30–90 seconds.');
    saveForm($('form[data-group=news]')).then(function () {
      if (!own) return api('POST', '/news/preview', { type: $('#newsType').value, format: $('#newsFormat').value, channels: channels });
      var fd = new FormData();
      fd.append('headline', $('#newsOwnHeadline').value);
      fd.append('text', $('#newsOwnText').value);
      fd.append('style', ttRadio('newsOwnStyle'));
      fd.append('image', ttRadio('newsOwnImage'));
      fd.append('pair', $('#newsOwnPair').value || 'EUR/USD');
      fd.append('sourceLang', $('#newsOwnLang').value);
      fd.append('translate', String($('#newsOwnTranslate').checked));
      fd.append('polish', String($('#newsOwnPolish').checked));
      fd.append('channels', JSON.stringify(channels));
      if (ttRadio('newsOwnImage') === 'upload') fd.append('upload', $('#newsOwnUpload').files[0]);
      return fetch('/admin/api/news/custom', { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (d) { if (!res.ok) throw new Error(d.message || 'Request failed (' + res.status + ')'); return d; });
      });
    })
      .then(function (r) { return waitForJob(r.jobId, onTick); })
      .then(function (draft) { showNewsDraft(draft, own); })
      .catch(function (err) { closeModal(); toast(err.message, 'err'); })
      .finally(function () { busy(btn, false); });
  });

  /** Telegram-like preview, one tab per channel; "Publish" sends exactly this draft. */
  function showNewsDraft(draft, own) {
    var now = new Date();
    var hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    var tabs = draft.channels.length > 1 ? '<div class="tg-tabs">' + draft.channels.map(function (c, i) {
      return '<button type="button" class="' + (i === 0 ? 'on' : '') + '" data-tg="' + i + '">' + esc(c.name) + ' <em>' + (NEWS_LANG_SHORT[c.language] || c.language) + '</em></button>';
    }).join('') + '</div>' : '';
    var views = draft.channels.map(function (c, i) {
      return '<div class="tg-chat" data-tg-view="' + i + '"' + (i ? ' hidden' : '') + '>' +
        '<div class="tg-head"><span class="tg-avatar">' + esc((c.name.replace(/^@/, '')[0] || 'N').toUpperCase()) + '</span><div><b>' + esc(c.name) + '</b><small>channel</small></div></div>' +
        '<div class="tg-body"><div class="tg-bubble">' + (c.image ? '<img src="' + c.image + '" alt="" />' : '') +
        '<div class="tg-text">' + telegramHtml(c.html) + '</div><div class="tg-meta">👁 1 · ' + hhmm + '</div></div></div></div>';
    }).join('');
    openModal('<h3>Preview <span class="tag">not posted yet</span></h3>' + tabs + views +
      '<div class="form-actions">' +
      (!own ? '<button type="button" class="btn btn-ghost" id="tgEditOwn">✍️ Edit as my own post</button>' : '') +
      '<button type="button" class="btn btn-ghost" id="tgBack">Edit</button>' +
      '<button type="button" class="btn btn-primary" id="tgPublish">🚀 Publish to ' + draft.channels.length + ' channel' + (draft.channels.length > 1 ? 's' : '') + '</button></div>');
    var current = 0;
    $$('#modalBody [data-tg]').forEach(function (b) {
      b.addEventListener('click', function () {
        current = Number(b.dataset.tg);
        $$('#modalBody [data-tg]').forEach(function (x) { x.classList.toggle('on', x === b); });
        $$('#modalBody [data-tg-view]').forEach(function (v) { v.hidden = Number(v.dataset.tgView) !== current; });
      });
    });
    $('#tgBack').addEventListener('click', closeModal);
    if ($('#tgEditOwn')) $('#tgEditOwn').addEventListener('click', function () {
      var c = draft.channels[current];
      var div = document.createElement('div');
      div.innerHTML = c.html.replace(/<br\s*\/?>/g, '\n');
      ttSetRadio('newsMode', 'own');
      ttSetRadio('newsOwnStyle', 'plain');
      ttSetRadio('newsOwnImage', 'none');
      $('#newsOwnHeadline').value = '';
      $('#newsOwnText').value = div.textContent.trim();
      $('#newsOwnLang').value = c.language;
      newsModeChanged();
      closeModal();
      $('#newsOwnText').focus();
    });
    $('#tgPublish').addEventListener('click', function () {
      var btn = this;
      busy(btn, true);
      api('POST', '/news/drafts/' + draft.id + '/publish')
        .then(function (r) { return waitForJob(r.jobId, function (s, note) { btn.textContent = 'Posting… ' + (note || ''); }); })
        .then(function (r) {
          closeModal();
          if (r.failed && r.failed.length) toast('Posted to ' + r.posted + ' channel(s); failed: ' + r.failed.join('; '), 'err');
          else toast('Posted to ' + r.posted + ' channel' + (r.posted > 1 ? 's' : '') + ' ✓', 'ok');
          loadNews();
        })
        .catch(function (err) { toast(err.message, 'err'); busy(btn, false); });
    });
  }
  newsModeChanged();

  // ---------- channel access ----------
  var ACCESS_LABEL = { awaiting_id: 'waiting for ID', pending: 'pending', approved: 'approved', rejected: 'rejected' };

  function renderAccessBadge(n) {
    $('#accessBadge').hidden = !n;
    $('#accessBadge').textContent = n || '';
  }

  function renderJoinLink() {
    var link = state.settings.access.joinLink;
    $('#joinLink').textContent = link || 'not generated yet';
    $('#joinLink').classList.toggle('muted', !link);
  }

  // ---------- website visitors ----------
  var visData = null;
  function flag(cc) { return cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint.apply(null, cc.split('').map(function (c) { return 127397 + c.charCodeAt(0); })) : '🌐'; }
  var countryNames = (function () { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { return null; } })();
  function countryName(cc) { if (!cc) return 'Unknown'; try { return (countryNames && countryNames.of(cc)) || cc; } catch (e) { return cc; } }
  function loadVisitors() {
    api('GET', '/visitors?period=' + encodeURIComponent($('#visPeriod').value)).then(function (d) {
      visData = d;
      var top = d.countries[0];
      $('#visKpis').innerHTML =
        '<div class="kpi"><small>People</small><b>' + d.visitors + '</b><span>different IP addresses</span></div>' +
        '<div class="kpi"><small>Page views</small><b>' + d.views + '</b><span>' + (d.visitors ? (d.views / d.visitors).toFixed(1) + ' per person' : '—') + '</span></div>' +
        '<div class="kpi"><small>Top country</small><b>' + (top ? flag(top.country) : '—') + '</b><span>' + (top ? esc(countryName(top.country)) + ' · ' + top.visitors : 'no visits yet') + '</span></div>' +
        '<div class="kpi"><small>Countries</small><b>' + d.countries.filter(function (c) { return c.country; }).length + '</b><span>in this period</span></div>';
      var max = Math.max.apply(null, [1].concat(d.perDay.map(function (x) { return x.visitors; })));
      $('#visDays').innerHTML = d.perDay.length > 1 ? d.perDay.map(function (x) { return '<div style="height:' + Math.max(4, (x.visitors / max) * 100) + '%" title="' + esc(x.day) + ': ' + x.visitors + ' people, ' + x.views + ' views"></div>'; }).join('') : '';
      $('#visCountries').innerHTML = d.countries.map(function (c) {
        return '<tr><td>' + flag(c.country) + ' ' + esc(countryName(c.country)) + '</td><td><b>' + c.visitors + '</b></td><td>' + c.views + '</td></tr>';
      }).join('') || '<tr><td colspan="3" class="muted">No visits yet.</td></tr>';
      $('#visSources').innerHTML = d.sources.map(function (s) {
        var sites = s.sites && s.sites.length ? '<br><small class="muted">' + s.sites.map(function (x) { return esc(x.host) + ' · ' + x.views; }).join(', ') + '</small>' : '';
        return '<tr><td>' + sourceName(s.source) + sites + '</td><td><b>' + s.visitors + '</b></td><td>' + s.views + '</td></tr>';
      }).join('') || '<tr><td colspan="3" class="muted">No visits yet.</td></tr>';
      renderSourceLinks();
      renderVisitorIps();
    }).catch(function (err) { toast(err.message, 'err'); });
  }
  function renderVisitorIps() {
    if (!visData) return;
    var q = $('#visSearch').value.trim().toLowerCase();
    var rows = visData.ips.filter(function (r) { return !q || r.ip.toLowerCase().indexOf(q) !== -1 || countryName(r.country).toLowerCase().indexOf(q) !== -1 || (r.country || '').toLowerCase() === q; });
    $('#visIps').innerHTML = rows.map(function (r) {
      return '<tr><td><code>' + esc(r.ip) + '</code></td><td>' + flag(r.country) + ' ' + esc(countryName(r.country)) + '</td><td>' + (r.source ? sourceName(r.source) : '<span class="muted">—</span>') + '</td><td><b>' + r.visits + '</b></td><td>' + time(r.firstSeen) + '</td><td>' + time(r.lastSeen) + '</td><td>' + (r.device === 'mobile' ? '📱 Phone' : '💻 Computer') + '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="muted">' + (q ? 'Nothing matches.' : 'No visits yet.') + '</td></tr>';
  }
  // Known sources get their icon and name; custom link tags (e.g. "insta-bio") show as 🏷 insta-bio.
  function sourceName(id) {
    var s = visData && visData.sourceList.filter(function (x) { return x.id === id; })[0];
    return s ? esc(s.icon) + ' ' + esc(s.label) : '🏷 ' + esc(id);
  }
  function sourceLink(id) { return location.origin + '/?src=' + encodeURIComponent(id); }
  function linkRow(icon, label, url) {
    return '<div class="src-link"><span>' + esc(icon) + ' ' + esc(label) + '</span><code>' + esc(url) + '</code><button type="button" class="btn btn-ghost btn-sm" data-copy>Copy</button></div>';
  }
  function renderSourceLinks() {
    if ($('#visLinks').childElementCount) return;
    $('#visLinks').innerHTML = visData.sourceList.filter(function (s) { return s.link; }).map(function (s) { return linkRow(s.icon, s.label, sourceLink(s.id)); }).join('');
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    var t = document.createElement('textarea');
    t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } finally { t.remove(); }
    return Promise.resolve();
  }
  $('[data-page="visitors"]').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy]');
    if (!btn) return;
    copyText(btn.parentElement.querySelector('code').textContent)
      .then(function () { toast('Link copied ✓', 'ok'); })
      .catch(function () { toast('Could not copy — select the link and copy it by hand', 'err'); });
  });
  $('#visCustomName').addEventListener('input', function () {
    var name = this.value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
    var box = $('#visCustomLink');
    box.hidden = !name;
    box.querySelector('code').textContent = name ? sourceLink(name) : '';
  });
  $('#visPeriod').addEventListener('change', loadVisitors);
  $('#visSearch').addEventListener('input', renderVisitorIps);

  function loadAccess() {
    renderJoinLink();
    api('GET', '/access/requests?status=' + encodeURIComponent($('#accStatus').value)).then(function (r) {
      var c = r.counts;
      renderAccessBadge(c.pending || 0);
      $('#accKpis').innerHTML =
        '<div class="kpi"><small>Pending</small><b>' + (c.pending || 0) + '</b><span>waiting for you</span></div>' +
        '<div class="kpi"><small>Approved</small><b class="on">' + (c.approved || 0) + '</b><span>have channel access</span></div>' +
        '<div class="kpi"><small>Rejected</small><b>' + (c.rejected || 0) + '</b><span>' + (c.awaiting_id || 0) + ' still sending their ID</span></div>';
      $('#accBody').innerHTML = r.items.length ? r.items.map(function (u) {
        var canApprove = u.accessStatus !== 'approved' && u.pocketId;
        var canReject = u.accessStatus === 'pending' || u.accessStatus === 'approved';
        return '<tr><td>' + esc(u.firstName) + '</td><td>' + (u.username ? '<a href="https://t.me/' + esc(u.username) + '" target="_blank" rel="noopener">@' + esc(u.username) + '</a>' : '—') + '</td>' +
          '<td>' + (u.pocketId ? '<code>' + esc(u.pocketId) + '</code>' : '—') + '</td><td><span class="tag ' + u.accessStatus + '">' + ACCESS_LABEL[u.accessStatus] + '</span></td>' +
          '<td>' + time(u.requestedAt) + '</td><td>' + (u.joinedAt ? '✓ ' + time(u.joinedAt) : '—') + '</td>' +
          '<td><div class="row-actions">' +
          (canApprove ? '<button class="btn btn-primary btn-sm" data-acc="approve" data-user="' + esc(u.id) + '">Approve</button>' : '') +
          (canReject ? '<button class="btn btn-ghost btn-sm" data-acc="reject" data-user="' + esc(u.id) + '">Reject</button>' : '') +
          '</div></td></tr>';
      }).join('') : '<tr><td colspan="7" class="empty">No requests here.</td></tr>';
    }).catch(function (err) { toast(err.message, 'err'); });
  }
  $('#accStatus').addEventListener('change', loadAccess);
  $('#accBody').addEventListener('click', function (e) {
    var b = e.target.closest('[data-acc]');
    if (!b) return;
    busy(b, true);
    api('POST', '/access/' + b.dataset.user + '/' + b.dataset.acc).then(function () {
      toast(b.dataset.acc === 'approve' ? 'Approved ✓ — the join link was sent to the user' : 'Rejected — the user was told to register with your link', 'ok');
      return api('GET', '/settings').then(function (res) { state.settings = res.settings; loadAccess(); });
    }).catch(function (err) { toast(err.message, 'err'); busy(b, false); });
  });
  $('#genJoinLink').addEventListener('click', function () {
    var btn = this;
    busy(btn, true);
    api('POST', '/access/join-link').then(function (res) {
      state.settings = res.settings;
      renderJoinLink();
      toast('New join link created ✓', 'ok');
    }).catch(function (err) { toast(err.message, 'err'); }).finally(function () { busy(btn, false); });
  });

  // ---------- signals ----------
  function fillPairFilter() {
    var sel = $('#fPair'), cur = sel.value;
    sel.innerHTML = '<option value="">All pairs</option>' + state.pairs.map(function (p) { return '<option>' + esc(p.symbol) + '</option>'; }).join('');
    sel.value = cur;
  }

  function loadSignals() {
    if (!state.pairs.length) loadPairs();
    var q = '?page=' + state.signalsPage + '&status=' + encodeURIComponent($('#fStatus').value) + '&pair=' + encodeURIComponent($('#fPair').value);
    api('GET', '/signals' + q).then(function (r) {
      state.signals = r.items;
      $('#sigTotal').textContent = r.total + ' signals';
      $('#sigBody').innerHTML = r.items.length ? r.items.map(function (s) {
        return '<tr data-sig="' + s.id + '"><td>' + time(s.createdAt) + '</td><td><b>' + esc(s.pair) + '</b></td><td><span class="tag ' + s.direction + '">' + s.direction + '</span></td>' +
          '<td>' + price(s.pair, s.entry) + '</td>' + (s.style === 'expiry'
            ? '<td colspan="2">Expires ' + s.expiryMinutes + ' min</td>'
            : '<td>' + price(s.pair, s.takeProfit1) + ' / ' + price(s.pair, s.takeProfit2) + '</td><td>' + price(s.pair, s.stopLoss) + '</td>') +
          '<td>' + s.confidence + '%</td><td>' + (s.mode === 'AI' ? 'AI' : 'Custom') + '</td><td><span class="tag ' + s.status + '">' + s.status + '</span></td>' +
          '<td>' + (s.error ? '<span title="' + esc(s.error) + '">⚠</span>' : s.telegramMessageId ? '✓' : '') + '</td></tr>';
      }).join('') : '<tr><td colspan="10" class="empty">No signals yet.</td></tr>';
      var pager = '';
      for (var i = 1; i <= r.pages && r.pages > 1; i++) pager += '<button class="btn btn-sm ' + (i === r.page ? 'btn-primary' : 'btn-ghost') + '" data-page-num="' + i + '">' + i + '</button>';
      $('#pager').innerHTML = pager;
    }).catch(function (err) { toast(err.message, 'err'); });
  }
  $('#fStatus').addEventListener('change', function () { state.signalsPage = 1; loadSignals(); });
  $('#fPair').addEventListener('change', function () { state.signalsPage = 1; loadSignals(); });
  $('#pager').addEventListener('click', function (e) { var b = e.target.closest('[data-page-num]'); if (b) { state.signalsPage = Number(b.dataset.pageNum); loadSignals(); } });

  $('#sigBody').addEventListener('click', function (e) {
    var row = e.target.closest('[data-sig]');
    if (!row) return;
    var s = state.signals.find(function (x) { return x.id === Number(row.dataset.sig); });
    var html = '<h3>#' + s.id + ' ' + esc(s.pair) + ' <span class="tag ' + s.direction + '">' + s.direction + '</span><span class="tag ' + s.status + '">' + s.status + '</span></h3>' +
      (s.imageFile ? '<img src="/admin/api/signals/' + s.id + '/chart" alt="chart" />' : '<p class="muted" style="margin:14px 0">No chart stored.</p>') +
      '<div class="modal-kv">' + kv('Created (UTC)', time(s.createdAt)) + kv('Entry', price(s.pair, s.entry)) +
      (s.style === 'expiry' ? kv('Expiration', s.expiryMinutes + ' min') : kv('TP1', price(s.pair, s.takeProfit1)) + kv('TP2', price(s.pair, s.takeProfit2)) + kv('Stop loss', price(s.pair, s.stopLoss))) +
      kv('Confidence', s.confidence + '%') + kv('Mode / TF', (s.mode === 'AI' ? 'AI' : 'Custom') + ' · ' + s.timeframe) + kv('Closed', time(s.closedAt)) + '</div>' +
      (s.posts && s.posts.length ? '<div class="modal-kv">' + s.posts.map(function (p) {
        return kv(esc(p.channel) + ' · ' + esc(SIG_LANG_LABEL[p.language] || p.language), p.messageId ? '✓ posted' : '⚠ ' + esc(p.error || 'failed'));
      }).join('') + '</div>' : '') +
      (s.reasoning ? '<div class="modal-reason">' + esc(s.reasoning) + '</div>' : '') +
      (s.error ? '<div class="alert alert-error" style="margin-top:14px">Telegram error: ' + esc(s.error) + '</div>' : '') +
      '<div class="form-actions" style="margin-top:16px"><button class="btn btn-ghost" id="resendBtn">Resend to Telegram</button></div>';
    openModal(html);
    $('#resendBtn').addEventListener('click', function () {
      var btn = this; busy(btn, true);
      api('POST', '/signals/' + s.id + '/resend').then(function () { toast('Signal re-sent ✓', 'ok'); closeModal(); loadSignals(); })
        .catch(function (err) { toast(err.message, 'err'); }).finally(function () { busy(btn, false); });
    });
  });

  // ---------- TikTok ----------
  var TT_PRIVACY = { PUBLIC_TO_EVERYONE: 'Everyone', MUTUAL_FOLLOW_FRIENDS: 'Friends', FOLLOWER_OF_CREATOR: 'Followers', SELF_ONLY: 'Only me' };
  var TT_STATUS = { draft: 'draft', publishing: 'publishing', processing: 'processing', published: 'published', in_inbox: 'in TikTok inbox', failed: 'failed' };
  state.tt = { overview: null, post: null };

  function ttRadio(name) { return ($('input[name=' + name + ']:checked') || {}).value; }
  function ttSetRadio(name, value) { $$('input[name=' + name + ']').forEach(function (r) { r.checked = r.value === value; }); }

  function loadTikTok() {
    $('#ttRedirect').value = location.origin + '/admin/tiktok/callback';
    $('#ttTermsUrl').textContent = location.origin + '/terms';
    $('#ttPrivacyUrl').textContent = location.origin + '/privacy';
    if (!state.tt.post) $('#ttLang').value = ((state.settings && state.settings.tiktok) || {}).language || 'ru';
    return api('GET', '/tiktok').then(function (o) {
      state.tt.overview = o;
      if (o.redirectUri && /^https:/.test(o.redirectUri)) $('#ttRedirect').value = o.redirectUri;
      var c = o.creator;
      var who = c ? (c.nickname || c.username) : o.account.displayName;
      $('#ttKpis').innerHTML =
        '<div class="kpi"><small>TikTok account</small><b class="' + (o.connected ? 'on' : 'off') + '">' + (o.connected ? 'Connected' : 'Not connected') + '</b><span>' + esc(o.connected ? (who || 'account') : (o.configured ? 'press Connect TikTok' : 'add the app keys below')) + '</span></div>' +
        '<div class="kpi"><small>Posted</small><b>' + o.posts.filter(function (p) { return p.status === 'published' || p.status === 'in_inbox'; }).length + '</b><span>of the last ' + o.posts.length + ' posts</span></div>' +
        '<div class="kpi"><small>Drafts</small><b>' + o.posts.filter(function (p) { return p.status === 'draft' || p.status === 'failed'; }).length + '</b><span>not sent yet</span></div>';
      $('#ttConnect').textContent = o.connected ? 'Reconnect TikTok' : 'Connect TikTok';
      $('#ttDisconnect').hidden = !o.connected;
      if (o.creatorError) toast('TikTok: ' + o.creatorError, 'err');
      renderTtPublishOpts();
      renderTtPosts();
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  $('#ttConnect').addEventListener('click', function () {
    var btn = this;
    busy(btn, true);
    saveForm($('form[data-group=tiktok]')).then(function () { location.href = '/admin/tiktok/connect'; })
      .catch(function (err) { toast(err.message, 'err'); busy(btn, false); });
  });
  $('#ttDisconnect').addEventListener('click', function () {
    api('POST', '/tiktok/disconnect').then(function () { toast('TikTok disconnected'); loadTikTok(); }).catch(function (err) { toast(err.message, 'err'); });
  });

  // Composer
  function ttDefaults() {
    return { contentType: 'photo', source: 'ai', postMode: 'direct', language: ((state.settings && state.settings.tiktok) || {}).language || 'ru', title: '', caption: '', privacy: '', allowComments: true, allowDuet: true, allowStitch: true, brandContent: false, brandOrganic: false, media: [], slides: [], status: 'draft' };
  }
  function fillTtComposer(p) {
    state.tt.post = p.id ? p : null;
    ttSetRadio('ttContentType', p.contentType);
    ttSetRadio('ttSource', p.source);
    ttSetRadio('ttPostMode', p.postMode);
    $('#ttLang').value = p.language;
    $('#ttTitle').value = p.title;
    $('#ttCaption').value = p.caption;
    $('#ttComments').checked = p.allowComments;
    $('#ttDuet').checked = p.allowDuet;
    $('#ttStitch').checked = p.allowStitch;
    $('#ttBrandContent').checked = p.brandContent;
    $('#ttBrandOrganic').checked = p.brandOrganic;
    $('#ttDisclose').checked = p.brandContent || p.brandOrganic;
    $('#ttComposerTitle').textContent = p.id ? 'Post #' + p.id + (p.status !== 'draft' ? ' · ' + (TT_STATUS[p.status] || p.status) : '') : 'Create a post';
    renderTtPublishOpts(p.privacy);
    renderTtMedia();
    ttModeChanged();
  }
  function readTtComposer() {
    return {
      contentType: ttRadio('ttContentType'),
      source: ttRadio('ttSource'),
      postMode: ttRadio('ttPostMode'),
      language: $('#ttLang').value,
      title: $('#ttTitle').value,
      caption: $('#ttCaption').value,
      privacy: $('#ttPrivacy').value,
      allowComments: $('#ttComments').checked,
      allowDuet: $('#ttDuet').checked,
      allowStitch: $('#ttStitch').checked,
      brandOrganic: $('#ttDisclose').checked && $('#ttBrandOrganic').checked,
      brandContent: $('#ttDisclose').checked && $('#ttBrandContent').checked,
    };
  }
  /** Saves the form; creates the draft the first time. */
  function ensureTtPost() {
    var body = readTtComposer();
    var req = state.tt.post ? api('PATCH', '/tiktok/posts/' + state.tt.post.id, body) : api('POST', '/tiktok/posts', body);
    return req.then(function (p) { state.tt.post = p; $('#ttComposerTitle').textContent = 'Post #' + p.id; return p; });
  }
  function ttModeChanged() {
    var video = ttRadio('ttContentType') === 'video';
    var ai = ttRadio('ttSource') === 'ai';
    var direct = ttRadio('ttPostMode') === 'direct';
    $('#ttAi').hidden = !ai;
    $('#ttGenerateHint').textContent = video ? 'AI writes the caption and hashtags; upload your video below.' : 'AI writes the title, caption and hashtags and draws the slides.';
    $('#ttMediaLabel').textContent = video ? 'Video' : 'Images';
    $('#ttDropText').textContent = video ? 'Drop a video here or click to upload (MP4, MOV, WebM · up to 500 MB)' : 'Drop images here or click to upload (JPG, PNG, WebP · up to 35)';
    $('#ttFiles').accept = video ? 'video/mp4,video/quicktime,video/webm' : 'image/jpeg,image/png,image/webp';
    $('#ttFiles').multiple = !video;
    $('#ttTitleField').hidden = video;
    $('#ttDuetWrap').hidden = !video;
    $('#ttStitchWrap').hidden = !video;
    $('#ttPublishOpts').hidden = !direct;
    $('#ttPublish').textContent = direct ? '🚀 Post to TikTok' : '📥 Send draft to TikTok';
    ttCounters();
  }
  $$('#ttComposer input[type=radio]').forEach(function (r) { r.addEventListener('change', ttModeChanged); });

  function ttCounters() {
    $('#ttTitleCount').textContent = $('#ttTitle').value.length + '/90';
    $('#ttCaptionCount').textContent = $('#ttCaption').value.length + '/2200';
  }
  $('#ttTitle').addEventListener('input', ttCounters);
  $('#ttCaption').addEventListener('input', ttCounters);

  /** TikTok requires: account name, privacy chosen by the user (no default), interaction toggles, commercial disclosure. */
  function renderTtPublishOpts(selected) {
    var o = state.tt.overview;
    var c = o && o.creator;
    var keep = selected !== undefined ? selected : $('#ttPrivacy').value;
    var options = c ? c.privacyOptions : Object.keys(TT_PRIVACY);
    $('#ttPrivacy').innerHTML = '<option value="">Choose who can see it…</option>' + options.map(function (k) {
      var blocked = $('#ttBrandContent').checked && $('#ttDisclose').checked && k === 'SELF_ONLY';
      return '<option value="' + k + '"' + (k === keep ? ' selected' : '') + (blocked ? ' disabled' : '') + '>' + (TT_PRIVACY[k] || k) + (blocked ? ' (not for branded content)' : '') + '</option>';
    }).join('');
    $('#ttAccount').innerHTML = c
      ? (c.avatarUrl ? '<img src="' + esc(c.avatarUrl) + '" alt="" />' : '') + '<span>Posting as <b>' + esc(c.nickname || c.username) + '</b>' + (c.username ? ' <span class="muted">@' + esc(c.username) + '</span>' : '') + '</span>'
      : '<span class="muted">Connect TikTok to see your account and the privacy options it allows.</span>';
    $('#ttComments').disabled = !!(c && c.commentDisabled);
    $('#ttDuet').disabled = !!(c && c.duetDisabled);
    $('#ttStitch').disabled = !!(c && c.stitchDisabled);
    var disclose = $('#ttDisclose').checked;
    $('#ttBrandOpts').hidden = !disclose;
    var branded = disclose && $('#ttBrandContent').checked;
    $('#ttConsent').innerHTML = branded
      ? 'By posting, you agree to TikTok\'s <a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noopener">Branded Content Policy</a> and <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener">Music Usage Confirmation</a>.'
      : 'By posting, you agree to TikTok\'s <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener">Music Usage Confirmation</a>.';
    if (disclose && $('#ttBrandOrganic').checked && !branded) $('#ttConsent').innerHTML += ' The post will be labeled "Promotional content".';
    if (branded) $('#ttConsent').innerHTML += ' The post will be labeled "Paid partnership".';
  }
  ['#ttDisclose', '#ttBrandContent', '#ttBrandOrganic'].forEach(function (id) { $(id).addEventListener('change', function () { renderTtPublishOpts(); }); });

  function renderTtMedia() {
    var p = state.tt.post;
    var media = p ? p.media : [];
    var slides = p ? p.slides : [];
    $('#ttMedia').innerHTML = media.map(function (m, i) {
      var slideIndex = /^slide-/.test(m.file) ? media.filter(function (x, j) { return j < i && /^slide-/.test(x.file); }).length : -1;
      return '<div class="tt-thumb" data-file="' + esc(m.file) + '">' +
        (m.kind === 'video' ? '<video src="' + esc(m.url) + '" muted controls preload="metadata"></video>' : '<img src="' + esc(m.url) + '?t=' + Date.now() + '" alt="" loading="lazy" />') +
        '<div class="tt-thumb-bar"><span>' + (i + 1) + '</span>' +
        (m.kind === 'image' ? '<button type="button" data-move="-1" title="Move left">◀</button><button type="button" data-move="1" title="Move right">▶</button>' : '') +
        (slideIndex >= 0 && slides[slideIndex] ? '<button type="button" data-regen="' + slideIndex + '" title="Rewrite this slide with AI">↻</button>' : '') +
        '<button type="button" data-remove title="Remove">✕</button></div></div>';
    }).join('');
    $('#ttMedia').hidden = !media.length;
  }

  function ttJob(btn, path, body, label, done) {
    busy(btn, true);
    openModal('<h3>' + esc(label) + '…</h3><div class="spinner"></div><p class="muted" style="text-align:center"><span id="ttElapsed"></span></p>');
    return api('POST', path, body)
      .then(function (r) { return waitForJob(r.jobId, function (s, note) { var el = $('#ttElapsed'); if (el) el.textContent = s + 's' + (note ? ' · ' + note : ''); }, '/tiktok'); })
      .then(function (r) { closeModal(); return done(r); })
      .catch(function (err) { closeModal(); toast(err.message, 'err'); })
      .finally(function () { busy(btn, false); });
  }

  $('#ttIdeasBtn').addEventListener('click', function () {
    ttJob(this, '/tiktok/ideas', { topic: $('#ttTopic').value, language: $('#ttLang').value }, 'Thinking of ideas', function (r) {
      $('#ttIdeas').innerHTML = r.ideas.map(function (idea) {
        return '<button type="button" class="chip tt-idea" data-idea="' + esc(idea.title + ' — ' + idea.angle) + '"><span><b>' + esc(idea.title) + '</b><em>' + esc(idea.angle) + '</em></span></button>';
      }).join('') || '<span class="muted">No ideas came back — try again.</span>';
    });
  });
  $('#ttIdeas').addEventListener('click', function (e) {
    var b = e.target.closest('[data-idea]');
    if (!b) return;
    $('#ttIdea').value = b.dataset.idea;
    $$('#ttIdeas .tt-idea').forEach(function (x) { x.classList.toggle('on', x === b); });
  });
  $('#ttGenerate').addEventListener('click', function () {
    var btn = this;
    if (!$('#ttIdea').value.trim()) { toast('Pick an idea or type one first', 'err'); return; }
    ensureTtPost().then(function (p) {
      ttJob(btn, '/tiktok/posts/' + p.id + '/generate', { idea: $('#ttIdea').value }, ttRadio('ttContentType') === 'video' ? 'Writing the caption' : 'Writing the post and drawing the slides', function (post) {
        fillTtComposer(post);
        toast('Post ready — check it and publish ✓', 'ok');
      });
    }).catch(function (err) { toast(err.message, 'err'); });
  });

  function uploadTtFiles(files) {
    if (!files.length) return;
    ensureTtPost().then(function (p) {
      var fd = new FormData();
      Array.prototype.forEach.call(files, function (f) { fd.append('files', f); });
      toast('Uploading ' + files.length + ' file' + (files.length > 1 ? 's' : '') + '…');
      return fetch('/admin/api/tiktok/posts/' + p.id + '/media', { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.message || 'Upload failed (' + res.status + ')' + (res.status === 413 ? ' — the file is too big for the server' : ''));
          return data;
        });
      });
    }).then(function (post) {
      if (!post) return;
      state.tt.post = post;
      ttSetRadio('ttContentType', post.contentType);
      renderTtMedia();
      ttModeChanged();
      toast('Uploaded ✓', 'ok');
    }).catch(function (err) { toast(err.message, 'err'); }).finally(function () { $('#ttFiles').value = ''; });
  }
  $('#ttFiles').addEventListener('change', function () { uploadTtFiles(this.files); });
  ['dragover', 'dragenter'].forEach(function (ev) { $('#ttDrop').addEventListener(ev, function (e) { e.preventDefault(); this.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { $('#ttDrop').addEventListener(ev, function () { this.classList.remove('over'); }); });
  $('#ttDrop').addEventListener('drop', function (e) { e.preventDefault(); uploadTtFiles(e.dataTransfer.files); });

  $('#ttMedia').addEventListener('click', function (e) {
    var thumb = e.target.closest('.tt-thumb');
    var p = state.tt.post;
    if (!thumb || !p) return;
    var file = thumb.dataset.file;
    var done = function (post) { state.tt.post = post; renderTtMedia(); };
    if (e.target.closest('[data-remove]')) {
      api('DELETE', '/tiktok/posts/' + p.id + '/media/' + encodeURIComponent(file)).then(done).catch(function (err) { toast(err.message, 'err'); });
    } else if (e.target.closest('[data-move]')) {
      var files = p.media.map(function (m) { return m.file; });
      var i = files.indexOf(file);
      var j = i + Number(e.target.closest('[data-move]').dataset.move);
      if (j < 0 || j >= files.length) return;
      files.splice(j, 0, files.splice(i, 1)[0]);
      api('POST', '/tiktok/posts/' + p.id + '/order', { files: files }).then(done).catch(function (err) { toast(err.message, 'err'); });
    } else if (e.target.closest('[data-regen]')) {
      ttJob(e.target.closest('[data-regen]'), '/tiktok/posts/' + p.id + '/slides/' + e.target.closest('[data-regen]').dataset.regen + '/regenerate', {}, 'Rewriting the slide', function (post) { state.tt.post = post; renderTtMedia(); });
    }
  });

  $('#ttSave').addEventListener('click', function () {
    var btn = this; busy(btn, true);
    ensureTtPost().then(function () { toast('Draft saved ✓', 'ok'); loadTikTok(); }).catch(function (err) { toast(err.message, 'err'); }).finally(function () { busy(btn, false); });
  });
  $('#ttNew').addEventListener('click', function () { fillTtComposer(ttDefaults()); $('#ttIdea').value = ''; $('#ttIdeas').innerHTML = ''; window.scrollTo(0, $('#ttComposer').offsetTop - 80); });

  $('#ttPreview').addEventListener('click', function () {
    var p = state.tt.post || ttDefaults();
    var form = readTtComposer();
    var first = p.media[0];
    var images = p.media.filter(function (m) { return m.kind === 'image'; });
    openModal('<h3>Preview</h3><div class="tt-phone">' +
      (first ? (first.kind === 'video' ? '<video src="' + esc(first.url) + '" controls autoplay muted loop></video>' : '<img src="' + esc(first.url) + '" alt="" />') : '<div class="tt-phone-empty">No media yet</div>') +
      (images.length > 1 ? '<span class="tt-phone-count">1/' + images.length + '</span>' : '') +
      '<div class="tt-phone-text">' + (form.contentType === 'photo' && form.title ? '<b>' + esc(form.title) + '</b>' : '') + '<p>' + esc(form.caption) + '</p></div></div>' +
      (images.length > 1 ? '<div class="tt-strip">' + images.map(function (m) { return '<img src="' + esc(m.url) + '" alt="" />'; }).join('') + '</div>' : ''));
  });

  $('#ttPublish').addEventListener('click', function () {
    var btn = this;
    var form = readTtComposer();
    if (form.postMode === 'direct' && !form.privacy) { toast('Choose who can see the post', 'err'); return; }
    if ($('#ttDisclose').checked && !form.brandContent && !form.brandOrganic) { toast('Choose "Your brand" or "Branded content", or turn off the disclosure', 'err'); return; }
    ensureTtPost().then(function (p) {
      ttJob(btn, '/tiktok/posts/' + p.id + '/publish', {}, form.postMode === 'direct' ? 'Posting to TikTok' : 'Sending the draft to TikTok', function (post) {
        fillTtComposer(post);
        toast(post.status === 'published' ? 'Published on TikTok ✓' : post.status === 'in_inbox' ? 'Sent to your TikTok inbox — open the TikTok app to finish ✓' : 'TikTok is still processing — check the status in Posts', 'ok');
        loadTikTok();
      });
    }).catch(function (err) { toast(err.message, 'err'); });
  });

  function renderTtPosts() {
    var posts = state.tt.overview ? state.tt.overview.posts : [];
    $('#ttBody').innerHTML = posts.length ? posts.map(function (p) {
      var text = p.title || p.caption || '';
      return '<tr data-tt="' + p.id + '"><td>' + time(p.createdAt) + '</td><td>' + (p.contentType === 'video' ? '🎬 Video' : '🖼 ' + p.media.length + ' photo' + (p.media.length === 1 ? '' : 's')) + (p.source === 'ai' ? ' <span class="tag">AI</span>' : '') + '</td>' +
        '<td>' + (p.postMode === 'draft' ? 'Draft' : 'Post now') + '</td>' +
        '<td><span class="tag ' + esc(p.status === 'published' || p.status === 'in_inbox' ? 'posted' : p.status) + '"' + (p.error ? ' title="' + esc(p.error) + '"' : '') + '>' + esc(TT_STATUS[p.status] || p.status) + '</span></td>' +
        '<td class="muted">' + esc(text.slice(0, 60)) + (text.length > 60 ? '…' : '') + '</td>' +
        '<td class="row-actions">' +
        (p.status === 'draft' || p.status === 'failed' ? '<button class="btn btn-ghost btn-sm" data-act="open">Open</button>' : '') +
        (p.status === 'processing' || p.status === 'publishing' ? '<button class="btn btn-ghost btn-sm" data-act="status">Check</button>' : '') +
        '<button class="btn btn-ghost btn-sm" data-act="copy">Duplicate</button><button class="btn btn-danger btn-sm" data-act="delete">Delete</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="empty">No posts yet — create one above.</td></tr>';
  }
  $('#ttBody').addEventListener('click', function (e) {
    var row = e.target.closest('[data-tt]');
    var act = e.target.closest('[data-act]');
    if (!row) return;
    var id = row.dataset.tt;
    var post = state.tt.overview.posts.filter(function (p) { return String(p.id) === id; })[0];
    if (!act) {
      openModal('<h3>Post #' + id + ' <span class="tag">' + esc(TT_STATUS[post.status] || post.status) + '</span></h3>' + (post.error ? '<div class="alert alert-error" style="margin-top:14px">' + esc(post.error) + '</div>' : '') +
        (post.title ? '<p><b>' + esc(post.title) + '</b></p>' : '') + '<div class="news-text">' + esc(post.caption) + '</div>' +
        (post.media.length ? '<div class="tt-strip">' + post.media.map(function (m) { return m.kind === 'video' ? '<video src="' + esc(m.url) + '" controls muted></video>' : '<img src="' + esc(m.url) + '" alt="" />'; }).join('') + '</div>' : ''));
      return;
    }
    var a = act.dataset.act;
    if (a === 'open') { fillTtComposer(post); window.scrollTo(0, $('#ttComposer').offsetTop - 80); return; }
    if (a === 'delete' && !confirmInline(act)) return;
    busy(act, true);
    var req = a === 'status' ? api('POST', '/tiktok/posts/' + id + '/status')
      : a === 'copy' ? api('POST', '/tiktok/posts/' + id + '/duplicate').then(function (copy) { fillTtComposer(copy); window.scrollTo(0, $('#ttComposer').offsetTop - 80); toast('Copied to a new draft ✓', 'ok'); })
      : api('DELETE', '/tiktok/posts/' + id).then(function () { if (state.tt.post && String(state.tt.post.id) === id) fillTtComposer(ttDefaults()); toast('Deleted'); });
    req.then(loadTikTok).catch(function (err) { toast(err.message, 'err'); busy(act, false); });
  });
  /** Two-click delete without a browser dialog: the first click arms the button. */
  function confirmInline(btn) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = '1';
    btn.textContent = 'Sure?';
    setTimeout(function () { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Delete'; } }, 3000);
    return false;
  }
  fillTtComposer(ttDefaults());

  // ---------- legal pages ----------
  /** Shows the textarea for the chosen page + language (all six are saved together). */
  function showLegalEditor() {
    var key = ttRadio('legalPageSel') + ttRadio('legalLangSel');
    $$('[data-legal]').forEach(function (t) { t.hidden = t.dataset.legal !== key; });
    $('#legalOpen').href = '/' + ttRadio('legalPageSel') + '?lang=' + ttRadio('legalLangSel').toLowerCase();
  }
  $$('input[name=legalPageSel], input[name=legalLangSel]').forEach(function (r) { r.addEventListener('change', showLegalEditor); });
  $('#legalReset').addEventListener('click', function () {
    var btn = this;
    var key = ttRadio('legalPageSel') + ttRadio('legalLangSel');
    if (!btn.dataset.armed) {
      btn.dataset.armed = '1';
      btn.textContent = 'Click again to replace this text';
      setTimeout(function () { delete btn.dataset.armed; btn.textContent = 'Reset this text to default'; }, 3000);
      return;
    }
    delete btn.dataset.armed;
    btn.textContent = 'Reset this text to default';
    api('GET', '/legal/defaults').then(function (d) {
      $('[data-legal="' + key + '"]').value = d[key];
      toast('Default text restored — press "Save legal pages" to keep it', 'ok');
    }).catch(function (err) { toast(err.message, 'err'); });
  });

  // ---------- button clicks ----------
  var CLICK_TARGET = { support: 'Support chat', bot: 'Bot / free signals', channel: 'Channel', news: 'News' };
  var CLICK_PLACE = { nav: 'Top menu', hero: 'Top of page', signals: 'Signal types', app: 'MultiAI app block', access: 'How to get access', plans: 'Plans · Free', vip: 'Plans · Ask about VIP', results: 'Results', final: 'Bottom of page', footer: 'Footer', float: 'Floating button' };
  function loadClicks() {
    api('GET', '/clicks?period=' + encodeURIComponent($('#clkPeriod').value)).then(function (d) {
      var t = d.targets;
      $('#clkKpis').innerHTML =
        '<div class="kpi"><small>Support chat opens</small><b class="on">' + t.support.people + '</b><span>people · ' + t.support.clicks + ' clicks</span></div>' +
        '<div class="kpi"><small>Support conversion</small><b>' + d.supportConversion + '%</b><span>of ' + d.visitors + ' website visitors</span></div>' +
        '<div class="kpi"><small>Bot / free signals</small><b>' + t.bot.people + '</b><span>people · ' + t.bot.clicks + ' clicks</span></div>' +
        '<div class="kpi"><small>Channel + news</small><b>' + (t.channel.people + t.news.people) + '</b><span>people · ' + (t.channel.clicks + t.news.clicks) + ' clicks</span></div>';
      var keys = ['support', 'bot', 'channel', 'news'];
      var max = Math.max.apply(null, [1].concat(d.perDay.map(function (x) { return keys.reduce(function (a, k) { return a + x[k]; }, 0); })));
      $('#clkDays').innerHTML = d.perDay.length ? d.perDay.map(function (x) {
        var total = keys.reduce(function (a, k) { return a + x[k]; }, 0);
        var title = esc(x.day) + ': ' + keys.map(function (k) { return CLICK_TARGET[k] + ' ' + x[k]; }).join(', ');
        return '<div class="clk-day" style="height:' + Math.max(4, (total / max) * 100) + '%" title="' + title + '">' +
          keys.map(function (k) { return x[k] ? '<i class="t-' + k + '" style="flex:' + x[k] + '"></i>' : ''; }).join('') + '</div>';
      }).join('') : '<p class="muted">No clicks yet in this period.</p>';
      var allClicks = d.places.reduce(function (a, p) { return a + p.clicks; }, 0) || 1;
      $('#clkPlaces').innerHTML = d.places.map(function (p) {
        return '<tr><td>' + esc(CLICK_PLACE[p.place] || p.place) + '</td><td><span class="tag t-' + esc(p.target) + '">' + esc(CLICK_TARGET[p.target] || p.target) + '</span></td>' +
          '<td><b>' + p.people + '</b></td><td>' + p.clicks + '</td><td>' + Math.round((p.clicks / allClicks) * 100) + '%</td></tr>';
      }).join('') || '<tr><td colspan="5" class="empty">No clicks yet in this period.</td></tr>';
      $('#clkCountries').innerHTML = d.countries.map(function (c) {
        return '<tr><td>' + flag(c.country) + ' ' + esc(countryName(c.country)) + '</td><td><b>' + c.people + '</b></td><td>' + c.clicks + '</td></tr>';
      }).join('') || '<tr><td colspan="3" class="muted">No support clicks yet.</td></tr>';
      $('#clkSources').innerHTML = d.sources.map(function (s) {
        return '<tr><td>' + (s.source ? sourceName(s.source) : '<span class="muted">Unknown</span>') + '</td><td><b>' + s.people + '</b></td><td>' + s.clicks + '</td></tr>';
      }).join('') || '<tr><td colspan="3" class="muted">No support clicks yet.</td></tr>';
      $('#clkRecent').innerHTML = d.recent.map(function (r) {
        return '<tr><td>' + time(r.at) + '</td><td>' + esc(CLICK_PLACE[r.place] || r.place) + '</td><td>' + flag(r.country) + ' ' + esc(countryName(r.country)) + '</td>' +
          '<td>' + (r.source ? sourceName(r.source) : '<span class="muted">—</span>') + '</td><td>' + esc(r.device) + '</td><td>' + esc((r.lang || '').toUpperCase() || '—') + '</td></tr>';
      }).join('') || '<tr><td colspan="6" class="empty">Nobody has opened the support chat in this period yet.</td></tr>';
    }).catch(function (err) { toast(err.message, 'err'); });
  }
  $('#clkPeriod').addEventListener('change', loadClicks);

  // ---------- client accounts ----------
  var clientsData = { items: [] };
  var CLIENT_LANG = { en: '🇬🇧 EN', ru: '🇷🇺 RU', hy: '🇦🇲 HY' };
  function hoursText(min) { return min % 60 === 0 && min >= 60 ? (min / 60) + ' h' : min + ' min'; }
  function genPassword() {
    var chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = '';
    var rnd = new Uint32Array(10);
    crypto.getRandomValues(rnd);
    for (var i = 0; i < rnd.length; i++) out += chars[rnd[i] % chars.length];
    return out;
  }
  function loadClients() {
    api('GET', '/clients').then(function (r) {
      clientsData = r;
      var d = (state.settings && state.settings.clients) || {};
      $('#clientKpis').innerHTML =
        '<div class="kpi"><small>Accounts</small><b>' + r.total + '</b><span>' + r.active + ' active</span></div>' +
        '<div class="kpi"><small>Signals today</small><b class="on">' + r.signalsToday + '</b><span>given to clients (UTC day)</span></div>' +
        '<div class="kpi"><small>Default limit</small><b>' + (d.defaultSignalsPerDay || 0) + '</b><span>signals per day</span></div>' +
        '<div class="kpi"><small>Default cooldown</small><b>' + hoursText(d.defaultCooldownMinutes || 0) + '</b><span>after each signal</span></div>';
      $('#clientBody').innerHTML = r.items.length ? r.items.map(function (c) {
        var q = c.quota;
        var next = q.blocked ? (q.blocked === 'daily_limit' ? 'Limit · ' : '') + ago(q.nextAvailableAt) : '<span class="muted">now</span>';
        return '<tr><td><b>' + esc(c.name) + '</b><br><code>' + esc(c.login) + '</code> <span class="muted">' + (CLIENT_LANG[c.language] || '') + '</span>' + (c.note ? '<br><small class="muted">' + esc(c.note) + '</small>' : '') + '</td>' +
          '<td><span class="tag ' + (c.enabled ? 'approved' : 'rejected') + '">' + (c.enabled ? 'Active' : 'Disabled') + '</span></td>' +
          '<td>' + q.signalsPerDay + (q.customLimit ? '' : ' <span class="muted">default</span>') + '</td>' +
          '<td>' + hoursText(q.cooldownMinutes) + (q.customCooldown ? '' : ' <span class="muted">default</span>') + '</td>' +
          '<td>' + q.usedToday + ' / ' + q.signalsPerDay + '</td>' +
          '<td>' + c.hardQuota.usedToday + ' / ' + c.hardQuota.hardPerDay + (c.hardQuota.customHard ? '' : ' <span class="muted">default</span>') + '</td>' +
          '<td>' + next + '</td>' +
          '<td>' + ago(c.lastLoginAt) + '</td>' +
          '<td><div class="row-actions">' +
          '<button class="btn btn-ghost btn-sm" data-cl="edit" data-id="' + c.id + '">Edit</button>' +
          '<button class="btn btn-ghost btn-sm" data-cl="signals" data-id="' + c.id + '">Signals</button>' +
          '<button class="btn btn-ghost btn-sm" data-cl="password" data-id="' + c.id + '">Password</button>' +
          (q.blocked === 'cooldown' ? '<button class="btn btn-ghost btn-sm" data-cl="cooldown" data-id="' + c.id + '">Skip cooldown</button>' : '') +
          '<button class="btn btn-ghost btn-sm" data-cl="toggle" data-id="' + c.id + '">' + (c.enabled ? 'Disable' : 'Enable') + '</button>' +
          '<button class="btn btn-danger btn-sm" data-cl="delete" data-id="' + c.id + '">Delete</button>' +
          '</div></td></tr>';
      }).join('') : '<tr><td colspan="9" class="empty">No client accounts yet — press "New client".</td></tr>';
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  function clientForm(c) {
    var d = (state.settings && state.settings.clients) || {};
    var isNew = !c;
    c = c || { name: '', login: '', note: '', language: 'en', signalsPerDay: null, cooldownMinutes: null, hardPerDay: null };
    var langs = Object.keys(CLIENT_LANG).map(function (l) { return '<option value="' + l + '"' + (c.language === l ? ' selected' : '') + '>' + CLIENT_LANG[l] + '</option>'; }).join('');
    openModal('<h3>' + (isNew ? 'New client' : 'Edit ' + esc(c.login)) + '</h3>' +
      '<form class="form" id="clientForm" style="margin-top:16px">' +
      '<div class="grid-2">' +
      '<label class="field"><span>Name</span><input name="name" maxlength="80" value="' + esc(c.name) + '" placeholder="John Smith" /></label>' +
      '<label class="field"><span>Language</span><select name="language">' + langs + '</select></label>' +
      (isNew ? '<label class="field"><span>Login</span><input name="login" required pattern="[A-Za-z0-9._\\-]{3,32}" autocomplete="off" placeholder="john" /><small>3-32 letters, digits, . _ -</small></label>' +
        '<label class="field"><span>Password</span><div class="inline-row"><input name="password" required minlength="6" autocomplete="off" value="' + genPassword() + '" /><button type="button" class="btn btn-ghost btn-sm" id="genPass">Generate</button></div></label>' : '') +
      '<label class="field"><span>Signals per day</span><input type="number" name="signalsPerDay" min="0" step="1" value="' + (c.signalsPerDay == null ? '' : c.signalsPerDay) + '" placeholder="default: ' + (d.defaultSignalsPerDay || 0) + '" /><small>Empty = default.</small></label>' +
      '<label class="field"><span>Cooldown, minutes</span><input type="number" name="cooldownMinutes" min="0" step="1" value="' + (c.cooldownMinutes == null ? '' : c.cooldownMinutes) + '" placeholder="default: ' + (d.defaultCooldownMinutes || 0) + '" /><small>Empty = default. 180 = 3 hours.</small></label>' +
      '<label class="field"><span>Hard analytics per day</span><input type="number" name="hardPerDay" min="0" step="1" value="' + (c.hardPerDay == null ? '' : c.hardPerDay) + '" placeholder="default: ' + (d.defaultHardPerDay == null ? 1 : d.defaultHardPerDay) + '" /><small>Empty = default.</small></label>' +
      '<label class="field span-2"><span>Note (only you see it)</span><input name="note" maxlength="500" value="' + esc(c.note) + '" placeholder="e.g. paid until December, came from Instagram" /></label>' +
      '</div>' +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">' + (isNew ? 'Create account' : 'Save') + '</button></div>' +
      '</form>');
    if (isNew) $('#genPass').addEventListener('click', function () { $('#clientForm [name=password]').value = genPassword(); });
    $('#clientForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var body = readForm(this);
      var btn = $('button[type=submit]', this);
      busy(btn, true);
      (isNew ? api('POST', '/clients', body) : api('PATCH', '/clients/' + c.id, body)).then(function (r) {
        if (isNew) showCredentials(r.client.login, body.password, 'Account created ✓');
        else { closeModal(); toast('Saved ✓', 'ok'); }
        loadClients();
      }).catch(function (err) { toast(err.message, 'err'); busy(btn, false); });
    });
  }

  function showCredentials(login, password, title) {
    var text = 'MultiAI Terminal\n' + location.origin + '/app\nLogin: ' + login + '\nPassword: ' + password;
    openModal('<h3>' + esc(title) + '</h3>' +
      '<p class="muted" style="margin:10px 0 14px">Send these to the client. The password is shown only now.</p>' +
      '<pre class="cred-box">' + esc(text) + '</pre>' +
      '<div class="form-actions"><button type="button" class="btn btn-primary" id="copyCreds">Copy</button></div>');
    $('#copyCreds').addEventListener('click', function () {
      copyText(text).then(function () { toast('Copied ✓', 'ok'); }).catch(function () { toast('Could not copy — select the text by hand', 'err'); });
    });
  }

  function clientSignals(c) {
    openModal('<h3>' + esc(c.name) + ' — signals</h3><div class="spinner"></div>');
    api('GET', '/clients/' + c.id + '/signals').then(function (list) {
      $('#modalBody').innerHTML = '<h3>' + esc(c.name) + ' — signals</h3>' +
        '<div class="table-wrap" style="margin-top:14px"><table class="table"><thead><tr><th>Time (UTC)</th><th>Pair</th><th>Direction</th><th>Confidence</th><th>Entry</th><th>Result</th></tr></thead><tbody>' +
        (list.length ? list.map(function (s) {
          return '<tr><td>' + time(s.createdAt) + '</td><td>' + esc(s.pair) + (s.kind === 'hard' ? ' <span class="tag hard">HARD</span>' : '') + '</td><td><span class="tag ' + s.direction + '">' + s.direction + '</span></td><td>' + s.confidence + '%</td>' +
            '<td>' + price(s.pair, s.entry) + '</td><td><span class="tag ' + s.status + '">' + s.status + '</span></td></tr>';
        }).join('') : '<tr><td colspan="6" class="empty">No signals yet.</td></tr>') +
        '</tbody></table></div>';
    }).catch(function (err) { toast(err.message, 'err'); });
  }

  $('#newClient').addEventListener('click', function () { clientForm(null); });
  $('#clientBody').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cl]');
    if (!b) return;
    var c = clientsData.items.filter(function (x) { return x.id === Number(b.dataset.id); })[0];
    if (!c) return;
    var act = b.dataset.cl;
    if (act === 'edit') return clientForm(c);
    if (act === 'signals') return clientSignals(c);
    if (act === 'delete' && !b.dataset.sure) {
      // Second click confirms, so a stray click can't delete an account.
      b.dataset.sure = '1';
      b.textContent = 'Sure? Delete';
      setTimeout(function () { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 3000);
      return;
    }
    var password = act === 'password' ? genPassword() : null;
    var req = act === 'password' ? api('POST', '/clients/' + c.id + '/password', { password: password })
      : act === 'cooldown' ? api('POST', '/clients/' + c.id + '/reset-cooldown')
      : act === 'toggle' ? api('PATCH', '/clients/' + c.id, { enabled: !c.enabled })
      : api('DELETE', '/clients/' + c.id);
    busy(b, true);
    req.then(function () {
      if (act === 'password') showCredentials(c.login, password, 'New password for ' + c.login);
      else toast(act === 'delete' ? 'Account deleted' : act === 'cooldown' ? 'Cooldown cleared ✓' : (c.enabled ? 'Disabled — the client was signed out' : 'Enabled ✓'), 'ok');
      loadClients();
    }).catch(function (err) { toast(err.message, 'err'); busy(b, false); });
  });

  // ---------- modal ----------
  function openModal(html) { $('#modalBody').innerHTML = html; $('#modal').hidden = false; document.body.style.overflow = 'hidden'; }
  function closeModal() { $('#modal').hidden = true; document.body.style.overflow = ''; }
  $('#modalClose').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  // ---------- boot ----------
  Promise.all([api('GET', '/settings'), api('GET', '/pairs')]).then(function (res) {
    state.settings = res[0].settings;
    state.defaultPrompt = res[0].defaultSystemPrompt;
    state.pairs = res[1];
    $$('form[data-group]').forEach(fillForm);
    renderBotPill();
    fillPairFilter();
    fillNewsPairs();
    route();
  }).catch(function (err) { toast(err.message, 'err'); });
})();
