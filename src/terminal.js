import './terminal.css';
import { ambiguousDemoPayoutCSV, ambiguousDemoSalesCSV, asCSV, importPair, money, parseAmount, reconcile, samplePayoutCSV, sampleSalesCSV } from './ledger.js';

const storageKey = 'settleform.workspace.v1';
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const sampleData = () => importPair(sampleSalesCSV, samplePayoutCSV);
const workspace = (data, label) => ({ data, label, reviews: [], adjustments: [] });
let state, dialog, batchId, view = 'summary', message = '', error = '';
let activeLine, uploadBusy = false, previousOverflow = '';

function load() {
  if (state) return;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.sample?.data && saved[saved.active]?.data) {
      reconcile(saved[saved.active].data, saved[saved.active].reviews, saved[saved.active].adjustments);
      state = saved;
      return;
    }
  } catch { /* Unavailable storage still permits an in-memory session. */ }
  state = { active: 'sample', sample: workspace(sampleData(), 'Demo workspace') };
}

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); }
  catch { message = 'Your browser could not save this session. Export the report before closing this tab.'; }
}

function download(filename, content) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const icons = {
  upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  file: '<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6"/>',
  check: '<path d="m4 12 5 5L20 6"/>'
};
const icon = name => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const button = (text, action, glyph = '', primary = false) => `<button type="button" class="sf-button ${primary ? 'sf-primary' : ''}" data-act="${action}">${glyph ? icon(glyph) : ''}${text}</button>`;
const feedback = () => `${message ? `<p class="sf-message" role="status">${escape(message)}</p>` : ''}${error ? `<p class="sf-error" role="alert">${escape(error)}</p>` : ''}`;
const formFeedback = () => '<p class="sf-error" data-form-error role="alert" hidden></p>';
const hint = (term, content) => `<div class="sf-sum-row"><span>${term}</span><b>${content}</b></div>`;
const selectedWorkspace = () => state[state.active];
const statusLabel = batch => batch.pending ? 'Needs matching' : batch.difference > 0 ? 'Shortfall' : batch.difference < 0 ? 'Overage' : 'Balanced';

function header() {
  return `<header class="sf-head"><div class="sf-identity"><svg class="sf-emblem" viewBox="0 0 36 36" aria-hidden="true"><use href="#mark"/></svg><b>Settleform</b><span class="sf-headline">/ &nbsp; ${escape(selectedWorkspace().label)}</span></div><button type="button" class="sf-close" data-act="close" aria-label="Close workspace">${icon('close')}</button></header>`;
}

function toolbar(title, intro, controls) {
  return `<div class="sf-top"><div><h2 id="sf-title" tabindex="-1">${title}</h2><p class="sf-intro">${intro}</p></div><div class="sf-actions">${controls}</div></div>`;
}

function reviewLog(current, batch) {
  const entries = [
    ...current.reviews.filter(r => batch.entries.some(e => e.line.id === r.line)).map(r => ({ ...r, what: `Linked ${r.line} to ${r.record}` })),
    ...current.adjustments.filter(r => r.batch === batch.id).map(r => ({ ...r, what: `${r.amount < 0 ? 'Deduction' : 'Credit'} · ${money(Math.abs(r.amount))}` }))
  ].sort((a, b) => b.at.localeCompare(a.at));
  if (!entries.length) return '';
  return `<section class="sf-card"><h3>Review history</h3><ul class="sf-log">${entries.map(item => `<li><span><b>${escape(item.what)}</b><small>${escape(item.reason)}</small></span><time>${escape(new Date(item.at).toLocaleString())}</time></li>`).join('')}</ul></section>`;
}

function ledgerTable(batch) {
  return `<section class="sf-card sf-ledger"><div class="sf-sectionhead"><div><h3>Statement lines</h3><p>Provider entries and their merchant-side matches.</p></div><span class="sf-tag">${batch.entries.length} lines</span></div>
    <div class="sf-scroll" tabindex="0" aria-label="Statement lines table"><table><thead><tr><th>Reference</th><th>Type</th><th>Merchant record</th><th>Amount</th><th>Status</th></tr></thead>
    <tbody>${batch.entries.map(({ line, status, record }) => `<tr><td><b>${escape(line.ref || line.id)}</b><small>${escape(line.date)}</small></td><td>${escape(line.type)}</td><td>${escape(record?.id || '—')}</td><td class="sf-num">${money(line.amount)}</td><td>${status === 'Review' ? `<button class="sf-inline" type="button" data-line="${escape(line.id)}">Review ↗</button>` : `<span class="sf-state ${record ? 'is-match' : ''}">${escape(status)}</span>`}</td></tr>`).join('')}</tbody></table></div></section>`;
}

function summary(current, report, batch) {
  const batchOptions = report.batches.map(b => `<option value="${escape(b.id)}" ${b.id === batch.id ? 'selected' : ''}>${escape(b.id)}</option>`).join('');
  const stats = [
    ['Expected payout', money(batch.expected), batch.pending ? 'Provisional · open matches' : 'After refunds and fees'],
    ['Reported payout', money(batch.reported), 'Provider statement'],
    ['Difference', money(Math.abs(batch.difference)), statusLabel(batch)]
  ];
  return toolbar('Payout reconciliation', 'Trace a settlement from individual sales to its final payout.', button('Import CSVs', 'import', 'upload') + button('Export report', 'export', 'download', true))
    + feedback() + `<div class="sf-batch"><label>Settlement batch <select data-batch>${batchOptions}</select></label>
    ${state.imported ? `<button class="sf-text" data-act="switch" type="button">Open ${state.active === 'sample' ? 'imported workspace' : 'demo workspace'} ↗</button>` : '<span class="sf-tag">INR</span>'}</div>
    <div class="sf-stats">${stats.map(([title, value, detail], i) => `<div class="sf-stat ${i === 2 ? 'sf-delta' : ''}"><span>${title}</span><strong>${value}</strong><small>${detail}</small></div>`).join('')}</div>
    <div class="sf-layout"><div>${ledgerTable(batch)}</div><section class="sf-card sf-bridge"><h3>Payout breakdown</h3>
    ${hint('Matched sales', money(batch.sales))}${hint('Refunds', '− ' + money(batch.refunds))}${hint('Fees', '− ' + money(batch.fees))}
    ${batch.adjustment !== 0 ? hint('Adjustments', money(batch.adjustment)) : ''}${hint('Expected', money(batch.expected))}
    ${button('Record adjustment', 'adjust')}</section></div>
    ${report.unassigned.length ? `<details class="sf-unassigned"><summary>${report.unassigned.length} unassigned merchant record${report.unassigned.length === 1 ? '' : 's'} across all batches</summary><ul>${report.unassigned.map(r => `<li>${escape(r.id)} · ${escape(r.type)} · ${money(r.amount)} · ${escape(r.ref || 'Missing reference')}</li>`).join('')}</ul><p>Check the source files for missing statement lines or transactions settling in another period.</p></details>` : ''}
    ${reviewLog(current, batch)}`;
}

function importView() {
  const panels = [
    ['sales', 'Sales ledger', 'Merchant sales and refunds', 'record_id, date, reference, type, amount'],
    ['payout', 'Payout report', 'Provider settlement statement', 'line_id, batch_id, date, reference, type, amount']
  ];
  return toolbar('Import settlement files', 'Choose an INR sales ledger and its corresponding provider report.', button('Back to report', 'summary', 'back')) + feedback() +
    `<form data-form="import" class="sf-form">
    <div class="sf-filepair">${panels.map(([key, label, detail, cols]) => `<div class="sf-card sf-upload">${icon('file')}<h3><label for="sf-${key}">${label} CSV</label></h3><p>${detail}</p><input id="sf-${key}" type="file" name="${key}" required accept=".csv,text/csv,text/plain"><p class="sf-cols">${cols}</p><button class="sf-text" data-act="template-${key}" type="button">${icon('download')} Download ${label.toLowerCase()} example</button></div>`).join('')}</div>
    <details class="sf-unassigned"><summary>CSV format and matching rules</summary><p>Use dates in YYYY-MM-DD format and unsigned INR amounts, such as 125.50. Sales types are sale and refund. Payout types are sale, refund, fee and payout. Each batch needs one payout row. Use a stable, unique ID for each row. Matching uses the same type, reference and amount. Leave unknown references empty for review.</p></details>
    <p class="sf-note">Files are processed in this browser. Importing a new pair replaces the imported workspace. Re-importing identical records preserves review decisions.</p>${formFeedback()}
    <div class="sf-actions"><button class="sf-button sf-primary" type="submit">${icon('upload')} Reconcile files</button><button class="sf-button" type="button" data-act="demo-ambiguous">Load ambiguous ₹150 pair demo</button></div></form>`;
}

function adjustmentView(batch) {
  return toolbar('Record adjustment', 'Attach a documented deduction or credit to this settlement.', button('Back to report', 'summary', 'back'))
    + `<form class="sf-card sf-form sf-narrow" data-form="adjust"><div class="sf-sectionhead"><h3>${escape(batch.id)}</h3><span class="sf-tag">${statusLabel(batch)} · ${money(Math.abs(batch.difference))}</span></div>
    <div class="sf-fieldrow"><label>Adjustment type<select name="direction"><option value="-1">Deduction</option><option value="1" ${batch.difference < 0 ? 'selected' : ''}>Credit</option></select></label><label>Amount (INR)<input name="amount" inputmode="decimal" placeholder="0.00" required></label></div>
    <label>Evidence or reason<textarea name="reason" maxlength="300" rows="3" placeholder="Document reference and reason for this adjustment" required></textarea></label>${formFeedback()}
    <button class="sf-button sf-primary" type="submit">${icon('check')} Save adjustment</button></form>`;
}

function matchView(entry) {
  return toolbar('Review transaction', 'Confirm a match only when the source records support it.', button('Back to report', 'summary', 'back'))
    + `<form class="sf-card sf-form sf-narrow" data-form="match"><h3>${escape(entry.line.id)} · ${money(entry.line.amount)}</h3><p class="sf-note">Provider ${escape(entry.line.type)} on ${escape(entry.line.date)} · ${escape(entry.line.ref || 'Missing reference')}</p>
    ${entry.options.length ? `<label>Merchant record<select name="record" required><option value="">Choose a record</option>${entry.options.map(r => `<option value="${escape(r.id)}">${escape(r.id)} · ${escape(r.date)} · ${escape(r.ref || 'Missing reference')} · ${money(r.amount)}</option>`).join('')}</select></label><label>Evidence or reason<textarea name="reason" maxlength="300" rows="3" required placeholder="What confirms this match?"></textarea></label>${formFeedback()}<button class="sf-button sf-primary" type="submit">Confirm match</button>`
    : '<p class="sf-message">No available merchant record has a compatible reference or amount. Check the source files, then import a corrected pair.</p>'}</form>`;
}

function render(focusTitle = false) {
  const current = selectedWorkspace(), report = reconcile(current.data, current.reviews, current.adjustments);
  const batch = report.batches.find(b => b.id === batchId) || report.batches[0];
  batchId = batch.id;
  const line = report.pending.find(item => item.line.id === activeLine);
  const content = view === 'import' ? importView() : view === 'adjust' ? adjustmentView(batch) : view === 'match' && line ? matchView(line) : summary(current, report, batch);
  dialog.innerHTML = header() + `<main class="sf-main">${content}</main>`;
  if (focusTitle) {
    dialog.scrollTop = 0;
    dialog.querySelector('#sf-title')?.focus({ preventScroll: true });
  }
}

function exportReport() {
  const current = selectedWorkspace(), report = reconcile(current.data, current.reviews, current.adjustments);
  const rows = [['batch', 'section', 'line_or_record_id', 'reference', 'type', 'amount_inr', 'merchant_id', 'status_or_evidence', 'reviewed_at']];
  for (const batch of report.batches) {
    for (const key of ['sales', 'refunds', 'fees', 'adjustment', 'expected', 'reported', 'difference'])
      rows.push([batch.id, 'summary', '', '', key, batch[key] / 100, '', statusLabel(batch)]);
    for (const { line, record, status } of batch.entries) rows.push([batch.id, 'statement', line.id, line.ref, line.type, line.amount / 100, record?.id, status]);
    for (const a of current.adjustments.filter(a => a.batch === batch.id)) rows.push([batch.id, 'adjustment', '', '', 'adjustment', a.amount / 100, '', a.reason, a.at]);
    for (const r of current.reviews.filter(r => batch.entries.some(e => e.line.id === r.line))) rows.push([batch.id, 'review', r.line, '', '', '', r.record, r.reason, r.at]);
  }
  for (const row of report.unassigned) rows.push(['', 'unassigned', row.id, row.ref, row.type, row.amount / 100, '', 'No statement match']);
  download('settleform-reconciliation.csv', asCSV(rows));
}

function onClick(event) {
  const target = event.target.closest('button');
  if (!target) return;
  const action = target.dataset.act;
  if (action === 'close') { dialog.close(); return; }
  if (action === 'export') { exportReport(); return; }
  if (action?.startsWith('template-')) {
    const sales = action === 'template-sales';
    download(sales ? 'sales-ledger.csv' : 'payout-report.csv', sales ? sampleSalesCSV : samplePayoutCSV);
    return;
  }
  error = ''; message = '';
  if (target.dataset.line) { activeLine = target.dataset.line; view = 'match'; }
  else if (action === 'demo-ambiguous') {
    const data = importPair(ambiguousDemoSalesCSV, ambiguousDemoPayoutCSV);
    const same = state.imported && JSON.stringify(data) === JSON.stringify(state.imported.data);
    if (!same) state.imported = workspace(data, 'Ambiguous pair demo');
    state.active = 'imported';
    batchId = undefined;
    view = 'summary';
    message = same ? 'Ambiguous pair demo is already loaded. Review decisions were preserved.' : 'Loaded ambiguous ₹150 pair demo. LINE-A requires manual match confirmation.';
    persist();
  } else if (action === 'switch') {
    state.active = state.active === 'sample' ? 'imported' : 'sample';
    batchId = undefined;
    persist();
  } else if (['summary', 'import', 'adjust'].includes(action)) view = action;
  else return;
  render(true);
}

async function onSubmit(event) {
  event.preventDefault();
  if (uploadBusy) return;
  const form = event.target, fields = new FormData(form), current = selectedWorkspace(), submit = form.querySelector('[type="submit"]');
  error = ''; message = '';
  try {
    if (form.dataset.form === 'import') {
      const sales = fields.get('sales'), payout = fields.get('payout');
      if (sales.size + payout.size > 1500000) throw new Error('Choose CSVs totaling 1.5 MB or less per import.');
      uploadBusy = true;
      submit.disabled = true;
      const [a, b] = await Promise.all([sales.text(), payout.text()]);
      const data = importPair(a, b);
      const same = state.imported && JSON.stringify(data) === JSON.stringify(state.imported.data);
      if (!same) state.imported = workspace(data, 'Imported workspace');
      state.active = 'imported';
      batchId = undefined;
      message = same ? 'These records are already imported. Totals and review decisions were preserved.' : `Imported ${data.sales.length} merchant records and ${data.lines.length} statement lines.`;
    } else {
      const reason = String(fields.get('reason') || '').trim();
      if (!reason) throw new Error('Add evidence or a reason before saving.');
      const at = new Date().toISOString();
      if (form.dataset.form === 'adjust') {
        const amount = parseAmount(fields.get('amount'));
        if (!amount) throw new Error('Enter an amount greater than zero.');
        current.adjustments.push({ batch: batchId, amount: amount * Number(fields.get('direction')), reason, at });
        message = 'Adjustment recorded. The payout breakdown has been recalculated.';
      } else {
        const record = fields.get('record');
        const entry = reconcile(current.data, current.reviews, current.adjustments).pending.find(e => e.line.id === activeLine);
        if (!entry?.options.some(row => row.id === record)) throw new Error('Choose an available merchant record.');
        current.reviews.push({ line: activeLine, record, reason, at });
        message = 'Match confirmed and recorded in review history.';
      }
    }
    persist();
    view = 'summary';
    render(true);
  } catch (err) {
    const alert = form.querySelector('[data-form-error]');
    if (alert) { alert.hidden = false; alert.textContent = err.message; }
  } finally { uploadBusy = false; if (submit) submit.disabled = false; }
}

export function openTerminal({ sample = false, ambiguous = false } = {}) {
  load();
  if (ambiguous) {
    const data = importPair(ambiguousDemoSalesCSV, ambiguousDemoPayoutCSV);
    const same = state.imported && JSON.stringify(data) === JSON.stringify(state.imported.data);
    if (!same) state.imported = workspace(data, 'Ambiguous pair demo');
    state.active = 'imported';
    batchId = undefined;
    persist();
  } else if (sample) {
    state.active = 'sample';
    batchId = undefined;
  }
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'sf-terminal';
    dialog.setAttribute('aria-labelledby', 'sf-title');
    document.body.append(dialog);
    dialog.addEventListener('click', onClick);
    dialog.addEventListener('submit', onSubmit);
    dialog.addEventListener('change', event => {
      if (event.target.matches('[data-batch]')) {
        batchId = event.target.value;
        message = ''; render(); dialog.querySelector('[data-batch]')?.focus();
      }
    });
    dialog.addEventListener('close', () => { document.documentElement.style.overflow = previousOverflow; });
  }
  if (dialog.open) return;
  message = ''; error = ''; view = 'summary';
  render();
  previousOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';
  dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector('#sf-title')?.focus({ preventScroll: true });
}
