// Browser test of BudgetWise's main flows with real data in a 300 px sidebar: the currency picker,
// a recurring definition that is generated when due, a savings goal measured from transactions,
// and the Add Transaction and Create Budget dialogs from the menu.
//
// Requires Playwright with Chromium: npx playwright install chromium
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createAddonRuntime } from '../tools/gas-mock/index.mjs';
import { loadPlaywright, bridgeScript } from '../tools/ui-harness.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const pw = loadPlaywright();

/** Open an rt.state.ui entry in Chromium with google.script.run wired to the mock runtime. */
async function openUi(browser, rt, ui, viewport) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', e => errors.push(`page error: ${e.message}`));
  page.on('console', m => m.type() === 'error' && errors.push(`console.error: ${m.text()}`));
  page.on('dialog', d => d.accept());
  await page.exposeBinding('__gasCall', async (_source, name, argsJson) => {
    try {
      const value = rt.callFromClient(name, ...JSON.parse(argsJson));
      for (const p of rt.state.clientProblems.splice(0)) errors.push(`unsendable: ${p.problems.join('; ')}`);
      return JSON.stringify({ ok: true, value: value === undefined ? null : value });
    } catch (e) {
      return JSON.stringify({ ok: false, error: e.message });
    }
  });
  await page.exposeBinding('__gasHost', async () => {});
  const bridge = `<script>${bridgeScript(rt.functionNames().filter(n => !n.endsWith('_')))}</script>`;
  await page.setContent(ui.html.replace(/<head[^>]*>/i, m => m + bridge), { waitUntil: 'load' });
  return { page, errors };
}

const addDays = (key, n) => new Date(Date.parse(key) + n * 86400000).toISOString().slice(0, 10);

test('currency, recurring transactions, savings goals and the menu dialogs work in the browser', { skip: !pw && 'playwright is not installed', timeout: 180000 }, async () => {
  const rt = createAddonRuntime(SRC, { spreadsheet: { name: 'Household', sheets: { Sheet1: [['']] } }, timeZone: 'Africa/Lagos' });
  rt.open('FULL');
  rt.call('initializeBudgetWise');
  const today = rt.eval("Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd')");
  rt.call('showSidebar');
  const browser = await pw.chromium.launch();
  try {
    const { page, errors } = await openUi(browser, rt, rt.lastUi(), { width: 300, height: 1000 });
    const status = () => page.textContent('#statusText');
    await page.waitForFunction(() => !document.querySelector('#monthLabel').textContent.startsWith('Loading'));
    assert.equal(await page.inputValue('#currencySelect'), 'NGN');
    assert.equal(await page.textContent('#totalIncome'), '₦0.00');
    assert.match(await page.textContent('#recurringList'), /No recurring transactions/);
    assert.match(await page.textContent('#goalsList'), /No savings goals/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no horizontal scrolling at 300 px');

    // Recurring: save a weekly definition that started two weeks ago, then generate what is due.
    await page.click('[aria-label="Add a recurring transaction"]');
    await page.fill('#recurringDescription', '=HYPERLINK("http://example.com")');
    await page.fill('#recurringAmount', '45.5');
    await page.selectOption('#recurringCategory', 'Utilities');
    await page.selectOption('#recurringFrequency', 'weekly');
    await page.fill('#recurringNextDate', addDays(today, -14));
    await page.click('#saveRecurringButton');
    await page.waitForFunction(() => /Recurring transaction saved/.test(document.querySelector('#statusText').textContent));
    await page.waitForFunction(() => /Generate 1 due definition/.test(document.querySelector('#generateRecurringButton').textContent));
    assert.match(await page.textContent('#recurringList'), /=HYPERLINK/, 'text is shown as text');
    await page.click('#generateRecurringButton');
    await page.waitForFunction(() => /3 transactions generated/.test(document.querySelector('#recurringResult').textContent));
    await page.waitForFunction(() => document.querySelector('#generateRecurringButton').textContent === 'Nothing due');
    assert.equal(rt.values('Transactions').length, 4);
    assert.match(await page.textContent('#transactionsList'), /₦45\.50/);

    // Savings goal in the Utilities category: three transactions of 45.50 count.
    await page.click('[aria-label="Add a savings goal"]');
    await page.fill('#goalName', 'Bills buffer');
    await page.fill('#goalAmount', '273');
    await page.fill('#goalTargetDate', addDays(today, 60));
    await page.selectOption('#goalCategory', 'Utilities');
    await page.fill('#goalStartDate', addDays(today, -30));
    await page.click('#saveGoalButton');
    await page.waitForFunction(() => /Bills buffer/.test(document.querySelector('#goalsList').textContent));
    const goals = await page.textContent('#goalsList');
    assert.match(goals, /₦136\.50 of ₦273\.00/);
    assert.match(goals, /50%/);
    assert.match(goals, /3 transactions in "Utilities" counted/);

    // Currency: re-formatted, not converted.
    await page.selectOption('#currencySelect', 'GBP');
    await page.click('#applyCurrencyButton');
    await page.waitForFunction(() => /Amounts now display as £1,234,567\.89/.test(document.querySelector('#statusText').textContent));
    await page.waitForFunction(() => /£45\.50/.test(document.querySelector('#transactionsList').textContent));
    assert.equal(rt.values('Transactions')[1][4], 45.5);

    // The sidebar's own form still works and uses the spreadsheet's date.
    await page.click('text=+ Add transaction');
    assert.equal(await page.inputValue('#transactionDate'), today);
    await page.fill('#transactionDescription', 'Coffee');
    await page.fill('#transactionAmount', '3.2');
    await page.selectOption('#transactionCategory', 'Food & Dining');
    await page.click('#saveTransactionButton');
    await page.waitForFunction(() => /Coffee/.test(document.querySelector('#transactionsList').textContent));
    assert.deepEqual(errors, []);
    await page.close();

    // Menu: Add Transaction opens the dialog with today's date and the currency code.
    rt.call('showAddTransaction');
    const dialog = await openUi(browser, rt, rt.lastUi(), { width: 480, height: 700 });
    await dialog.page.waitForFunction(() => document.querySelector('#transactionDate').value !== '');
    assert.equal(await dialog.page.inputValue('#transactionDate'), today);
    assert.equal(await dialog.page.textContent('#currencyCode'), 'GBP');
    assert.equal(await dialog.page.inputValue('#transactionAccount'), 'Primary');
    await dialog.page.fill('#transactionDescription', 'Bus pass');
    await dialog.page.fill('#transactionAmount', '30');
    await dialog.page.selectOption('#transactionCategory', 'Transportation');
    await dialog.page.click('#submitBtn');
    await dialog.page.waitForSelector('.alert-success');
    assert.ok(rt.values('Transactions').some(r => r[1] === 'Bus pass' && r[4] === 30));
    assert.deepEqual(dialog.errors, []);
    await dialog.page.close();

    rt.call('showCreateBudget');
    const budget = await openUi(browser, rt, rt.lastUi(), { width: 480, height: 600 });
    await budget.page.waitForFunction(() => document.querySelectorAll('#budgetCategory option').length > 1);
    await budget.page.selectOption('#budgetCategory', 'Education');
    await budget.page.fill('#budgetAmount', '80');
    await budget.page.selectOption('#budgetPeriod', 'quarterly');
    await budget.page.click('#submitBtn');
    await budget.page.waitForSelector('.alert-success');
    assert.ok(rt.values('Budgets').some(r => r[0] === 'Education' && r[1] === 'quarterly' && r[2] === 80));
    assert.deepEqual(budget.errors, []);
  } finally {
    await browser.close();
  }
});
