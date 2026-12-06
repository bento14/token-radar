// Token Radar page, v4: renders the ranked board from window.RADAR (data.js),
// with search, filters, sorting, a top-10 chart, a detail view per protocol
// (verdict, value-if-launched x token-odds arithmetic, nearest traded peers,
// farm plan), the traded peers and the model's method. No network: every
// figure comes from data.js.
(() => {
  var D = window.RADAR;
  if (!D) { document.body.textContent = 'Token Radar: data.js did not load.'; return; }

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function usd(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + String(Math.round(n));
  }
  function usdFull(n) {
    if (n === null || n === undefined) return '—';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(n) {
    if (n === null || n === undefined) return '—';
    return (n >= 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function oddsText(o) {
    if (o === null || o === undefined) return '—';
    return Math.round(o * 100) + '%';
  }
  function ageText(days) {
    if (days === null || days === undefined) return '—';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  var watch = new Set(D.watchlist || []);
  var rows = D.rows;
  var maxImplied = rows.length ? rows[0].implied_value_usd : 1;

  // ---- header facts, stats and watchlist coverage ----
  var facts = [
    ['Protocols scanned', String(D.scanned)],
    ['Watchlist', String(D.watchlist_size)],
    ['Rows ranked', String(D.board_size)],
    ['Traded peers fitted', String(D.fit.liveCount)],
  ];
  var mf = $('mastFacts');
  facts.forEach(function (f) {
    var wrap = el('div');
    wrap.appendChild(el('dt', null, f[0]));
    wrap.appendChild(el('dd', null, f[1]));
    mf.appendChild(wrap);
  });
  var med = rows.length ? rows[Math.floor(rows.length / 2)].implied_value_usd : 0;
  var oddsV = D.fit.odds.validation;
  var stats = [
    ['Top expected value', usd(rows.length ? rows[0].implied_value_usd : 0), rows.length ? rows[0].name : ''],
    ['Median expected value', usd(med), 'across ' + rows.length + ' ranked rows'],
    ['Token odds AUC', oddsV.auc.toFixed(2), '5-fold held-out, Brier ' + oddsV.brier.toFixed(2) + ' vs ' + oddsV.baseBrier.toFixed(2) + ' base rate'],
    ['Value held-out error', '×' + Math.pow(10, D.fit.fittedMedianErr).toFixed(1), '5-fold, vs ×' + Math.pow(10, D.fit.baseMedianErr).toFixed(1) + ' baseline'],
  ];
  var st = $('stats');
  stats.forEach(function (s) {
    var box = el('div', 'stat');
    box.appendChild(el('div', 'k', s[0]));
    box.appendChild(el('div', 'v', s[1]));
    box.appendChild(el('div', 's', s[2]));
    st.appendChild(box);
  });
  var covered = rows.filter(function (r) { return watch.has(r.slug); }).length;
  $('coverNote').textContent = 'All ' + covered + ' of the snapshot’s ' + D.watchlist_size +
    ' watchlist protocols are ranked below — the watchlist is the floor, never the ceiling — plus every other rankable pre-token protocol, ' +
    rows.length + ' rows in all. Staked forms of traded tokens are never ranked: liquid staking is left off the board, which is why it holds 198 rows, not 222.';
  $('coverN').textContent = covered + ' of ' + D.watchlist_size;

  // ---- top-10 bar chart (plain divs, no network, no SVG namespace) ----
  function renderChart() {
    var host = $('topChart');
    var top = rows.slice(0, 10);
    if (!top.length) return;
    top.forEach(function (r) {
      var row = el('div', 'chart-row');
      var labelText = r.rank + '. ' + r.name;
      row.appendChild(el('div', 'chart-label', labelText.length > 30 ? labelText.slice(0, 29) + '…' : labelText));
      var track = el('div', 'chart-track');
      var fill = el('div', 'chart-fill');
      fill.style.width = Math.max(2, Math.round(100 * r.implied_value_usd / maxImplied)) + '%';
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('div', 'chart-val', usd(r.implied_value_usd)));
      host.appendChild(row);
    });
  }
  renderChart();

  // ---- filter controls ----
  var catSel = $('cat'), chainSel = $('chain');
  var cats = [], chains = [];
  rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  cats.forEach(function (c) {
    var o = el('option', null, c);
    o.value = c;
    catSel.appendChild(o);
  });
  chains.forEach(function (c) {
    var o = el('option', null, c);
    o.value = c;
    chainSel.appendChild(o);
  });

  /** Short chain list for a row: the first three, then how many more. */
  function chainLabel(list) {
    var shown = (list || []).slice(0, 3);
    var rest = (list || []).length - shown.length;
    return shown.join(', ') + (rest > 0 ? ' +' + rest + ' more' : '');
  }

  var state = { q: '', cat: '', chain: '', sort: 'implied', watchOnly: false, selected: null };

  function sortRows(list, key) {
    var copy = list.slice();
    var cmp = {
      implied: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
      odds: function (a, b) { return b.fit.odds - a.fit.odds; },
      value: function (a, b) { return b.fit.value_if_launched - a.fit.value_if_launched; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      growth: function (a, b) { return (b.change_7d || 0) - (a.change_7d || 0); },
      multiple: function (a, b) { return b.multiple - a.multiple; },
      age: function (a, b) { return (b.age_days || 0) - (a.age_days || 0); },
      rank: function (a, b) { return a.rank - b.rank; },
      name: function (a, b) { return a.name < b.name ? -1 : 1; },
      category: function (a, b) { return (a.category || '') < (b.category || '') ? -1 : 1; },
    }[key] || cmp.implied;
    copy.sort(function (a, b) { return cmp(a, b) || (a.slug < b.slug ? -1 : 1); });
    return copy;
  }

  function filteredRows() {
    var needle = state.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (state.watchOnly && !watch.has(r.slug)) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (needle && (r.name.toLowerCase().indexOf(needle) < 0 && r.slug.indexOf(needle) < 0)) return false;
      return true;
    });
  }

  function renderBoard() {
    var list = sortRows(filteredRows(), state.sort);
    var tb = $('rows');
    tb.textContent = '';
    list.forEach(function (r) {
      var tr = document.createElement('tr');
      if (state.selected === r.slug) tr.className = 'sel';
      tr.setAttribute('data-slug', r.slug);
      var cells = [
        ['num', String(r.rank)],
        [null, null],
        [null, r.category || '—'],
        ['num', usd(r.tvl_usd)],
        ['num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), pct(r.change_7d)],
        ['num', oddsText(r.fit.odds)],
        ['num', r.multiple.toFixed(2) + '×'],
        [null, null],
        ['num', ageText(r.age_days)],
      ];
      cells.forEach(function (c, i) {
        var td = el('td', c[0]);
        if (i === 1) {
          var nm = el('div', 'nm', r.name);
          if (watch.has(r.slug)) { var t = el('span', 'tag', 'WATCHLIST'); nm.appendChild(t); }
          var sub = el('span', 'sub', r.slug + ' · ' + chainLabel(r.chains));
          td.appendChild(nm); td.appendChild(sub);
        } else if (i === 7) {
          var v = el('div', null, usdFull(r.implied_value_usd));
          var bar = el('span', 'bar');
          var fill = el('i');
          fill.style.width = Math.max(2, Math.round(100 * r.implied_value_usd / maxImplied)) + '%';
          bar.appendChild(fill);
          td.appendChild(v); td.appendChild(bar);
        } else {
          td.textContent = c[1];
        }
        tr.appendChild(td);
      });
      tr.addEventListener('click', function () { selectRow(r.slug); });
      tb.appendChild(tr);
    });
    $('count').textContent = list.length + ' of ' + rows.length + ' rows' +
      (state.cat ? ' · ' + state.cat : '') + (state.chain ? ' · ' + state.chain : '') +
      (state.watchOnly ? ' · watchlist only' : '');
  }

  // ---- detail view: verdict, arithmetic, nearest peers, farm plan ----
  function selectRow(slug) {
    state.selected = slug;
    var r = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].slug === slug) { r = rows[i]; break; }
    if (!r) return;
    renderBoard();
    var det = $('detail');
    det.textContent = '';
    var h = el('h2', null, r.name);
    if (watch.has(r.slug)) h.appendChild(el('span', 'tag', 'WATCHLIST'));
    det.appendChild(h);
    det.appendChild(el('p', 'meta',
      r.slug + ' · ' + (r.category || 'uncategorised') + ' · ' + chainLabel(r.chains) + ' of ' + (r.chains || []).length + ' chains' +
      ' · TVL ' + usdFull(r.tvl_usd) + ' · 7d ' + pct(r.change_7d) + ' · tracked ' + ageText(r.age_days)));
    var verdict = D.verdicts && D.verdicts[r.slug];
    if (verdict) {
      var vbox = el('div', 'verdict');
      vbox.appendChild(el('h3', null, 'Why it ranks here'));
      vbox.appendChild(el('p', null, verdict));
      det.appendChild(vbox);
    }
    det.appendChild(el('h3', null, 'Expected value — the model’s arithmetic'));
    var f = r.fit;
    var grid = el('dl', 'grid2');
    var terms = [
      ['Expected value', usdFull(r.implied_value_usd)],
      ['Value if launched', usdFull(f.value_if_launched)],
      ['Fitted token odds', oddsText(f.odds) + '  (log10 odds ' + f.log_odds.toFixed(3) + ')'],
      ['Expected / TVL', r.multiple.toFixed(3) + '×'],
      ['Intercept', f.intercept.toFixed(3)],
      ['TVL term', f.tvl_term.toFixed(3) + '  (' + D.fit.slope.toFixed(3) + ' × log10 TVL)'],
      ['Growth term', f.growth_term.toFixed(3) + '  (' + D.fit.growthCoef.toFixed(3) + ' × growth)'],
      ['Age term', f.age_term.toFixed(3) + '  (' + D.fit.ageCoef.toFixed(3) + ' × log10 age)'],
      ['Category shift', (f.category_shift >= 0 ? '+' : '') + f.category_shift.toFixed(3)],
      ['Category peers', String(f.peers) + ' traded · median ratio ' + f.category_median_ratio.toFixed(3) + '×'],
      ['log10 value if launched', f.log_value.toFixed(3)],
    ];
    terms.forEach(function (t) {
      var wrap = el('div');
      wrap.appendChild(el('dt', null, t[0]));
      wrap.appendChild(el('dd', null, t[1]));
      grid.appendChild(wrap);
    });
    det.appendChild(grid);
    det.appendChild(el('p', 'eqline', 'log10(value) = ' + f.intercept.toFixed(3) + ' + ' + f.tvl_term.toFixed(3) + ' + ' + f.growth_term.toFixed(3) + ' + ' + f.age_term.toFixed(3) + ' + ' + f.category_shift.toFixed(3) + ' = ' + f.log_value.toFixed(3) + '  →  value if launched ' + usdFull(f.value_if_launched) + ' × odds ' + f.odds.toFixed(3) + ' = ' + usdFull(r.implied_value_usd)));
    var peers = D.peers && D.peers[r.slug];
    if (peers && peers.length) {
      det.appendChild(el('h3', null, 'Nearest traded peers — same category, closest TVL'));
      var pwrap = el('div', 'board-wrap');
      var pt = el('table', 'mini');
      var phtml = '<thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">MCap / TVL</th><th class="num">7d</th></tr></thead><tbody>';
      peers.forEach(function (p) {
        phtml += '<tr><td>' + esc(p.name) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td class="num">' + usdFull(p.mcap_usd) + '</td><td class="num">' + p.ratio.toFixed(2) + '×</td><td class="num">' + pct(p.change_7d) + '</td></tr>';
      });
      pt.innerHTML = phtml + '</tbody>';
      pwrap.appendChild(pt);
      det.appendChild(pwrap);
      det.appendChild(el('p', 'fine', 'These are the comparables the model prices against: their market caps are the market’s own values, and this protocol’s value if launched is fitted from protocols like these.'));
    }
    det.appendChild(el('h3', null, 'Farm plan — eight steps'));
    var plan = el('ol', 'plan');
    var steps = D.plans && D.plans[r.slug] ? D.plans[r.slug] : [];
    steps.forEach(function (s) {
      var li = el('li');
      var m = s.match(/^(.*) Cost: (.*)\. Time: (.*)\.$/);
      if (m) {
        li.appendChild(document.createTextNode(m[1] + ' '));
        li.appendChild(el('span', 'cost', 'Cost: ' + m[2] + ' · Time: ' + m[3]));
      } else {
        li.textContent = s;
      }
      plan.appendChild(li);
    });
    det.appendChild(plan);
    det.appendChild(el('p', 'fine', 'The plan is built from this protocol’s own record — category, chains, TVL, age, seven-day move, fitted token odds, implied multiple against its category’s traded median, and the fitted slopes — and its expected value is this entry’s claim, not a promise the token will exist or be worth this much.'));
    try {
      var u = new URL(window.location.href);
      u.hash = 'p=' + slug;
      history.replaceState(null, '', u.toString());
    } catch (e) { /* hash only */ }
    det.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // ---- live peers ----
  var lt = $('liveRows');
  D.live.forEach(function (p) {
    var tr = document.createElement('tr');
    [p.name, p.category || '—', usd(p.tvl_usd), usdFull(p.mcap_usd), p.ratio.toFixed(2) + '×', pct(p.change_7d)].forEach(function (v, i) {
      var td = el('td', i >= 2 ? 'num' : null, v);
      if (i === 5 && p.change_7d !== null) td.className = 'num ' + (p.change_7d >= 0 ? 'pos' : 'neg');
      tr.appendChild(td);
    });
    lt.appendChild(tr);
  });
  $('liveN').textContent = String(D.fit.liveCount);
  $('oddsN').textContent = String(D.scanned);

  // ---- method view ----
  var fit = D.fit;
  $('equation').textContent = 'log10(market cap) = ' + fit.intercept.toFixed(3) + ' + ' + fit.slope.toFixed(3) +
    ' × log10(TVL) ' + (fit.growthCoef >= 0 ? '+ ' : '− ') + Math.abs(fit.growthCoef).toFixed(3) +
    ' × growth ' + (fit.ageCoef >= 0 ? '+ ' : '− ') + Math.abs(fit.ageCoef).toFixed(3) +
    ' × log10(age in days + 1) + category shift';
  var ow = fit.odds.weights;
  $('oddsEquation').textContent = 'logit P(records a token) = ' + fit.odds.intercept.toFixed(2) +
    ' + ' + ow.logTVL.toFixed(2) + ' × z(log TVL) ' + (ow.growth >= 0 ? '+ ' : '− ') + Math.abs(ow.growth).toFixed(2) +
    ' × z(growth) + ' + ow.age.toFixed(2) + ' × z(log age) + ' + ow.logChains.toFixed(2) +
    ' × z(log chains) + category dummy, L2 λ=1, fitted on all ' + D.scanned + ' protocols';
  $('oddsNote').textContent = 'The odds are fitted, not asserted: the base rate is ' +
    (fit.odds.baseRate * 100).toFixed(1) + '% of protocols recording a token, and the model’s five-fold AUC is ' +
    oddsV.auc.toFixed(2) + ' with a Brier score of ' + oddsV.brier.toFixed(3) + ' against ' + oddsV.baseBrier.toFixed(3) +
    ' for the base rate alone. Walk-forward AUCs are ' +
    oddsV.walkForward.map(function (w) { return w.cutoff + ' ' + w.auc.toFixed(2); }).join(', ') + '.';
  var vt = $('validTable');
  vt.innerHTML = '<thead><tr><th>Model</th><th class="num">Median |log10| error</th><th class="num">Mean |log10| error</th><th class="num">Median factor</th></tr></thead><tbody>' +
    '<tr><td>Fitted peer regression</td><td class="num">' + fit.fittedMedianErr.toFixed(3) + '</td><td class="num">' + fit.fittedMeanErr.toFixed(3) + '</td><td class="num">×' + Math.pow(10, fit.fittedMedianErr).toFixed(1) + '</td></tr>' +
    '<tr><td>Median-multiple baseline</td><td class="num">' + fit.baseMedianErr.toFixed(3) + '</td><td class="num">' + fit.baseMeanErr.toFixed(3) + '</td><td class="num">×' + Math.pow(10, fit.baseMedianErr).toFixed(1) + '</td></tr></tbody>';
  $('validNote').textContent = 'The fitted model’s held-out median error is ' +
    Math.round(100 * (1 - fit.fittedMedianErr / fit.baseMedianErr)) + '% below the baseline’s, on the same five folds of the same ' +
    fit.liveCount + ' traded protocols. A factor of ×3.3 means the typical held-out prediction lands within about three and a half times the true market cap — wide, and stated honestly: values if launched rank protocols, they do not price them to the dollar.';
  var ot = $('oddsTable');
  var wfRows = oddsV.walkForward.map(function (w) {
    return '<tr><td>Walk-forward, listed before ' + w.cutoff + ' (n=' + w.test + ')</td><td class="num">' + w.auc.toFixed(3) + '</td><td class="num">' + w.brier.toFixed(3) + '</td><td class="num">' + w.baseBrier.toFixed(3) + '</td></tr>';
  }).join('');
  ot.innerHTML = '<thead><tr><th>Check</th><th class="num">AUC</th><th class="num">Brier</th><th class="num">Base-rate Brier</th></tr></thead><tbody>' +
    '<tr><td>Five-fold, all 758 protocols</td><td class="num">' + oddsV.auc.toFixed(3) + '</td><td class="num">' + oddsV.brier.toFixed(3) + '</td><td class="num">' + oddsV.baseBrier.toFixed(3) + '</td></tr>' +
    wfRows + '</tbody>';
  $('oddsValidNote').textContent = 'The odds model beats the base rate on held-out folds (Brier ' + oddsV.brier.toFixed(3) +
    ' against ' + oddsV.baseBrier.toFixed(3) + ', log loss ' + oddsV.logloss.toFixed(3) +
    '), and its ranking signal holds walk-forward, with AUCs of ' +
    oddsV.walkForward.map(function (w) { return w.auc.toFixed(2); }).join(', ') +
    '. Walk-forward Brier runs above the base rate on the later cutoffs because newer cohorts record tokens at a lower rate than the older cohorts the model was fitted on — the ranking holds, the calibration drifts, and both are shown.';
  var ct = $('catTable');
  var catHtml = '<thead><tr><th>Category</th><th class="num">Traded peers</th><th class="num">Median MCap / TVL</th><th class="num">Shift</th><th class="num">Token rate</th><th class="num">Protocols</th></tr></thead><tbody>';
  D.categories.forEach(function (c) {
    catHtml += '<tr><td>' + esc(c.name) + '</td><td class="num">' + c.peers + '</td><td class="num">' + c.median_ratio.toFixed(3) + '×</td><td class="num">' + (c.shift >= 0 ? '+' : '') + c.shift.toFixed(3) + '</td><td class="num">' + (c.token_rate * 100).toFixed(0) + '%</td><td class="num">' + c.token_n + '</td></tr>';
  });
  ct.innerHTML = catHtml + '</tbody>';
  $('scannedN').textContent = String(D.scanned);
  $('boardN').textContent = String(D.board_size);
  $('srcNote').textContent = D.source + ', as of ' + D.as_of;
  $('modelVer').textContent = D.model_version;
  $('asOf').textContent = D.as_of;

  // ---- tabs ----
  function showView(name) {
    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-view') === name);
    });
    document.querySelectorAll('.view').forEach(function (v) {
      v.classList.toggle('on', v.id === 'view-' + name);
    });
  }
  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () { showView(b.getAttribute('data-view')); });
  });

  // ---- controls ----
  $('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoard(); });
  catSel.addEventListener('change', function (e) { state.cat = e.target.value; renderBoard(); });
  chainSel.addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
  $('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderBoard(); });
  $('watch').addEventListener('change', function (e) { state.watchOnly = e.target.checked; renderBoard(); });
  document.querySelectorAll('#board thead th').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-k');
      if (k) { state.sort = k; $('sort').value = k; renderBoard(); }
    });
  });

  // ---- routing: #p=slug opens the detail, #view= switches tabs ----
  function applyHash() {
    var h = window.location.hash.replace(/^#/, '');
    var parts = h.split('&');
    parts.forEach(function (part) {
      var kv = part.split('=');
      if (kv[0] === 'p' && kv[1]) state.selected = decodeURIComponent(kv[1]);
      if (kv[0] === 'view' && kv[1]) showView(kv[1]);
      if (kv[0] === 'category' && kv[1]) { state.cat = decodeURIComponent(kv[1]); catSel.value = state.cat; }
    });
  }
  applyHash();
  renderBoard();
  if (state.selected) selectRow(state.selected);
})();
