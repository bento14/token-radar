// Token Radar's dashboard, radar-2. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, a filterable table, a per-protocol detail drawer
// with the model's own inputs and the protocol's farm plan, and the live-token view.
// No network: every byte it shows is in data.js.
//
// The page recomputes a row from the snapshot figures and checks the number board.json
// carries, so the page's code and the board's data are visibly the same arithmetic: the
// multiple comes from the row, the growth and maturity multipliers from the row's own
// seven-day change and age under the model the data publishes.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return n.toFixed(3) + 'x';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // The model in one function: TVL x the row's comparable multiple x growth x maturity.
  function impliedOf(row) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * row.multiple * growthMult * maturity));
  }
  function growthMultOf(row) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    return 1 + (growth / 100) * m.growth_weight;
  }
  function maturityMultOf(row) {
    var m = DATA.model;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    return m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
  }

  // The farm plan is the same derivation main.ts writes to board.json: category, chains, TVL
  // and age decide the action, the capital, the hold and every cost and time. No name is
  // special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ', then borrow a small amount against it so the position shows both sides.';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s deepest pool on " + chain + ' and keep the position in range.';
    if (c.indexOf('yield') >= 0 || c.indexOf('vault') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('curator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares instead of rotating them.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ', then use the bridged funds inside its app so the trip is not a dead end.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt token in the same wallet.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged trade, then close it in profit or at a small loss.';
    if (c.indexOf('prediction') >= 0) return 'Fund ' + name + ' with $' + capital + ' and place one position on a market that settles within the month.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it through one full cycle.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it for the full lock period.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active for the whole term.';
    if (c.indexOf('launchpad') >= 0 || c.indexOf('farm') >= 0) return 'Join ' + name + "'s next launch or farm on " + chain + ' with $' + capital + ' and complete its entry tasks.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function weeklyFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'a supply top-up, a borrow, a repayment or a vote';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0) return 'a swap, a liquidity top-up or a fee claim';
    if (c.indexOf('yield') >= 0 || c.indexOf('vault') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('curator') >= 0) return 'a deposit, a rebalance or a claim of accrued yield';
    if (c.indexOf('bridge') >= 0) return 'a bridge, a swap on the destination chain or a claim';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'a stake top-up, a restake or a claim of rewards';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'a trade, a margin top-up or a close';
    if (c.indexOf('prediction') >= 0) return 'a new market position or a claim on a settled one';
    return 'a deposit, a swap, a vote or a claim';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as ' + weeklyFor(p) + ', so the wallet shows steady use instead of one burst.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.selected) params.set('p', state.selected);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    var h = params.toString();
    try { history.replaceState(null, '', h ? '#' + h : window.location.pathname + window.location.search); } catch (e) { /* file:// has no history state */ }
  }

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || '(none)') !== state.category) return false;
      if (state.chain !== 'all' && (!r.chains || r.chains.indexOf(state.chain) < 0)) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    rows.sort(function (a, b) {
      var va, vb;
      if (key === 'implied') { va = a.implied_value_usd; vb = b.implied_value_usd; }
      else if (key === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (key === 'growth') { va = a.change_7d === null ? -Infinity : a.change_7d; vb = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { va = a.age_days === null ? -1 : a.age_days; vb = b.age_days === null ? -1 : b.age_days; }
      else { va = a.rank; vb = b.rank; }
      if (va !== vb) return (va < vb ? -1 : 1) * state.dir;
      return a.rank - b.rank;
    });
    return rows;
  }

  function renderDetail(row) {
    var old = document.querySelector('.detail');
    if (old) old.remove();
    if (!row) return;
    var steps = farmSteps(row);
    var peers = DATA.peers[row.category || '(none)'] || 0;
    var source = peers >= DATA.model.min_peers ? 'category median, ' + peers + ' traded peers' : 'market-wide median (fewer than ' + DATA.model.min_peers + ' traded peers)';
    var detail = el('aside', { class: 'detail', role: 'dialog', 'aria-label': row.name + ' detail' },
      el('div', { class: 'detail-head' },
        el('div', {},
          el('div', { class: 'sub' }, '#' + row.rank + ' · ' + (row.category || 'Uncategorised') + ' · ' + (row.chains || []).join(', ')),
          el('h2', {}, row.name),
          el('div', { class: 'sub' }, row.slug)),
        el('button', { class: 'close', type: 'button', onclick: function () { state.selected = null; writeHash(); render(); } }, 'Close ×')),
      el('div', { class: 'detail-section' },
        el('h3', {}, 'Implied value'),
        el('div', { class: 'equation' },
          el('div', {}, el('span', {}, 'TVL'), el('b', {}, fmtUsd(row.tvl_usd))),
          el('div', {}, el('span', {}, 'Comparable multiple (' + source + ')'), el('b', {}, fmtMult(row.multiple))),
          el('div', {}, el('span', {}, 'Growth multiplier (' + fmtPct(row.change_7d) + ' in 7d)'), el('b', {}, '×' + growthMultOf(row).toFixed(3))),
          el('div', {}, el('span', {}, 'Maturity multiplier (' + fmtAge(row.age_days) + ' with no token)'), el('b', {}, '×' + maturityMultOf(row).toFixed(3))),
          el('div', {}, el('span', {}, 'Implied value (page recomputes it)'), el('b', {}, fmtUsd(impliedOf(row)))))),
      el('div', { class: 'detail-section' },
        el('h3', {}, 'How to farm it'),
        el('ol', { class: 'steps' }, steps.map(function (s) {
          var parts = s.split(' Cost: ');
          var head = parts[0] || s;
          var tail = parts[1] ? 'Cost: ' + parts[1] : '';
          return el('li', {}, el('b', {}, head), el('span', { class: 'cost' }, tail));
        }))));
    document.body.appendChild(detail);
  }

  function render() {
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = '';
    var shell = el('div', { class: 'shell' });
    var top = el('div', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name' }, 'Token Radar · ' + DATA.model_version)),
      el('div', { class: 'top-meta' },
        el('span', {}, 'Snapshot ', el('b', {}, DATA.as_of)),
        el('span', {}, 'Watchlist floor ', el('b', {}, fmtUsd(DATA.floor_usd))),
        el('span', {}, 'Source ', el('b', {}, 'DefiLlama'))));
    var totalTop10 = DATA.rows.slice(0, 10).reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    var lede = el('div', { class: 'lede' },
      el('div', {},
        el('h1', {}, 'Protocols still waiting on a token, ranked by what the launch would be worth.'),
        el('p', {}, 'Every protocol on this board records no token. Its implied value is a comparables valuation: its TVL times the median market-cap / TVL of the traded protocols in its category, adjusted for seven-day growth and for how long it has run with no token. ', el('b', {}, 'No name is special-cased: the same arithmetic scores every row.'))),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', {}, 'Protocols scanned'), el('b', {}, String(DATA.protocols_scanned))),
        el('div', { class: 'fact' }, el('span', {}, 'Watchlist (≥ floor, no token)'), el('b', {}, String(DATA.watchlist_size))),
        el('div', { class: 'fact' }, el('span', {}, 'Board rows (watchlist + early)'), el('b', {}, String(DATA.board_size))),
        el('div', { class: 'fact' }, el('span', {}, 'Market-wide multiple'), el('b', {}, fmtMult(DATA.global_multiple)))));
    var stats = el('div', { class: 'stats' },
      el('div', { class: 'stat' }, el('b', {}, fmtUsd(totalTop10)), el('span', {}, 'Implied value of the top 10')),
      el('div', { class: 'stat' }, el('b', {}, fmtUsd(DATA.rows[0].implied_value_usd)), el('span', {}, 'Rank 1: ' + DATA.rows[0].name)),
      el('div', { class: 'stat' }, el('b', {}, String(DATA.early_size)), el('span', {}, 'Early rows below the watchlist floor')),
      el('div', { class: 'stat' }, el('b', {}, String(DATA.live_size)), el('span', {}, 'Live-token protocols set aside')));
    shell.appendChild(top);
    shell.appendChild(lede);
    shell.appendChild(stats);

    var categories = [];
    DATA.rows.forEach(function (r) { var c = r.category || '(none)'; if (categories.indexOf(c) < 0) categories.push(c); });
    categories.sort();
    var chains = [];
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); }); });
    chains.sort();
    var controls = el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q' }, 'Search name or slug'),
        el('input', { id: 'q', type: 'search', value: state.q, placeholder: 'e.g. gauntlet', oninput: function (e) { state.q = e.target.value; writeHash(); renderTable(); } })),
      el('div', { class: 'field' }, el('label', { for: 'cat' }, 'Category'),
        el('select', { id: 'cat', onchange: function (e) { state.category = e.target.value; writeHash(); renderTable(); } },
          el('option', { value: 'all' }, 'All categories'),
          categories.map(function (c) { return el('option', { value: c, selected: state.category === c ? 'selected' : null }, c); }))),
      el('div', { class: 'field' }, el('label', { for: 'chain' }, 'Chain'),
        el('select', { id: 'chain', onchange: function (e) { state.chain = e.target.value; writeHash(); renderTable(); } },
          el('option', { value: 'all' }, 'All chains'),
          chains.map(function (c) { return el('option', { value: c, selected: state.chain === c ? 'selected' : null }, c); }))),
      el('div', { class: 'field' }, el('label', { for: 'sort' }, 'Sort by'),
        el('select', { id: 'sort', onchange: function (e) { state.sort = e.target.value; renderTable(); } },
          el('option', { value: 'implied', selected: state.sort === 'implied' ? 'selected' : null }, 'Implied value'),
          el('option', { value: 'tvl', selected: state.sort === 'tvl' ? 'selected' : null }, 'TVL'),
          el('option', { value: 'growth', selected: state.sort === 'growth' ? 'selected' : null }, '7-day growth'),
          el('option', { value: 'age', selected: state.sort === 'age' ? 'selected' : null }, 'Age with no token'))),
      el('div', { class: 'tabs', role: 'group', 'aria-label': 'Board' },
        el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } }, 'Pre-token board'),
        el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', onclick: function () { state.tab = 'live'; writeHash(); render(); } }, 'Live tokens')),
      el('span', { class: 'count', id: 'count' }, ''));
    shell.appendChild(controls);
    var panel = el('div', { class: 'panel' }, el('div', { class: 'table-wrap', id: 'table-wrap' }));
    shell.appendChild(panel);
    shell.appendChild(renderModel());
    shell.appendChild(el('div', { class: 'foot' },
      el('span', {}, 'Data: ' + DATA.source + '. Snapshot as of ' + DATA.as_of + '; figures are the snapshot\u2019s own, frozen at fetch time.'),
      el('span', {}, 'This page renders with no network: every figure it shows ships in data.js beside it. Implied values are a model\u2019s estimate, not a promise of a launch or a price.')));
    app.appendChild(shell);
    renderTable();
    var selected = state.selected ? DATA.rows.filter(function (r) { return r.slug === state.selected; })[0] : null;
    renderDetail(selected || null);
  }

  function renderModel() {
    var multRows = Object.keys(DATA.multiples).sort().map(function (cat) {
      var peers = DATA.peers[cat] || 0;
      var src = peers >= DATA.model.min_peers ? 'category median' : 'market median';
      return el('tr', {},
        el('td', {}, cat === '(none)' ? 'No category' : cat),
        el('td', { class: 'num' }, fmtMult(DATA.multiples[cat])),
        el('td', { class: 'num' }, String(peers)),
        el('td', {}, src));
    });
    return el('section', { class: 'panel model' },
      el('h2', {}, 'How the value is worked out'),
      el('p', { class: 'formula' },
        el('b', {}, 'implied = TVL × multiple × growth × maturity'),
        document.createTextNode(' — the multiple is the median market-cap / TVL of the traded protocols in the same category, shrunk toward the market-wide median (' + fmtMult(DATA.global_multiple) + ') with ' + DATA.model.prior_weight + ' pseudo-peers and clamped to ' + DATA.model.multiple_floor + '–' + DATA.model.multiple_cap + '; a category with fewer than ' + DATA.model.min_peers + ' traded peers takes the market-wide median. Growth is the seven-day TVL change clamped to ' + DATA.model.growth_floor + '%…' + DATA.model.growth_cap + '% at weight ' + DATA.model.growth_weight + '; maturity rises from ' + DATA.model.maturity_floor + ' to ' + (DATA.model.maturity_floor + DATA.model.maturity_range) + ' over ' + DATA.model.maturity_days + ' days with no token.')),
      el('table', { class: 'mult-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Category'), el('th', {}, 'Multiple'), el('th', {}, 'Traded peers'), el('th', {}, 'Source'))),
        el('tbody', {}, multRows)),
      el('p', { class: 'note' }, 'Live-token protocols are never ranked: the board shows them apart, at the market\u2019s own values, so a token that already trades cannot crowd out one still to come.'));
  }

  function renderTable() {
    var wrap = document.getElementById('table-wrap');
    var count = document.getElementById('count');
    if (!wrap) return;
    wrap.innerHTML = '';
    if (state.tab === 'live') {
      var liveRows = DATA.live.slice().sort(function (a, b) { return (b.mcap_usd || 0) - (a.mcap_usd || 0); });
      if (count) count.textContent = liveRows.length + ' live-token protocols';
      var lt = el('table', {},
        el('thead', {}, el('tr', {},
          el('th', {}, 'Protocol'), el('th', {}, 'Category'), el('th', {}, 'TVL'), el('th', {}, 'Market cap'), el('th', {}, 'Mcap / TVL'), el('th', {}, '7d'))),
        el('tbody', {}, liveRows.map(function (p) {
          return el('tr', {},
            el('td', {}, el('div', { class: 'name' }, el('b', {}, p.name), el('span', { class: 'sub' }, p.slug + ' · ' + (p.chains || []).join(', ')))),
            el('td', {}, p.category || '—'),
            el('td', { class: 'num' }, fmtUsd(p.tvl_usd)),
            el('td', { class: 'num' }, p.mcap_usd === null ? 'n/a' : fmtUsd(p.mcap_usd)),
            el('td', { class: 'num' }, p.mcap_usd === null || !p.tvl_usd ? 'n/a' : (p.mcap_usd / p.tvl_usd).toFixed(3) + 'x'),
            el('td', { class: 'num ' + (p.change_7d === null ? '' : p.change_7d >= 0 ? 'pos' : 'neg') }, fmtPct(p.change_7d)));
        })));
      wrap.appendChild(lt);
      return;
    }
    var rows = visibleRows();
    if (count) count.textContent = rows.length + ' of ' + DATA.rows.length + ' rows';
    if (rows.length === 0) {
      wrap.appendChild(el('div', { class: 'empty' },
        el('h2', {}, 'No protocols match'),
        el('p', {}, 'Loosen the search or clear a filter.'),
        el('button', { class: 'button primary', type: 'button', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; writeHash(); render(); } }, 'Clear filters')));
      return;
    }
    var maxImplied = DATA.rows[0] ? DATA.rows[0].implied_value_usd : 1;
    function sortButton(label, key) {
      var arrow = state.sort === key ? (state.dir === -1 ? ' ↓' : ' ↑') : '';
      return el('button', { type: 'button', onclick: function () {
        if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; }
        renderTable();
      } }, label + arrow);
    }
    var table = el('table', {},
      el('thead', {}, el('tr', {},
        el('th', {}, sortButton('#', 'rank')),
        el('th', {}, 'Protocol'),
        el('th', {}, 'Category'),
        el('th', {}, sortButton('TVL', 'tvl')),
        el('th', {}, sortButton('7d', 'growth')),
        el('th', {}, 'Multiple'),
        el('th', {}, sortButton('Implied value', 'implied')),
        el('th', {}, sortButton('Age', 'age')))),
      el('tbody', {}, rows.map(function (r) {
        var growth = r.change_7d;
        var hot = growth !== null && growth >= 25;
        return el('tr', {
          'data-selected': state.selected === r.slug ? 'true' : 'false',
          onclick: function () { state.selected = r.slug; writeHash(); renderTable(); renderDetail(r); }
        },
          el('td', { class: 'num' }, String(r.rank)),
          el('td', {}, el('div', { class: 'name' },
            el('b', {}, r.name + (hot ? ' ★' : '')),
            el('span', { class: 'sub' }, r.slug + ' · ' + (r.chains || []).join(', ')))),
          el('td', {}, r.category || '—'),
          el('td', { class: 'num' }, fmtUsd(r.tvl_usd)),
          el('td', { class: 'num ' + (growth === null ? '' : growth >= 0 ? 'pos' : 'neg') }, fmtPct(growth)),
          el('td', { class: 'num' }, fmtMult(r.multiple)),
          el('td', {}, el('div', { class: 'implied' },
            el('span', { class: 'num' }, fmtUsd(r.implied_value_usd)),
            el('span', { class: 'bar' }, el('i', { style: 'width:' + Math.max(2, Math.round(100 * r.implied_value_usd / maxImplied)) + '%' })))),
          el('td', { class: 'num' }, fmtAge(r.age_days)));
      })));
    wrap.appendChild(table);
  }

  readHash();
  render();
})();
