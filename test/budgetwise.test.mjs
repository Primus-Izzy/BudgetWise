// Unit tests for BudgetWise, run against the gas-mock Apps Script runtime.
// Budgets and summaries depend on "today", so dates are computed relative to the current date in
// the spreadsheet's time zone instead of being hard-coded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createAddonRuntime } from '../tools/gas-mock/index.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

function newRuntime(options = {}) {
  return createAddonRuntime(SRC, { spreadsheet: { name: 'My budget', sheets: { Sheet1: [['']] } }, ...options });
}

function setUp(options) {
  const rt = newRuntime(options);
  rt.call('initializeBudgetWise');
  return rt;
}

const todayKey = rt => rt.eval("Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd')");
const addDays = (key, days) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const firstOfMonth = key => `${key.slice(0, 7)}-01`;
const lastMonthKey = key => addDays(firstOfMonth(key), -1); // last day of the previous month
const add = (rt, date, description, amount, category, type = 'expense') => rt.call('addTransaction', { date, description, amount, category, type });
const budgetRow = (rt, category, period = 'monthly') => rt.values('Budgets').find(r => r[0] === category && r[1] === period);
const dateKeyOf = (rt, date) => rt.eval(`Utilities.formatDate(new Date(${date.getTime()}), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd')`);

test('setup creates the sheets, default categories and labelled example budgets, and is safe to run twice', () => {
  const rt = newRuntime();
  rt.call('setupBudgetWise');
  for (const name of ['Transactions', 'Budgets', 'Categories', 'Monthly Summary']) assert.ok(rt.sheetNames().includes(name), name);
  assert.ok(!rt.sheetNames().includes('BudgetWise Dashboard'), 'the empty placeholder dashboard sheet is no longer created');
  assert.deepEqual(rt.values('Transactions')[0], ['Date', 'Description', 'Category', 'Type', 'Amount', 'Account', 'Tags', 'Notes', 'Created At', 'ID']);
  assert.deepEqual(rt.values('Budgets')[0], ['Category', 'Budget Period', 'Budgeted Amount', 'Spent Amount', 'Remaining', '% Used', 'Status', 'Created Date', 'ID']);
  assert.equal(rt.values('Categories').length, 15);
  assert.equal(rt.values('Budgets').length, 7);
  const notes = rt.eval("SpreadsheetApp.getActive().getSheetByName('Budgets').getRange(2, 1, 6, 1).getNotes()");
  assert.ok(notes.every(([note]) => /Example budget added by Setup/.test(note)), 'each example budget is labelled');
  assert.match(rt.state.alerts[0].prompt, /example monthly budgets/);
  assert.equal(rt.lastUi().type, 'sidebar');

  rt.call('setupBudgetWise');
  assert.equal(rt.values('Categories').length, 15, 'no duplicate categories');
  assert.equal(rt.values('Budgets').length, 7, 'no duplicate budgets');
});

test('the sidebar works before setup without creating sheets, and with a header-only Transactions sheet', () => {
  const rt = newRuntime();
  const data = rt.callFromClient('getBudgetWiseData');
  assert.equal(data.needsSetup, true);
  assert.deepEqual(data.recentTransactions, []);
  assert.deepEqual(rt.sheetNames(), ['Sheet1']);

  rt.setValues('Transactions', [['Date', 'Description', 'Category', 'Type', 'Amount']]);
  rt.setValues('Categories', [['Name', 'Type', 'Color', 'Icon', 'Description', 'Active']]);
  const empty = rt.callFromClient('getBudgetWiseData');
  assert.equal(empty.needsSetup, false);
  assert.equal(empty.summary.transactionCount, 0);
  assert.equal(empty.summary.savingsRate, 0);
});

test('addTransaction writes a typed row and the sidebar receives it as plain data (no Date objects)', () => {
  const rt = setUp();
  const today = todayKey(rt);
  const result = rt.callFromClient('addTransaction', { date: today, description: 'Weekly groceries', amount: '82.40', category: 'Food & Dining', type: 'expense', notes: 'farmers market' });
  assert.equal(result.success, true);
  const row = rt.values('Transactions')[1];
  assert.ok(row[0] instanceof Date || Object.prototype.toString.call(row[0]) === '[object Date]');
  assert.equal(dateKeyOf(rt, row[0]), today, 'stored at midnight of that day in the spreadsheet time zone');
  assert.deepEqual(row.slice(1, 8), ['Weekly groceries', 'Food & Dining', 'expense', 82.4, 'Primary', '', 'farmers market']);
  assert.match(row[9], /^[0-9a-f-]{36}$/, 'uuid id');

  const data = rt.callFromClient('getBudgetWiseData');
  assert.notEqual(data, null, 'google.script.run would deliver null if the data contained a Date');
  assert.equal(data.recentTransactions[0].date, today);
  assert.equal(data.recentTransactions[0].flow, -82.4);
  assert.equal(data.summary.totalExpenses, 82.4);
  assert.equal(data.summary.averageExpense, 82.4);
  assert.equal(budgetRow(rt, 'Food & Dining')[3], 82.4, 'the budget is updated');
});

test('addTransaction rejects invalid input with a friendly message and writes nothing', () => {
  const rt = setUp();
  const today = todayKey(rt);
  const base = { date: today, description: 'Lunch', amount: '12', category: 'Food & Dining', type: 'expense' };
  const cases = [
    [{ amount: 'abc' }, /amount greater than zero/],
    [{ amount: '0' }, /amount greater than zero/],
    [{ amount: '-5' }, /amount greater than zero/],
    [{ description: '   ' }, /description/],
    [{ date: '2026-02-30' }, /valid date/],
    [{ date: 'yesterday' }, /valid date/],
    [{ type: 'gift' }, /income" or "expense/],
  ];
  for (const [change, message] of cases) {
    assert.throws(() => rt.call('addTransaction', { ...base, ...change }), message, JSON.stringify(change));
  }
  assert.equal(rt.values('Transactions').length, 1, 'only the header row');
});

test('text that looks like a formula, number or date is stored as text', () => {
  const rt = setUp();
  add(rt, todayKey(rt), '=IMPORTXML("https://example.com","//a")', '5', '+Shopping');
  add(rt, todayKey(rt), '2024-01-01', '5', '1234');
  assert.deepEqual(rt.formulas('Transactions'), []);
  const rows = rt.values('Transactions');
  assert.equal(rows[1][1], '=IMPORTXML("https://example.com","//a")');
  assert.equal(rows[1][2], '+Shopping');
  assert.equal(rows[2][1], '2024-01-01');
  assert.equal(rows[2][2], '1234');
});

test('budgets count only expenses in the current period and show a status', () => {
  const rt = setUp();
  const today = todayKey(rt);
  const year = Number(today.slice(0, 4));
  rt.call('createBudget', { category: 'Healthcare', amount: '1000', period: 'yearly' });
  add(rt, lastMonthKey(today), 'Last month rent', '1200', 'Housing');
  add(rt, today, 'Rent', '1000', 'housing'); // category match is case-insensitive
  add(rt, today, 'Refund from landlord', '40', 'Housing', 'income'); // income never counts toward a budget
  add(rt, today, 'Groceries', '330', 'Food & Dining');
  add(rt, today, 'Concert', '250', 'Entertainment');
  add(rt, `${year}-01-01`, 'New year check-up', '100', 'Healthcare');
  add(rt, `${year - 1}-12-31`, 'Last year check-up', '500', 'Healthcare');

  assert.deepEqual(budgetRow(rt, 'Housing').slice(2, 7), [1200, 1000, 200, 0.8333, 'Near limit']);
  assert.deepEqual(budgetRow(rt, 'Food & Dining').slice(2, 7), [400, 330, 70, 0.825, 'Near limit']);
  assert.deepEqual(budgetRow(rt, 'Entertainment').slice(2, 7), [200, 250, -50, 1.25, 'Over budget']);
  assert.deepEqual(budgetRow(rt, 'Utilities').slice(3, 7), [0, 150, 0, 'On track']);
  assert.equal(budgetRow(rt, 'Healthcare', 'yearly')[3], 100, 'yearly budget counts this calendar year only');

  const sidebar = rt.callFromClient('getBudgetWiseData');
  const entertainment = sidebar.budgets.find(b => b.category === 'Entertainment');
  assert.deepEqual([entertainment.percentUsed, entertainment.status, entertainment.remaining], [125, 'Over budget', -50]);
});

test('weekly budgets count this week only and follow the week-start setting', () => {
  const rt = setUp();
  const today = todayKey(rt);
  const week = startsOn => {
    const day = new Date(`${today}T00:00:00Z`).getUTCDay();
    const start = addDays(today, -((day - (startsOn === 'sunday' ? 0 : 1) + 7) % 7));
    return { start, end: addDays(start, 6) };
  };
  const monday = week('monday');
  const sunday = week('sunday');
  const inside = (key, w) => key >= w.start && key <= w.end;
  // A day that belongs to the Sunday-based week but not to the Monday-based one always exists.
  const sundayOnly = [-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7].map(n => addDays(today, n)).find(k => inside(k, sunday) && !inside(k, monday));

  rt.call('createBudget', { category: 'Transportation', amount: '100', period: 'weekly' });
  add(rt, today, 'Train', '20', 'Transportation');
  add(rt, addDays(today, -7), 'Train last week', '20', 'Transportation');
  add(rt, sundayOnly, 'Taxi', '30', 'Transportation');
  assert.equal(budgetRow(rt, 'Transportation', 'weekly')[3], 20, 'Monday-based week (default)');

  rt.call('saveSettings', { currency: 'NGN', dateFormat: 'YYYY-MM-DD', defaultAccount: 'Primary', budgetPeriod: 'monthly', weekStartsOn: 'sunday' });
  assert.equal(budgetRow(rt, 'Transportation', 'weekly')[3], 50, 'Sunday-based week after changing the setting');
});

test('months are bucketed in the spreadsheet time zone, not the script time zone', () => {
  for (const timeZone of ['Asia/Tokyo', 'Pacific/Honolulu']) {
    const rt = setUp({ timeZone });
    const first = firstOfMonth(todayKey(rt));
    add(rt, first, 'Rent', '900', 'Housing');
    const data = rt.callFromClient('getBudgetWiseData');
    assert.equal(data.summary.totalExpenses, 900, `${timeZone}: the 1st of the month belongs to this month`);
    assert.equal(data.recentTransactions[0].date, first);
    assert.equal(budgetRow(rt, 'Housing')[3], 900);
  }
});

test('createBudget validates input, rejects duplicates and counts spending already recorded', () => {
  const rt = setUp();
  add(rt, todayKey(rt), 'Pharmacy', '30', 'Healthcare');
  const result = rt.call('createBudget', { category: 'Healthcare', amount: '120', period: 'monthly' });
  assert.equal(result.success, true);
  assert.deepEqual(budgetRow(rt, 'Healthcare').slice(1, 7), ['monthly', 120, 30, 90, 0.25, 'On track']);
  assert.throws(() => rt.call('createBudget', { category: 'healthcare', amount: '50', period: 'monthly' }), /already exists/);
  assert.throws(() => rt.call('createBudget', { category: 'Healthcare', amount: 'lots', period: 'monthly' }), /greater than zero/);
  assert.throws(() => rt.call('createBudget', { category: '', amount: '10' }), /Choose a category/);
  assert.throws(() => rt.call('createBudget', { category: 'Healthcare', amount: '10', period: 'daily' }), /weekly, monthly, quarterly or yearly/);
  rt.call('createBudget', { category: 'Healthcare', amount: '400', period: 'quarterly' });
  assert.equal(budgetRow(rt, 'Healthcare', 'quarterly')[3], 30);
});

test('CSV import handles quoted commas, signs, thousands separators and reports unreadable rows', () => {
  const rt = setUp();
  const year = todayKey(rt).slice(0, 4);
  const csv = [
    'Posting Date,Description,Amount,Balance',
    `03/02/${year},"AMAZON MKTPLACE, SEATTLE",-25.99,"1,974.01"`,
    `03/03/${year},PAYROLL ACME,"2,000.00","3,974.01"`,
    `03/04/${year},STARBUCKS,($4.50),3969.51`,
    `13/45/${year},BAD DATE,-5.00,3964.51`,
    `03/05/${year},NO AMOUNT,,3964.51`,
    '',
  ].join('\r\n');
  const result = rt.callFromClient('importTransactions', csv, { dateColumn: 0, descriptionColumn: 1, amountColumn: 2 });
  assert.equal(result.imported, 3);
  assert.equal(result.errorCount, 2);
  assert.deepEqual(result.errors.map(e => e.line), [5, 6]);
  assert.match(result.errors[0].reason, /not a date/);
  assert.match(result.errors[1].reason, /amount is empty/);
  const rows = rt.values('Transactions').slice(1);
  assert.deepEqual(rows.map(r => [dateKeyOf(rt, r[0]), r[1], r[3], r[4], r[6]]), [
    [`${year}-03-02`, 'AMAZON MKTPLACE, SEATTLE', 'expense', 25.99, 'imported'],
    [`${year}-03-03`, 'PAYROLL ACME', 'income', 2000, 'imported'],
    [`${year}-03-04`, 'STARBUCKS', 'expense', 4.5, 'imported'],
  ]);
});

test('CSV import reads day-first dates, semicolons, decimal commas and debit/credit columns', () => {
  const rt = setUp();
  const csv = [
    'Datum;Buchungstext;Debit;Credit;Category',
    '15.06.2024;Supermarkt;45,90;;Food & Dining',
    '16.06.2024;Gehalt;;2.450,00;Salary',
    '17.06.2024;Kino;-12,50;;',
  ].join('\n');
  const preview = rt.callFromClient('previewCsvImport', csv);
  assert.equal(preview.delimiter, ';');
  assert.equal(preview.dateFormat, 'DMY');
  assert.deepEqual([preview.mapping.dateColumn, preview.mapping.debitColumn, preview.mapping.creditColumn, preview.mapping.categoryColumn], [0, 2, 3, 4]);
  const result = rt.callFromClient('importTransactions', csv, { ...preview.mapping, dateFormat: preview.dateFormat });
  assert.equal(result.imported, 3);
  const rows = rt.values('Transactions').slice(1);
  assert.deepEqual(rows.map(r => [dateKeyOf(rt, r[0]), r[2], r[3], r[4]]), [
    ['2024-06-15', 'Food & Dining', 'expense', 45.9],
    ['2024-06-16', 'Salary', 'income', 2450],
    ['2024-06-17', 'Uncategorized', 'expense', 12.5],
  ]);
});

test('importing the same file again skips duplicates, and blank categories are learned from history', () => {
  const rt = setUp();
  add(rt, '2024-05-02', 'NETFLIX.COM', '15.49', 'Entertainment');
  const csv = 'Date,Description,Amount\n2024-06-02,Netflix.com,-15.49\n2024-06-03,CORNER SHOP,-3.20\n';
  const first = rt.call('importTransactions', csv, { dateColumn: 0, descriptionColumn: 1, amountColumn: 2 });
  assert.equal(first.imported, 2);
  const netflix = rt.values('Transactions').find(r => r[1] === 'Netflix.com');
  assert.equal(netflix[2], 'Entertainment');
  const again = rt.call('importTransactions', csv, { dateColumn: 0, descriptionColumn: 1, amountColumn: 2 });
  assert.equal(again.imported, 0);
  assert.equal(again.duplicates, 2);
  assert.match(again.message, /Skipped 2 already in the Transactions sheet/);
  assert.equal(rt.values('Transactions').length, 4);
});

test('previewCsvImport suggests a mapping; empty, header-only and badly mapped files get friendly errors', () => {
  const rt = setUp();
  const preview = rt.callFromClient('previewCsvImport', 'Transaction Date,Payee,Category,Amount\n01/15/2024,Gym,Healthcare,-30\n');
  assert.equal(preview.hasHeader, true);
  assert.equal(preview.dateFormat, 'MDY');
  assert.deepEqual([preview.mapping.dateColumn, preview.mapping.descriptionColumn, preview.mapping.categoryColumn, preview.mapping.amountColumn], [0, 1, 2, 3]);
  const check = rt.callFromClient('checkCsvImport', 'Transaction Date,Payee,Category,Amount\n01/15/2024,Gym,Healthcare,-30\n', preview.mapping);
  assert.deepEqual(check.sample[0], { line: 2, date: '2024-01-15', description: 'Gym', type: 'expense', amount: 30, category: 'Healthcare', account: 'Primary' });
  assert.equal(rt.values('Transactions').length, 1, 'checking writes nothing');

  assert.throws(() => rt.call('previewCsvImport', '   '), /file is empty/);
  assert.throws(() => rt.call('previewCsvImport', 'Date,Description,Amount\n'), /no transactions below it/);
  assert.throws(() => rt.call('importTransactions', 'Date,Amount\n2024-01-01,5\n', { dateColumn: -1, amountColumn: 1 }), /column that holds the transaction date/);
  assert.throws(() => rt.call('importTransactions', 'Date,Amount\n2024-01-01,5\n', { dateColumn: 0 }), /column that holds the amount/);
});

test('the Monthly Summary sheet lists each month with totals, savings rate and budget variance', () => {
  const rt = setUp();
  add(rt, '2024-05-01', 'Salary', '3000', 'Salary', 'income');
  add(rt, '2024-05-03', 'Rent', '1200', 'Housing');
  add(rt, '2024-05-20', 'Food', '300', 'Food & Dining');
  add(rt, '2024-06-01', 'Salary', '3000', 'Salary', 'income');
  add(rt, '2024-06-02', 'Rent', '1200', 'Housing');
  const rows = rt.values('Monthly Summary');
  assert.deepEqual(rows[0], ['Month', 'Total Income', 'Total Expenses', 'Net Amount', 'Savings Rate', 'Budget Variance', 'Top Category', 'Transaction Count']);
  // The example budgets add up to 2,750 a month.
  assert.deepEqual(rows.slice(1).map(r => [dateKeyOf(rt, r[0]), ...r.slice(1)]), [
    ['2024-05-01', 3000, 1500, 1500, 0.5, 1250, 'Housing', 3],
    ['2024-06-01', 3000, 1200, 1800, 0.6, 1550, 'Housing', 2],
  ]);
});

test('dashboard data covers the chosen month, a six-month trend and category shares', () => {
  const rt = setUp();
  add(rt, '2024-06-01', 'Salary', '2000', 'Salary', 'income');
  add(rt, '2024-06-02', 'Rent', '750', 'Housing');
  add(rt, '2024-06-03', 'Food', '250', 'Food & Dining');
  add(rt, '2024-04-03', 'Food', '100', 'Food & Dining');
  const data = rt.callFromClient('getDashboardData', '2024-06');
  assert.equal(data.monthLabel, 'June 2024');
  assert.deepEqual([data.summary.totalIncome, data.summary.totalExpenses, data.summary.savingsRate], [2000, 1000, 50]);
  assert.deepEqual(data.trend.map(m => m.key), ['2024-01', '2024-02', '2024-03', '2024-04', '2024-05', '2024-06']);
  assert.equal(data.trend[3].expenses, 100);
  assert.deepEqual(data.categories.map(c => [c.category, c.amount, c.share]), [['Housing', 750, 75], ['Food & Dining', 250, 25]]);
  assert.ok(data.months.some(m => m.key === '2024-04'));
  assert.equal(rt.callFromClient('getDashboardData', 'not-a-month').monthKey, todayKey(rt).slice(0, 7));
});

test('CSV export filters by date range, quotes fields and neutralises formulas', () => {
  const rt = setUp();
  add(rt, '2024-06-01', 'Coffee, large', '4.5', 'Food & Dining');
  add(rt, '2024-06-02', '=cmd|calc', '9', 'Shopping');
  add(rt, '2024-07-01', 'July salary', '3000', 'Salary', 'income');
  const result = rt.callFromClient('getExportCsv', { dataset: 'transactions', period: 'custom', from: '2024-06-01', to: '2024-06-30' });
  assert.equal(result.rowCount, 2);
  const lines = result.csv.split('\r\n');
  assert.equal(lines[0], 'Date,Description,Category,Type,Amount,Account,Tags,Notes');
  assert.equal(lines[1], '2024-06-01,"Coffee, large",Food & Dining,expense,4.50,Primary,,');
  assert.equal(lines[2], "2024-06-02,'=cmd|calc,Shopping,expense,9.00,Primary,,");
  assert.match(result.fileName, /^BudgetWise-transactions-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.throws(() => rt.call('getExportCsv', { dataset: 'transactions', period: 'custom', from: '2024-07-01', to: '2024-06-01' }), /start date must be on or before/);
  const budgets = rt.call('getExportCsv', { dataset: 'budgets' });
  assert.equal(budgets.rowCount, 6);
});

test('debt payoff matches the amortization schedule and compares snowball with avalanche', () => {
  const rt = setUp();
  // 1,000 at 12% APR paying 100 a month: 11 payments, 58.98 interest (checked by hand, cent by cent).
  const single = rt.callFromClient('calculateDebtPayoff', [{ name: 'Card', balance: '1000', apr: '12', minimumPayment: '100' }], '');
  assert.deepEqual([single.snowball.months, single.snowball.totalInterest, single.snowball.totalPaid], [11, 58.98, 1058.98]);

  const debts = [
    { name: 'Store card', balance: '1000', apr: '25', minimumPayment: '30' },
    { name: 'Car loan', balance: '300', apr: '10', minimumPayment: '15' },
  ];
  const plan = rt.callFromClient('calculateDebtPayoff', debts, '100');
  assert.equal(plan.monthlyPayment, 145);
  assert.deepEqual(plan.snowball.order.map(d => [d.name, d.paidOffMonth, d.interestPaid]), [['Car loan', 3, 4.68], ['Store card', 10, 140.88]]);
  assert.deepEqual(plan.avalanche.order.map(d => [d.name, d.paidOffMonth, d.interestPaid]), [['Store card', 9, 101.53], ['Car loan', 10, 19.63]]);
  assert.deepEqual([plan.snowball.totalInterest, plan.avalanche.totalInterest, plan.interestSaved], [145.56, 121.16, 24.4]);
  assert.match(plan.avalanche.debtFreeLabel, /^[A-Z][a-z]{2} \d{4}$/);
});

test('debt calculator rejects unpayable plans and invalid debts, and saves debts to a sheet', () => {
  const rt = setUp();
  assert.throws(() => rt.call('calculateDebtPayoff', [{ name: 'Loan', balance: '10000', apr: '24', minimumPayment: '150' }], '0'), /does not cover the 200\.00 of interest/);
  assert.throws(() => rt.call('calculateDebtPayoff', [{ name: 'Loan', balance: '0', apr: '5', minimumPayment: '10' }], '0'), /Loan: enter a balance/);
  assert.throws(() => rt.call('calculateDebtPayoff', [{ name: 'Loan', balance: '100', apr: '150', minimumPayment: '10' }], '0'), /between 0 and 100/);
  assert.throws(() => rt.call('calculateDebtPayoff', [], '0'), /Add at least one debt/);
  rt.call('saveDebts', [{ name: 'Visa', balance: '1,250.00', apr: '19.99%', minimumPayment: '$35' }, { name: '', balance: '', apr: '', minimumPayment: '' }]);
  assert.deepEqual(rt.values('Debts'), [['Name', 'Balance', 'APR %', 'Minimum Payment'], ['Visa', 1250, 19.99, 35]]);
  assert.deepEqual(rt.callFromClient('getDebtCalculatorData').debts, [{ name: 'Visa', balance: 1250, apr: 19.99, minimumPayment: 35 }]);
});

test('settings and categories: defaults, validation, per-spreadsheet storage', () => {
  const rt = setUp();
  assert.deepEqual(rt.callFromClient('getSettings'), { currency: 'NGN', dateFormat: 'YYYY-MM-DD', defaultAccount: 'Primary', budgetPeriod: 'monthly', weekStartsOn: 'monday' });
  assert.throws(() => rt.call('saveSettings', { currency: 'dollars', dateFormat: 'YYYY-MM-DD', budgetPeriod: 'monthly', weekStartsOn: 'monday' }), /currency from the list/);
  assert.throws(() => rt.call('saveSettings', { currency: 'EUR', dateFormat: 'YYYY-MM-DD', budgetPeriod: 'daily', weekStartsOn: 'monday' }), /budget period/);
  assert.throws(() => rt.call('saveSettings', { currency: 'EUR', dateFormat: 'D/M/Y', budgetPeriod: 'weekly', weekStartsOn: 'monday' }), /date format/);
  rt.call('saveSettings', { currency: 'eur', dateFormat: 'DD/MM/YYYY', defaultAccount: '  Joint account ', budgetPeriod: 'weekly', weekStartsOn: 'sunday' });
  assert.deepEqual(JSON.parse(rt.state.properties.document.get('budgetwise_settings')), { dateFormat: 'DD/MM/YYYY', defaultAccount: 'Joint account', budgetPeriod: 'weekly', weekStartsOn: 'sunday' });
  assert.equal(rt.state.properties.document.get('BUDGETWISE_CURRENCY'), 'EUR', 'the currency has one home, the document property');
  add(rt, todayKey(rt), 'Paycheck', '100', 'Salary', 'income');
  assert.equal(rt.values('Transactions')[1][5], 'Joint account', 'default account applies to new transactions');
  assert.equal(rt.callFromClient('getBudgetWiseData').settings.currency, 'EUR');
  assert.equal(rt.callFromClient('getBudgetWiseData').currency.symbol, '€');

  const result = rt.callFromClient('addCategory', { name: 'Pets', type: 'expense' });
  assert.ok(result.categories.some(c => c.name === 'Pets' && c.type === 'expense'));
  assert.throws(() => rt.call('addCategory', { name: 'pets', type: 'expense' }), /already exists/);
  assert.throws(() => rt.call('addCategory', { name: 'Gifts', type: 'transfer' }), /income" or "expense/);
  assert.ok(rt.callFromClient('getBudgetWiseData').categories.some(c => c.name === 'Pets'));
});

const formatOf = (rt, sheet, a1) => rt.eval(`SpreadsheetApp.getActive().getSheetByName(${JSON.stringify(sheet)}).getRange(${JSON.stringify(a1)}).getNumberFormat()`);

test('currency: NGN by default, changing it re-formats the sheets without converting any amount', () => {
  const rt = setUp();
  assert.deepEqual(rt.callFromClient('getCurrencyState').selected, { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', decimals: 2, type: 'fiat' });
  assert.ok(rt.callFromClient('getCurrencyState').currencies.length > 40);
  assert.match(rt.callFromClient('getCurrencyState').note, /does not convert/);
  add(rt, todayKey(rt), 'Lunch', '12.5', 'Food & Dining');
  assert.equal(formatOf(rt, 'Transactions', 'E2'), '"₦"#,##0.00');
  assert.equal(rt.values('Recurring Transactions')[0][5], 'Amount (NGN)');
  assert.equal(rt.values('Savings Goals')[0][2], 'Target Amount (NGN)');

  const result = rt.callFromClient('setDocumentCurrency', 'jpy');
  assert.equal(result.currency.code, 'JPY');
  assert.equal(result.sheetsUpdated, 6, 'Transactions, Budgets, Categories, Monthly Summary, Recurring Transactions and Savings Goals');
  assert.match(result.message, /¥1,234,568/);
  assert.equal(formatOf(rt, 'Transactions', 'E2'), '"¥"#,##0');
  assert.equal(formatOf(rt, 'Budgets', 'D3'), '"¥"#,##0');
  assert.equal(formatOf(rt, 'Monthly Summary', 'B2'), '"¥"#,##0');
  assert.equal(rt.values('Transactions')[1][4], 12.5, 'the stored amount is not converted');
  assert.equal(rt.values('Recurring Transactions')[0][5], 'Amount (JPY)');
  assert.equal(rt.values('Savings Goals')[0][2], 'Target Amount (JPY)');
  assert.equal(rt.callFromClient('getBudgetWiseData').currency.code, 'JPY');
  assert.equal(rt.callFromClient('getDashboardData').currency.symbol, '¥');
  assert.throws(() => rt.call('setDocumentCurrency', 'XYZ'), /not in the currency list/);
  assert.equal(rt.callFromClient('getSettings').currency, 'JPY');
});

test('the Set currency menu item asks for a code and refuses unknown ones', () => {
  const rt = setUp({ uiResponses: { promptText: 'usd', promptButton: 'OK' } });
  rt.open('FULL');
  assert.ok(rt.menuItems().some(item => item.functionName === 'chooseCurrencyFromMenu'));
  rt.call('chooseCurrencyFromMenu');
  assert.equal(rt.callFromClient('getSettings').currency, 'USD');
  assert.match(rt.state.alerts.at(-1).prompt, /\$1,234,567\.89/);

  const cancelled = setUp({ uiResponses: { promptText: 'eur', promptButton: 'CANCEL' } });
  cancelled.call('chooseCurrencyFromMenu');
  assert.equal(cancelled.callFromClient('getSettings').currency, 'NGN');

  const unknown = setUp({ uiResponses: { promptText: 'abc', promptButton: 'OK' } });
  unknown.call('chooseCurrencyFromMenu');
  assert.match(unknown.state.alerts.at(-1).prompt, /not in the list. Nothing was changed/);
  assert.equal(unknown.callFromClient('getSettings').currency, 'NGN');
});

test('the date format setting decides how dates look in the sheets', () => {
  const rt = setUp();
  assert.equal(formatOf(rt, 'Transactions', 'A2'), 'yyyy-mm-dd');
  rt.call('saveSettings', { currency: 'NGN', dateFormat: 'DD/MM/YYYY', defaultAccount: 'Primary', budgetPeriod: 'monthly', weekStartsOn: 'monday' });
  assert.equal(formatOf(rt, 'Transactions', 'A2'), 'dd/mm/yyyy');
  assert.equal(formatOf(rt, 'Recurring Transactions', 'I2'), 'dd/mm/yyyy');
  assert.equal(formatOf(rt, 'Savings Goals', 'D2'), 'dd/mm/yyyy');
  add(rt, todayKey(rt), 'Lunch', '5', 'Food & Dining');
  assert.equal(formatOf(rt, 'Transactions', 'A2'), 'dd/mm/yyyy');
  assert.equal(formatOf(rt, 'Transactions', 'I2'), 'dd/mm/yyyy hh:mm');
});

test('a recurring definition is saved, validated, and creates nothing until it is generated', () => {
  const rt = setUp();
  const today = todayKey(rt);
  const saved = rt.callFromClient('addRecurringTransaction', { description: 'Rent', amount: '1,200', type: 'expense', category: 'Housing', frequency: 'monthly', nextDate: addDays(today, 3), account: '' });
  assert.equal(saved.success, true);
  assert.equal(rt.values('Transactions').length, 1, 'only the header: nothing is generated yet');
  const row = rt.values('Recurring Transactions')[1];
  assert.deepEqual([row[1], row[2], row[3], row[4], row[5], row[6], row[7]], [true, 'Rent', 'Housing', 'expense', 1200, 'Primary', 'monthly']);
  assert.equal(dateKeyOf(rt, row[8]), addDays(today, 3));
  assert.match(String(row[0]), /^[0-9a-f-]{36}$/);

  for (const [definition, message] of [
    [{ amount: '5', nextDate: today }, /description/],
    [{ description: 'x', amount: '0', nextDate: today }, /greater than zero/],
    [{ description: 'x', amount: 'abc', nextDate: today }, /greater than zero/],
    [{ description: 'x', amount: '5', type: 'transfer', nextDate: today }, /income" or "expense/],
    [{ description: 'x', amount: '5', frequency: 'hourly', nextDate: today }, /Unknown frequency/],
    [{ description: 'x', amount: '5', nextDate: '2024-02-30' }, /valid next date/],
    [{ description: 'x', amount: '5', nextDate: '' }, /valid next date/],
  ]) {
    assert.throws(() => rt.call('addRecurringTransaction', definition), message);
  }
  assert.equal(rt.values('Recurring Transactions').length, 2, 'invalid definitions write nothing');

  const data = rt.callFromClient('getBudgetWiseData');
  assert.equal(data.recurring.length, 1);
  assert.equal(data.recurringDue, 0);
  assert.equal(data.recurring[0].nextDate, addDays(today, 3));
  assert.equal(data.recurring[0].frequencyLabel, 'Monthly');
  assert.equal(data.frequencies.length, 6);
  assert.match(rt.callFromClient('materializeDueRecurring').message, /No recurring transaction is due/);
});

test('generating due recurring transactions is idempotent and keeps budgets in step', () => {
  const rt = setUp();
  const today = todayKey(rt);
  const start = addDays(firstOfMonth(today), 0) <= today ? firstOfMonth(today) : today;
  rt.call('addRecurringTransaction', { description: 'Gym', amount: '40', type: 'expense', category: 'Entertainment', frequency: 'weekly', nextDate: addDays(today, -14) });
  rt.call('addRecurringTransaction', { description: 'Salary', amount: '3000', type: 'income', category: 'Salary', frequency: 'monthly', nextDate: start, account: 'Bank' });
  assert.equal(rt.callFromClient('getBudgetWiseData').recurringDue, 2);

  const first = rt.callFromClient('materializeDueRecurring');
  assert.deepEqual([first.success, first.created, first.skipped], [true, 4, 0]);
  const rows = rt.values('Transactions').slice(1);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.filter(r => r[1] === 'Gym').map(r => dateKeyOf(rt, r[0])), [addDays(today, -14), addDays(today, -7), today]);
  const salary = rows.find(r => r[1] === 'Salary');
  assert.deepEqual([salary[2], salary[3], salary[4], salary[5], salary[6]], ['Salary', 'income', 3000, 'Bank', 'recurring']);
  assert.match(String(salary[9]), /^REC-[0-9a-f-]{36}-\d{4}-\d{2}-\d{2}$/);
  assert.equal(dateKeyOf(rt, salary[0]), start);

  const schedule = rt.values('Recurring Transactions');
  assert.equal(dateKeyOf(rt, schedule[1][8]), addDays(today, 7), 'next date moved past today');
  assert.equal(dateKeyOf(rt, schedule[1][9]), today, 'last generated is the latest occurrence');
  assert.equal(budgetRow(rt, 'Entertainment')[3] > 0, true, 'the Budgets sheet counts what was generated');

  const second = rt.callFromClient('materializeDueRecurring');
  assert.deepEqual([second.created, second.skipped], [0, 0]);
  assert.equal(rt.values('Transactions').length, 5, 'a second run adds nothing');

  // A schedule that was rewound regenerates nothing that already exists (the id is the guard).
  rt.setValues('Recurring Transactions', schedule.map((r, i) => (i === 1 ? [...r.slice(0, 8), addDays(today, -7), r[9], r[10]] : r)));
  const third = rt.callFromClient('materializeDueRecurring');
  assert.deepEqual([third.created, third.skipped], [0, 2]);
  assert.match(third.message, /2 due occurrences had already been generated/);
  assert.equal(rt.values('Transactions').length, 5);
});

test('recurring dates: month ends are clamped, paused definitions are skipped, one run is capped', () => {
  const rt = setUp();
  const key = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  assert.equal(rt.eval("advanceKey_('2024-01-31', 'monthly')"), '2024-02-29', 'leap year');
  assert.equal(rt.eval("advanceKey_('2023-01-31', 'monthly')"), '2023-02-28');
  assert.equal(rt.eval("advanceKey_('2023-02-28', 'monthly')"), '2023-03-28', 'a clamped date stays the anchor');
  assert.equal(rt.eval("advanceKey_('2023-11-30', 'quarterly')"), '2024-02-29');
  assert.equal(rt.eval("advanceKey_('2024-02-29', 'yearly')"), '2025-02-28');
  assert.equal(rt.eval("advanceKey_('2023-12-25', 'weekly')"), '2024-01-01');
  assert.equal(rt.eval("advanceKey_('2024-03-01', 'biweekly')"), '2024-03-15');
  assert.equal(rt.eval("advanceKey_('2024-12-31', 'daily')"), '2025-01-01');

  const today = todayKey(rt);
  rt.call('addRecurringTransaction', { description: 'Daily coffee', amount: '3', category: 'Food & Dining', frequency: 'daily', nextDate: '2020-01-01' });
  rt.call('addRecurringTransaction', { description: 'Paused', amount: '9', category: 'Utilities', frequency: 'monthly', nextDate: addDays(today, -40) });
  const sheet = rt.values('Recurring Transactions');
  rt.setValues('Recurring Transactions', sheet.map((r, i) => (i === 2 ? [r[0], false, ...r.slice(2)] : r)));
  const capped = rt.callFromClient('materializeDueRecurring');
  assert.equal(capped.created, 60);
  assert.equal(capped.capped, 1);
  assert.match(capped.message, /hit the limit of 60 occurrences/);
  assert.ok(!rt.values('Transactions').some(r => r[1] === 'Paused'), 'a paused definition creates nothing');
  assert.equal(rt.callFromClient('getBudgetWiseData').recurringDue, 1, 'the capped definition is still due: run again to continue');
  assert.equal(rt.callFromClient('materializeDueRecurring').created, 60);
});

test('recurring transactions use the spreadsheet time zone and the menu item reports the result', () => {
  const rt = setUp({ timeZone: 'Pacific/Kiritimati', uiResponses: { alert: 'OK' } });
  const today = todayKey(rt);
  rt.call('addRecurringTransaction', { description: 'Subscription', amount: '9.99', category: 'Entertainment', frequency: 'monthly', nextDate: today });
  rt.open('FULL');
  assert.ok(rt.menuItems().some(item => item.functionName === 'generateRecurringFromMenu'));
  rt.call('generateRecurringFromMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /1 transaction generated/);
  assert.equal(dateKeyOf(rt, rt.values('Transactions')[1][0]), today, 'the generated date is the same calendar day in the spreadsheet time zone');
  rt.call('generateRecurringFromMenu');
  assert.match(rt.state.alerts.at(-1).prompt, /No recurring transaction is due/);
});

test('savings goals measure progress from real transactions in the linked category', () => {
  const rt = setUp();
  const today = todayKey(rt);
  assert.throws(() => rt.call('addSavingsGoal', { name: 'Car', targetAmount: '5000', targetDate: addDays(today, 100) }), /Link the goal to a category/);
  assert.throws(() => rt.call('addSavingsGoal', { name: '', targetAmount: '5000', targetDate: addDays(today, 100), category: 'Savings' }), /name/);
  assert.throws(() => rt.call('addSavingsGoal', { name: 'Car', targetAmount: '-5', targetDate: addDays(today, 100), category: 'Savings' }), /greater than zero/);
  assert.throws(() => rt.call('addSavingsGoal', { name: 'Car', targetAmount: '5', targetDate: 'soon', category: 'Savings' }), /valid target date/);
  assert.equal(rt.values('Savings Goals').length, 1);

  assert.equal(rt.callFromClient('addSavingsGoal', { name: 'Emergency fund', targetAmount: '1000', targetDate: addDays(today, 61), category: 'Savings', startDate: addDays(today, -30) }).success, true);
  let goal = rt.callFromClient('getBudgetWiseData').goals[0];
  assert.deepEqual([goal.saved, goal.contributions, goal.percent, goal.achieved, goal.overdue], [0, 0, 0, false, false]);
  assert.match(goal.note, /No transactions in "Savings" since the start date/);

  add(rt, addDays(today, -40), 'Before the start date', '999', 'Savings');
  add(rt, addDays(today, -10), 'Transfer', '200', 'Savings');
  add(rt, today, 'Transfer', '100', 'savings');
  add(rt, today, 'Other category', '500', 'Housing');
  goal = rt.callFromClient('getBudgetWiseData').goals[0];
  assert.deepEqual([goal.saved, goal.contributions, goal.remaining, goal.percent, goal.daysLeft], [300, 2, 700, 30, 61]);
  assert.equal(goal.requiredPerMonth, 349.31, '700 over 61 days (2.004 months)');
  assert.equal(goal.targetDate, addDays(today, 61));
  assert.match(goal.note, /2 transactions in "Savings" counted/);

  add(rt, today, 'Bonus', '800', 'Savings');
  goal = rt.callFromClient('getBudgetWiseData').goals[0];
  assert.deepEqual([goal.achieved, goal.percent, goal.remaining, goal.requiredPerMonth], [true, 100, 0, null]);

  rt.call('addSavingsGoal', { name: 'Late', targetAmount: '9999', targetDate: addDays(today, -5), category: 'Education' });
  const late = rt.callFromClient('getBudgetWiseData').goals.find(g => g.name === 'Late');
  assert.deepEqual([late.overdue, late.requiredPerMonth, late.daysLeft], [true, null, -5]);
});

test('recurring definitions and goals store user text as text', () => {
  const rt = setUp();
  const today = todayKey(rt);
  rt.call('addRecurringTransaction', { description: '=HYPERLINK("http://example.com","x")', amount: '5', category: '@SUM(1)', account: '+1', notes: '-2+3', nextDate: today });
  rt.call('addSavingsGoal', { name: '=IMPORTXML("http://example.com","//a")', targetAmount: '5', targetDate: today, category: '=1+1', notes: '@x' });
  const recurring = rt.values('Recurring Transactions')[1];
  assert.deepEqual([recurring[2], recurring[3], recurring[6], recurring[10]], ['=HYPERLINK("http://example.com","x")', '@SUM(1)', '+1', '-2+3']);
  assert.ok(!rt.formulas('Recurring Transactions').flat().some(f => String(f).startsWith('=')), 'no live formula');
  const goal = rt.values('Savings Goals')[1];
  assert.deepEqual([goal[1], goal[4], goal[7]], ['=IMPORTXML("http://example.com","//a")', '=1+1', '@x']);
  assert.ok(!rt.formulas('Savings Goals').flat().some(f => String(f).startsWith('=')), 'no live formula');
});

test('a CSV import of more than 1,000 rows grows the sheet instead of failing', () => {
  const rt = setUp();
  let csv = 'Date,Description,Amount\n';
  for (let i = 0; i < 1200; i++) csv += `2024-01-${String(1 + (i % 28)).padStart(2, '0')},Shop ${i},-${i + 1}.00\n`;
  const options = { dateColumn: 0, descriptionColumn: 1, amountColumn: 2, debitColumn: -1, creditColumn: -1, typeColumn: -1, categoryColumn: -1, accountColumn: -1, notesColumn: -1, hasHeader: true };
  const result = rt.callFromClient('importTransactions', csv, options);
  assert.equal(result.imported, 1200);
  assert.equal(rt.values('Transactions').length, 1201);
  assert.equal(rt.values('Transactions')[1200][1], 'Shop 1199');
});

test('the Add Transaction and Create Budget dialogs get their defaults from the spreadsheet', () => {
  const rt = setUp({ timeZone: 'Pacific/Kiritimati' });
  rt.call('saveSettings', { currency: 'GBP', dateFormat: 'YYYY-MM-DD', defaultAccount: 'Joint', budgetPeriod: 'weekly', weekStartsOn: 'monday' });
  const defaults = rt.callFromClient('getFormDefaults');
  assert.equal(defaults.today, todayKey(rt), 'today in the spreadsheet time zone (UTC+14), not the browser date');
  assert.deepEqual([defaults.defaultAccount, defaults.budgetPeriod, defaults.currency.code], ['Joint', 'weekly', 'GBP']);
  assert.ok(defaults.categories.some(c => c.name === 'Housing' && c.type === 'expense'));
  assert.deepEqual(defaults.periods, ['weekly', 'monthly', 'quarterly', 'yearly']);

  rt.call('showAddTransaction');
  assert.equal(rt.lastUi().type, 'modal');
  assert.equal(rt.lastUi().title, 'Add New Transaction');
  assert.match(rt.lastUi().html, /id="addTransactionForm"/);
  assert.doesNotMatch(rt.lastUi().html, /fonts\.googleapis\.com/);
  rt.call('showCreateBudget');
  assert.equal(rt.lastUi().title, 'Create New Budget');
  assert.match(rt.lastUi().html, /value="quarterly"/);
});
