/**
 * BudgetWise - Personal Finance Management for Google Sheets
 * Author: Isreal Oyarinde
 * Description: The easiest way to manage your money in Google Sheets
 */

// Global configuration
const CONFIG = {
  VERSION: '1.0.0',
  PROPERTIES_KEYS: {
    SETTINGS: 'budgetwise_settings',
    CATEGORIES: 'budgetwise_categories',
    BUDGETS: 'budgetwise_budgets',
    TRANSACTIONS: 'budgetwise_transactions',
    ANALYTICS: 'budgetwise_analytics'
  },
  SHEET_NAMES: {
    DASHBOARD: 'BudgetWise Dashboard',
    TRANSACTIONS: 'Transactions',
    BUDGETS: 'Budgets',
    CATEGORIES: 'Categories',
    MONTHLY_SUMMARY: 'Monthly Summary',
    RECURRING: 'Recurring Transactions',
    GOALS: 'Savings Goals'
  },
  // How often a recurring definition repeats, and how far its next date moves.
  FREQUENCIES: [
    { id: 'daily', label: 'Daily', days: 1 },
    { id: 'weekly', label: 'Weekly', days: 7 },
    { id: 'biweekly', label: 'Every 2 weeks', days: 14 },
    { id: 'monthly', label: 'Monthly', months: 1 },
    { id: 'quarterly', label: 'Every 3 months', months: 3 },
    { id: 'yearly', label: 'Yearly', months: 12 }
  ],
  // A single run never generates more than this many occurrences for one
  // definition, so a next date left years in the past cannot flood the sheet.
  MAX_OCCURRENCES_PER_RUN: 60,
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
  ]
};

/**
 * Initialize BudgetWise when spreadsheet is opened
 */
function onOpen() {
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
      .addItem('Generate due recurring transactions', 'generateRecurringFromMenu')
      .addItem('Set currency', 'chooseCurrencyFromMenu'))
    .addSeparator()
    .addItem('Setup BudgetWise', 'setupBudgetWise')
    .addItem('Settings', 'showSettings')
    .addToUi();
}

/**
 * Show the main BudgetWise sidebar
 */
function showSidebar() {
  const html = HtmlService.createTemplateFromFile('Sidebar');
  html.data = getBudgetWiseData();
  
  const htmlOutput = html.evaluate()
    .setTitle('BudgetWise')
    .setWidth(450);
    
  SpreadsheetApp.getUi().showSidebar(htmlOutput);
}

/**
 * Setup BudgetWise sheets and initial data
 */
function setupBudgetWise() {
  try {
    const currency = getSelectedCurrency();

    // Create necessary sheets if they don't exist. Existing sheets are left
    // exactly as they are, so a second run cannot lose data.
    createBudgetWiseSheets();

    // Initialize default categories
    initializeDefaultCategories();

    // Create initial budget template
    createInitialBudgetTemplate();

    const ui = getUiSafe_();
    if (ui) {
      ui.alert('BudgetWise setup completed. Amounts are shown in ' + currency.name +
        ' (' + currency.code + ').\n\nExisting sheets were left untouched.');
      // Open the sidebar after setup
      showSidebar();
    }

    return { success: true, currency: currency, message: 'BudgetWise setup completed.' };

  } catch (error) {
    console.error('Error setting up BudgetWise:', error);
    const ui = getUiSafe_();
    if (ui) ui.alert('Error setting up BudgetWise: ' + error.toString());
    return { success: false, error: error.toString() };
  }
}

/**
 * Returns the spreadsheet UI, or null when there is no UI context
 * (installable triggers, API executions). Callers must treat null as
 * "cannot talk to the user".
 */
function getUiSafe_() {
  try {
    return SpreadsheetApp.getUi();
  } catch (e) {
    return null;
  }
}

/**
 * Create necessary sheets for BudgetWise
 */
function createBudgetWiseSheets() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  
  // Create sheets if they don't exist
  Object.values(CONFIG.SHEET_NAMES).forEach(sheetName => {
    if (!spreadsheet.getSheetByName(sheetName)) {
      const sheet = spreadsheet.insertSheet(sheetName);
      
      // Setup sheet-specific headers and formatting
      setupSheetStructure(sheet, sheetName);
    }
  });
}

/**
 * Setup structure for specific sheets
 * @param {Sheet} sheet - The sheet to setup
 * @param {string} sheetName - Name of the sheet
 */
function setupSheetStructure(sheet, sheetName) {
  switch (sheetName) {
    case CONFIG.SHEET_NAMES.TRANSACTIONS:
      setupTransactionsSheet(sheet);
      break;
    case CONFIG.SHEET_NAMES.BUDGETS:
      setupBudgetsSheet(sheet);
      break;
    case CONFIG.SHEET_NAMES.CATEGORIES:
      setupCategoriesSheet(sheet);
      break;
    case CONFIG.SHEET_NAMES.MONTHLY_SUMMARY:
      setupMonthlySummarySheet(sheet);
      break;
    case CONFIG.SHEET_NAMES.DASHBOARD:
      setupDashboardSheet(sheet);
      break;
    case CONFIG.SHEET_NAMES.RECURRING:
      setupRecurringSheet(sheet);
      break;
    case CONFIG.SHEET_NAMES.GOALS:
      setupGoalsSheet(sheet);
      break;
  }
}

/**
 * Structure for the recurring-transaction definitions.
 * These are definitions, not transactions: nothing appears in the Transactions
 * sheet until the definition falls due and is materialised.
 */
function setupRecurringSheet(sheet) {
  const currency = getSelectedCurrency();
  const headers = [
    'ID', 'Active', 'Description', 'Category', 'Type', 'Amount (' + currency.code + ')',
    'Account', 'Frequency', 'Next Date', 'Last Generated', 'Notes'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length)
    .setBackground('#673ab7').setFontColor('white').setFontWeight('bold')
    .setHorizontalAlignment('center');

  sheet.getRange(2, 6, 500, 1).setNumberFormat(currencyNumberFormat(currency));
  sheet.getRange(2, 9, 500, 2).setNumberFormat('yyyy-mm-dd');
  sheet.setFrozenRows(1);
}

/**
 * Structure for savings goals. Progress is never stored here — it is computed
 * from the transactions that actually exist, so it cannot go stale or be faked.
 */
function setupGoalsSheet(sheet) {
  const currency = getSelectedCurrency();
  const headers = [
    'ID', 'Goal', 'Target Amount (' + currency.code + ')', 'Target Date',
    'Linked Category', 'Start Date', 'Status', 'Notes'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length)
    .setBackground('#00897b').setFontColor('white').setFontWeight('bold')
    .setHorizontalAlignment('center');

  sheet.getRange(2, 3, 500, 1).setNumberFormat(currencyNumberFormat(currency));
  sheet.getRange(2, 4, 500, 1).setNumberFormat('yyyy-mm-dd');
  sheet.getRange(2, 6, 500, 1).setNumberFormat('yyyy-mm-dd');
  sheet.setFrozenRows(1);
}

/**
 * Setup transactions sheet structure
 * @param {Sheet} sheet - Transactions sheet
 */
function setupTransactionsSheet(sheet) {
  const headers = [
    'Date', 'Description', 'Category', 'Type', 'Amount', 
    'Account', 'Tags', 'Notes', 'Created At', 'ID'
  ];
  
  // Set headers
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  
  // Format header row
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setBackground('#4285f4')
           .setFontColor('white')
           .setFontWeight('bold')
           .setHorizontalAlignment('center');
  
  // Set column widths
  sheet.setColumnWidth(1, 100); // Date
  sheet.setColumnWidth(2, 200); // Description
  sheet.setColumnWidth(3, 120); // Category
  sheet.setColumnWidth(4, 80);  // Type
  sheet.setColumnWidth(5, 100); // Amount
  sheet.setColumnWidth(6, 120); // Account
  sheet.setColumnWidth(7, 100); // Tags
  sheet.setColumnWidth(8, 150); // Notes
  
  // Freeze header row
  sheet.setFrozenRows(1);
}

/**
 * Setup budgets sheet structure
 * @param {Sheet} sheet - Budgets sheet
 */
function setupBudgetsSheet(sheet) {
  const headers = [
    'Category', 'Budget Period', 'Budgeted Amount', 'Spent Amount', 
    'Remaining', '% Used', 'Status', 'Created Date', 'ID'
  ];
  
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  
  // Format header row
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setBackground('#34a853')
           .setFontColor('white')
           .setFontWeight('bold')
           .setHorizontalAlignment('center');
  
  // Set column widths and formats
  sheet.setColumnWidth(1, 150); // Category
  sheet.setColumnWidth(2, 120); // Budget Period
  sheet.setColumnWidth(3, 120); // Budgeted Amount
  sheet.setColumnWidth(4, 120); // Spent Amount
  sheet.setColumnWidth(5, 120); // Remaining
  sheet.setColumnWidth(6, 80);  // % Used
  sheet.setColumnWidth(7, 100); // Status
  
  sheet.setFrozenRows(1);
}

/**
 * Setup categories sheet structure
 * @param {Sheet} sheet - Categories sheet
 */
function setupCategoriesSheet(sheet) {
  const headers = [
    'Name', 'Type', 'Color', 'Icon', 'Description', 'Active', 'Created Date', 'ID'
  ];
  
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  
  // Format header row
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setBackground('#ff9800')
           .setFontColor('white')
           .setFontWeight('bold')
           .setHorizontalAlignment('center');
  
  sheet.setFrozenRows(1);
}

/**
 * Setup monthly summary sheet structure
 * @param {Sheet} sheet - Monthly summary sheet
 */
function setupMonthlySummarySheet(sheet) {
  const headers = [
    'Month', 'Total Income', 'Total Expenses', 'Net Amount', 
    'Savings Rate', 'Budget Variance', 'Top Category', 'Transaction Count'
  ];
  
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  
  // Format header row
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setBackground('#9c27b0')
           .setFontColor('white')
           .setFontWeight('bold')
           .setHorizontalAlignment('center');
  
  sheet.setFrozenRows(1);
}

/**
 * Setup dashboard sheet structure
 * @param {Sheet} sheet - Dashboard sheet
 */
function setupDashboardSheet(sheet) {
  // Create a basic dashboard layout
  sheet.getRange('A1').setValue('BudgetWise Financial Dashboard');
  sheet.getRange('A1').setFontSize(18).setFontWeight('bold');
  
  // Add placeholders for charts and summaries
  sheet.getRange('A3').setValue('Monthly Overview');
  sheet.getRange('A5').setValue('Income vs Expenses');
  sheet.getRange('A10').setValue('Budget Performance');
  sheet.getRange('A15').setValue('Expense Categories');
}

/**
 * Transaction Management
 */

/**
 * Add a new transaction
 * @param {Object} transaction - Transaction details
 * @return {Object} Result object
 */
function addTransaction(transaction) {
  try {
    // Validate transaction data
    if (!transaction.date || !transaction.description || !transaction.amount) {
      return { success: false, error: 'Missing required transaction fields' };
    }
    
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.TRANSACTIONS);
    const transactionId = Utilities.getUuid();
    
    const transactionData = [
      transaction.date,
      transaction.description,
      transaction.category || 'Uncategorized',
      transaction.type || 'expense',
      parseFloat(transaction.amount),
      transaction.account || 'Default',
      transaction.tags || '',
      transaction.notes || '',
      new Date().toISOString(),
      transactionId
    ];
    
    // Add transaction to sheet
    sheet.appendRow(sanitizeRowValues_(transactionData));
    
    // Update budgets
    updateBudgetSpending(transaction.category, transaction.amount, transaction.type);
    
    // Update analytics
    updateTransactionAnalytics(transaction);
    
    return { success: true, transactionId: transactionId };
    
  } catch (error) {
    console.error('Error adding transaction:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Get transactions for a specific period
 * @param {string} period - Period filter (month, year, all)
 * @param {string} value - Period value
 * @return {Array} Array of transactions
 */
function getTransactions(period = 'month', value = null) {
  try {
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.TRANSACTIONS);
    const data = sheet.getDataRange().getValues();
    
    if (data.length <= 1) return []; // No data except headers
    
    const headers = data[0];
    const transactions = [];
    
    const now = new Date();
    const targetMonth = value ? new Date(value).getMonth() : now.getMonth();
    const targetYear = value ? new Date(value).getFullYear() : now.getFullYear();
    
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const transactionDate = new Date(row[0]);
      
      // Filter by period
      let includeTransaction = true;
      if (period === 'month') {
        includeTransaction = transactionDate.getMonth() === targetMonth && 
                           transactionDate.getFullYear() === targetYear;
      } else if (period === 'year') {
        includeTransaction = transactionDate.getFullYear() === targetYear;
      }
      
      if (includeTransaction) {
        const transaction = {};
        headers.forEach((header, index) => {
          transaction[header.toLowerCase().replace(/\s+/g, '_')] = row[index];
        });
        transactions.push(transaction);
      }
    }
    
    return transactions.reverse(); // Most recent first
    
  } catch (error) {
    console.error('Error getting transactions:', error);
    return [];
  }
}

/**
 * Budget Management
 */

/**
 * Create a new budget
 * @param {Object} budget - Budget details
 * @return {Object} Result object
 */
function createBudget(budget) {
  try {
    if (!budget.category || !budget.amount) {
      return { success: false, error: 'Category and amount are required' };
    }
    
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.BUDGETS);
    const budgetId = Utilities.getUuid();
    
    const budgetData = [
      budget.category,
      budget.period || 'monthly',
      parseFloat(budget.amount),
      0, // Spent amount (initially 0)
      parseFloat(budget.amount), // Remaining (initially full budget)
      0, // % Used (initially 0%)
      'Active',
      new Date().toISOString(),
      budgetId
    ];
    
    // Check if budget already exists for this category and period
    const existingBudgets = getBudgets();
    const existing = existingBudgets.find(b => 
      b.category === budget.category && b.budget_period === budget.period
    );
    
    if (existing) {
      return { success: false, error: 'Budget already exists for this category and period' };
    }
    
    sheet.appendRow(sanitizeRowValues_(budgetData));
    
    return { success: true, budgetId: budgetId };
    
  } catch (error) {
    console.error('Error creating budget:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Get all budgets
 * @return {Array} Array of budgets
 */
function getBudgets() {
  try {
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.BUDGETS);
    const data = sheet.getDataRange().getValues();
    
    if (data.length <= 1) return [];
    
    const headers = data[0];
    const budgets = [];
    
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const budget = {};
      headers.forEach((header, index) => {
        budget[header.toLowerCase().replace(/\s+/g, '_')] = row[index];
      });
      budgets.push(budget);
    }
    
    return budgets;
    
  } catch (error) {
    console.error('Error getting budgets:', error);
    return [];
  }
}

/**
 * Update budget spending when transaction is added
 * @param {string} category - Transaction category
 * @param {number} amount - Transaction amount
 * @param {string} type - Transaction type (income/expense)
 */
function updateBudgetSpending(category, amount, type) {
  try {
    if (type !== 'expense') return; // Only update for expenses
    
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.BUDGETS);
    const data = sheet.getDataRange().getValues();
    
    if (data.length <= 1) return;
    
    const headers = data[0];
    const categoryIndex = headers.indexOf('Category');
    const spentIndex = headers.indexOf('Spent Amount');
    const remainingIndex = headers.indexOf('Remaining');
    const percentUsedIndex = headers.indexOf('% Used');
    const budgetedIndex = headers.indexOf('Budgeted Amount');
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][categoryIndex] === category) {
        const currentSpent = parseFloat(data[i][spentIndex]) || 0;
        const budgetedAmount = parseFloat(data[i][budgetedIndex]) || 0;
        
        const newSpent = currentSpent + parseFloat(amount);
        const newRemaining = budgetedAmount - newSpent;
        const percentUsed = budgetedAmount > 0 ? (newSpent / budgetedAmount) * 100 : 0;
        
        // Update the row
        sheet.getRange(i + 1, spentIndex + 1).setValue(newSpent);
        sheet.getRange(i + 1, remainingIndex + 1).setValue(newRemaining);
        sheet.getRange(i + 1, percentUsedIndex + 1).setValue(Math.round(percentUsed));
        
        break;
      }
    }
    
  } catch (error) {
    console.error('Error updating budget spending:', error);
  }
}

/**
 * Category Management
 */

/**
 * Initialize default categories
 */
function initializeDefaultCategories() {
  const existingCategories = getCategories();
  
  if (existingCategories.length === 0) {
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.CATEGORIES);
    
    CONFIG.DEFAULT_CATEGORIES.forEach(category => {
      const categoryData = [
        category.name,
        category.type,
        category.color,
        category.icon,
        `Default ${category.type} category`,
        true,
        new Date().toISOString(),
        Utilities.getUuid()
      ];
      
      sheet.appendRow(categoryData);
    });
  }
}

/**
 * Get all categories
 * @return {Array} Array of categories
 */
function getCategories() {
  try {
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.CATEGORIES);
    const data = sheet.getDataRange().getValues();
    
    if (data.length <= 1) return [];
    
    const headers = data[0];
    const categories = [];
    
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const category = {};
      headers.forEach((header, index) => {
        category[header.toLowerCase().replace(/\s+/g, '_')] = row[index];
      });
      categories.push(category);
    }
    
    return categories.filter(cat => cat.active);
    
  } catch (error) {
    console.error('Error getting categories:', error);
    return [];
  }
}

/**
 * Add a new category
 * @param {Object} category - Category details
 * @return {Object} Result object
 */
function addCategory(category) {
  try {
    if (!category.name || !category.type) {
      return { success: false, error: 'Category name and type are required' };
    }
    
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.CATEGORIES);
    const categoryId = Utilities.getUuid();
    
    const categoryData = [
      category.name,
      category.type,
      category.color || '#4285f4',
      category.icon || 'category',
      category.description || '',
      true,
      new Date().toISOString(),
      categoryId
    ];
    
    sheet.appendRow(categoryData);
    
    return { success: true, categoryId: categoryId };
    
  } catch (error) {
    console.error('Error adding category:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Analytics and Reporting
 */

/**
 * Get financial summary for dashboard
 * @param {string} period - Period to summarize (month, year)
 * @return {Object} Financial summary
 */
function getFinancialSummary(period = 'month') {
  try {
    const transactions = getTransactions(period);
    
    const summary = {
      totalIncome: 0,
      totalExpenses: 0,
      netAmount: 0,
      transactionCount: transactions.length,
      categoryBreakdown: {},
      topExpenseCategory: null,
      savingsRate: 0,
      budgetPerformance: {}
    };
    
    // Calculate totals and category breakdown
    transactions.forEach(transaction => {
      const amount = parseFloat(transaction.amount) || 0;
      const category = transaction.category || 'Uncategorized';
      const type = transaction.type || 'expense';
      
      if (type === 'income') {
        summary.totalIncome += amount;
      } else {
        summary.totalExpenses += amount;
      }
      
      if (!summary.categoryBreakdown[category]) {
        summary.categoryBreakdown[category] = { income: 0, expense: 0 };
      }
      summary.categoryBreakdown[category][type] += amount;
    });
    
    summary.netAmount = summary.totalIncome - summary.totalExpenses;
    summary.savingsRate = summary.totalIncome > 0 ? 
      ((summary.netAmount / summary.totalIncome) * 100) : 0;
    
    // Find top expense category
    let maxExpense = 0;
    Object.keys(summary.categoryBreakdown).forEach(category => {
      const expense = summary.categoryBreakdown[category].expense;
      if (expense > maxExpense) {
        maxExpense = expense;
        summary.topExpenseCategory = category;
      }
    });
    
    // Get budget performance
    const budgets = getBudgets();
    budgets.forEach(budget => {
      const spent = parseFloat(budget.spent_amount) || 0;
      const budgeted = parseFloat(budget.budgeted_amount) || 0;
      const performance = budgeted > 0 ? (spent / budgeted) * 100 : 0;
      
      summary.budgetPerformance[budget.category] = {
        budgeted: budgeted,
        spent: spent,
        remaining: budgeted - spent,
        performance: Math.round(performance)
      };
    });
    
    return summary;
    
  } catch (error) {
    console.error('Error getting financial summary:', error);
    return {
      totalIncome: 0,
      totalExpenses: 0,
      netAmount: 0,
      transactionCount: 0,
      categoryBreakdown: {},
      topExpenseCategory: null,
      savingsRate: 0,
      budgetPerformance: {}
    };
  }
}

/**
 * Update transaction analytics
 * @param {Object} transaction - Transaction data
 */
function updateTransactionAnalytics(transaction) {
  try {
    const analytics = getAnalytics();
    
    analytics.totalTransactions = (analytics.totalTransactions || 0) + 1;
    analytics.lastTransactionDate = new Date().toISOString();
    
    // Update monthly stats
    const monthKey = new Date().toISOString().slice(0, 7); // YYYY-MM
    if (!analytics.monthlyStats) analytics.monthlyStats = {};
    if (!analytics.monthlyStats[monthKey]) {
      analytics.monthlyStats[monthKey] = { transactions: 0, totalAmount: 0 };
    }
    
    analytics.monthlyStats[monthKey].transactions++;
    if (transaction.type === 'expense') {
      analytics.monthlyStats[monthKey].totalAmount += parseFloat(transaction.amount);
    }
    
    saveAnalytics(analytics);
    
  } catch (error) {
    console.error('Error updating analytics:', error);
  }
}

/**
 * Import and Export
 */

/**
 * Import transactions from CSV data
 * @param {string} csvData - CSV data string
 * @param {Object} mapping - Column mapping configuration
 * @return {Object} Import result
 */
/**
 * Applies a whole batch of spending in one pass over the Budgets sheet.
 *
 * Calling updateBudgetSpending() per transaction re-read the entire Budgets sheet
 * and wrote three cells every time. This reads once, accumulates in memory, and
 * writes the Spent / Remaining / % Used block a single time.
 *
 * @param {Object} categoryTotals - { categoryName: amountSpent }
 * @return {number} Number of budget rows updated
 */
function applyBudgetSpendingBatch(categoryTotals) {
  const categories = Object.keys(categoryTotals);
  if (categories.length === 0) return 0;

  const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.BUDGETS);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return 0;

  const headers = data[0];
  const categoryIndex = headers.indexOf('Category');
  const spentIndex = headers.indexOf('Spent Amount');
  const remainingIndex = headers.indexOf('Remaining');
  const percentUsedIndex = headers.indexOf('% Used');
  const budgetedIndex = headers.indexOf('Budgeted Amount');

  if (categoryIndex === -1 || spentIndex === -1 || remainingIndex === -1 ||
      percentUsedIndex === -1 || budgetedIndex === -1) {
    return 0;
  }

  let updated = 0;
  const block = [];

  for (let i = 1; i < data.length; i++) {
    let spent = parseFloat(data[i][spentIndex]) || 0;
    const budgeted = parseFloat(data[i][budgetedIndex]) || 0;
    const category = data[i][categoryIndex];

    if (Object.prototype.hasOwnProperty.call(categoryTotals, category)) {
      spent += categoryTotals[category];
      updated++;
    }

    const remaining = budgeted - spent;
    const percentUsed = budgeted > 0 ? Math.round((spent / budgeted) * 100) : 0;
    block.push([spent, remaining, percentUsed]);
  }

  // Spent Amount / Remaining / % Used are adjacent columns, so one write covers them.
  sheet.getRange(2, spentIndex + 1, block.length, 3).setValues(block);

  return updated;
}

function importTransactions(csvData, mapping) {
  try {
    // Utilities.parseCsv handles quoted fields containing commas and newlines,
    // which a naive split(',') silently mangles.
    let rows;
    try {
      rows = Utilities.parseCsv(csvData);
    } catch (parseError) {
      return { success: false, error: 'Could not parse the CSV: ' + parseError.message };
    }

    if (!rows || rows.length < 2) {
      return { success: false, error: 'No data to import' };
    }

    const importedOn = new Date().toLocaleDateString();
    const createdAt = new Date().toISOString();
    const transactionRows = [];
    const categoryTotals = {};
    const monthlyTotals = {};
    let errorCount = 0;

    for (let i = 1; i < rows.length; i++) {
      const values = rows[i];
      if (!values || values.join('').trim() === '') continue;

      try {
        const date = String(values[mapping.dateColumn] || '').trim() || new Date().toISOString().split('T')[0];
        const description = String(values[mapping.descriptionColumn] || '').trim() || 'Imported Transaction';
        const amount = parseFloat(values[mapping.amountColumn]) || 0;
        const category = String(values[mapping.categoryColumn] || '').trim() || 'Imported';
        const type = String(values[mapping.typeColumn] || '').trim() || 'expense';
        const account = String(values[mapping.accountColumn] || '').trim() || 'Imported';

        if (!amount) {
          errorCount++;
          continue;
        }

        transactionRows.push([
          date, description, category, type, amount, account, '',
          `Imported on ${importedOn}`, createdAt, Utilities.getUuid()
        ]);

        if (type === 'expense') {
          categoryTotals[category] = (categoryTotals[category] || 0) + amount;
        }

        const monthKey = createdAt.slice(0, 7);
        if (!monthlyTotals[monthKey]) monthlyTotals[monthKey] = { transactions: 0, totalAmount: 0 };
        monthlyTotals[monthKey].transactions++;
        if (type === 'expense') {
          monthlyTotals[monthKey].totalAmount += amount;
        }

      } catch (error) {
        errorCount++;
        console.error(`Error importing row ${i}:`, error);
      }
    }

    if (transactionRows.length === 0) {
      return { success: false, error: 'No valid transactions found in the file.' };
    }

    // One write for every imported row instead of one appendRow per row.
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.TRANSACTIONS);
    sheet.getRange(sheet.getLastRow() + 1, 1, transactionRows.length, transactionRows[0].length)
      .setValues(transactionRows);

    // One pass over the Budgets sheet for the whole import.
    applyBudgetSpendingBatch(categoryTotals);

    // One analytics read/write for the whole import.
    const analytics = getAnalytics();
    analytics.totalTransactions = (analytics.totalTransactions || 0) + transactionRows.length;
    analytics.lastTransactionDate = createdAt;
    if (!analytics.monthlyStats) analytics.monthlyStats = {};
    Object.keys(monthlyTotals).forEach(monthKey => {
      if (!analytics.monthlyStats[monthKey]) {
        analytics.monthlyStats[monthKey] = { transactions: 0, totalAmount: 0 };
      }
      analytics.monthlyStats[monthKey].transactions += monthlyTotals[monthKey].transactions;
      analytics.monthlyStats[monthKey].totalAmount += monthlyTotals[monthKey].totalAmount;
    });
    saveAnalytics(analytics);

    return {
      success: true,
      importedCount: transactionRows.length,
      errorCount: errorCount,
      message: `Imported ${transactionRows.length} transactions with ${errorCount} errors`
    };

  } catch (error) {
    console.error('Error importing transactions:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Create initial budget template
 */
function createInitialBudgetTemplate() {
  const commonCategories = [
    { name: 'Housing', amount: 1200 },
    { name: 'Transportation', amount: 300 },
    { name: 'Food & Dining', amount: 400 },
    { name: 'Utilities', amount: 150 },
    { name: 'Entertainment', amount: 200 },
    { name: 'Savings', amount: 500 }
  ];
  
  commonCategories.forEach(category => {
    createBudget({
      category: category.name,
      amount: category.amount,
      period: 'monthly'
    });
  });
}

/**
 * Utility Functions
 */

/**
 * Get or create a sheet by name
 * @param {string} sheetName - Name of the sheet
 * @return {Sheet} The sheet object
 */
function getOrCreateSheet(sheetName) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(sheetName);
  
  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
    setupSheetStructure(sheet, sheetName);
  }
  
  return sheet;
}

/**
 * Data Storage Functions
 */

function getSettings() {
  const settingsJson = PropertiesService.getDocumentProperties().getProperty(CONFIG.PROPERTIES_KEYS.SETTINGS);
  const stored = settingsJson ? JSON.parse(settingsJson) : {
    dateFormat: 'YYYY-MM-DD',
    defaultAccount: 'Primary',
    budgetPeriod: 'monthly'
  };

  // The currency lives in its own document property (see Currency.gs) so every
  // caller reads one source of truth rather than a copy that can drift.
  stored.currency = getSelectedCurrency().code;
  return stored;
}

function saveSettings(settings) {
  const toStore = settings || {};
  let currencyChanged = false;

  // A currency supplied here is routed to the shared property, not stored twice.
  if (toStore.currency) {
    const before = getSelectedCurrency().code;
    setSelectedCurrency(toStore.currency);
    toStore.currency = getSelectedCurrency().code;
    currencyChanged = before !== toStore.currency;
  }

  PropertiesService.getDocumentProperties()
    .setProperty(CONFIG.PROPERTIES_KEYS.SETTINGS, JSON.stringify(toStore));

  // Only re-format when the currency actually moved, so saving unrelated
  // preferences does not touch the sheets.
  if (currencyChanged) applyCurrencyFormatting();

  return { success: true, currency: getSelectedCurrency(), currencyChanged: currencyChanged };
}

function getAnalytics() {
  const analyticsJson = PropertiesService.getDocumentProperties().getProperty(CONFIG.PROPERTIES_KEYS.ANALYTICS);
  return analyticsJson ? JSON.parse(analyticsJson) : {
    totalTransactions: 0,
    lastTransactionDate: null,
    monthlyStats: {}
  };
}

function saveAnalytics(analytics) {
  PropertiesService.getDocumentProperties().setProperty(CONFIG.PROPERTIES_KEYS.ANALYTICS, JSON.stringify(analytics));
}

/* ------------------------------------------------------------------ *
 * Recurring transactions
 * ------------------------------------------------------------------ */

/**
 * Reads the recurring definitions in one pass.
 */
function getRecurringTransactions() {
  try {
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.RECURRING);
    const lastRow = sheet.getLastRow();

    if (lastRow < 2) {
      return { success: true, recurring: [], currency: getSelectedCurrency() };
    }

    const values = sheet.getRange(2, 1, lastRow - 1, 11).getValues();
    const today = startOfDay_(new Date());
    const recurring = [];

    values.forEach(function (row, index) {
      if (!row[0] && !row[2]) return;
      const nextDate = toDateOrNull_(row[8]);
      recurring.push({
        row: index + 2,
        id: row[0],
        active: row[1] !== false && String(row[1]).toLowerCase() !== 'false' && String(row[1]).toLowerCase() !== 'no',
        description: row[2],
        category: row[3],
        type: row[4] || 'expense',
        amount: parseFloat(row[5]) || 0,
        account: row[6] || 'Primary',
        frequency: String(row[7] || 'monthly').toLowerCase(),
        nextDate: nextDate,
        lastGenerated: toDateOrNull_(row[9]),
        notes: row[10] || '',
        due: nextDate ? nextDate.getTime() <= today.getTime() : false
      });
    });

    return {
      success: true,
      recurring: recurring,
      dueCount: recurring.filter(function (r) { return r.active && r.due; }).length,
      currency: getSelectedCurrency(),
      frequencies: CONFIG.FREQUENCIES
    };

  } catch (error) {
    console.error('Error reading recurring transactions:', error);
    return { success: false, error: error.toString(), recurring: [] };
  }
}

/**
 * Adds a recurring definition. Nothing is written to the Transactions sheet
 * here — the definition only produces transactions when it falls due.
 */
function addRecurringTransaction(definition) {
  try {
    if (!definition || !definition.description || !definition.amount) {
      return { success: false, error: 'Description and amount are required.' };
    }

    const amount = parseFloat(definition.amount);
    if (!isFinite(amount) || amount <= 0) {
      return { success: false, error: 'Amount must be greater than zero.' };
    }

    const frequency = String(definition.frequency || 'monthly').toLowerCase();
    if (!frequencyById_(frequency)) {
      return { success: false, error: 'Unknown frequency: ' + frequency };
    }

    const nextDate = toDateOrNull_(definition.nextDate);
    if (!nextDate) {
      return { success: false, error: 'A valid next date is required.' };
    }

    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.RECURRING);
    const id = Utilities.getUuid();

    sheet.appendRow([
      id,
      true,
      definition.description,
      definition.category || 'Uncategorized',
      definition.type || 'expense',
      amount,
      definition.account || 'Primary',
      frequency,
      nextDate,
      '',
      definition.notes || ''
    ]);

    return { success: true, recurringId: id, message: 'Recurring transaction saved.' };

  } catch (error) {
    console.error('Error adding recurring transaction:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Writes every occurrence that has fallen due into the Transactions sheet.
 *
 * Each generated transaction carries a deterministic id of the form
 * REC-<definition id>-<yyyy-mm-dd>. That id is what makes a second run a no-op:
 * an occurrence whose id is already in the sheet is skipped rather than
 * written again.
 */
function materializeDueRecurring() {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const recurringSheet = getOrCreateSheet(CONFIG.SHEET_NAMES.RECURRING);
    const lastRow = recurringSheet.getLastRow();

    if (lastRow < 2) {
      return { success: true, created: 0, skipped: 0, message: 'No recurring transactions are defined yet.' };
    }

    const definitions = getRecurringTransactions();
    if (!definitions.success) return definitions;

    // Existing generated ids, read once.
    const transactionsSheet = getOrCreateSheet(CONFIG.SHEET_NAMES.TRANSACTIONS);
    const existingIds = {};
    if (transactionsSheet.getLastRow() > 1) {
      const idValues = transactionsSheet.getRange(2, 10, transactionsSheet.getLastRow() - 1, 1).getValues();
      idValues.forEach(function (row) {
        if (row[0]) existingIds[String(row[0])] = true;
      });
    }

    const today = startOfDay_(new Date());
    const createdAt = new Date().toISOString();
    const newTransactions = [];
    const categoryTotals = {};

    // The schedule block is seeded with what is already on the sheet and then
    // updated in place by row number, so a blank row in the middle of the sheet
    // cannot shift every following definition's dates.
    const scheduleBlock = recurringSheet.getRange(2, 9, lastRow - 1, 2).getValues();
    let skipped = 0;
    let capped = 0;

    definitions.recurring.forEach(function (definition) {
      let nextDate = definition.nextDate;
      let lastGenerated = definition.lastGenerated;

      if (definition.active && nextDate) {
        let occurrences = 0;
        while (nextDate.getTime() <= today.getTime()) {
          if (occurrences >= CONFIG.MAX_OCCURRENCES_PER_RUN) { capped++; break; }

          const occurrenceId = 'REC-' + definition.id + '-' + isoDate_(nextDate);

          if (existingIds[occurrenceId]) {
            skipped++;
          } else {
            existingIds[occurrenceId] = true;
            newTransactions.push([
              new Date(nextDate.getTime()),
              definition.description,
              definition.category || 'Uncategorized',
              definition.type || 'expense',
              definition.amount,
              definition.account || 'Primary',
              'recurring',
              definition.notes || '',
              createdAt,
              occurrenceId
            ]);

            if ((definition.type || 'expense') === 'expense') {
              const category = definition.category || 'Uncategorized';
              categoryTotals[category] = (categoryTotals[category] || 0) + definition.amount;
            }
          }

          lastGenerated = new Date(nextDate.getTime());
          nextDate = advanceDate_(nextDate, definition.frequency);
          occurrences++;
        }
      }

      const index = definition.row - 2;
      if (index >= 0 && index < scheduleBlock.length) {
        scheduleBlock[index] = [nextDate || '', lastGenerated || ''];
      }
    });

    // One write for all new transactions.
    if (newTransactions.length) {
      transactionsSheet
        .getRange(transactionsSheet.getLastRow() + 1, 1, newTransactions.length, newTransactions[0].length)
        .setValues(newTransactions);
    }

    // One write for the Next Date / Last Generated columns.
    if (scheduleBlock.length) {
      recurringSheet.getRange(2, 9, scheduleBlock.length, 2).setValues(scheduleBlock);
    }


    // One pass over the Budgets sheet for the whole batch.
    if (Object.keys(categoryTotals).length) {
      applyBudgetSpendingBatch(categoryTotals);
    }

    if (newTransactions.length) {
      const analytics = getAnalytics();
      analytics.totalTransactions = (analytics.totalTransactions || 0) + newTransactions.length;
      analytics.lastTransactionDate = createdAt;
      saveAnalytics(analytics);
    }

    return {
      success: true,
      created: newTransactions.length,
      skipped: skipped,
      capped: capped,
      message: newTransactions.length === 0
        ? (skipped > 0
            ? 'Nothing new: ' + skipped + ' due occurrence' + (skipped === 1 ? '' : 's') + ' had already been generated.'
            : 'No recurring transaction is due.')
        : newTransactions.length + ' transaction' + (newTransactions.length === 1 ? '' : 's') + ' generated' +
          (skipped ? ', ' + skipped + ' already existed' : '') +
          (capped ? '. ' + capped + ' definition(s) hit the ' + CONFIG.MAX_OCCURRENCES_PER_RUN +
            '-occurrence limit for one run; run it again to continue' : '') + '.'
    };

  } catch (error) {
    console.error('Error materializing recurring transactions:', error);
    return { success: false, error: error.toString() };
  }
}

function generateRecurringFromMenu() {
  const ui = SpreadsheetApp.getUi();
  const result = materializeDueRecurring();

  if (!result.success) {
    ui.alert('Recurring transactions', 'Could not generate: ' + result.error, ui.ButtonSet.OK);
    return;
  }
  ui.alert('Recurring transactions', result.message, ui.ButtonSet.OK);
}

function frequencyById_(id) {
  const wanted = String(id || '').toLowerCase();
  for (let i = 0; i < CONFIG.FREQUENCIES.length; i++) {
    if (CONFIG.FREQUENCIES[i].id === wanted) return CONFIG.FREQUENCIES[i];
  }
  return null;
}

/**
 * Moves a date on by one period. Month-based frequencies clamp to the last day
 * of the target month, so the 31st does not silently jump into the next month
 * (31 Jan becomes 28 Feb, or 29 Feb in a leap year). A clamped date becomes the
 * new anchor, so a 31st that lands on a 28th stays on the 28th afterwards.
 */
function advanceDate_(date, frequency) {
  const spec = frequencyById_(frequency) || frequencyById_('monthly');
  const next = new Date(date.getTime());

  if (spec.days) {
    next.setDate(next.getDate() + spec.days);
    return next;
  }

  const day = next.getDate();
  const targetMonth = next.getMonth() + spec.months;
  const probe = new Date(next.getFullYear(), targetMonth, 1);
  const daysInTarget = new Date(probe.getFullYear(), probe.getMonth() + 1, 0).getDate();

  return new Date(probe.getFullYear(), probe.getMonth(), Math.min(day, daysInTarget));
}

function startOfDay_(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function toDateOrNull_(value) {
  if (!value && value !== 0) return null;
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (isNaN(date.getTime())) return null;
  return startOfDay_(date);
}

function isoDate_(date) {
  const month = ('0' + (date.getMonth() + 1)).slice(-2);
  const day = ('0' + date.getDate()).slice(-2);
  return date.getFullYear() + '-' + month + '-' + day;
}

/* ------------------------------------------------------------------ *
 * Savings goals
 * ------------------------------------------------------------------ */

/**
 * Adds a savings goal. Progress is not stored — it is measured from
 * transactions every time the goal is read.
 */
function addSavingsGoal(goal) {
  try {
    if (!goal || !goal.name || !goal.targetAmount) {
      return { success: false, error: 'Goal name and target amount are required.' };
    }

    const targetAmount = parseFloat(goal.targetAmount);
    if (!isFinite(targetAmount) || targetAmount <= 0) {
      return { success: false, error: 'Target amount must be greater than zero.' };
    }

    const targetDate = toDateOrNull_(goal.targetDate);
    if (!targetDate) {
      return { success: false, error: 'A valid target date is required.' };
    }

    const startDate = toDateOrNull_(goal.startDate) || startOfDay_(new Date());
    const category = String(goal.category || '').trim();
    if (!category) {
      return { success: false, error: 'Link the goal to a category, otherwise progress cannot be measured from real transactions.' };
    }

    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.GOALS);
    const id = Utilities.getUuid();

    sheet.appendRow([
      id, goal.name, targetAmount, targetDate, category, startDate, 'Active', goal.notes || ''
    ]);

    return { success: true, goalId: id, message: 'Savings goal saved.' };

  } catch (error) {
    console.error('Error adding savings goal:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Returns each goal with progress computed from the transactions that exist.
 *
 * Progress is the sum of transactions in the goal's linked category dated on or
 * after the goal's start date. When there are none, progress is zero and the
 * goal says so — no projection is invented from thin air.
 */
function getSavingsGoals() {
  try {
    const sheet = getOrCreateSheet(CONFIG.SHEET_NAMES.GOALS);
    const lastRow = sheet.getLastRow();
    const currency = getSelectedCurrency();

    if (lastRow < 2) {
      return { success: true, goals: [], currency: currency };
    }

    const rows = sheet.getRange(2, 1, lastRow - 1, 8).getValues();

    // One read of the transactions for every goal.
    const transactionsSheet = getOrCreateSheet(CONFIG.SHEET_NAMES.TRANSACTIONS);
    const transactions = [];
    if (transactionsSheet.getLastRow() > 1) {
      const values = transactionsSheet.getRange(2, 1, transactionsSheet.getLastRow() - 1, 5).getValues();
      values.forEach(function (row) {
        const date = toDateOrNull_(row[0]);
        const amount = parseFloat(row[4]);
        if (!date || !isFinite(amount)) return;
        transactions.push({ date: date, category: String(row[2] || ''), amount: Math.abs(amount) });
      });
    }

    const today = startOfDay_(new Date());
    const goals = [];

    rows.forEach(function (row, index) {
      if (!row[1]) return;

      const targetAmount = parseFloat(row[2]) || 0;
      const targetDate = toDateOrNull_(row[3]);
      const category = String(row[4] || '');
      const startDate = toDateOrNull_(row[5]);

      let saved = 0;
      let contributions = 0;
      transactions.forEach(function (transaction) {
        if (transaction.category !== category) return;
        if (startDate && transaction.date.getTime() < startDate.getTime()) return;
        saved += transaction.amount;
        contributions++;
      });

      const remaining = Math.max(0, targetAmount - saved);
      const daysLeft = targetDate
        ? Math.round((targetDate.getTime() - today.getTime()) / 86400000)
        : null;
      const monthsLeft = daysLeft === null ? null : daysLeft / 30.44;

      goals.push({
        row: index + 2,
        id: row[0],
        name: row[1],
        targetAmount: targetAmount,
        targetDate: targetDate,
        category: category,
        startDate: startDate,
        status: row[6] || 'Active',
        notes: row[7] || '',
        saved: saved,
        contributions: contributions,
        remaining: remaining,
        percent: targetAmount > 0 ? Math.min(100, (saved / targetAmount) * 100) : 0,
        daysLeft: daysLeft,
        // Only meaningful while there is time left; otherwise the caller is
        // told the date has passed rather than shown a divide-by-zero figure.
        requiredPerMonth: (remaining > 0 && monthsLeft !== null && monthsLeft > 0)
          ? remaining / monthsLeft
          : null,
        achieved: targetAmount > 0 && saved >= targetAmount,
        overdue: daysLeft !== null && daysLeft < 0 && saved < targetAmount,
        note: contributions === 0
          ? 'No transactions in "' + category + '" since the start date, so progress is zero.'
          : contributions + ' transaction' + (contributions === 1 ? '' : 's') + ' in "' + category + '" counted.'
      });
    });

    return { success: true, goals: goals, currency: currency };

  } catch (error) {
    console.error('Error reading savings goals:', error);
    return { success: false, error: error.toString(), goals: [] };
  }
}

/* ------------------------------------------------------------------ *
 * Currency
 * ------------------------------------------------------------------ */

/**
 * Everything the sidebar needs to render the currency picker.
 */
function getCurrencyState() {
  return {
    success: true,
    selected: getSelectedCurrency(),
    currencies: getCurrencies(),
    rateNote: 'Cross-currency rates come from GOOGLEFINANCE inside the sheet and lag the market ' +
      'by about 10-20 minutes.'
  };
}

/**
 * Sets the document currency and re-applies the money formats. Stored amounts
 * are not converted: they are the figures the user entered.
 */
function setDocumentCurrency(code) {
  try {
    const result = setSelectedCurrency(code);
    const applied = applyCurrencyFormatting();

    // Keep the settings blob in step with the document property.
    const settings = getSettings();
    settings.currency = result.currency.code;
    saveSettings(settings);

    return {
      success: true,
      currency: result.currency,
      sheetsUpdated: applied.sheetsUpdated,
      message: 'Amounts now display as ' + formatMoney(1234567.89, result.currency) +
        '. Existing figures were re-formatted, not converted.'
    };
  } catch (error) {
    console.error('Error setting currency:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Applies the selected currency's number format to every money column, and
 * renames the headers that name a currency.
 */
function applyCurrencyFormatting() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const currency = getSelectedCurrency();
  const format = currencyNumberFormat(currency);
  let sheetsUpdated = 0;

  const plan = [
    { name: CONFIG.SHEET_NAMES.TRANSACTIONS, ranges: [[5, 1]], headers: {} },
    { name: CONFIG.SHEET_NAMES.BUDGETS, ranges: [[3, 3]], headers: {} },
    { name: CONFIG.SHEET_NAMES.MONTHLY_SUMMARY, ranges: [[2, 3]], headers: {} },
    {
      name: CONFIG.SHEET_NAMES.RECURRING,
      ranges: [[6, 1]],
      headers: { 6: 'Amount (' + currency.code + ')' }
    },
    {
      name: CONFIG.SHEET_NAMES.GOALS,
      ranges: [[3, 1]],
      headers: { 3: 'Target Amount (' + currency.code + ')' }
    }
  ];

  plan.forEach(function (entry) {
    const sheet = spreadsheet.getSheetByName(entry.name);
    if (!sheet) return;
    const rows = Math.max(sheet.getLastRow() - 1, 1);

    entry.ranges.forEach(function (span) {
      sheet.getRange(2, span[0], rows, span[1]).setNumberFormat(format);
    });
    Object.keys(entry.headers).forEach(function (col) {
      sheet.getRange(1, Number(col)).setValue(entry.headers[col]);
    });
    sheetsUpdated++;
  });

  return { success: true, currency: currency, sheetsUpdated: sheetsUpdated };
}

/**
 * Menu currency picker, for users who work from the menu rather than the
 * sidebar dropdown.
 */
function chooseCurrencyFromMenu() {
  const ui = SpreadsheetApp.getUi();
  const current = getSelectedCurrency();
  const codes = getCurrencies().map(function (c) { return c.code; });

  const response = ui.prompt(
    'Set currency',
    'Currency code to use for this spreadsheet (currently ' + current.code + ').\n\n' +
    codes.join(', '),
    ui.ButtonSet.OK_CANCEL);

  if (response.getSelectedButton() !== ui.Button.OK) return;

  const wanted = String(response.getResponseText() || '').trim().toUpperCase();
  if (!wanted) return;

  if (codes.indexOf(wanted) === -1) {
    ui.alert('Unknown currency', wanted + ' is not in the list. Nothing was changed.', ui.ButtonSet.OK);
    return;
  }

  const result = setDocumentCurrency(wanted);
  ui.alert(result.success ? 'Currency set' : 'Error',
    result.success ? result.message : result.error, ui.ButtonSet.OK);
}

/**
 * UI Functions
 */

function showAddTransaction() {
  const html = HtmlService.createTemplateFromFile('AddTransaction');
  html.categories = getCategories();
  
  const htmlOutput = html.evaluate()
    .setTitle('Add Transaction')
    .setWidth(400)
    .setHeight(500);
    
  SpreadsheetApp.getUi().showModalDialog(htmlOutput, 'Add New Transaction');
}

function showCreateBudget() {
  const html = HtmlService.createTemplateFromFile('CreateBudget');
  html.categories = getCategories().filter(cat => cat.type === 'expense');
  
  const htmlOutput = html.evaluate()
    .setTitle('Create Budget')
    .setWidth(400)
    .setHeight(400);
    
  SpreadsheetApp.getUi().showModalDialog(htmlOutput, 'Create New Budget');
}

function showDashboard() {
  const html = HtmlService.createTemplateFromFile('Dashboard');
  html.summary = getFinancialSummary();
  html.recentTransactions = getTransactions('month').slice(0, 10);
  
  const htmlOutput = html.evaluate()
    .setTitle('Financial Dashboard')
    .setWidth(800)
    .setHeight(600);
    
  SpreadsheetApp.getUi().showModalDialog(htmlOutput, 'BudgetWise Dashboard');
}

function showImportTransactions() {
  // CSV import lives in the sidebar (Import CSV quick action), which needs
  // client-side file access. Open the sidebar so the user can run it there.
  showSidebar();
}

function showSettings() {
  const html = HtmlService.createTemplateFromFile('Settings');
  html.settings = getSettings();
  html.categories = getCategories();
  
  const htmlOutput = html.evaluate()
    .setTitle('BudgetWise Settings')
    .setWidth(500);
    
  SpreadsheetApp.getUi().showSidebar(htmlOutput);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Get comprehensive data for UI
 * @return {Object} All BudgetWise data
 */
function getBudgetWiseData() {
  const recurring = getRecurringTransactions();
  const goals = getSavingsGoals();

  return {
    summary: getFinancialSummary(),
    recentTransactions: getTransactions('month').slice(0, 10),
    budgets: getBudgets(),
    categories: getCategories(),
    settings: getSettings(),
    analytics: getAnalytics(),
    currency: getSelectedCurrency(),
    recurring: recurring.recurring || [],
    recurringDue: recurring.dueCount || 0,
    frequencies: CONFIG.FREQUENCIES,
    goals: goals.goals || []
  };
}
/**
 * Neutralises spreadsheet formula injection on the way into a cell.
 *
 * A cell whose value starts with = + - or @ is a formula, not text. Anything
 * that reached this add-on from outside — something typed into a form, pasted
 * from a spreadsheet, imported from a file — would otherwise be written as a
 * LIVE formula: =IMPORTXML(...) can post a neighbouring cell to another site,
 * and =HYPERLINK(...) puts a link in the sheet that its owner never wrote.
 *
 * A leading apostrophe tells Sheets to store the value as literal text. The
 * apostrophe is a formatting marker, not part of the value, so what the user
 * typed is what they read back.
 */
function sanitizeCellValue_(value) {
  if (typeof value !== 'string') {
    return value;
  }
  // A plain number, signed or not, cannot be a formula. Left alone so "-2"
  // stays a number rather than becoming text.
  if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(value.trim())) {
    return value;
  }
  // The formula parser ignores leading whitespace, so look past it.
  if (/^\s*[=+\-@]/.test(value)) {
    return "'" + value;
  }
  return value;
}

/**
 * sanitizeCellValue_ across one row.
 */
function sanitizeRowValues_(row) {
  return (row || []).map(sanitizeCellValue_);
}


/**
 * Runs once, the moment the add-on is installed.
 *
 * Without this the menu only appears the next time the file is opened, so a
 * new user installs the add-on, looks at an unchanged spreadsheet, and
 * reasonably concludes it is broken. onOpen builds the same menu, so this
 * simply runs it now.
 */
function onInstall(e) {
  onOpen(e);
}
