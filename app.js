(function () {
'use strict';

// Fine-grained labels are grouped into at most 5 themes.
var THEMES = [
  { name: 'Feature requests and design', short: 'Feature requests', labels: ['Feature request or design'],
    sample: 'chart tools, stop-loss controls, family and portfolio views.', generic: 'requests for new tools and design changes.',
    action: 'Pick the most repeated feature request and share a date or a reason for not doing it.' },
  { name: 'App speed and orders', short: 'App speed and orders', labels: ['App slow or crashing', 'Orders and stop-loss'],
    sample: 'lag, crashes, stop-loss and target orders misfiring.', generic: 'lag, crashes and orders not going through.',
    action: 'Track order and stop-loss failures during market hours and publish a status banner when they spike.' },
  { name: 'Money, KYC and account', short: 'Money, KYC and account', labels: ['KYC and account changes', 'Withdrawal or money not credited', 'Wrong holdings or P&L', 'SIP, IPO and payments'],
    sample: 'late withdrawals and deposits, stuck KYC, wrong holdings.', generic: 'money movement, KYC, holdings and payments.',
    action: 'Show a withdrawal and deposit tracker with stage, expected date and next step.' },
  { name: 'Charges and fees', short: 'Charges and fees', labels: ['Charges and fees'],
    sample: '', generic: 'charges that are high, hidden or unclear.',
    action: 'Show brokerage, DP charges and taxes on the order screen before confirming.' },
  { name: 'Customer support', short: 'Customer support', labels: ['Customer support'],
    sample: '', generic: 'slow or unhelpful support.',
    action: 'Send every support ticket a status update and an expected resolution date.' }
];

// Used only for uploaded files that have no detail_label column. First match wins.
var RULES = [
  ['Charges and fees', /charge|\bfees?\b|brokerage|\bdp\b|deduct|\bgst\b|hidden/i],
  ['Withdrawal or money not credited', /withdraw|credited|deposit|refund/i],
  ['App slow or crashing', /slow|\blag|crash|\bhang|freez|loading|not opening|glitch/i],
  ['Orders and stop-loss', /stop.?loss|\border|execut|target/i],
  ['KYC and account changes', /\bkyc\b|account|log ?in|\botp\b|verification|nominee/i],
  ['Wrong holdings or P&L', /portfolio|holding|p&l|p\/l|balance/i],
  ['SIP, IPO and payments', /\bsip\b|\bipo\b|\bupi\b|payment|autopay|mandate/i],
  ['Customer support', /support|customer care|service|ticket|response/i],
  ['Feature request or design', /feature|\badd\b|option|chart|please|should|need|improve/i]
];
var POSITIVE = /good|great|best|nice|excellent|easy|love|superb|smooth/i;
var NEGATIVE = /\bnot\b|n't|bad|worst|issue|problem|error|fail|slow|crash|charge|unable|cannot|poor/i;

var SAMPLE_QUOTES = [
  "App hangs during trade execution, SL/Target orders don't trigger even after price hits.",
  'I requested a withdrawal 3 weeks ago, and while the app status says "Transaction Successful," the funds were never credited to my bank account.',
  'Whenever I sell stocks, the per-order charges and other deductions are not clearly displayed.'
];

var EXPLAINER = {
  title: 'What you pay when you sell shares on Groww (delivery)',
  bullets: [
    'Brokerage: ₹20 or 0.1% per executed order, whichever is lower, with a minimum of ₹5 (very small trades are capped at 2.5% of value).',
    'DP charge (Groww): ₹16.5 per sell transaction. It is ₹0 if the sell value is under ₹100.',
    'DP charge (depository): ₹3.5, or ₹3.25 for female account holders, on sell transactions.',
    'Taxes and exchange charges: STT, exchange and SEBI charges apply, and 18% GST is added where applicable.',
    'Intraday is different: there is no DP charge.',
    'Check your trade: your broker must send a contract note within 24 hours of the trade. Check your charges there.'
  ],
  sources: ['https://groww.in/pricing', 'https://www.sebi.gov.in/sebi_data/faqfiles/sep-2024/1727418208774.pdf'],
  checked: '24 Dec 2026'
};
var FEE_ISSUE = 'DP charge and other sell charges are not clear to users before they sell.';
var LOG_KEY = 'reviewPulseLog';

var state = null, approved = false;
var $ = function (id) { return document.getElementById(id); };

function parseCSV(text) {
  var rows = [], row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (var i = 0; i < text.length; i++) {
    var c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(function (r) { return r.some(function (v) { return v.trim() !== ''; }); });
}

function keywordLabel(text) {
  if (POSITIVE.test(text) && !NEGATIVE.test(text)) return 'Praise, no issue';
  for (var i = 0; i < RULES.length; i++) if (RULES[i][1].test(text)) return RULES[i][0];
  return 'Other';
}

function loadReviews(text) {
  var rows = parseCSV(text);
  if (rows.length < 2) throw new Error('The file has no reviews.');
  var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
  var d = head.indexOf('date'), r = head.indexOf('review'), l = head.indexOf('detail_label');
  if (d < 0 || r < 0) throw new Error('The file needs "date" and "review" columns.');
  var keyworded = 0;
  var list = rows.slice(1).map(function (x) {
    var review = (x[r] || '').trim(), label = l >= 0 ? (x[l] || '').trim() : '';
    if (!label) { label = keywordLabel(review); keyworded++; }
    return { date: new Date((x[d] || '').trim()), review: review, label: label };
  }).filter(function (x) { return x.review && !isNaN(x.date); });
  if (!list.length) throw new Error('No rows with a readable date (use YYYY-MM-DD) and review text.');
  var latest = list.reduce(function (m, x) { return Math.max(m, x.date.getTime()); }, 0);
  var cutoff = latest - 84 * 864e5;
  return { list: list.filter(function (x) { return x.date.getTime() >= cutoff; }), keyworded: keyworded };
}

var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtShort(date) { return date.getUTCDate() + ' ' + MONTHS[date.getUTCMonth()]; }
function fmt(date) { return fmtShort(date) + ' ' + date.getUTCFullYear(); }

function analyse(list, isSample) {
  var themes = THEMES.map(function (t) {
    return { def: t, items: list.filter(function (x) { return t.labels.indexOf(x.label) >= 0; }) };
  }).sort(function (a, b) { return b.items.length - a.items.length; });
  var top = themes.slice(0, 3).filter(function (t) { return t.items.length; });
  var charges = list.filter(function (x) { return x.label === 'Charges and fees'; });
  var unclear = charges.filter(function (x) { return /hidden|not (clearly |properly )?(shown|showing|displayed|explained)|not showing|not clear|unclear|confus|deduct|\bdp\b/i.test(x.review); });
  var sellSide = unclear.filter(function (x) { return /\bdp\b|\bsell|\bsold|deduct/i.test(x.review); });

  var quotes = [];
  if (isSample) {
    quotes = SAMPLE_QUOTES.filter(function (q) {
      return list.some(function (x) { return x.review.indexOf(q) >= 0; });
    });
  } else {
    top.forEach(function (t) {
      var pick = t.items.filter(function (x) { return x.review.length >= 50 && x.review.length <= 220; })[0] || t.items[0];
      var q = pick.review.replace(/\s+/g, ' ');
      quotes.push(q.length > 160 ? q.slice(0, 157).replace(/\s+\S*$/, '') + '...' : q);
    });
  }
  var dates = list.map(function (x) { return x.date.getTime(); });
  return {
    total: list.length, themes: themes, top: top, quotes: quotes, isSample: isSample,
    charges: charges.length, unclear: unclear.length, hasSellIssue: sellSide.length > 0,
    from: new Date(Math.min.apply(null, dates)), to: new Date(Math.max.apply(null, dates))
  };
}

function buildPulse(a) {
  var inThemes = a.themes.reduce(function (n, t) { return n + t.items.length; }, 0);
  var lines = ['Groww weekly product pulse', 'Play Store reviews, ' + fmtShort(a.from) + ' to ' + fmt(a.to) + ' (' + a.total + ' reviews)', '', 'Themes'];
  a.themes.forEach(function (t, i) { lines.push((i + 1) + '. ' + t.def.name + ': ' + t.items.length); });
  lines.push('', 'The other ' + (a.total - inThemes) + ' are praise or broad comments.', '', 'Top 3');
  a.top.forEach(function (t) { lines.push('- ' + t.def.short + ': ' + ((a.isSample && t.def.sample) || t.def.generic)); });
  lines.push('', 'Quotes');
  a.quotes.forEach(function (q) { lines.push('- "' + q + '" (a Groww user)'); });
  lines.push('', 'Key observation');
  lines.push(a.isSample ? 'The most painful problems hit when money is moving: placing an order, exiting a trade or withdrawing.'
    : (a.top.length ? a.top[0].def.name + ' is the biggest theme, with ' + a.top[0].items.length + ' of ' + a.total + ' reviews.' : 'No clear theme.'));
  lines.push('', 'Action ideas');
  var actions = a.isSample
    ? [THEMES[1].action, THEMES[2].action, THEMES[3].action]
    : a.top.map(function (t) { return t.def.action; });
  actions.forEach(function (x, i) { lines.push((i + 1) + '. ' + x); });
  return lines.join('\n');
}

function el(tag, text, cls) {
  var e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

function explainerText() {
  if (!state.hasSellIssue) return 'No checked explainer for this fee issue yet.';
  return [EXPLAINER.title].concat(EXPLAINER.bullets.map(function (b) { return '- ' + b; }))
    .concat(['', 'Sources'], EXPLAINER.sources.map(function (s) { return '- ' + s; }), ['', 'Last checked: ' + EXPLAINER.checked]).join('\n');
}
function subject() { return 'Weekly Product Pulse + Customer Clarification - DP charge'; }
function body() {
  return ['Hi,', '', 'Weekly product pulse', '', $('pulse').value, '', 'Fee explanation (support snippet)', '', explainerText()].join('\n');
}

function wordCount() {
  var n = $('pulse').value.split(/\s+/).filter(function (w) { return /[A-Za-z0-9]/.test(w); }).length;
  $('words').textContent = '(' + n + ' words, limit 250)';
  return n;
}

function setApproved(on) {
  approved = on;
  ['append', 'gmail', 'mailto'].forEach(function (id) { $(id).disabled = !on; });
  $('approval').textContent = on ? 'Approved on ' + new Date().toLocaleString('en-GB') : 'Not approved';
  $('approval').className = on ? 'ok' : '';
}

function refresh() {
  var n = wordCount();
  $('approve').disabled = !state.hasSellIssue || n > 250 || n === 0;
  $('email').textContent = 'Subject: ' + subject() + '\n\n' + body();
}

function render() {
  var tbody = $('themes').querySelector('tbody');
  tbody.textContent = '';
  state.themes.forEach(function (t, i) {
    var tr = el('tr', undefined, i < 3 ? 'top' : '');
    tr.append(el('td', t.def.name), el('td', String(t.items.length)), el('td', i < 3 ? 'Top 3' : ''));
    tbody.append(tr);
  });
  var inThemes = state.themes.reduce(function (n, t) { return n + t.items.length; }, 0);
  $('rest').textContent = 'The other ' + (state.total - inThemes) + ' of ' + state.total + ' reviews are praise, broad comments or outside these themes.';
  $('quotes').textContent = '';
  state.quotes.forEach(function (q) { $('quotes').append(el('blockquote', q)); });
  $('fee').textContent = (state.hasSellIssue ? FEE_ISSUE : 'No confusion about DP or sell charges was found in this file, so approval is locked.') +
    ' ' + state.charges + ' reviews are about charges, and ' + state.unclear + ' of them say a charge was hidden, unclear or deducted.';

  $('pulse').value = buildPulse(state);

  var box = $('explainer');
  box.textContent = '';
  if (state.hasSellIssue) {
    box.append(el('h3', EXPLAINER.title));
    var ul = el('ul');
    EXPLAINER.bullets.forEach(function (b) { ul.append(el('li', b)); });
    box.append(ul);
    var p = el('p', 'Sources: ');
    EXPLAINER.sources.forEach(function (s, i) {
      var a = el('a', i === 0 ? 'Groww pricing' : 'SEBI investor FAQ');
      a.href = s; a.target = '_blank'; a.rel = 'noopener';
      p.append(a, i === 0 ? ' and ' : '');
    });
    box.append(p, el('p', 'Last checked: ' + EXPLAINER.checked, 'muted'));
  } else box.append(el('p', 'No checked explainer for this fee issue yet.', 'muted'));

  $('results').hidden = false;
  setApproved(false);
  refresh();
}

function run(text, isSample) {
  try {
    var data = loadReviews(text);
    state = analyse(data.list, isSample);
    render();
    $('status').textContent = state.total + ' reviews analysed. ' + (data.keyworded
      ? data.keyworded + ' rows had no label, so they were sorted by simple keyword rules. Check them before relying on the counts.'
      : 'Using the labels in the file.' + (isSample ? ' These were made by AI, one main issue per review.' : ''));
  } catch (e) {
    $('results').hidden = true;
    $('status').textContent = e.message;
  }
}

function readLog() {
  try { return JSON.parse(localStorage.getItem(LOG_KEY)) || []; } catch (e) { return []; }
}
function showLog() {
  var log = readLog();
  $('log').textContent = log.length ? JSON.stringify(log, null, 2) : 'No entries yet.';
}

$('useSample').addEventListener('click', function () {
  $('status').textContent = 'Loading...';
  fetch('data/reviews.csv').then(function (r) {
    if (!r.ok) throw new Error('Could not load the sample file.');
    return r.text();
  }).then(function (t) { run(t, true); }).catch(function (e) { $('status').textContent = e.message; });
});
$('file').addEventListener('change', function (e) {
  var f = e.target.files[0];
  if (f) f.text().then(function (t) { run(t, false); });
});
$('pulse').addEventListener('input', function () { setApproved(false); refresh(); });
$('approve').addEventListener('click', function () { setApproved(true); });
$('append').addEventListener('click', function () {
  if (!approved) return;
  var log = readLog();
  log.push({
    date: new Date().toISOString().slice(0, 10),
    top_themes: state.top.map(function (t) { return t.def.name + ' (' + t.items.length + ')'; }),
    weekly_pulse: $('pulse').value,
    identified_fee_issue: FEE_ISSUE,
    explanation_bullets: EXPLAINER.bullets,
    source_links: EXPLAINER.sources
  });
  try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); showLog(); }
  catch (e) { $('log').textContent = 'This browser blocked saving.\n' + JSON.stringify(log, null, 2); }
});
$('gmail').addEventListener('click', function () {
  if (!approved) return;
  window.open('https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent(subject()) + '&body=' + encodeURIComponent(body()), '_blank', 'noopener');
});
$('mailto').addEventListener('click', function () {
  if (!approved) return;
  location.href = 'mailto:?subject=' + encodeURIComponent(subject()) + '&body=' + encodeURIComponent(body());
});
$('download').addEventListener('click', function () {
  var a = el('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(readLog(), null, 2)], { type: 'application/json' }));
  a.download = 'notes-log.json';
  a.click();
  URL.revokeObjectURL(a.href);
});
$('clear').addEventListener('click', function () {
  if (window.confirm('Clear the notes log in this browser?')) { localStorage.removeItem(LOG_KEY); showLog(); }
});

showLog();
$('useSample').click();
})();
