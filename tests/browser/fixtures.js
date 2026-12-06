export function csvFile(name, rows) {
  return { name, mimeType: 'text/csv', buffer: Buffer.from(rows.join('\r\n')) };
}

export const ambiguousSales = csvFile('sales.csv', [
  'record_id,date,reference,type,amount',
  'SALE-A,2026-10-05,,sale,150.00',
  'SALE-B,2026-10-05,,sale,150.00',
]);

export const ambiguousPayout = csvFile('payouts.csv', [
  'line_id,batch_id,date,reference,type,amount',
  'LINE-A,BATCH-TEST,2026-10-05,,sale,150.00',
  'LINE-B,BATCH-TEST,2026-10-06,PAY-TEST,payout,150.00',
]);

export const invalidSales = csvFile('invalid.csv', [
  'record_id,date,reference,type,amount',
  'SALE-A,2026-13-01,,sale,150.00',
]);
