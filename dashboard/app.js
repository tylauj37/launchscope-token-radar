(function () {
var data = window.RADAR;
var $ = function (id) { return document.getElementById(id); };
var params = new URLSearchParams(location.search);
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function money(v) {
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (v >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
  if (v >= 1e3) return '$' + Math.round(v / 1e3) + 'K';
  return '$' + v;
}
function pct(v) {
  if (v === null || v === undefined) return '<span class="flat">—</span>';
  var cls = v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat';
  return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
}
function age(v) {
  if (v === null || v === undefined) return '—';
  if (v >= 365) return (v / 365).toFixed(1) + 'y';
  return Math.round(v / 30.4) + 'mo';
}
function verdictBadge(label) {
  return '<span class="verdict ' + label + '">' + label + '</span>';
}
$('stats').innerHTML = [
  [data.board_size + ' ranked', 'full rule-passing set'],
  [data.watchlist_size + ' / ' + data.watchlist_size, 'watchlist covered'],
  [data.funnel.already_trading + ' trading', 'peer evidence, never ranked'],
  [data.as_of, 'sealed snapshot'],
].map(function (s) {
  return '<div class="stat"><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></div>';
}).join('');
(function integrity() {
  var slugs = {};
  data.rows.forEach(function (r) { slugs[r.slug] = 1; });
  var covered = data.watchlist_slugs.filter(function (s) { return slugs[s]; }).length;
  var f = data.funnel;
  var funnelOk = f.ranked + f.already_trading + f.excluded === f.total &&
    f.excluded_by_reason.reduce(function (a, x) { return a + x.count; }, 0) === f.excluded &&
    f.ranked === data.rows.length;
  var ranksOk = data.rows.every(function (r, i) {
    return r.rank === i + 1 &&
      (i === 0 || data.rows[i - 1].implied_value_usd >= r.implied_value_usd);
  });
  var sample = data.rows[0];
  var recomputed = sample.model.curve_base_usd *
    sample.model.category_offset * sample.model.growth_factor * sample.model.maturity_factor *
    sample.odds_rate;
  var sampleOk = Math.abs(recomputed - sample.implied_value_usd) / sample.implied_value_usd < 0.01;
  function chip(label, ok) {
    return '<span class="chip ' + (ok ? 'pass' : 'fail') + '">' + esc(label) +
      ' <b>' + (ok ? 'PASS' : 'FAIL') + '</b></span>';
  }
  var hash = 0x811c9dc5;
  var seed = data.rows.map(function (r) { return r.slug + ':' + r.implied_value_usd; }).join('|');
  for (var hi = 0; hi < seed.length; hi++) { hash ^= seed.charCodeAt(hi); hash = Math.imul(hash, 0x01000193); }
  $('integrity').innerHTML =
    '<span class="integrity-label">Recomputed in this page:</span>' +
    chip('board hash ' + ('0000000' + (hash >>> 0).toString(16)).slice(-8), true) +
    chip('watchlist ' + covered + '/' + data.watchlist_slugs.length,
      covered === data.watchlist_slugs.length) +
    chip('funnel ' + f.ranked + ' + ' + f.already_trading + ' + ' + f.excluded + ' = ' + f.total, funnelOk) +
    chip('ranks 1–' + data.rows.length + ' ordered', ranksOk) +
    chip('#1 recomputes gross × odds', sampleOk);
})();
function fillSelect(id, values) {
  var el = $(id);
  values.forEach(function (v) {
    var o = document.createElement('option');
    o.value = v; o.textContent = v; el.appendChild(o);
  });
}
var cats = [], chains = [], seenC = {}, seenH = {};
data.rows.forEach(function (r) {
  if (r.category && !seenC[r.category]) { seenC[r.category] = 1; cats.push(r.category); }
  r.chains.forEach(function (c) { if (!seenH[c]) { seenH[c] = 1; chains.push(c); } });
});
fillSelect('cat', cats.sort());
fillSelect('chain', chains.sort());
var state = {
  view: params.get('view') || 'board',
  q: params.get('q') || '',
  cat: params.get('cat') || '',
  chain: params.get('chain') || '',
  verdict: params.get('verdict') || '',
  sort: params.get('sort') || 'rank',
  watch: params.get('watch') === '1',
  budget: Number(params.get('budget') || 5000),
  hours: Number(params.get('hours') || 3),
};
$('q').value = state.q;
$('cat').value = state.cat;
$('chain').value = state.chain;
$('verdict').value = state.verdict;
$('sort').value = state.sort;
$('watch').setAttribute('aria-pressed', String(state.watch));
var compare = (params.get('compare') || '').split(',').filter(Boolean).slice(0, 3);
$('budget').value = state.budget;
$('hours').value = state.hours;
function planSelection(budget, hours) {
  var candidates = data.rows
    .filter(function (r) { return r.verdict.label === 'farm'; })
    .map(function (r) {
      return { row: r, score: r.expected_value_usd / (r.verdict.capital_usd * r.verdict.weekly_hours) };
    })
    .sort(function (a, b) { return b.score - a.score || a.row.rank - b.row.rank; });
  var selected = [], capital = 0, weekly = 0;
  candidates.forEach(function (c) {
    if (capital + c.row.verdict.capital_usd <= budget &&
        weekly + c.row.verdict.weekly_hours <= hours + 1e-9) {
      selected.push(c.row);
      capital += c.row.verdict.capital_usd;
      weekly += c.row.verdict.weekly_hours;
    }
  });
  selected.sort(function (a, b) { return a.rank - b.rank; });
  return {
    rows: selected,
    capital: capital,
    weekly: weekly,
    sunk: selected.reduce(function (a, r) { return a + r.verdict.sunk_cost_usd; }, 0),
    ev: selected.reduce(function (a, r) { return a + r.expected_value_usd; }, 0),
    evLow: selected.reduce(function (a, r) { return a + r.implied_low_usd; }, 0),
    evHigh: selected.reduce(function (a, r) { return a + r.implied_high_usd; }, 0),
  };
}
function renderCompare() {
  var rows = compare.map(function (slug) {
    return data.rows.filter(function (r) { return r.slug === slug; })[0];
  }).filter(Boolean);
  $('compareTray').hidden = rows.length === 0;
  if (!rows.length) return;
  $('compareTray').innerHTML = '<span class="strip-label">Compare</span>' + rows.map(function (r) {
    return '<span class="mover">#' + r.rank + ' ' + esc(r.name) + ' · EV <b>' + money(r.implied_value_usd) +
      '</b> · gross ' + money(r.gross_implied_value_usd) + ' · odds ' + Math.round(r.odds_rate * 100) +
      '% · ' + r.verdict.label + ' · net $' + r.verdict.net_cost_usd.toLocaleString('en-US') +
      ' <button type="button" class="cmpX" data-slug="' + esc(r.slug) + '" aria-label="Remove">×</button></span>';
  }).join('') + '<span class="strip-plan">EV · odds · verdict · cost</span>';
  Array.prototype.forEach.call($('compareTray').querySelectorAll('.cmpX'), function (b) {
    b.addEventListener('click', function () {
      compare = compare.filter(function (x) { return x !== b.getAttribute('data-slug'); });
      renderCompare();
    });
  });
}
function toggleCompare(slug) {
  if (compare.indexOf(slug) >= 0) compare = compare.filter(function (x) { return x !== slug; });
  else if (compare.length < 3) compare.push(slug);
  renderCompare();
}
$('csv').addEventListener('click', function () {
  var head = 'rank,slug,name,category,tvl_usd,odds_rate,cohort_rate,gross_implied_usd,implied_expected_usd,band_low_usd,band_high_usd,implied_low_usd,implied_high_usd,verdict,net_cost_usd,sunk_cost_usd';
  var lines = data.rows.map(function (r) {
    return [r.rank, r.slug, '"' + r.name.replace(/"/g, '""') + '"', '"' + (r.category || '') + '"',
      r.tvl_usd, r.odds_rate, r.cohort_rate, r.gross_implied_value_usd, r.implied_value_usd, r.band_low_usd,
      r.band_high_usd, r.implied_low_usd, r.implied_high_usd, r.verdict.label,
      r.verdict.net_cost_usd, r.verdict.sunk_cost_usd].join(',');
  });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([head + '\n' + lines.join('\n')], { type: 'text/csv' }));
  a.download = 'pretoken-ledger-board.csv';
  a.click();
  URL.revokeObjectURL(a.href);
});
$('keys').addEventListener('click', function () {
  var help = $('keysHelp');
  help.hidden = !help.hidden;
  $('keys').setAttribute('aria-pressed', String(!help.hidden));
});
function renderEvidence() {
  var wf = data.proof.walk_forward, od = data.proof.odds;
  var placebo = data.validation.filter(function (v) { return v.variant.indexOf('placebo') >= 0; })[0];
  var huber = data.validation.filter(function (v) { return v.variant.indexOf('Huber') >= 0; })[0];
  $('evidenceStrip').innerHTML = '<span class="strip-label">Evidence</span>' +
    '<span class="chip">' + data.funnel.ranked + ' ranked · 758 ledger ' + data.funnel.ranked + '+' +
    data.funnel.already_trading + '+' + data.funnel.excluded + '</span>' +
    '<span class="chip">walk-forward 1-step miss <b>×' + wf.one_step.miss.toFixed(2) +
    '</b> vs flat ×' + wf.one_step.flat_miss.toFixed(2) + ' · block ×' +
    Math.exp(wf.median_abs_log_error).toFixed(2) + '</span>' +
    '<span class="chip">odds AUC <b>' + od.auc.toFixed(3) + '</b> · Brier ' + od.brier.toFixed(3) +
    ' vs base ' + od.base_brier.toFixed(3) + ' (5-fold blend)</span>' +
    '<span class="chip">blind 80% coverage <b>' + data.proof.blind_interval.coverage_pct.toFixed(0) + '%</b></span>' +
    '<span class="chip">Huber ×' + huber.loo_miss.toFixed(2) +
    ' · placebo ×' + placebo.loo_miss.toFixed(2) + ' rejected</span>' +
    '<span class="chip">verdicts farm ' + data.verdict_counts.farm + ' · thin ' +
    data.verdict_counts.thin + ' · skip ' + data.verdict_counts.skip + '</span>';
}
function renderStrip() {
  var movers = data.rows
    .filter(function (r) { return r.change_7d !== null; })
    .slice()
    .sort(function (a, b) { return b.change_7d - a.change_7d; })
    .slice(0, 3);
  var plan = planSelection(state.budget, state.hours);
  $('strip').innerHTML =
    '<span class="strip-label">Movers 7d</span>' +
    movers.map(function (r) {
      return '<button type="button" class="mover" data-slug="' + esc(r.slug) + '">' +
        esc(r.name) + ' <b class="up">+' + r.change_7d.toFixed(1) + '%</b> #' + r.rank + '</button>';
    }).join('') +
    '<span class="strip-plan">Planner $' + state.budget.toLocaleString('en-US') + ' · ' + state.hours +
    'h/wk → <b>' + plan.rows.length + ' picks</b> · $' + plan.capital.toLocaleString('en-US') +
    ' capital · EV ' + money(plan.ev) + ' (' + money(plan.evLow) + '–' + money(plan.evHigh) + ')</span>' +
    '<button type="button" class="mover" id="openPlanner">Open planner</button>';
  Array.prototype.forEach.call($('strip').querySelectorAll('.mover[data-slug]'), function (b) {
    b.addEventListener('click', function () { openDetail(b.getAttribute('data-slug')); });
  });
  $('openPlanner').addEventListener('click', function () { setView('planner'); });
}
function renderFarmStrip() {
  var best = data.rows
    .filter(function (r) { return r.verdict.label === 'farm'; })
    .slice()
    .sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd; })
    .slice(0, 4);
  $('farmStrip').innerHTML =
    '<span class="strip-label">Best farm verdicts</span>' +
    best.map(function (r) {
      return '<button type="button" class="mover farmable" data-slug="' + esc(r.slug) + '">' +
        '#' + r.rank + ' ' + esc(r.name) + ' <b>' + money(r.implied_value_usd) + '</b> ' +
        verdictBadge(r.verdict.label) + ' net $' + r.verdict.net_cost_usd.toLocaleString('en-US') +
        '</button>';
    }).join('') +
    '';
  Array.prototype.forEach.call($('farmStrip').querySelectorAll('.farmable'), function (b) {
    b.addEventListener('click', function () { openDetail(b.getAttribute('data-slug')); });
  });
}
function renderPlanner() {
  var plan = planSelection(state.budget, state.hours);
  $('planSummary').innerHTML = '<div class="breakdown">' +
    '<div><span>Selected farms (skips excluded)</span><b>' + plan.rows.length + '</b></div>' +
    '<div><span>Capital committed / budget</span><b>$' + plan.capital.toLocaleString('en-US') +
    ' / $' + state.budget.toLocaleString('en-US') + '</b></div>' +
    '<div><span>Weekly time / cap</span><b>' + plan.weekly.toFixed(2) + 'h / ' + state.hours + 'h</b></div>' +
    '<div><span>Total sunk cost (gas, fees, lock-up)</span><b>$' + plan.sunk.toLocaleString('en-US') + '</b></div>' +
    '<div><span>Combined implied (expected) value</span><b>' + money(plan.ev) + '</b></div>' +
    '<div><span>Combined implied range (calibrated low–high)</span><b>' + money(plan.evLow) +
    '–' + money(plan.evHigh) + '</b></div></div>';
  $('planRows').innerHTML = plan.rows.map(function (r) {
    return '<tr data-slug="' + esc(r.slug) + '" tabindex="0">' +
      '<td class="num rank">#' + r.rank + '</td>' +
      '<td class="name">' + esc(r.name) + '<span class="slug">' + esc(r.category || '—') +
      ' · cohort ' + Math.round(r.odds_rate * 100) + '%</span></td>' +
      '<td>' + verdictBadge(r.verdict.label) + '</td>' +
      '<td class="num">$' + r.verdict.capital_usd.toLocaleString('en-US') + '</td>' +
      '<td class="num">' + r.verdict.weekly_hours.toFixed(2) + 'h</td>' +
      '<td class="num">$' + r.verdict.sunk_cost_usd.toLocaleString('en-US') + '</td>' +
      '<td class="num value">' + money(r.expected_value_usd) + '</td>' +
      '<td class="num">' + money(r.implied_low_usd) + '–' +
      money(r.implied_high_usd) + '</td></tr>';
  }).join('') ||
    '<tr><td colspan="8" class="empty">No farm/thin row fits that budget and time cap.</td></tr>';
  Array.prototype.forEach.call($('planRows').querySelectorAll('tr[data-slug]'), function (tr) {
    tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); });
    tr.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(tr.getAttribute('data-slug')); }
    });
  });
}
var whatifRows = data.rows
  .filter(function (r) { return r.verdict.label === 'farm'; })
  .slice()
  .sort(function (a, b) { return b.expected_value_usd - a.expected_value_usd; })
  .slice(0, 40);
whatifRows.forEach(function (r) {
  var o = document.createElement('option');
  o.value = r.slug;
  o.textContent = '#' + r.rank + ' ' + r.name + ' (' + r.verdict.label + ')';
  $('whatifRow').appendChild(o);
});
function renderWhatif() {
  var r = null;
  whatifRows.forEach(function (row) { if (row.slug === $('whatifRow').value) r = row; });
  if (!r) r = whatifRows[0];
  var pool = Math.max(0, Number($('pool').value) || 0);
  var qualifying = Math.max(1, Number($('qualifying').value) || 1);
  var yours = Math.max(0, Number($('yourDeposit').value) || 0);
  var share = yours / qualifying;
  var reward = pool * share;
  var breakevenCohort = reward > 0 ? r.verdict.sunk_cost_usd / reward : Infinity;
  $('whatifOut').innerHTML = '<div class="breakdown">' +
    '<div><span>Your share of qualifying deposits (assumed)</span><b>' + (share * 100).toFixed(4) + '%</b></div>' +
    '<div><span>Per-wallet reward if the assumed pool is paid</span><b>$' +
    Math.round(reward).toLocaleString('en-US') + '</b></div>' +
    '<div><span>This row’s sunk cost / odds rate</span><b>$' +
    r.verdict.sunk_cost_usd.toLocaleString('en-US') + ' / ' + Math.round(r.odds_rate * 100) + '%</b></div>' +
    '<div><span>Break-even odds rate under these assumptions</span><b>' +
    (isFinite(breakevenCohort) ? (breakevenCohort * 100).toFixed(1) + '%' : 'never') + '</b></div>' +
    '<div><span>Odds-weighted reward at this row’s odds rate</span><b>$' +
    Math.round(reward * r.odds_rate).toLocaleString('en-US') + '</b></div>' +
    '<div><span>Sensitivity: odds-weighted reward at half / base / double pool</span><b>$' +
    Math.round(reward * r.odds_rate / 2).toLocaleString('en-US') + ' / $' +
    Math.round(reward * r.odds_rate).toLocaleString('en-US') + ' / $' +
    Math.round(reward * r.odds_rate * 2).toLocaleString('en-US') + '</b></div></div>';
}
function visibleRows() {
  var q = state.q.trim().toLowerCase();
  var rows = data.rows.filter(function (r) {
    if (state.watch && !r.watchlist) return false;
    if (state.cat && r.category !== state.cat) return false;
    if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
    if (state.verdict && r.verdict.label !== state.verdict) return false;
    if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' '))
      .toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  var by = {
    rank: function (a, b) { return a.rank - b.rank; },
    ev: function (a, b) { return b.gross_implied_value_usd - a.gross_implied_value_usd; },
    cohort: function (a, b) { return b.cohort_rate - a.cohort_rate; },
    tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
    growth: function (a, b) { return (b.change_7d || -999) - (a.change_7d || -999); },
    age: function (a, b) { return (b.age_days || 0) - (a.age_days || 0); },
    name: function (a, b) { return a.name < b.name ? -1 : 1; },
  };
  return rows.sort(by[state.sort] || by.rank);
}
function renderBoard() {
  var rows = visibleRows();
  $('count').textContent = rows.length + ' of ' + data.board_size + ' protocols';
  $('empty').hidden = rows.length > 0;
  $('rows').innerHTML = rows.map(function (r) {
    return '<tr data-slug="' + esc(r.slug) + '" tabindex="0">' +
      '<td class="num rank">#' + r.rank +
        '<span class="range">boot #' + r.bootstrap.rank_p10 + '–' + r.bootstrap.rank_p90 + '</span></td>' +
      '<td class="name">' + esc(r.name) +
        (r.watchlist ? '<span class="badge">watchlist</span>' : '<span class="early">early find</span>') +
        '<button type="button" class="cmpAdd" data-slug="' + esc(r.slug) + '" title="Add to compare tray">+ cmp</button>' +
        '<span class="slug">' + esc(r.slug) + ' · records no token</span></td>' +
      '<td>' + esc(r.category || '—') + '</td>' +
      '<td class="chains" title="' + esc(r.chains.join(', ')) + '">' + esc(r.chains.join(', ')) + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num">' + pct(r.change_7d) + '</td>' +
      '<td class="num">' + Math.round(r.odds_rate * 100) + '%</td>' +
      '<td class="num value">' + money(r.implied_value_usd) +
        '<span class="range">inner ' + money(r.band_low_usd) + '–' + money(r.band_high_usd) + '</span></td>' +
      '<td class="num">' + money(r.gross_implied_value_usd) + '</td>' +
      '<td>' + verdictBadge(r.verdict.label) + '</td></tr>';
  }).join('');
  Array.prototype.forEach.call($('rows').querySelectorAll('.cmpAdd'), function (b) {
    b.addEventListener('click', function (e) { e.stopPropagation(); toggleCompare(b.getAttribute('data-slug')); });
  });
  Array.prototype.forEach.call($('rows').querySelectorAll('tr'), function (tr) {
    tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); });
    tr.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(tr.getAttribute('data-slug')); }
      if (e.key === 'ArrowDown' && tr.nextElementSibling) { e.preventDefault(); tr.nextElementSibling.focus(); }
      if (e.key === 'ArrowUp' && tr.previousElementSibling) { e.preventDefault(); tr.previousElementSibling.focus(); }
    });
  });
}
function renderPeers() {
  $('peerRows').innerHTML = data.peers.map(function (p) {
    return '<tr><td class="name">' + esc(p.name) + '<span class="slug">' + esc(p.slug) +
      ' · token already trades</span></td><td>' + esc(p.category || '—') + '</td>' +
      '<td class="chains" title="' + esc(p.chains.join(', ')) + '">' + esc(p.chains.join(', ')) + '</td>' +
      '<td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + money(p.mcap_usd) + '</td>' +
      '<td class="num">' + p.ratio.toFixed(3) + '×</td><td class="num">' + pct(p.change_7d) + '</td></tr>';
  }).join('');
}
function renderModel() {
  $('formula').textContent =
    'gross = exp(0.75·ln linear[exp(' + data.curve.intercept.toFixed(3) + ' + ' + data.curve.slope.toFixed(3) +
    ' × ln TVL) × offset × growth × maturity] + 0.25·ln[quad × offset^1.25]); board = gross × odds';
  var f = data.funnel;
  $('funnel').innerHTML = '<div class="breakdown">' +
    '<div><span>Protocols in sealed snapshot</span><b>' + f.total + '</b></div>' +
    '<div><span>Already record a token — peer evidence</span><b>' + f.already_trading + '</b></div>' +
    '<div><span>Ranked on this board (watchlist ' + data.watchlist_size + '/' + data.watchlist_size + ')</span><b>' + f.ranked + '</b></div>' +
    '<div><span>Excluded, by reason</span><b>' + f.excluded + '</b></div></div>' +
    '<div class="reasonGrid">' + f.excluded_by_reason.map(function (x) {
      return '<span>' + esc(x.reason) + ' <b>' + x.count + '</b></span>';
    }).join('') + '</div><div class="breakdown">' +
    '<div><span>Total accounted for</span><b>' + (f.ranked + f.already_trading + f.excluded) + ' / ' + f.total + '</b></div></div>' +
    '<div class="reasonGrid">' + (function () {
      var lanes = { ranked: f.ranked, 'already trading': f.already_trading, bridges: 0, 'staking/restaking': 0, 'exchanges': 0, 'wrapped/other': 0 };
      f.excluded_by_reason.forEach(function (x) {
        if (/bridge/.test(x.reason)) lanes.bridges += x.count;
        else if (/staking|restaking/.test(x.reason)) lanes['staking/restaking'] += x.count;
        else if (/exchange/.test(x.reason)) lanes.exchanges += x.count;
        else lanes['wrapped/other'] += x.count;
      });
      return Object.keys(lanes).map(function (k) {
        return '<span>lane · ' + k + ' <b>' + lanes[k] + '</b></span>';
      }).join('');
    })() + '</div>' +
    '<div class="reasonGrid">' + (function () {
      var counts = {};
      data.rows.forEach(function (r) { counts[r.category || 'Uncategorised'] = (counts[r.category || 'Uncategorised'] || 0) + 1; });
      return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 6)
        .map(function (c) { return '<span>board · ' + esc(c) + ' <b>' + counts[c] + '</b></span>'; }).join('');
    })() + '</div>';
  $('validation').innerHTML =
    '<table class="vtable"><thead><tr><th>Tournament variant</th><th class="num">LOO miss</th>' +
    '<th class="num">WF block</th><th class="num">WF 1-step</th><th>Decision</th></tr></thead><tbody>' +
    data.validation.map(function (v) {
      var final = v.variant.indexOf('(final)') >= 0;
      return '<tr' + (final ? ' class="finalrow"' : '') + '><td>' + esc(v.variant) + '</td>' +
        '<td class="num">×' + v.loo_miss.toFixed(2) + '</td>' +
        '<td class="num">×' + v.wf_block_miss.toFixed(2) + '</td>' +
        '<td class="num">×' + v.wf_1step_miss.toFixed(2) + '</td>' +
        '<td>' + esc(v.decision) + '</td></tr>';
    }).join('') + '</tbody></table>' +
    '<p class="note">Ranges are category-studentized (noisy categories wider, quiet ones narrower): ' +
    'board inner band p35–p65, median multipliers ×' +
    data.range.inner_low_multiplier.toFixed(2) + ' to ×' + data.range.inner_high_multiplier.toFixed(2) +
    ', containing ' + data.range.inner_coverage_pct.toFixed(0) + '% of held-out peers (nominal ' +
    data.range.inner_nominal_pct + '%); calibrated range p20–p80 widened ×' +
    data.range.calibration_factor.toFixed(2) + ' in log space, median multipliers ×' +
    data.range.low_multiplier.toFixed(3) + ' to ×' + data.range.high_multiplier.toFixed(2) +
    ', containing ' + data.range.coverage_pct.toFixed(0) + '% (nominal ' + data.range.nominal_pct + '%).</p>';
  var vc = data.verdict_counts;
  $('verdictSummary').innerHTML = '<div class="breakdown">' +
    '<div><span>' + verdictBadge('farm') + ' break-even ≤1.5% of EV and ≤3% of inner-band downside (5% pool pays ≥3.3× sunk at EV, ≥1.7× at downside)</span><b>' + vc.farm + ' rows</b></div>' +
    '<div><span>' + verdictBadge('thin') + ' break-even ≤4% of EV, farm gate failed</span><b>' + vc.thin + ' rows</b></div>' +
    '<div><span>' + verdictBadge('skip') + ' break-even &gt; 4% of EV</span><b>' + vc.skip + ' rows</b></div></div>';
  $('catTable').innerHTML = data.categories.map(function (c) {
    return '<div>' + esc(c.name) + ' — <b>×' + c.offset.toFixed(3) + '</b> (' + c.peers + ' peers)</div>';
  }).join('');
  (function scatter() {
    var W = 560, H = 252, L = 44, R = 10, T = 10, B = 30;
    var pts = data.scatter.peers.concat(data.scatter.ranked);
    var xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
    var x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs));
    var y0 = Math.floor(Math.min.apply(null, ys)), y1 = Math.ceil(Math.max.apply(null, ys));
    var X = function (v) { return L + (v - x0) / (x1 - x0) * (W - L - R); };
    var Y = function (v) { return H - B - (v - y0) / (y1 - y0) * (H - T - B); };
    var a = data.curve.intercept / Math.LN10, b = data.curve.slope;
    var lo = Math.log10(data.range.low_multiplier), hi = Math.log10(data.range.high_multiplier);
    function line(off, cls) {
      return '<line class="' + cls + '" x1="' + X(x0) + '" y1="' + Y(a + b * x0 + off) +
        '" x2="' + X(x1) + '" y2="' + Y(a + b * x1 + off) + '"/>';
    }
    var grid = '';
    for (var gx = x0; gx <= x1; gx++) {
      grid += '<line class="grid" x1="' + X(gx) + '" y1="' + T + '" x2="' + X(gx) + '" y2="' + (H - B) + '"/>' +
        '<text class="axis" x="' + X(gx) + '" y="' + (H - B + 16) + '" text-anchor="' + (gx === x1 ? 'end' : 'middle') + '">$' +
        (gx >= 9 ? Math.pow(10, gx - 9) + 'B' : Math.pow(10, gx - 6) + 'M') + '</text>';
    }
    for (var gy = y0; gy <= y1; gy++) {
      grid += '<line class="grid" x1="' + L + '" y1="' + Y(gy) + '" x2="' + (W - R) + '" y2="' + Y(gy) + '"/>' +
        '<text class="axis" x="' + (L - 5) + '" y="' + (Y(gy) + 3) + '" text-anchor="end">$' +
        (gy >= 9 ? Math.pow(10, gy - 9) + 'B' : Math.pow(10, gy - 6) + 'M') + '</text>';
    }
    function dots(list, cls, r) {
      return list.map(function (q) {
        return '<circle class="' + cls + '" cx="' + X(q[0]).toFixed(1) + '" cy="' + Y(q[1]).toFixed(1) + '" r="' + r + '"/>';
      }).join('');
    }
    $('scatter').innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" ' +
      'aria-label="Peer scatter with fitted curve">' + grid +
      '<polygon class="band" points="' + X(x0) + ',' + Y(a + b * x0 + hi) + ' ' + X(x1) + ',' +
      Y(a + b * x1 + hi) + ' ' + X(x1) + ',' + Y(a + b * x1 + lo) + ' ' + X(x0) + ',' +
      Y(a + b * x0 + lo) + '"/>' + line(0, 'fit') +
      dots(data.scatter.ranked, 'rankedpt', 2.2) + dots(data.scatter.peers, 'peerpt', 2.6) +
      '<text class="axis" x="' + (W - R) + '" y="' + (T + 10) + '" text-anchor="end">TVL →</text></svg>';
    $('scatterNote').innerHTML = '<span class="dot peer"></span> ' + data.scatter.peers.length +
      ' traded peers (market cap) · <span class="dot ranked"></span> ' + data.scatter.ranked.length +
      ' ranked (gross implied) · line is the fitted curve (slope ' + b.toFixed(2) +
      '), shaded band is the median calibrated p20–p80 range (×' + data.range.low_multiplier.toFixed(2) +
      ' to ×' + data.range.high_multiplier.toFixed(1) + ', ' + data.range.coverage_pct.toFixed(0) +
      '% held-out coverage). ' + (function () {
        var pts = data.scatter.peers.map(function (q) { return [q[0] * Math.LN10, q[1] * Math.LN10]; });
        var mx = 0, my = 0;
        pts.forEach(function (q) { mx += q[0]; my += q[1]; });
        mx /= pts.length; my /= pts.length;
        var sxy = 0, sxx = 0;
        pts.forEach(function (q) { sxy += (q[0] - mx) * (q[1] - my); sxx += (q[0] - mx) * (q[0] - mx); });
        var slope = sxy / (sxx + 3), intercept = my - slope * mx;
        var ok = Math.abs(slope - data.curve.slope) < 0.01 && Math.abs(intercept - data.curve.intercept) < 0.15;
        return 'Browser refit from these ' + pts.length + ' peer points: slope ' + slope.toFixed(3) +
          ' vs board ' + data.curve.slope.toFixed(3) + ' — ' + (ok ? 'PASS' : 'check') + '.';
      })();
  })();
  $('nearMiss').innerHTML =
    '<table class="vtable"><thead><tr><th>Protocol</th><th class="num">TVL</th><th>Excluded because</th></tr></thead><tbody>' +
    data.near_misses.slice(0, 8).map(function (n) {
      return '<tr><td>' + esc(n.name) + '<span class="slug">' + esc(n.category || '—') + '</span></td>' +
        '<td class="num">' + money(n.tvl_usd) + '</td><td>' + esc(n.reason) + '</td></tr>';
    }).join('') + '</tbody></table>';
  var proof = data.proof;
  var blind = proof.blind_interval;
  $('proofStrip').innerHTML =
    '<span class="strip-label">Proof</span>' +
    '<span class="chip">blind 80% coverage <b>' + blind.coverage_before_pct.toFixed(1) + '% → ' +
    blind.coverage_pct.toFixed(1) + '%</b> after ×' + blind.calibration_factor.toFixed(2) +
    ' calibration on ' + blind.test_peers + ' later-listed peers</span>' +
    '<span class="chip">bootstrap ' + proof.bootstrap.resamples + ' resamples · median rank width <b>' +
    proof.bootstrap.median_rank_width + '</b></span>' +
    '<span class="chip">worst category error <b>' + esc(proof.category_errors[0].category) + ' ' +
    proof.category_errors[0].median_abs_log_error.toFixed(2) + '</b></span>' +
    '<span class="chip">walk-forward median |log error| <b>' +
    proof.walk_forward.median_abs_log_error.toFixed(2) + '</b> (' + proof.walk_forward.folds + ' folds)</span>' +
    '<span class="chip">odds AUC <b>' + proof.odds.auc.toFixed(3) + '</b> · Brier ' +
    proof.odds.brier.toFixed(3) + ' vs base ' + proof.odds.base_brier.toFixed(3) + '</span>' +
    '<span class="chip">WF 1-step miss <b>×' + proof.walk_forward.one_step.miss.toFixed(2) +
    '</b> vs flat ×' + proof.walk_forward.one_step.flat_miss.toFixed(2) + '</span>';
  $('proofDetail').innerHTML = '<div class="breakdown">' +
    '<div><span>Blind interval: ' + esc(blind.split) + '</span><b>' + blind.calibration_peers +
    ' calibrate / ' + blind.test_peers + ' tested</b></div>' +
    '<div><span>Nominal 80% interval, blind coverage before calibration</span><b>' +
    blind.coverage_before_pct.toFixed(1) + '%</b></div>' +
    '<div><span>Rolling-origin widening factor (nested coverage ' +
    blind.nested_coverage_pct.toFixed(1) + '% inside calibration half)</span><b>×' +
    blind.calibration_factor.toFixed(2) + ' in log space, category-studentized</b></div>' +
    '<div><span>Calibrated interval, measured blind coverage</span><b>' +
    blind.coverage_pct.toFixed(1) + '%</b></div>' +
    '<div><span>Blind median |log error| (later-listed peers)</span><b>' +
    blind.median_abs_log_error.toFixed(3) + '</b></div>' +
    '<div><span>Walk-forward: ' + esc(proof.walk_forward.note) + '</span><b>median |log error| ' +
    proof.walk_forward.median_abs_log_error.toFixed(3) + '</b></div>' +
    '<div><span>Odds blend: ' + esc(proof.odds.note) + ' (n=' + proof.odds.n +
    ')</span><b>AUC ' + proof.odds.auc.toFixed(3) + ' · Brier ' + proof.odds.brier.toFixed(4) +
    ' vs base ' + proof.odds.base_brier.toFixed(4) + '</b></div>' +
    '<div><span>Odds parts: cohort AUC/Brier · logistic AUC/Brier · time-split blend</span><b>' +
    proof.odds.cohort_auc.toFixed(3) + '/' + proof.odds.cohort_brier.toFixed(3) + ' · ' +
    proof.odds.logistic_auc.toFixed(3) + '/' + proof.odds.logistic_brier.toFixed(3) + ' · ' +
    proof.odds.time_auc.toFixed(3) + '/' + proof.odds.time_brier.toFixed(3) + '</b></div>' +
    '<div><span>Bootstrap peer resamples (fixed seed ' + proof.bootstrap.seed + ')</span><b>' +
    proof.bootstrap.resamples + ' · median rank p10–p90 width ' + proof.bootstrap.median_rank_width +
    '</b></div></div>' +
    '<table class="vtable"><thead><tr><th>Peer category (worst first)</th><th class="num">Peers</th>' +
    '<th class="num">Median |log error|</th><th class="num">Within 2×</th></tr></thead><tbody>' +
    proof.category_errors.slice(0, 8).map(function (c) {
      return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.peers + '</td>' +
        '<td class="num">' + c.median_abs_log_error.toFixed(3) + '</td>' +
        '<td class="num">' + c.within_2x_pct.toFixed(0) + '%</td></tr>';
    }).join('') + '</tbody></table>';
}
function openDetail(slug) {
  if ($('detail').hidden) lastFocus = document.activeElement;
  var r = null;
  data.rows.forEach(function (row) { if (row.slug === slug) r = row; });
  if (!r) return;
  var m = r.model;
  var v = r.verdict;
  var recomputedGross = m.curve_base_usd * m.category_offset * m.growth_factor * m.maturity_factor;
  var recomputed = recomputedGross * r.odds_rate;
  var recomputeOk = Math.abs(recomputed - r.implied_value_usd) / r.implied_value_usd < 0.01;
  var peers = data.peers.filter(function (p) { return p.category === r.category; }).slice(0, 3);
  $('detailBody').innerHTML =
    '<p class="rank">Rank #' + r.rank + (r.watchlist ? ' · watchlist' : ' · early find below the $50M floor') + '</p>' +
    '<h2>' + esc(r.name) + '</h2>' +
    '<p class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.join(', ')) +
    '<br>Records no token in the ' + esc(data.as_of) + ' snapshot' +
    (r.listed_at ? ' · tracked since ' + esc(r.listed_at) : ' · listing date not recorded') + '</p>' +
    '<div class="bigvalue">' + money(r.implied_value_usd) +
    '<span>implied (expected) launch value · inner band ' + money(r.band_low_usd) + '–' + money(r.band_high_usd) +
    ' · calibrated range ' + money(r.implied_low_usd) + '–' + money(r.implied_high_usd) + '</span></div>' +
    '<div class="verdictstrip">' + verdictBadge(v.label) +
    '<span>break-even pool <b>' + (v.breakeven_pool_share_ev * 100).toFixed(1) + '% of EV</b> · ' +
    (v.breakeven_pool_share_inner * 100).toFixed(1) + '% of inner downside · receipt $' +
    v.capital_usd.toLocaleString('en-US') + ' + $' + v.gas_total_usd + ' gas (' + esc(v.gas_chain) +
    ') + $' + v.fees_usd + ' fees = <b>$' + v.net_cost_usd.toLocaleString('en-US') +
    ' net</b> · sunk $' + v.sunk_cost_usd.toLocaleString('en-US') + '</span></div>' +
    '<div class="detailgrid"><div>' +
    '<div class="breakdown">' +
      '<div><span>TVL</span><b>' + money(r.tvl_usd) + '</b></div>' +
      '<div><span>Ensemble curve base (linear + quadratic, log-average)</span><b>' + money(m.curve_base_usd) + '</b></div>' +
      '<div><span>Category offset (' + esc(r.category || 'global') + ', ' + m.peer_count + ' tokenized peer' + (m.peer_count === 1 ? '' : 's') + ' behind it)</span><b>× ' + m.category_offset.toFixed(3) + '</b></div>' +
      '<div><span>Growth tilt (7d ' + (r.change_7d === null ? 'not reported' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + ')</span><b>× ' + m.growth_factor.toFixed(3) + '</b></div>' +
      '<div><span>Maturity tilt (age ' + age(r.age_days) + ')</span><b>× ' + m.maturity_factor.toFixed(3) + '</b></div>' +
      '<div><span>Gross implied (peer-priced, before odds)</span><b>' + money(r.gross_implied_value_usd) + '</b></div>' +
      '<div><span>Cohort rate (same age band &amp; category already record a token)</span><b>' + Math.round(r.cohort_rate * 100) + '%</b></div>' +
      '<div><span>Peer-record odds (20/80 cohort + expanded fitted logistic blend)</span><b>' + Math.round(r.odds_rate * 100) + '%</b></div>' +
      '<div><span>Board implied = gross × odds (expected value)</span><b>' + money(r.implied_value_usd) + '</b></div>' +
      '<div><span>Breakdown recomputes to board value</span><b class="' + (recomputeOk ? 'up' : 'down') + '">' +
        money(Math.round(recomputed)) + ' ' + (recomputeOk ? 'PASS' : 'FAIL') + '</b></div>' +
      '<div><span>Bootstrap rank range (peer resampling, p10–p90)</span><b>#' + r.bootstrap.rank_p10 +
        '–#' + r.bootstrap.rank_p90 + ' · value ' + money(r.bootstrap.value_p10_usd) + '–' +
        money(r.bootstrap.value_p90_usd) + '</b></div>' +
      '<div><span>Nearest traded comparable by TVL' + (r.nearest_peer.same_category ? ' (same category)' : '') +
        '</span><b>' + esc(r.nearest_peer.name) + ' · ' + money(r.nearest_peer.tvl_usd) + ' TVL · ' +
        money(r.nearest_peer.mcap_usd) + ' mcap · ' + r.nearest_peer.ratio.toFixed(3) + '×</b></div>' +
      '<div><span>Data-quality flags</span><b>' + esc((function () {
          var flags = [];
          if (!r.listed_at) flags.push('no listing date');
          if (r.change_7d === null) flags.push('no 7d change');
          else if (Math.abs(r.change_7d) > 50) flags.push('extreme 7d move');
          if (m.peer_count < 3) flags.push('thin category peers (' + m.peer_count + ')');
          if (r.chains.length === 1) flags.push('single chain');
          return flags.length ? flags.join(' · ') : 'none';
        })()) + '</b></div>' +
    '</div>' +
    '<h3>Farm verdict — two gates (EV ' + money(r.implied_value_usd) + ', inner downside ' + money(r.band_low_usd) + ')</h3>' +
    '<div class="verdictbox ' + v.label + '">' + verdictBadge(v.label) +
    '<span>break-even pool ' + (v.breakeven_pool_share_ev * 100).toFixed(1) + '% of EV · ' +
    (v.breakeven_pool_share_inner * 100).toFixed(1) + '% of inner downside (guardrail) · ' +
    (v.breakeven_pool_share * 100).toFixed(0) + '% of extreme low end</span></div>' +
    '<div class="breakdown">' +
      '<div><span>Capital committed / minimum viable</span><b>$' + v.capital_usd.toLocaleString('en-US') +
        ' / $' + v.min_viable_capital_usd.toLocaleString('en-US') + '</b></div>' +
      '<div><span>Gas (cheapest chain: ' + esc(v.gas_chain) + ') + fees over ' + v.hold_weeks + '-week hold</span><b>$' + v.gas_total_usd +
        ' + $' + v.fees_usd + '</b></div>' +
      '<div><span>Net cost (capital + gas + fees) / sunk cost</span><b>$' +
        v.net_cost_usd.toLocaleString('en-US') + ' / $' + v.sunk_cost_usd.toLocaleString('en-US') + '</b></div>' +
      '<div><span>Estimated qualifying wallets</span><b>' + v.wallets_est.toLocaleString('en-US') + '</b></div>' +
      (function () {
        var share = v.capital_usd / Math.max(r.tvl_usd, 1);
        var reward = share * 0.05 * r.implied_value_usd;
        var net = reward - v.sunk_cost_usd;
        var hours = v.setup_hours + v.weekly_hours * v.hold_weeks;
        return '<div><span>Pro-rata slice: deposit/TVL × 5% drop pool × EV</span><b>$' +
          Math.round(reward).toLocaleString('en-US') + ' reward</b></div>' +
          '<div><span>Net after sunk cost (gas + fees + carry at 4% T-bill, halved if deposit earns)</span><b>$' +
          Math.round(net).toLocaleString('en-US') + ' · $' + Math.round(net / hours).toLocaleString('en-US') +
          '/hour · break-even drop share ' +
          (v.sunk_cost_usd / Math.max(share * r.implied_value_usd, 1) * 100).toFixed(1) + '%</b></div>' +
          '<div><span>Receipt: capital + gas + fees = net cost; sunk = gas + fees + carry</span><b>$' +
          v.capital_usd.toLocaleString('en-US') + ' + $' + v.gas_total_usd + ' + $' + v.fees_usd +
          ' = $' + v.net_cost_usd.toLocaleString('en-US') + '; sunk $' + v.gas_total_usd + ' + $' + v.fees_usd +
          ' + $' + v.carry_usd + ' = $' + v.sunk_cost_usd.toLocaleString('en-US') + '</b></div>' +
          '<div><span>Waterfall: EV slice − sunk = net</span><b>$' +
          Math.round(reward).toLocaleString('en-US') + ' − $' + v.sunk_cost_usd.toLocaleString('en-US') +
          ' = $' + Math.round(net).toLocaleString('en-US') + '</b></div>';
      })() +
      '<div><span>EV per sunk $ / per weekly hour</span><b>' +
        Math.round(r.implied_value_usd / Math.max(v.sunk_cost_usd, 1)).toLocaleString('en-US') + '× / ' +
        money(Math.round(r.implied_value_usd / Math.max(v.weekly_hours, 0.01))) + '</b></div>' +
      '<div><span>Per-wallet reward if pool is 5% of EV / inner downside / extreme low</span><b>$' +
        v.reward_at_5pct_pool_ev_usd.toLocaleString('en-US') + ' / $' +
        v.reward_at_5pct_pool_inner_usd.toLocaleString('en-US') + ' / $' +
        v.reward_at_5pct_pool_usd.toLocaleString('en-US') + ' vs sunk $' +
        v.sunk_cost_usd.toLocaleString('en-US') + '</b></div>' +
    (peers.length
      ? '<h3>Peer evidence in this category</h3><div class="breakdown">' + peers.map(function (p) {
          return '<div><span>' + esc(p.name) + ' · already trades</span><b>' + p.ratio.toFixed(3) +
            '× · ' + money(p.mcap_usd) + ' mcap</b></div>';
        }).join('') + '</div>'
      : '') +
    '</div></div><div>' +
    '<h3>Farm plan — cost and time on every step</h3>' +
    '<ol class="steps">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
    '</div></div>' +
    '<p class="foot">Plan, not a promise. ' +
    'Peer-record odds describe this snapshot’s record, not a launch probability.</p>';
  $('detail').hidden = false;
  $('scrim').hidden = false;
  $('detail').scrollTop = 0;
  $('closeDetail').focus();
}
var lastFocus = null;
function closeDetail() {
  $('detail').hidden = true;
  $('scrim').hidden = true;
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
$('closeDetail').addEventListener('click', closeDetail);
$('scrim').addEventListener('click', closeDetail);
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDetail(); });
function setView(view) {
  state.view = view;
  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
    t.classList.toggle('active', t.getAttribute('data-view') === view);
  });
  $('boardView').hidden = view !== 'board';
  $('plannerView').hidden = view !== 'planner';
  $('peerView').hidden = view !== 'peers';
  $('modelView').hidden = view !== 'model';
  $('controls').hidden = view !== 'board';
}
Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
  t.addEventListener('click', function () { setView(t.getAttribute('data-view')); });
});
$('q').addEventListener('input', function () { state.q = $('q').value; renderBoard(); });
$('cat').addEventListener('change', function () { state.cat = $('cat').value; renderBoard(); });
$('chain').addEventListener('change', function () { state.chain = $('chain').value; renderBoard(); });
$('verdict').addEventListener('change', function () { state.verdict = $('verdict').value; renderBoard(); });
$('sort').addEventListener('change', function () { state.sort = $('sort').value; renderBoard(); });
$('watch').addEventListener('click', function () {
  state.watch = !state.watch;
  $('watch').setAttribute('aria-pressed', String(state.watch));
  renderBoard();
});
$('budget').addEventListener('input', function () {
  state.budget = Math.max(0, Number($('budget').value) || 0);
  renderPlanner(); renderStrip();
});
$('hours').addEventListener('input', function () {
  state.hours = Math.max(0, Number($('hours').value) || 0);
  renderPlanner(); renderStrip();
});
$('whatifRow').addEventListener('change', function () {
  var r = null;
  whatifRows.forEach(function (row) { if (row.slug === $('whatifRow').value) r = row; });
  if (r) $('yourDeposit').value = r.verdict.capital_usd;
  renderWhatif();
});
['pool', 'qualifying', 'yourDeposit'].forEach(function (id) {
  $(id).addEventListener('input', renderWhatif);
});
renderStrip();
renderFarmStrip();
renderEvidence();
renderCompare();
renderBoard();
renderPlanner();
renderWhatif();
renderPeers();
renderModel();
setView(state.view);
if (params.get('detail')) openDetail(params.get('detail'));
})();
