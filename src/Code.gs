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
    MONTHLY_SUMMARY: 'Monthly Summary'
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
      .addItem('Export Data', 'exportFinancialData')
      .addItem('Debt Calculator', 'showDebtCalculator'))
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
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    
    // Create necessary sheets if they don't exist
    createBudgetWiseSheets();
    
    // Initialize default categories
    initializeDefaultCategories();
    
    // Create initial budget template
    createInitialBudgetTemplate();
    
    SpreadsheetApp.getUi().alert('BudgetWise setup completed! You can now start managing your finances.');
    
    // Open the sidebar after setup
    showSidebar();
    
  } catch (error) {
    console.error('Error setting up BudgetWise:', error);
    SpreadsheetApp.getUi().alert('Error setting up BudgetWise: ' + error.toString());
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
  }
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
    sheet.appendRow(transactionData);
    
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
    
    sheet.appendRow(budgetData);
    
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
function importTransactions(csvData, mapping) {
  try {
    const lines = csvData.split('\n');
    if (lines.length < 2) {
      return { success: false, error: 'No data to import' };
    }
    
    const headers = lines[0].split(',').map(h => h.trim());
    let importedCount = 0;
    let errorCount = 0;
    
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      
      const values = lines[i].split(',').map(v => v.trim());
      
      try {
        const transaction = {
          date: values[mapping.dateColumn] || new Date().toISOString().split('T')[0],
          description: values[mapping.descriptionColumn] || 'Imported Transaction',
          amount: parseFloat(values[mapping.amountColumn]) || 0,
          category: values[mapping.categoryColumn] || 'Imported',
          type: values[mapping.typeColumn] || 'expense',
          account: values[mapping.accountColumn] || 'Imported',
          notes: `Imported on ${new Date().toLocaleDateString()}`
        };
        
        const result = addTransaction(transaction);
        if (result.success) {
          importedCount++;
        } else {
          errorCount++;
        }
        
      } catch (error) {
        errorCount++;
        console.error(`Error importing row ${i}:`, error);
      }
    }
    
    return {
      success: true,
      importedCount: importedCount,
      errorCount: errorCount,
      message: `Imported ${importedCount} transactions with ${errorCount} errors`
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
  return settingsJson ? JSON.parse(settingsJson) : {
    currency: 'USD',
    dateFormat: 'MM/DD/YYYY',
    defaultAccount: 'Primary',
    budgetPeriod: 'monthly'
  };
}

function saveSettings(settings) {
  PropertiesService.getDocumentProperties().setProperty(CONFIG.PROPERTIES_KEYS.SETTINGS, JSON.stringify(settings));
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
  return {
    summary: getFinancialSummary(),
    recentTransactions: getTransactions('month').slice(0, 10),
    budgets: getBudgets(),
    categories: getCategories(),
    settings: getSettings(),
    analytics: getAnalytics()
  };
}