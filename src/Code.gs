/**
 * BudgetWise - Personal Finance Management for Google Sheets
 * Author: Isreal Oyarinde
 * Description: The easiest way to manage your money in Google Sheets
 */

// Global configuration
const CONFIG = {
  VERSION: '1.1.0',
  PROPERTIES_KEYS: {
    SETTINGS: 'budgetwise_settings'
  },
  SHEET_NAMES: {
    TRANSACTIONS: 'Transactions',
    BUDGETS: 'Budgets',
    CATEGORIES: 'Categories',
    MONTHLY_SUMMARY: 'Monthly Summary',
    DEBTS: 'Debts',
    RECURRING: 'Recurring Transactions',
    GOALS: 'Savings Goals'
  },
  HEADERS: {
    TRANSACTIONS: ['Date', 'Description', 'Category', 'Type', 'Amount', 'Account', 'Tags', 'Notes', 'Created At', 'ID'],
    BUDGETS: ['Category', 'Budget Period', 'Budgeted Amount', 'Spent Amount', 'Remaining', '% Used', 'Status', 'Created Date', 'ID'],
    CATEGORIES: ['Name', 'Type', 'Color', 'Icon', 'Description', 'Active', 'Created Date', 'ID'],
    MONTHLY_SUMMARY: ['Month', 'Total Income', 'Total Expenses', 'Net Amount', 'Savings Rate', 'Budget Variance', 'Top Category', 'Transaction Count'],
    DEBTS: ['Name', 'Balance', 'APR %', 'Minimum Payment'],
    // The money column of these two sheets names the currency, e.g. "Amount (NGN)" (see applyCurrencyFormatting).
    RECURRING: ['ID', 'Active', 'Description', 'Category', 'Type', 'Amount', 'Account', 'Frequency', 'Next Date', 'Last Generated', 'Notes'],
    GOALS: ['ID', 'Goal', 'Target Amount', 'Target Date', 'Linked Category', 'Start Date', 'Status', 'Notes']
  },
  HEADER_COLORS: {
    Transactions: '#4285f4',
    Budgets: '#34a853',
    Categories: '#ff9800',
    'Monthly Summary': '#9c27b0',
    Debts: '#e53935',
    'Recurring Transactions': '#673ab7',
    'Savings Goals': '#00897b'
  },
  // How often a recurring definition repeats and how far its next date moves.
  FREQUENCIES: [
    { id: 'daily', label: 'Daily', days: 1 },
    { id: 'weekly', label: 'Weekly', days: 7 },
    { id: 'biweekly', label: 'Every 2 weeks', days: 14 },
    { id: 'monthly', label: 'Monthly', months: 1 },
    { id: 'quarterly', label: 'Every 3 months', months: 3 },
    { id: 'yearly', label: 'Yearly', months: 12 }
  ],
  // A single run never generates more than this many occurrences for one definition, so a next
  // date left years in the past cannot flood the Transactions sheet.
  MAX_OCCURRENCES_PER_RUN: 60,
  // Setting value -> Sheets number format used for the date columns of the BudgetWise sheets.
  DATE_FORMATS: {
    'YYYY-MM-DD': 'yyyy-mm-dd',
    'MM/DD/YYYY': 'mm/dd/yyyy',
    'DD/MM/YYYY': 'dd/mm/yyyy'
  },
  BUDGET_PERIODS: ['weekly', 'monthly', 'quarterly', 'yearly'],
  // Share of a budget that can be spent before its status changes to "Near limit".
  NEAR_LIMIT_RATIO: 0.8,
  // The currency is not here: it lives in its own document property (see Currency.gs).
  DEFAULT_SETTINGS: {
    dateFormat: 'YYYY-MM-DD',
    defaultAccount: 'Primary',
    budgetPeriod: 'monthly',
    weekStartsOn: 'monday'
  },
  DEFAULT_CATEGORIES: [
    { name: 'Housing', type: 'expense', color: '#4CAF50', icon: 'home' },
    { name: 'Transportation', type: 'expense', color: '#2196F3', icon: 'car' },
    { name: 'Food & Dining', type: 'expense', color: '#FF9800', icon: 'restaurant' },
    { name: 'Utilities', type: 'expense', color: '#9C27B0', icon: 'flash_on' },
    { name: 'Healthcare', type: 'expense', color: '#F44336', icon: 'local_hospital' },
    { name: 'Entertainment', type: 'expense', color: '#E91E63', icon: 'movie' },
    { name: 'Shopping', type: 'expense', color: '#FF5722', icon: 'shopping_cart' },
    { name: 'Personal Care', type: 'expense', color: '#795548', icon: 'spa' },
    { name: 'Education', type: 'expense', color: '#3F51B5', icon: 'school' },
    { name: 'Savings', type: 'expense', color: '#009688', icon: 'savings' },
    { name: 'Salary', type: 'income', color: '#4CAF50', icon: 'work' },
    { name: 'Freelance', type: 'income', color: '#2196F3', icon: 'business' },
    { name: 'Investments', type: 'income', color: '#FF9800', icon: 'trending_up' },
    { name: 'Other Income', type: 'income', color: '#9C27B0', icon: 'attach_money' }
  ],
  // Example monthly budgets added by Setup to a new Budgets sheet; each row gets a note saying so.
  EXAMPLE_BUDGETS: [
    { category: 'Housing', amount: 1200 },
    { category: 'Transportation', amount: 300 },
    { category: 'Food & Dining', amount: 400 },
    { category: 'Utilities', amount: 150 },
    { category: 'Entertainment', amount: 200 },
    { category: 'Savings', amount: 500 }
  ],
  EXAMPLE_BUDGET_NOTE: 'Example budget added by Setup BudgetWise. Change the amount or delete this row.',
  MONTH_NAMES: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};

/**
 * Builds the add-on menu. Runs in every authorization mode, including AuthMode.NONE, so it only
 * creates the menu and touches no spreadsheet data or properties.
 * @param {GoogleAppsScript.Events.SheetsOnOpen} e
 */
function onOpen(e) {
  const ui = SpreadsheetApp.getUi();
  ui.createAddonMenu()
    .addItem('Open BudgetWise', 'showSidebar')
    .addSeparator()
    .addSubMenu(ui.createMenu('Quick Actions')
      .addItem('Add Transaction', 'showAddTransaction')
      .addItem('Create Budget', 'showCreateBudget')
      .addItem('View Dashboard', 'showDashboard'))
    .addSubMenu(ui.createMenu('Tools')
      .addItem('Import Transactions', 'showImportTransactions')
      .addItem('Export Data', 'exportFinancialData')
      .addItem('Debt Calculator', 'showDebtCalculator')
      .addItem('Generate due recurring transactions', 'generateRecurringFromMenu')
      .addItem('Set currency', 'chooseCurrencyFromMenu'))
    .addSeparator()
    .addItem('Setup BudgetWise', 'setupBudgetWise')
    .addItem('Settings', 'showSettings')
    .addToUi();
}

/**
 * Runs when the add-on is installed from the Google Workspace Marketplace, so the menu
 * appears without reloading the spreadsheet.
 * @param {GoogleAppsScript.Events.AddonOnInstall} e
 */
function onInstall(e) {
  onOpen(e);
}

/**
 * Setup
 */

/**
 * Menu: creates the BudgetWise sheets, default categories and example budgets, then opens the sidebar.
 */
function setupBudgetWise() {
  const ui = SpreadsheetApp.getUi();
  try {
    const result = setupSheets_();
    ui.alert('BudgetWise setup complete', setupMessage_(result), ui.ButtonSet.OK);
    showSidebar();
  } catch (error) {
    console.error('Error setting up BudgetWise: ' + errorMessage_(error));
    ui.alert('BudgetWise setup failed', errorMessage_(error), ui.ButtonSet.OK);
  }
}

/**
 * Sidebar: runs the same setup as the menu item and returns fresh sidebar data.
 * @return {Object} Sidebar data plus a setup message
 */
function initializeBudgetWise() {
  const result = setupSheets_();
  const data = getBudgetWiseData();
  data.setupMessage = setupMessage_(result);
  return data;
}

function setupSheets_() {
  return withDocumentLock_(function() {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const createdSheets = [];
    [
      CONFIG.SHEET_NAMES.TRANSACTIONS,
      CONFIG.SHEET_NAMES.BUDGETS,
      CONFIG.SHEET_NAMES.CATEGORIES,
      CONFIG.SHEET_NAMES.MONTHLY_SUMMARY,
      CONFIG.SHEET_NAMES.RECURRING,
      CONFIG.SHEET_NAMES.GOALS
    ].forEach(function(sheetName) {
      if (!spreadsheet.getSheetByName(sheetName)) {
        setupSheetStructure_(spreadsheet.insertSheet(sheetName), sheetName);
        createdSheets.push(sheetName);
      }
    });
    const categoriesAdded = initializeDefaultCategories_();
    // Example budgets only go into a Budgets sheet created just now, never into an existing plan.
    const exampleBudgets = createdSheets.indexOf(CONFIG.SHEET_NAMES.BUDGETS) >= 0 ? addExampleBudgets_() : 0;
    syncSheets_(buildModel_());
    return { createdSheets: createdSheets, categoriesAdded: categoriesAdded, exampleBudgets: exampleBudgets };
  });
}

function setupMessage_(result) {
  let message = result.createdSheets.length
    ? 'Created the ' + result.createdSheets.join(', ') + ' sheet' + (result.createdSheets.length > 1 ? 's' : '') + '.'
    : 'All BudgetWise sheets were already in place.';
  if (result.categoriesAdded) message += ' Added ' + result.categoriesAdded + ' default categories.';
  if (result.exampleBudgets) {
    message += ' Added ' + result.exampleBudgets + ' example monthly budgets (' +
      CONFIG.EXAMPLE_BUDGETS.map(function(b) { return b.category; }).join(', ') +
      ') to the Budgets sheet: change the amounts or delete the rows to match your own plan.';
  }
  const currency = getSelectedCurrency();
  message += ' Amounts are shown in ' + currency.name + ' (' + currency.code + '); change it with Tools > Set currency.';
  return message + ' Existing sheets were left untouched. Add transactions from the sidebar or import a CSV file from your bank.';
}

/**
 * Writes headers, formats and validation for a BudgetWise sheet.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @param {string} sheetName
 */
function setupSheetStructure_(sheet, sheetName) {
  const headers = headersFor_(sheetName);
  if (!headers) return;
  const money = moneyFormat_();
  const date = dateFormat_();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers])
    .setBackground(CONFIG.HEADER_COLORS[sheetName] || '#4285f4')
    .setFontColor('white')
    .setFontWeight('bold')
    .setHorizontalAlignment('center');
  sheet.setFrozenRows(1);

  switch (sheetName) {
    case CONFIG.SHEET_NAMES.TRANSACTIONS:
      sheet.getRange('A2:A').setNumberFormat(date);
      sheet.getRange('E2:E').setNumberFormat(money);
      sheet.getRange('I2:I').setNumberFormat(date + ' hh:mm');
      sheet.getRange('D2:D').setDataValidation(listValidation_(['expense', 'income']));
      [100, 220, 140, 90, 100, 120, 100, 160, 140].forEach(function(width, i) {
        sheet.setColumnWidth(i + 1, width);
      });
      break;
    case CONFIG.SHEET_NAMES.BUDGETS:
      sheet.getRange('C2:E').setNumberFormat(money);
      sheet.getRange('F2:F').setNumberFormat('0%');
      sheet.getRange('H2:H').setNumberFormat(date);
      sheet.getRange('B2:B').setDataValidation(listValidation_(CONFIG.BUDGET_PERIODS));
      [150, 120, 130, 120, 120, 80, 110].forEach(function(width, i) {
        sheet.setColumnWidth(i + 1, width);
      });
      break;
    case CONFIG.SHEET_NAMES.CATEGORIES:
      sheet.getRange('G2:G').setNumberFormat(date);
      sheet.getRange('B2:B').setDataValidation(listValidation_(['expense', 'income']));
      break;
    case CONFIG.SHEET_NAMES.MONTHLY_SUMMARY:
      sheet.getRange('A2:A').setNumberFormat('mmmm yyyy');
      sheet.getRange('B2:D').setNumberFormat(money);
      sheet.getRange('E2:E').setNumberFormat('0.0%');
      sheet.getRange('F2:F').setNumberFormat(money);
      sheet.getRange('H2:H').setNumberFormat('0');
      sheet.getRange(1, 6).setNote('Monthly budget total (weekly, quarterly and yearly budgets converted to a month) minus that month\'s expenses. Positive means under budget.');
      break;
    case CONFIG.SHEET_NAMES.DEBTS:
      sheet.getRange('B2:B').setNumberFormat(money);
      sheet.getRange('C2:C').setNumberFormat('0.00');
      sheet.getRange('D2:D').setNumberFormat(money);
      sheet.setColumnWidth(1, 180);
      break;
    case CONFIG.SHEET_NAMES.RECURRING:
      // Definitions, not transactions: nothing reaches the Transactions sheet until one falls due.
      sheet.getRange(1, 6).setValue('Amount (' + getSelectedCurrency().code + ')');
      sheet.getRange('F2:F').setNumberFormat(money);
      sheet.getRange('I2:J').setNumberFormat(date);
      sheet.getRange('H2:H').setDataValidation(listValidation_(CONFIG.FREQUENCIES.map(function(f) { return f.id; })));
      sheet.getRange('E2:E').setDataValidation(listValidation_(['expense', 'income']));
      break;
    case CONFIG.SHEET_NAMES.GOALS:
      // Progress is never stored here: it is measured from the Transactions sheet when a goal is read.
      sheet.getRange(1, 3).setValue('Target Amount (' + getSelectedCurrency().code + ')');
      sheet.getRange('C2:C').setNumberFormat(money);
      sheet.getRange('D2:D').setNumberFormat(date);
      sheet.getRange('F2:F').setNumberFormat(date);
      break;
    default:
      break;
  }
}

/** Number format of money cells for the chosen currency, e.g. "₦"#,##0.00 */
function moneyFormat_() {
  return currencyNumberFormat(getSelectedCurrency());
}

/** Sheets date format chosen in Settings (yyyy-mm-dd, mm/dd/yyyy or dd/mm/yyyy). */
function dateFormat_() {
  return CONFIG.DATE_FORMATS[getSettings().dateFormat] || CONFIG.DATE_FORMATS[CONFIG.DEFAULT_SETTINGS.dateFormat];
}

function headersFor_(sheetName) {
  switch (sheetName) {
    case CONFIG.SHEET_NAMES.TRANSACTIONS: return CONFIG.HEADERS.TRANSACTIONS;
    case CONFIG.SHEET_NAMES.BUDGETS: return CONFIG.HEADERS.BUDGETS;
    case CONFIG.SHEET_NAMES.CATEGORIES: return CONFIG.HEADERS.CATEGORIES;
    case CONFIG.SHEET_NAMES.MONTHLY_SUMMARY: return CONFIG.HEADERS.MONTHLY_SUMMARY;
    case CONFIG.SHEET_NAMES.DEBTS: return CONFIG.HEADERS.DEBTS;
    case CONFIG.SHEET_NAMES.RECURRING: return CONFIG.HEADERS.RECURRING;
    case CONFIG.SHEET_NAMES.GOALS: return CONFIG.HEADERS.GOALS;
    default: return null;
  }
}

function listValidation_(values) {
  return SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(true).build();
}

function initializeDefaultCategories_() {
  const sheet = ensureSheet_(CONFIG.SHEET_NAMES.CATEGORIES);
  if (sheet.getLastRow() > 1) return 0;
  const now = new Date();
  const rows = CONFIG.DEFAULT_CATEGORIES.map(function(category) {
    return [category.name, category.type, category.color, category.icon, 'Default ' + category.type + ' category', true, now, Utilities.getUuid()];
  });
  sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  return rows.length;
}

function addExampleBudgets_() {
  const sheet = ensureSheet_(CONFIG.SHEET_NAMES.BUDGETS);
  if (sheet.getLastRow() > 1) return 0;
  const now = new Date();
  const rows = CONFIG.EXAMPLE_BUDGETS.map(function(budget) {
    return [budget.category, 'monthly', budget.amount, 0, budget.amount, 0, 'On track', now, Utilities.getUuid()];
  });
  sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  sheet.getRange(2, 1, rows.length, 1).setNotes(rows.map(function() { return [CONFIG.EXAMPLE_BUDGET_NOTE]; }));
  return rows.length;
}

/**
 * Transaction Management
 */

/**
 * Add a new transaction.
 * @param {Object} transaction {date: 'yyyy-mm-dd', description, amount, type, category, account, tags, notes}
 * @return {Object} {success, transactionId, message}
 */
function addTransaction(transaction) {
  const tz = getTimeZone_();
  const record = validateTransaction_(transaction || {}, tz, getSettings());
  const transactionId = Utilities.getUuid();
  withDocumentLock_(function() {
    const sheet = ensureSheet_(CONFIG.SHEET_NAMES.TRANSACTIONS);
    sheet.appendRow([
      record.date,
      safeText_(record.description),
      safeText_(record.category),
      record.type,
      record.amount,
      safeText_(record.account),
      safeText_(record.tags),
      safeText_(record.notes),
      new Date(),
      transactionId
    ]);
    const row = sheet.getLastRow();
    sheet.getRange(row, 1).setNumberFormat(dateFormat_());
    sheet.getRange(row, 5).setNumberFormat(moneyFormat_());
    syncSheets_(buildModel_());
  });
  return {
    success: true,
    transactionId: transactionId,
    message: (record.type === 'income' ? 'Income' : 'Expense') + ' "' + record.description + '" added.'
  };
}

function validateTransaction_(input, tz, settings) {
  const date = parseIsoDate_(input.date, tz);
  if (!date) throw new Error('Enter a valid date for the transaction.');
  const description = cleanText_(input.description);
  if (!description) throw new Error('Enter a description for the transaction.');
  if (description.length > 250) throw new Error('The description is too long (250 characters at most).');
  const amount = parseAmount_(input.amount);
  if (amount === null || !(amount > 0)) throw new Error('Enter an amount greater than zero.');
  if (amount >= 1e12) throw new Error('The amount is too large.');
  const type = normalizeType_(input.type === undefined || input.type === '' ? 'expense' : input.type);
  if (!type) throw new Error('The transaction type must be "income" or "expense".');
  const category = cleanText_(input.category) || 'Uncategorized';
  if (category.length > 100) throw new Error('The category name is too long (100 characters at most).');
  const notes = cleanText_(input.notes);
  if (notes.length > 1000) throw new Error('The notes are too long (1000 characters at most).');
  return {
    date: date,
    description: description,
    category: category,
    type: type,
    amount: roundMoney_(amount),
    account: cleanText_(input.account).slice(0, 100) || settings.defaultAccount,
    tags: cleanText_(input.tags).slice(0, 200),
    notes: notes
  };
}

/**
 * Reads every transaction row as plain data. Dates are 'yyyy-MM-dd' keys in the spreadsheet's
 * time zone; rows without a valid date keep dateKey ''.
 */
function readTransactions_(tz) {
  const table = readTable_(CONFIG.SHEET_NAMES.TRANSACTIONS, CONFIG.HEADERS.TRANSACTIONS);
  if (!table) return [];
  const transactions = [];
  table.rows.forEach(function(row, i) {
    const description = cleanText_(table.cell(row, 'Description'));
    const amount = parseAmount_(table.cell(row, 'Amount'));
    const date = toDate_(table.cell(row, 'Date'), tz);
    if (!description && amount === null && !date) return; // blank row
    const dateKey = date ? Utilities.formatDate(date, tz, 'yyyy-MM-dd') : '';
    transactions.push({
      rowNumber: i + 2,
      dateKey: dateKey,
      monthKey: dateKey.slice(0, 7),
      description: description,
      category: cleanText_(table.cell(row, 'Category')) || 'Uncategorized',
      type: normalizeType_(table.cell(row, 'Type')) || 'expense',
      amount: amount === null ? 0 : amount,
      account: cleanText_(table.cell(row, 'Account')),
      tags: cleanText_(table.cell(row, 'Tags')),
      notes: cleanText_(table.cell(row, 'Notes')),
      id: cleanText_(table.cell(row, 'ID'))
    });
  });
  return transactions;
}

/** Newest first: by date, then by position in the sheet. */
function sortNewestFirst_(transactions) {
  return transactions.slice().sort(function(a, b) {
    if (a.dateKey !== b.dateKey) return a.dateKey < b.dateKey ? 1 : -1;
    return b.rowNumber - a.rowNumber;
  });
}

function publicTransaction_(transaction, todayKey) {
  return {
    date: transaction.dateKey,
    dateLabel: transaction.dateKey ? formatDayLabel_(transaction.dateKey, todayKey) : 'No date',
    description: transaction.description,
    category: transaction.category,
    type: transaction.type,
    amount: transaction.amount,
    // Money in (+) or out (-): a negative expense (a refund) is money in.
    flow: transaction.type === 'income' ? transaction.amount : -transaction.amount,
    account: transaction.account
  };
}

/**
 * Budget Management
 */

/**
 * Create a new budget.
 * @param {Object} budget {category, amount, period}
 * @return {Object} {success, budgetId, message}
 */
function createBudget(budget) {
  budget = budget || {};
  const category = cleanText_(budget.category);
  if (!category) throw new Error('Choose a category for the budget.');
  if (category.length > 100) throw new Error('The category name is too long (100 characters at most).');
  const amount = parseAmount_(budget.amount);
  if (amount === null || !(amount > 0)) throw new Error('Enter a budget amount greater than zero.');
  const period = normalizePeriod_(budget.period === undefined || budget.period === '' ? getSettings().budgetPeriod : budget.period);
  if (!period) throw new Error('The budget period must be weekly, monthly, quarterly or yearly.');
  const budgetId = Utilities.getUuid();
  withDocumentLock_(function() {
    const duplicate = readBudgets_().some(function(existing) {
      return existing.category.toLowerCase() === category.toLowerCase() && existing.period === period;
    });
    if (duplicate) {
      throw new Error('A ' + period + ' budget for ' + category + ' already exists. Change its amount in the Budgets sheet.');
    }
    const sheet = ensureSheet_(CONFIG.SHEET_NAMES.BUDGETS);
    sheet.appendRow([safeText_(category), period, roundMoney_(amount), 0, roundMoney_(amount), 0, 'On track', new Date(), budgetId]);
    syncSheets_(buildModel_());
  });
  return { success: true, budgetId: budgetId, message: 'Created a ' + period + ' budget for ' + category + '.' };
}

function readBudgets_() {
  const table = readTable_(CONFIG.SHEET_NAMES.BUDGETS, CONFIG.HEADERS.BUDGETS);
  if (!table) return [];
  const budgets = [];
  table.rows.forEach(function(row, i) {
    const category = cleanText_(table.cell(row, 'Category'));
    const budgeted = parseAmount_(table.cell(row, 'Budgeted Amount'));
    if (!category || budgeted === null) return;
    budgets.push({
      rowNumber: i + 2,
      category: category,
      period: normalizePeriod_(table.cell(row, 'Budget Period')) || 'monthly',
      budgeted: budgeted
    });
  });
  return budgets;
}

/** Adds spent, remaining, % used and status for the period that contains today. */
function computeBudgets_(budgets, transactions, todayKey, weekStartsOn) {
  return budgets.map(function(budget) {
    const range = periodRange_(budget.period, todayKey, weekStartsOn);
    const categoryKey = budget.category.toLowerCase();
    let spent = 0;
    transactions.forEach(function(t) {
      if (t.type === 'expense' && t.dateKey && t.dateKey >= range.start && t.dateKey <= range.end &&
          t.category.toLowerCase() === categoryKey) {
        spent += t.amount;
      }
    });
    spent = roundMoney_(spent);
    const ratio = budget.budgeted > 0 ? spent / budget.budgeted : 0;
    return {
      rowNumber: budget.rowNumber,
      category: budget.category,
      period: budget.period,
      budgeted: roundMoney_(budget.budgeted),
      spent: spent,
      remaining: roundMoney_(budget.budgeted - spent),
      ratio: ratio,
      status: budgetStatus_(ratio),
      periodStart: range.start,
      periodEnd: range.end
    };
  });
}

function budgetStatus_(ratio) {
  if (ratio > 1) return 'Over budget';
  if (ratio >= CONFIG.NEAR_LIMIT_RATIO) return 'Near limit';
  return 'On track';
}

function publicBudget_(budget, colors) {
  return {
    category: budget.category,
    period: budget.period,
    budgeted: budget.budgeted,
    spent: budget.spent,
    remaining: budget.remaining,
    percentUsed: Math.round(budget.ratio * 100),
    status: budget.status,
    periodLabel: formatDayLabel_(budget.periodStart, budget.periodEnd) + ' - ' + formatDayLabel_(budget.periodEnd, budget.periodEnd),
    color: (colors && colors[budget.category.toLowerCase()]) || ''
  };
}

/**
 * Start and end ('yyyy-MM-dd') of the budget period that contains todayKey.
 * @param {string} period weekly | monthly | quarterly | yearly
 * @param {string} todayKey 'yyyy-MM-dd' in the spreadsheet time zone
 * @param {string} weekStartsOn monday | sunday
 */
function periodRange_(period, todayKey, weekStartsOn) {
  const parts = todayKey.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  if (period === 'yearly') return { start: year + '-01-01', end: year + '-12-31' };
  if (period === 'quarterly') {
    const firstMonth = Math.floor((month - 1) / 3) * 3 + 1;
    return { start: dayKey_(year, firstMonth, 1), end: dayKey_(year, firstMonth + 2, daysInMonth_(year, firstMonth + 2)) };
  }
  if (period === 'weekly') {
    const today = Date.UTC(year, month - 1, parts[2]);
    const firstDay = weekStartsOn === 'sunday' ? 0 : 1;
    const offset = (new Date(today).getUTCDay() - firstDay + 7) % 7;
    const start = new Date(today - offset * 86400000);
    const end = new Date(start.getTime() + 6 * 86400000);
    return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
  }
  return { start: dayKey_(year, month, 1), end: dayKey_(year, month, daysInMonth_(year, month)) };
}

/** Converts a budget amount to its monthly equivalent. */
function monthlyEquivalent_(budget) {
  switch (budget.period) {
    case 'weekly': return budget.budgeted * 52 / 12;
    case 'quarterly': return budget.budgeted / 3;
    case 'yearly': return budget.budgeted / 12;
    default: return budget.budgeted;
  }
}

/**
 * Category Management
 */

function readCategories_() {
  const table = readTable_(CONFIG.SHEET_NAMES.CATEGORIES, CONFIG.HEADERS.CATEGORIES);
  if (!table) return [];
  const categories = [];
  table.rows.forEach(function(row) {
    const name = cleanText_(table.cell(row, 'Name'));
    if (!name) return;
    const active = table.cell(row, 'Active');
    categories.push({
      name: name,
      type: normalizeType_(table.cell(row, 'Type')) || 'expense',
      color: /^#[0-9a-f]{6}$/i.test(cleanText_(table.cell(row, 'Color'))) ? cleanText_(table.cell(row, 'Color')) : '',
      description: cleanText_(table.cell(row, 'Description')),
      // Blank counts as active; FALSE, "no", "0" or "inactive" switch a category off.
      active: !(active === false || /^(false|no|n|0|inactive)$/i.test(String(active).trim()))
    });
  });
  return categories;
}

/**
 * Get all active categories.
 * @return {Array<Object>} [{name, type, color, description}]
 */
function getCategories() {
  return readCategories_().filter(function(category) { return category.active; }).map(function(category) {
    return { name: category.name, type: category.type, color: category.color, description: category.description };
  });
}

/**
 * Add a new category.
 * @param {Object} category {name, type, color, description}
 * @return {Object} {success, categoryId, categories, message}
 */
function addCategory(category) {
  category = category || {};
  const name = cleanText_(category.name);
  if (!name) throw new Error('Enter a name for the category.');
  if (name.length > 50) throw new Error('The category name is too long (50 characters at most).');
  const type = normalizeType_(category.type);
  if (!type) throw new Error('The category type must be "income" or "expense".');
  const color = /^#[0-9a-f]{6}$/i.test(cleanText_(category.color)) ? cleanText_(category.color) : '#4285f4';
  const categoryId = Utilities.getUuid();
  withDocumentLock_(function() {
    const exists = readCategories_().some(function(existing) { return existing.name.toLowerCase() === name.toLowerCase(); });
    if (exists) throw new Error('A category named "' + name + '" already exists.');
    const sheet = ensureSheet_(CONFIG.SHEET_NAMES.CATEGORIES);
    sheet.appendRow([safeText_(name), type, color, 'category', safeText_(cleanText_(category.description).slice(0, 200)), true, new Date(), categoryId]);
  });
  return { success: true, categoryId: categoryId, categories: getCategories(), message: 'Added the ' + type + ' category "' + name + '".' };
}

/**
 * Analytics and Reporting
 */

/** Groups transactions by 'yyyy-MM' month key. */
function summarizeByMonth_(transactions) {
  const months = {};
  transactions.forEach(function(t) {
    if (!t.monthKey) return;
    const month = months[t.monthKey] || (months[t.monthKey] = { income: 0, expenses: 0, count: 0, expenseCount: 0, byCategory: {} });
    month.count++;
    if (t.type === 'income') {
      month.income += t.amount;
    } else {
      month.expenses += t.amount;
      month.expenseCount++;
      month.byCategory[t.category] = (month.byCategory[t.category] || 0) + t.amount;
    }
  });
  return months;
}

/** Turns raw monthly totals into the summary shown in the sidebar, dashboard and Monthly Summary sheet. */
function finalizeMonth_(monthKey, raw) {
  raw = raw || { income: 0, expenses: 0, count: 0, expenseCount: 0, byCategory: {} };
  const income = roundMoney_(raw.income);
  const expenses = roundMoney_(raw.expenses);
  const net = roundMoney_(income - expenses);
  const categories = Object.keys(raw.byCategory).map(function(name) {
    return { category: name, amount: roundMoney_(raw.byCategory[name]) };
  }).filter(function(c) { return c.amount !== 0; }).sort(function(a, b) { return b.amount - a.amount; });
  categories.forEach(function(c) { c.share = expenses > 0 ? c.amount / expenses : 0; });
  return {
    monthKey: monthKey,
    totalIncome: income,
    totalExpenses: expenses,
    netAmount: net,
    savingsRatio: income > 0 ? net / income : 0,
    transactionCount: raw.count,
    expenseCount: raw.expenseCount,
    averageExpense: raw.expenseCount ? roundMoney_(expenses / raw.expenseCount) : 0,
    topExpenseCategory: categories.length && categories[0].amount > 0 ? categories[0].category : '',
    categories: categories
  };
}

function publicSummary_(summary) {
  return {
    totalIncome: summary.totalIncome,
    totalExpenses: summary.totalExpenses,
    netAmount: summary.netAmount,
    savingsRate: Math.round(summary.savingsRatio * 1000) / 10,
    transactionCount: summary.transactionCount,
    expenseCount: summary.expenseCount,
    averageExpense: summary.averageExpense,
    topExpenseCategory: summary.topExpenseCategory
  };
}

/**
 * Reads transactions, budgets, categories and settings once and computes everything the UI shows.
 */
function buildModel_() {
  const tz = getTimeZone_();
  const settings = getSettings();
  const todayKey = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const transactions = readTransactions_(tz);
  const categories = readCategories_();
  const colors = {};
  categories.forEach(function(category) {
    if (category.color) colors[category.name.toLowerCase()] = category.color;
  });
  return {
    tz: tz,
    settings: settings,
    todayKey: todayKey,
    currentMonthKey: todayKey.slice(0, 7),
    transactions: transactions,
    budgets: computeBudgets_(readBudgets_(), transactions, todayKey, settings.weekStartsOn),
    categories: categories,
    colors: colors
  };
}

/**
 * Builds the model and, when no other BudgetWise action holds the lock, brings the computed
 * columns of the Budgets and Monthly Summary sheets up to date (for example after the user
 * edited transactions directly in the sheet or a new month started).
 */
function loadModel_() {
  if (!isSetUp_()) return buildModel_();
  const lock = LockService.getDocumentLock() || LockService.getScriptLock();
  if (!lock.tryLock(3000)) return buildModel_();
  try {
    const model = buildModel_();
    try {
      syncSheets_(model);
    } catch (error) {
      console.warn('BudgetWise could not update the Budgets and Monthly Summary sheets: ' + errorMessage_(error));
    }
    return model;
  } finally {
    lock.releaseLock();
  }
}

/** Writes computed values to the Budgets and Monthly Summary sheets, only where they changed. */
function syncSheets_(model) {
  syncBudgetsSheet_(model);
  syncMonthlySummarySheet_(model);
}

function syncBudgetsSheet_(model) {
  const sheet = getSheet_(CONFIG.SHEET_NAMES.BUDGETS);
  if (!sheet || !model.budgets.length) return;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const spentColumn = headerIndex_(headers, 'Spent Amount', 3) + 1;
  // Spent Amount, Remaining, % Used and Status are next to each other in the Budgets sheet.
  const range = sheet.getRange(2, spentColumn, lastRow - 1, 4);
  const current = range.getValues();
  const updated = current.map(function(row) { return row.slice(); });
  model.budgets.forEach(function(budget) {
    updated[budget.rowNumber - 2] = [budget.spent, budget.remaining, Math.round(budget.ratio * 10000) / 10000, budget.status];
  });
  if (JSON.stringify(normalizeCells_(current)) === JSON.stringify(normalizeCells_(updated))) return;
  range.setValues(updated);
  const money = moneyFormat_();
  range.setNumberFormats(updated.map(function() { return [money, money, '0%', '@']; }));
}

function syncMonthlySummarySheet_(model) {
  const sheet = getSheet_(CONFIG.SHEET_NAMES.MONTHLY_SUMMARY);
  if (!sheet) return;
  const rows = monthlySummaryRows_(model);
  const width = CONFIG.HEADERS.MONTHLY_SUMMARY.length;
  const lastRow = sheet.getLastRow();
  const current = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, width).getValues() : [];
  const comparable = function(table) {
    return JSON.stringify(normalizeCells_(table.map(function(row) {
      return [row[0] instanceof Date ? Utilities.formatDate(row[0], model.tz, 'yyyy-MM') : row[0]].concat(row.slice(1));
    })));
  };
  if (comparable(current) === comparable(rows)) return;
  if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, width).clearContent();
  if (!rows.length) return;
  const range = sheet.getRange(2, 1, rows.length, width);
  range.setValues(rows);
  const money = moneyFormat_();
  range.setNumberFormats(rows.map(function() {
    return ['mmmm yyyy', money, money, money, '0.0%', money, '@', '0'];
  }));
}

/** One row per month that has transactions, oldest first. */
function monthlySummaryRows_(model) {
  const months = summarizeByMonth_(model.transactions);
  const monthlyBudget = model.budgets.reduce(function(sum, budget) { return sum + monthlyEquivalent_(budget); }, 0);
  return Object.keys(months).sort().map(function(monthKey) {
    const summary = finalizeMonth_(monthKey, months[monthKey]);
    return [
      Utilities.parseDate(monthKey + '-01', model.tz, 'yyyy-MM-dd'),
      summary.totalIncome,
      summary.totalExpenses,
      summary.netAmount,
      Math.round(summary.savingsRatio * 10000) / 10000,
      model.budgets.length ? roundMoney_(monthlyBudget - summary.totalExpenses) : '',
      summary.topExpenseCategory,
      summary.transactionCount
    ];
  });
}

/**
 * Get comprehensive data for the sidebar. Everything returned is plain data (no Date objects),
 * because google.script.run hands the page null when a result contains a Date.
 * @return {Object} Sidebar data
 */
function getBudgetWiseData() {
  const model = loadModel_();
  const summary = finalizeMonth_(model.currentMonthKey, summarizeByMonth_(model.transactions)[model.currentMonthKey]);
  const recurring = recurringData_(model);
  return {
    version: CONFIG.VERSION,
    needsSetup: !isSetUp_(),
    settings: model.settings,
    currency: getSelectedCurrency(),
    today: model.todayKey,
    monthLabel: formatMonthLabel_(model.currentMonthKey),
    summary: publicSummary_(summary),
    budgets: model.budgets.map(function(budget) { return publicBudget_(budget, model.colors); }),
    recentTransactions: sortNewestFirst_(model.transactions).slice(0, 10).map(function(t) {
      return publicTransaction_(t, model.todayKey);
    }),
    categories: model.categories.filter(function(c) { return c.active; }).map(function(c) {
      return { name: c.name, type: c.type, color: c.color };
    }),
    recurring: recurring.recurring,
    recurringDue: recurring.dueCount,
    frequencies: CONFIG.FREQUENCIES.map(function(f) { return { id: f.id, label: f.label }; }),
    goals: goalsData_(model)
  };
}

/**
 * Data for the dashboard dialog.
 * @param {string=} monthKey 'yyyy-MM'; defaults to the current month
 * @return {Object} KPIs, six-month trend, category breakdown, budgets and transactions
 */
function getDashboardData(monthKey) {
  const model = loadModel_();
  const months = summarizeByMonth_(model.transactions);
  const selected = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(monthKey || '')) ? String(monthKey) : model.currentMonthKey;
  const monthKeys = Object.keys(months);
  [model.currentMonthKey, selected].forEach(function(key) {
    if (monthKeys.indexOf(key) < 0) monthKeys.push(key);
  });
  monthKeys.sort().reverse();
  const summary = finalizeMonth_(selected, months[selected]);
  const trend = [];
  for (let offset = -5; offset <= 0; offset++) {
    const key = addMonths_(selected, offset);
    const month = finalizeMonth_(key, months[key]);
    trend.push({ key: key, label: CONFIG.MONTH_NAMES[Number(key.slice(5, 7)) - 1].slice(0, 3), income: month.totalIncome, expenses: month.totalExpenses });
  }
  const monthTransactions = sortNewestFirst_(model.transactions.filter(function(t) { return t.monthKey === selected; }));
  return {
    currency: getSelectedCurrency(),
    needsSetup: !isSetUp_(),
    hasData: model.transactions.length > 0,
    monthKey: selected,
    monthLabel: formatMonthLabel_(selected),
    months: monthKeys.map(function(key) { return { key: key, label: formatMonthLabel_(key) }; }),
    summary: publicSummary_(summary),
    trend: trend,
    categories: summary.categories.map(function(c) {
      return { category: c.category, amount: c.amount, share: Math.round(c.share * 1000) / 10, color: model.colors[c.category.toLowerCase()] || '' };
    }),
    budgets: model.budgets.map(function(budget) { return publicBudget_(budget, model.colors); }),
    transactions: monthTransactions.slice(0, 25).map(function(t) { return publicTransaction_(t, model.todayKey); }),
    transactionTotal: monthTransactions.length
  };
}

/**
 * Settings
 */

/**
 * The settings of this spreadsheet. The currency is not part of the stored blob: it lives in one
 * document property (Currency.gs) so every caller reads a single source of truth.
 * @return {Object} {currency (code), dateFormat, defaultAccount, budgetPeriod, weekStartsOn}
 */
function getSettings() {
  let stored = {};
  try {
    stored = JSON.parse(PropertiesService.getDocumentProperties().getProperty(CONFIG.PROPERTIES_KEYS.SETTINGS) || '{}') || {};
  } catch (error) {
    stored = {};
  }
  const settings = sanitizeSettings_(stored);
  settings.currency = getSelectedCurrency().code;
  return settings;
}

function sanitizeSettings_(input) {
  const defaults = CONFIG.DEFAULT_SETTINGS;
  return {
    dateFormat: CONFIG.DATE_FORMATS[input.dateFormat] ? input.dateFormat : defaults.dateFormat,
    defaultAccount: cleanText_(input.defaultAccount).slice(0, 50) || defaults.defaultAccount,
    budgetPeriod: normalizePeriod_(input.budgetPeriod) || defaults.budgetPeriod,
    weekStartsOn: String(input.weekStartsOn || '').toLowerCase() === 'sunday' ? 'sunday' : 'monday'
  };
}

/**
 * Save the settings dialog. A new currency or date format re-formats the BudgetWise sheets; the
 * stored amounts are not converted.
 * @param {Object} settings {currency, dateFormat, defaultAccount, budgetPeriod, weekStartsOn}
 * @return {Object} {success, settings, currency, currencyChanged, message}
 */
function saveSettings(settings) {
  settings = settings || {};
  const wanted = String(settings.currency || '').trim().toUpperCase();
  if (!CURRENCIES.some(function(c) { return c.code === wanted; })) throw new Error('Choose a currency from the list.');
  if (!CONFIG.DATE_FORMATS[settings.dateFormat]) throw new Error('Choose a date format from the list.');
  if (!normalizePeriod_(settings.budgetPeriod)) throw new Error('Choose a default budget period.');
  if (['monday', 'sunday'].indexOf(String(settings.weekStartsOn || '').toLowerCase()) < 0) throw new Error('Choose the day your week starts on.');
  const before = getSettings();
  const clean = sanitizeSettings_(settings);
  PropertiesService.getDocumentProperties().setProperty(CONFIG.PROPERTIES_KEYS.SETTINGS, JSON.stringify(clean));
  setSelectedCurrency(wanted);
  const currencyChanged = before.currency !== wanted;
  // Only re-format when something that affects the formats moved, so saving an unrelated
  // preference does not touch the sheets.
  if (currencyChanged || before.dateFormat !== clean.dateFormat) withDocumentLock_(applyFormatting_);
  loadModel_(); // weekly budgets depend on the first day of the week
  clean.currency = wanted;
  return { success: true, settings: clean, currency: getSelectedCurrency(), currencyChanged: currencyChanged, message: 'Settings saved.' };
}

/**
 * Data for the settings dialog.
 * @return {Object} {settings, currencies, periods, dateFormats, categories}
 */
function getSettingsData() {
  return {
    settings: getSettings(),
    currency: getSelectedCurrency(),
    currencies: getCurrencies(),
    periods: CONFIG.BUDGET_PERIODS.slice(),
    dateFormats: Object.keys(CONFIG.DATE_FORMATS),
    needsSetup: !isSetUp_(),
    categories: readCategories_().map(function(c) { return { name: c.name, type: c.type, active: c.active }; })
  };
}

/**
 * Currency
 */

/**
 * Everything a page needs to render the currency picker.
 * @return {Object} {success, selected, currencies, note}
 */
function getCurrencyState() {
  return {
    success: true,
    selected: getSelectedCurrency(),
    currencies: getCurrencies(),
    note: 'Changing the currency re-formats existing figures. It does not convert them.'
  };
}

/**
 * Sets the document currency and re-applies the money formats. Stored amounts are not converted:
 * they are the figures the user entered.
 * @param {string} code currency code, e.g. NGN
 * @return {Object} {success, currency, sheetsUpdated, message}
 */
function setDocumentCurrency(code) {
  const wanted = String(code || '').trim().toUpperCase();
  if (!CURRENCIES.some(function(c) { return c.code === wanted; })) throw new Error('"' + wanted + '" is not in the currency list. Nothing was changed.');
  const result = withDocumentLock_(function() {
    setSelectedCurrency(wanted);
    return applyFormatting_();
  });
  return {
    success: true,
    currency: result.currency,
    sheetsUpdated: result.sheetsUpdated,
    message: 'Amounts now display as ' + formatMoney(1234567.89, result.currency) + '. Existing figures were re-formatted, not converted.'
  };
}

/**
 * Applies the chosen currency's number format and the chosen date format to every BudgetWise
 * sheet that exists, and puts the currency code in the headers that name one.
 * @return {{currency: Object, sheetsUpdated: number}}
 */
function applyFormatting_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const currency = getSelectedCurrency();
  const money = currencyNumberFormat(currency);
  const date = dateFormat_();
  const names = CONFIG.SHEET_NAMES;
  const plan = [
    { name: names.TRANSACTIONS, money: ['E2:E'], dates: ['A2:A'], dateTimes: ['I2:I'] },
    { name: names.BUDGETS, money: ['C2:E'], dates: ['H2:H'] },
    { name: names.CATEGORIES, dates: ['G2:G'] },
    { name: names.MONTHLY_SUMMARY, money: ['B2:D', 'F2:F'] },
    { name: names.DEBTS, money: ['B2:B', 'D2:D'] },
    { name: names.RECURRING, money: ['F2:F'], dates: ['I2:J'], headers: { 6: 'Amount (' + currency.code + ')' } },
    { name: names.GOALS, money: ['C2:C'], dates: ['D2:D', 'F2:F'], headers: { 3: 'Target Amount (' + currency.code + ')' } }
  ];
  let sheetsUpdated = 0;
  plan.forEach(function(entry) {
    const sheet = spreadsheet.getSheetByName(entry.name);
    if (!sheet) return;
    (entry.money || []).forEach(function(a1) { sheet.getRange(a1).setNumberFormat(money); });
    (entry.dates || []).forEach(function(a1) { sheet.getRange(a1).setNumberFormat(date); });
    (entry.dateTimes || []).forEach(function(a1) { sheet.getRange(a1).setNumberFormat(date + ' hh:mm'); });
    Object.keys(entry.headers || {}).forEach(function(column) { sheet.getRange(1, Number(column)).setValue(entry.headers[column]); });
    sheetsUpdated++;
  });
  return { currency: currency, sheetsUpdated: sheetsUpdated };
}

/**
 * Menu: asks for a currency code (for people who work from the menu instead of Settings).
 */
function chooseCurrencyFromMenu() {
  const ui = SpreadsheetApp.getUi();
  const current = getSelectedCurrency();
  const codes = getCurrencies().map(function(c) { return c.code; });
  const response = ui.prompt(
    'Set currency',
    'Currency code to use for this spreadsheet (currently ' + current.code + ').\n\n' + codes.join(', '),
    ui.ButtonSet.OK_CANCEL);
  if (response.getSelectedButton() !== ui.Button.OK) return;
  const wanted = String(response.getResponseText() || '').trim().toUpperCase();
  if (!wanted) return;
  if (codes.indexOf(wanted) === -1) {
    ui.alert('Unknown currency', wanted + ' is not in the list. Nothing was changed.', ui.ButtonSet.OK);
    return;
  }
  try {
    ui.alert('Currency set', setDocumentCurrency(wanted).message, ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('Currency not changed', errorMessage_(error), ui.ButtonSet.OK);
  }
}

/**
 * UI Functions
 */

/**
 * Show the main BudgetWise sidebar
 */
function showSidebar() {
  SpreadsheetApp.getUi().showSidebar(HtmlService.createTemplateFromFile('Sidebar').evaluate().setTitle('BudgetWise'));
}

/** Menu: opens the Add Transaction dialog. */
function showAddTransaction() {
  showDialog_('AddTransaction', 'Add New Transaction', 440, 600);
}

/** Menu: opens the Create Budget dialog. */
function showCreateBudget() {
  showDialog_('CreateBudget', 'Create New Budget', 440, 440);
}

function showDashboard() {
  showDialog_('Dashboard', 'BudgetWise Dashboard', 920, 660);
}

function showImportTransactions() {
  showDialog_('Import', 'Import Transactions', 780, 640);
}

function exportFinancialData() {
  showDialog_('Export', 'Export Data', 600, 580);
}

function showDebtCalculator() {
  showDialog_('DebtCalculator', 'Debt Payoff Calculator', 880, 660);
}

function showSettings() {
  showDialog_('Settings', 'BudgetWise Settings', 560, 700);
}

function showDialog_(fileName, title, width, height) {
  const output = HtmlService.createTemplateFromFile(fileName).evaluate().setWidth(width).setHeight(height);
  SpreadsheetApp.getUi().showModalDialog(output, title);
}

/**
 * Data the Add Transaction and Create Budget dialogs need: today in the spreadsheet's time zone,
 * the settings that pre-fill them, the currency and the active categories.
 * @return {Object} {today, defaultAccount, budgetPeriod, currency, categories, periods}
 */
function getFormDefaults() {
  const settings = getSettings();
  return {
    today: Utilities.formatDate(new Date(), getTimeZone_(), 'yyyy-MM-dd'),
    defaultAccount: settings.defaultAccount,
    budgetPeriod: settings.budgetPeriod,
    currency: getSelectedCurrency(),
    categories: getCategories(),
    periods: CONFIG.BUDGET_PERIODS.slice()
  };
}

/** Inserts another HTML file (the shared styles) into a template: <?!= include('Styles'); ?> */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Utility Functions
 */

function getTimeZone_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || Session.getScriptTimeZone();
}

function getSheet_(sheetName) {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
}

/**
 * Get or create a sheet by name
 * @param {string} sheetName - Name of the sheet
 * @return {GoogleAppsScript.Spreadsheet.Sheet} The sheet object
 */
function ensureSheet_(sheetName) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
    setupSheetStructure_(sheet, sheetName);
  }
  return sheet;
}

function isSetUp_() {
  return !!getSheet_(CONFIG.SHEET_NAMES.TRANSACTIONS) && !!getSheet_(CONFIG.SHEET_NAMES.CATEGORIES);
}

/**
 * Reads a sheet in one call. Columns are found by header name, so inserted or reordered
 * columns keep working; a missing header falls back to its default position.
 * @return {{rows: Array<Array>, cell: function(Array, string): *}|null} null when the sheet is missing or has no data rows
 */
function readTable_(sheetName, expectedHeaders) {
  const sheet = getSheet_(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const index = {};
  expectedHeaders.forEach(function(name, defaultIndex) {
    index[name] = headerIndex_(headers, name, defaultIndex < headers.length ? defaultIndex : -1);
  });
  return {
    rows: values.slice(1),
    cell: function(row, name) {
      const i = index[name];
      return i >= 0 && i < row.length ? row[i] : '';
    }
  };
}

function headerIndex_(headers, name, fallback) {
  const wanted = name.toLowerCase();
  for (let i = 0; i < headers.length; i++) {
    if (String(headers[i]).trim().toLowerCase() === wanted) return i;
  }
  return fallback;
}

/** Runs a read-modify-write section while holding the document lock. */
function withDocumentLock_(callback) {
  const lock = LockService.getDocumentLock() || LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('BudgetWise is busy updating this spreadsheet. Please try again in a moment.');
  }
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

/** Trims text and removes control characters; null and undefined become ''. */
function cleanText_(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return '';
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
}

/**
 * Keeps text as text when written to a cell: text starting with = + - @ would become a formula,
 * and text such as "1234" or "3/4" would become a number or a date.
 */
function safeText_(text) {
  if (!text) return '';
  const value = String(text);
  if (/^[=+\-@]/.test(value) || /^[\d.,]+%?$/.test(value) || /^\d{1,4}[-/.]\d{1,2}([-/.]\d{1,4})?$/.test(value) || /^(true|false)$/i.test(value)) {
    return '\'' + value;
  }
  return value;
}

/**
 * Parses amounts such as 1234.5, "1,234.50", "$45.00", "(45.00)", "45.00-", "-45", "1.234,56"
 * or "19.99%". Returns null when the value is not a number.
 */
function parseAmount_(value) {
  if (typeof value === 'number') return isFinite(value) ? value : null;
  if (value === null || value === undefined || value instanceof Date) return null;
  let text = String(value).replace(/\s+/g, '');
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (/-$/.test(text)) {
    negative = !negative;
    text = text.slice(0, -1);
  }
  // An ISO currency code before or after the number (USD45.00, 45.00EUR); any other letter means "not a number".
  text = text.replace(/^[A-Z]{3}(?=[-+]?[^A-Za-z]*\d)/, '').replace(/([\d.,])[A-Z]{3}$/, '$1');
  if (/[A-Za-z]/.test(text)) return null;
  text = text.replace(/[^\d.,+-]/g, ''); // currency symbols, %, apostrophe thousands separators
  if (text.charAt(0) === '-') {
    negative = !negative;
    text = text.slice(1);
  } else if (text.charAt(0) === '+') {
    text = text.slice(1);
  }
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(text) || /^\d+,\d{1,2}$/.test(text)) {
    text = text.replace(/\./g, '').replace(',', '.'); // decimal comma
  } else {
    text = text.replace(/,/g, '');
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return null;
  const number = parseFloat(text);
  if (!isFinite(number)) return null;
  return negative ? -number : number;
}

function roundMoney_(value) {
  const number = Number(value) || 0;
  return Math.sign(number) * Math.round((Math.abs(number) + Number.EPSILON) * 100) / 100;
}

function normalizeType_(value) {
  const type = String(value === null || value === undefined ? '' : value).trim().toLowerCase();
  if (['income', 'credit', 'cr', 'deposit', 'inflow', 'money in'].indexOf(type) >= 0) return 'income';
  if (['expense', 'debit', 'dr', 'withdrawal', 'payment', 'purchase', 'outflow', 'money out'].indexOf(type) >= 0) return 'expense';
  return null;
}

function normalizePeriod_(value) {
  const period = String(value === null || value === undefined ? '' : value).trim().toLowerCase();
  if (period === 'weekly' || period === 'week') return 'weekly';
  if (period === 'monthly' || period === 'month') return 'monthly';
  if (period === 'quarterly' || period === 'quarter') return 'quarterly';
  if (['yearly', 'year', 'annual', 'annually'].indexOf(period) >= 0) return 'yearly';
  return null;
}

/** A date cell (or text such as 2024-06-15 / 6/15/2024) as a Date; null if it is not a date. */
function toDate_(value, tz) {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (match) return makeDate_(Number(match[1]), Number(match[2]), Number(match[3]), tz);
  match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (match) return makeDate_(Number(match[3]), Number(match[1]), Number(match[2]), tz);
  return null;
}

/** Parses 'yyyy-mm-dd' (what <input type="date"> sends) as midnight in the spreadsheet time zone. */
function parseIsoDate_(value, tz) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value === null || value === undefined ? '' : value).trim());
  return match ? makeDate_(Number(match[1]), Number(match[2]), Number(match[3]), tz) : null;
}

/** Midnight of a calendar day in the given time zone, or null for an impossible date. */
function makeDate_(year, month, day, tz) {
  if (!(year >= 1900 && year <= 2200) || !(month >= 1 && month <= 12) || !(day >= 1 && day <= daysInMonth_(year, month))) return null;
  return Utilities.parseDate(dayKey_(year, month, day), tz, 'yyyy-MM-dd');
}

function dayKey_(year, month, day) {
  return year + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
}

function daysInMonth_(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Adds months to a 'yyyy-MM' key. */
function addMonths_(monthKey, delta) {
  const total = Number(monthKey.slice(0, 4)) * 12 + Number(monthKey.slice(5, 7)) - 1 + delta;
  const month = total % 12 + 1;
  return Math.floor(total / 12) + '-' + (month < 10 ? '0' : '') + month;
}

/** 'yyyy-MM' -> 'December 2026' */
function formatMonthLabel_(monthKey) {
  return CONFIG.MONTH_NAMES[Number(monthKey.slice(5, 7)) - 1] + ' ' + monthKey.slice(0, 4);
}

/** 'yyyy-MM-dd' -> 'Dec 1' (same year as referenceKey) or 'Dec 1, 2025'. */
function formatDayLabel_(dateKey, referenceKey) {
  const label = CONFIG.MONTH_NAMES[Number(dateKey.slice(5, 7)) - 1].slice(0, 3) + ' ' + Number(dateKey.slice(8, 10));
  return referenceKey && referenceKey.slice(0, 4) === dateKey.slice(0, 4) ? label : label + ', ' + dateKey.slice(0, 4);
}

/** Numbers rounded to cents and everything else as strings, for comparing sheet contents. */
function normalizeCells_(table) {
  return table.map(function(row) {
    return row.map(function(value) {
      if (typeof value === 'number') return Math.round(value * 10000) / 10000;
      if (value instanceof Date) return value.getTime();
      return String(value === null || value === undefined ? '' : value);
    });
  });
}

function errorMessage_(error) {
  return error && error.message ? error.message : String(error);
}
