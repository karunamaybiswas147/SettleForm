import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { ambiguousPayout, ambiguousSales, invalidSales } from './fixtures.js';

async function openWorkspace(page) {
  const launch = page.getByRole('button', { name: /launch workspace/i }).first();
  await launch.click();
  const workspace = page.getByRole('dialog');
  await expect(workspace).toBeVisible();
  return workspace;
}

async function importFiles(workspace, sales, payout) {
  await workspace.getByRole('button', { name: 'Import CSVs' }).click();
  await workspace.getByLabel('Sales ledger CSV').setInputFiles(sales);
  await workspace.getByLabel('Payout report CSV').setInputFiles(payout);
  await workspace.getByRole('button', { name: 'Reconcile files' }).click();
}

test('sample payout, documented correction, persisted history and export', async ({ page }) => {
  await page.goto('/');
  const workspace = await openWorkspace(page);
  await expect(workspace.getByText('₹830', {exact:true}).first()).toBeVisible();
  await expect(workspace.getByText('₹30', {exact:true})).toBeVisible();
  await workspace.getByRole('button', { name: 'Record adjustment' }).click();
  await workspace.getByLabel('Amount (INR)').fill('0');
  await workspace.getByLabel('Evidence or reason').fill('Provider memo D-1042');
  await workspace.getByRole('button', { name: 'Save adjustment' }).click();
  await expect(workspace.getByRole('alert')).toContainText('greater than zero');
  await workspace.getByLabel('Amount (INR)').fill('30.00');
  await workspace.getByRole('button', { name: 'Save adjustment' }).click();
  await expect(workspace.getByText('Balanced', {exact:true})).toBeVisible();
  await page.reload();
  await openWorkspace(page);
  await expect(workspace.getByText('Provider memo D-1042')).toBeVisible();
  const downloadEvent = page.waitForEvent('download');
  await workspace.getByRole('button', { name: 'Export report' }).click();
  const download = await downloadEvent;
  const csv = await readFile(await download.path(), 'utf8');
  expect(csv).toContain('"difference","0"');
  expect(csv).toContain('Provider memo D-1042');
  await page.keyboard.press('Escape');
  await expect(workspace).toBeHidden();
  await expect(page.getByRole('button', {name:/launch workspace/i}).first()).toBeFocused();
});

test('ambiguous references require evidence, identical reimport keeps the decision, invalid input leaves data intact', async ({ page }) => {
  await page.goto('/');
  const workspace = await openWorkspace(page);
  await importFiles(workspace, ambiguousSales, ambiguousPayout);
  await expect(workspace.getByText('Needs matching', {exact:true})).toBeVisible();
  await workspace.getByRole('button', {name:/^review/i}).click();
  const select = workspace.getByLabel('Merchant record');
  await expect(select.locator('option')).toHaveCount(3);
  await select.selectOption('SALE-B');
  await workspace.getByLabel('Evidence or reason').fill('Matched receipt number on paper copy');
  await workspace.getByRole('button', {name:'Confirm match'}).click();
  await expect(workspace.getByText('Balanced', {exact:true})).toBeVisible();
  await expect(workspace.getByText('1 unassigned merchant record', {exact:false})).toBeVisible();
  await importFiles(workspace, ambiguousSales, ambiguousPayout);
  await expect(workspace.getByRole('status')).toContainText('already imported');
  await expect(workspace.getByText('Matched receipt number on paper copy')).toBeVisible();
  await importFiles(workspace, invalidSales, ambiguousPayout);
  await expect(workspace.getByRole('alert')).toContainText('actual date');
  await workspace.getByRole('button', {name:'Back to report'}).click();
  await expect(workspace.getByText('Matched receipt number on paper copy')).toBeVisible();
});

test('both downloadable templates round-trip as a valid payout report', async ({page}) => {
  await page.goto('/');
  const workspace = await openWorkspace(page);
  await workspace.getByRole('button', {name:'Import CSVs'}).click();
  for (const label of ['Sales ledger', 'Payout report']) {
    const promise = page.waitForEvent('download');
    await workspace.getByRole('button', {name:'Download ' + label.toLowerCase() + ' example'}).click();
    const file = await promise;
    await workspace.getByLabel(label + ' CSV').setInputFiles({
      name:file.suggestedFilename(), mimeType:'text/csv', buffer:await readFile(await file.path())
    });
  }
  await workspace.getByRole('button', {name:'Reconcile files'}).click();
  await expect(workspace.getByRole('status')).toContainText('4 merchant records and 6 statement lines');
  await expect(workspace.getByText('₹30', {exact:true})).toBeVisible();
});

test('one-click ambiguous demo loads and pauses for human confirmation', async ({ page }) => {
  await page.goto('/');
  const workspace = await openWorkspace(page);
  await workspace.getByRole('button', { name: 'Import CSVs' }).click();
  await workspace.getByRole('button', { name: /load ambiguous/i }).click();
  await expect(workspace.getByText('Needs matching', { exact: true })).toBeVisible();
  await workspace.getByRole('button', { name: /^review/i }).click();
  await expect(workspace.getByLabel('Merchant record').locator('option')).toHaveCount(3);
});
