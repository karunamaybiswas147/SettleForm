export const sampleSalesCSV = `record_id,date,reference,type,amount
S-001,2026-10-05,PAY-2041,sale,550.00
S-002,2026-10-05,PAY-2042,sale,300.00
S-003,2026-10-05,PAY-2043,sale,150.00
R-001,2026-10-06,REF-2042,refund,150.00`;

export const samplePayoutCSV = `line_id,batch_id,date,reference,type,amount
L-001,STL-1042,2026-10-05,PAY-2041,sale,550.00
L-002,STL-1042,2026-10-05,PAY-2042,sale,300.00
L-003,STL-1042,2026-10-05,PAY-2043,sale,150.00
L-004,STL-1042,2026-10-06,REF-2042,refund,150.00
L-005,STL-1042,2026-10-06,FEE-1042,fee,20.00
L-006,STL-1042,2026-10-06,PO-1042,payout,800.00`;

export const ambiguousDemoSalesCSV = `record_id,date,reference,type,amount
SALE-A,2026-10-08,,sale,150.00
SALE-B,2026-10-08,,sale,150.00`;

export const ambiguousDemoPayoutCSV = `line_id,batch_id,date,reference,type,amount
LINE-A,STL-1048,2026-10-08,,sale,150.00
LINE-B,STL-1048,2026-10-09,PO-1048,payout,150.00`;

const formatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
export function money(paise) {
  return formatter.format(paise / 100).replace(/\.00$/, '');
}

export function parseAmount(value) {
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  if (!match) throw new Error('Use a positive INR amount with up to two decimal places.');
  return Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
}

function csvRows(source) {
  const text = source.replace(/^\uFEFF/, '');
  const result = [];
  let row = [], field = '', quoted = false, afterQuote = false;
  const addField = () => { row.push(field.trim()); field = ''; afterQuote = false; };
  const addRow = () => {
    addField();
    if (row.some(Boolean)) result.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; afterQuote = true; }
    } else if (ch === ',') addField();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      addRow();
    } else if (afterQuote && /[ \t]/.test(ch)) continue;
    else if (afterQuote) throw new Error('Unexpected text after a quoted CSV field.');
    else if (ch === '"' && !field) quoted = true;
    else if (ch === '"') throw new Error('Unexpected quote in a CSV field.');
    else field += ch;
  }
  if (quoted) throw new Error('A quoted CSV field is missing its closing quote.');
  addRow();
  return result;
}

function readFile(source, isPayout) {
  const name = isPayout ? 'Payout report' : 'Sales ledger';
  const idHeader = isPayout ? 'line_id' : 'record_id';
  const required = [idHeader, 'date', 'reference', 'type', 'amount'];
  if (isPayout) required.push('batch_id');
  const [headers = [], ...rows] = csvRows(source);
  const columns = headers.map(header => header.toLowerCase());
  if (new Set(columns).size !== columns.length) throw new Error(`${name} contains duplicate column headers.`);
  const missing = required.filter(key => !columns.includes(key));
  if (missing.length) throw new Error(`${name} is missing columns: ${missing.join(', ')}.`);
  if (!rows.length) throw new Error(`${name} has no data rows.`);
  const records = new Map();
  for (const [index, fields] of rows.entries()) {
    const location = `${name}, row ${index + 2}`;
    if (fields.length !== columns.length) throw new Error(`${location}: column count does not match the header.`);
    const get = key => fields[columns.indexOf(key)];
    const id = get(idHeader), type = get('type').toLowerCase(), date = get('date');
    const batch = isPayout ? get('batch_id') : '';
    if (!id || (isPayout && !batch)) throw new Error(`${location}: missing ID.`);
    const validDate = new Date(date + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+validDate) || validDate.toISOString().slice(0, 10) !== date)
      throw new Error(`${location}: use an actual date in YYYY-MM-DD format.`);
    if (!(isPayout ? ['sale', 'refund', 'fee', 'payout'] : ['sale', 'refund']).includes(type))
      throw new Error(`${location}: unknown transaction type “${type}”.`);
    let amount;
    try { amount = parseAmount(get('amount')); } catch (err) { throw new Error(`${location}: ${err.message}`); }
    const record = { id, date, ref: get('reference'), type, amount, batch };
    if (records.has(id) && JSON.stringify(records.get(id)) !== JSON.stringify(record))
      throw new Error(`${location}: ID ${id} has conflicting values.`);
    records.set(id, record);
  }
  return [...records.values()].sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

export function importPair(salesText, payoutText) {
  const sales = readFile(salesText, false);
  const lines = readFile(payoutText, true);
  const payoutCounts = new Map();
  for (const line of lines) payoutCounts.set(line.batch, (payoutCounts.get(line.batch) || 0) + Number(line.type === 'payout'));
  for (const [batch, count] of payoutCounts) {
    if (count !== 1) throw new Error(`Batch ${batch} needs exactly one payout row with its reported total.`);
  }
  return { sales, lines };
}

export function reconcile(data, reviews = [], adjustments = []) {
  const typedReference = row => JSON.stringify([row.type, row.ref]);
  const withRef = new Map(), byValue = new Map();
  function index(map, key, row) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  const byId = new Map(data.sales.map(row => [row.id, row]));
  data.sales.forEach(row => {
    if (row.ref) index(withRef, typedReference(row), row);
    index(byValue, row.type + '/' + row.amount, row);
  });
  const activity = data.lines.filter(row => row.type === 'sale' || row.type === 'refund');
  const refCounts = new Map();
  activity.forEach(row => refCounts.set(typedReference(row), (refCounts.get(typedReference(row)) || 0) + 1));
  const assigned = new Set(), links = new Map();
  for (const entry of activity) {
    const candidates = withRef.get(typedReference(entry)) || [];
    if (entry.ref && refCounts.get(typedReference(entry)) === 1 && candidates.length === 1 && candidates[0].amount === entry.amount) {
      links.set(entry.id, { record: candidates[0], status: 'Matched' });
      assigned.add(candidates[0].id);
    }
  }
  const lineById = new Map(activity.map(row => [row.id, row]));
  for (const review of reviews) {
    const entry = lineById.get(review.line), record = byId.get(review.record);
    if (entry && record && record.type === entry.type && !assigned.has(record.id) && !links.has(entry.id)) {
      links.set(entry.id, { record, status: 'Reviewed' });
      assigned.add(record.id);
    }
  }
  const batches = new Map(), pending = [];
  for (const line of data.lines) {
    if (!batches.has(line.batch)) batches.set(line.batch, {
      id: line.batch, sales: 0, refunds: 0, fees: 0, adjustment: 0, reported: 0, pending: 0, entries: []
    });
    const batch = batches.get(line.batch);
    if (line.type === 'fee') { batch.fees += line.amount; batch.entries.push({ line, status: 'Fee' }); continue; }
    if (line.type === 'payout') { batch.reported = line.amount; batch.entries.push({ line, status: 'Reported' }); continue; }
    const link = links.get(line.id);
    if (link) {
      batch[line.type === 'sale' ? 'sales' : 'refunds'] += link.record.amount;
      batch.entries.push({ line, ...link });
    } else {
      // Exact references can reveal an amount discrepancy. A missing reference
      // permits same-value suggestions, but always requires human confirmation.
      const exact = line.ref ? (withRef.get(typedReference(line)) || []) : [];
      const options = (exact.length ? exact : (byValue.get(line.type + '/' + line.amount) || []).filter(row => !row.ref || !line.ref))
        .filter(row => !assigned.has(row.id));
      const entry = { line, status: 'Review', options };
      batch.entries.push(entry);
      pending.push(entry);
      batch.pending++;
    }
  }
  adjustments.forEach(item => {
    const batch = batches.get(item.batch);
    if (batch) batch.adjustment += item.amount;
  });
  for (const batch of batches.values()) {
    batch.expected = batch.sales - batch.refunds - batch.fees + batch.adjustment;
    batch.difference = batch.expected - batch.reported;
  }
  return { batches: [...batches.values()], pending, unassigned: data.sales.filter(row => !assigned.has(row.id)) };
}

export function asCSV(rows) {
  return '\uFEFF' + rows.map(row => row.map(value => {
    let str = String(value ?? '');
    if (typeof value === 'string' && /^[=+@\-\t\r]/.test(str)) str = "'" + str;
    return '"' + str.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}
