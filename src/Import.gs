/**
 * BudgetWise - CSV import and export
 * Author: Isreal Oyarinde
 * Description: Imports bank and credit card statements (CSV) into the Transactions sheet and
 * exports BudgetWise data as CSV.
 */

const IMPORT_LIMITS = {
  MAX_CHARACTERS: 5 * 1024 * 1024,
  MAX_ROWS: 10000,
  PREVIEW_ROWS: 6,
  REPORTED_ERRORS: 25
};

const IMPORT_FIELDS = ['dateColumn', 'descriptionColumn', 'amountColumn', 'debitColumn', 'creditColumn', 'typeColumn', 'categoryColumn', 'accountColumn', 'notesColumn'];

/**
 * Reads a CSV file and suggests how its columns map to BudgetWise fields.
 * @param {string} csvText Contents of the CSV file
 * @return {Object} {rows (first rows), rowCount, columnCount, hasHeader, headers, mapping, dateFormat}
 */
function previewCsvImport(csvText) {
  const table = parseCsvText_(csvText);
  const rows = table.rows;
  const hasHeader = looksLikeHeader_(rows[0]);
  if (rows.length < (hasHeader ? 2 : 1)) {
    throw new Error('The file has a header row but no transactions below it.');
  }
  const headers = hasHeader ? rows[0].map(function(cell, i) { return cleanText_(cell) || 'Column ' + (i + 1); }) : columnNames_(table.columnCount);
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const mapping = hasHeader ? guessMappingFromHeaders_(headers) : guessMappingFromValues_(dataRows, table.columnCount);
  const dateFormats = columnDateFormats_(dataRows, table.columnCount);
  return {
    rows: rows.slice(0, IMPORT_LIMITS.PREVIEW_ROWS),
    rowCount: rows.length,
    columnCount: table.columnCount,
    delimiter: table.delimiter,
    hasHeader: hasHeader,
    headers: headers,
    mapping: mapping,
    dateFormat: (mapping.dateColumn >= 0 && dateFormats[mapping.dateColumn]) || detectDateFormat_([]),
    // Detected format of every column that holds dates (null for other columns), so the dialog
    // can follow when the user picks another date column.
    dateFormats: dateFormats,
    defaultAccount: getSettings().defaultAccount
  };
}

function columnDateFormats_(rows, columnCount) {
  const sample = rows.slice(0, 200);
  const formats = [];
  for (let column = 0; column < columnCount; column++) {
    const values = sample.map(function(row) { return cleanText_(row[column]); }).filter(function(value) { return value !== ''; });
    const dates = values.filter(function(value) { return parseDateText_(value, 'MDY', 'UTC') || parseDateText_(value, 'DMY', 'UTC'); });
    formats.push(values.length && dates.length / values.length >= 0.8 ? detectDateFormat_(values) : null);
  }
  return formats;
}

/**
 * Imports transactions from CSV text in one batch write.
 * @param {string} csvText Contents of the CSV file
 * @param {Object} options Column indexes (dateColumn, descriptionColumn, amountColumn, debitColumn,
 *     creditColumn, typeColumn, categoryColumn, accountColumn, notesColumn; -1 = not in the file),
 *     hasHeader (default true), dateFormat ('YMD' | 'MDY' | 'DMY', default detected),
 *     amountSign ('negativeIsExpense' (default) | 'positiveIsExpense'), account (used when there is
 *     no account column), skipDuplicates (default true)
 * @return {Object} {success, imported, duplicates, errorCount, errors: [{line, reason}], message}
 */
function importTransactions(csvText, options) {
  options = options || {};
  const prepared = prepareImport_(csvText, options);
  const dataRows = prepared.dataRows;
  const context = prepared.context;
  const firstLine = prepared.firstLine;
  const skipDuplicates = options.skipDuplicates !== false && options.skipDuplicates !== 'false';

  const result = withDocumentLock_(function() {
    const existing = readTransactions_(context.tz);
    const existingKeys = {};
    const learnedCategories = {};
    existing.forEach(function(t) {
      existingKeys[duplicateKey_(t)] = true;
      if (t.category && t.category !== 'Uncategorized') learnedCategories[t.description.toLowerCase()] = t.category;
    });
    const rows = [];
    const errors = [];
    let duplicates = 0;
    const createdAt = new Date();
    dataRows.forEach(function(cells, i) {
      let record;
      try {
        record = buildImportRecord_(cells, context);
      } catch (error) {
        errors.push({ line: firstLine + i, reason: errorMessage_(error) });
        return;
      }
      if (!record) return; // blank line
      if (skipDuplicates && existingKeys[duplicateKey_(record)]) {
        duplicates++;
        return;
      }
      if (!record.category) record.category = learnedCategories[record.description.toLowerCase()] || 'Uncategorized';
      rows.push([
        record.date,
        safeText_(record.description),
        safeText_(record.category),
        record.type,
        record.amount,
        safeText_(record.account),
        'imported',
        safeText_(record.notes),
        createdAt,
        Utilities.getUuid()
      ]);
    });
    if (rows.length) {
      const sheet = ensureSheet_(CONFIG.SHEET_NAMES.TRANSACTIONS);
      const startRow = appendRows_(sheet, rows);
      sheet.getRange(startRow, 1, rows.length, 1).setNumberFormat(dateFormat_());
      sheet.getRange(startRow, 5, rows.length, 1).setNumberFormat(moneyFormat_());
      sheet.getRange(startRow, 9, rows.length, 1).setNumberFormat(dateFormat_() + ' hh:mm');
      syncSheets_(buildModel_());
    }
    return { imported: rows.length, duplicates: duplicates, errors: errors };
  });

  const parts = ['Imported ' + result.imported + ' transaction' + (result.imported === 1 ? '' : 's') + '.'];
  if (result.duplicates) parts.push('Skipped ' + result.duplicates + ' already in the Transactions sheet.');
  if (result.errors.length) parts.push(result.errors.length + ' row' + (result.errors.length === 1 ? '' : 's') + ' could not be read.');
  return {
    success: true,
    imported: result.imported,
    duplicates: result.duplicates,
    errorCount: result.errors.length,
    errors: result.errors.slice(0, IMPORT_LIMITS.REPORTED_ERRORS),
    dateFormat: context.dateFormat,
    message: parts.join(' ')
  };
}

/**
 * Shows how the first rows will be imported with the chosen options, without writing anything.
 * @param {string} csvText Contents of the CSV file
 * @param {Object} options Same options as importTransactions
 * @return {Object} {dateFormat, rowCount, sample: [{line, date, description, type, amount, category, account}], errors}
 */
function checkCsvImport(csvText, options) {
  const prepared = prepareImport_(csvText, options || {});
  const sample = [];
  const errors = [];
  for (let i = 0; i < prepared.dataRows.length && sample.length + errors.length < 6; i++) {
    const line = prepared.firstLine + i;
    try {
      const record = buildImportRecord_(prepared.dataRows[i], prepared.context);
      if (!record) continue;
      sample.push({
        line: line,
        date: record.dateKey,
        description: record.description,
        type: record.type,
        amount: record.amount,
        category: record.category || 'Uncategorized',
        account: record.account
      });
    } catch (error) {
      errors.push({ line: line, reason: errorMessage_(error) });
    }
  }
  return { dateFormat: prepared.context.dateFormat, rowCount: prepared.dataRows.length, sample: sample, errors: errors };
}

/** Parses the file and validates the column choices shared by checkCsvImport and importTransactions. */
function prepareImport_(csvText, options) {
  const table = parseCsvText_(csvText);
  const hasHeader = options.hasHeader !== false && options.hasHeader !== 'false';
  const dataRows = hasHeader ? table.rows.slice(1) : table.rows;
  if (!dataRows.length) throw new Error('The file has no transaction rows to import.');
  if (dataRows.length > IMPORT_LIMITS.MAX_ROWS) {
    throw new Error('This file has ' + dataRows.length + ' rows; BudgetWise imports up to ' + IMPORT_LIMITS.MAX_ROWS + ' at a time. Split the file and import each part.');
  }
  const mapping = normalizeMapping_(options, table.columnCount);
  if (mapping.dateColumn < 0) throw new Error('Choose the column that holds the transaction date.');
  if (mapping.amountColumn < 0 && mapping.debitColumn < 0 && mapping.creditColumn < 0) {
    throw new Error('Choose the column that holds the amount, or the debit (money out) and credit (money in) columns.');
  }
  const dateFormat = ['YMD', 'MDY', 'DMY'].indexOf(options.dateFormat) >= 0
    ? options.dateFormat
    : detectDateFormat_(dataRows.map(function(row) { return row[mapping.dateColumn]; }));
  return {
    dataRows: dataRows,
    firstLine: hasHeader ? 2 : 1,
    context: {
      tz: getTimeZone_(),
      mapping: mapping,
      dateFormat: dateFormat,
      positiveIsExpense: options.amountSign === 'positiveIsExpense',
      account: cleanText_(options.account).slice(0, 100) || getSettings().defaultAccount
    }
  };
}

/** Turns one CSV row into a transaction, or returns null for a blank row. Throws for unreadable rows. */
function buildImportRecord_(cells, context) {
  const mapping = context.mapping;
  const cell = function(column) { return column >= 0 && column < cells.length ? cleanText_(cells[column]) : ''; };
  if (!cells.some(function(value) { return cleanText_(value) !== ''; })) return null;

  const dateText = cell(mapping.dateColumn);
  if (!dateText) throw new Error('The date is empty.');
  const date = parseDateText_(dateText, context.dateFormat, context.tz);
  if (!date) throw new Error('"' + dateText.slice(0, 40) + '" is not a date in the chosen format.');

  let type = null;
  let amount = null;
  if (mapping.debitColumn >= 0 || mapping.creditColumn >= 0) {
    // A value in the debit column is money out and a value in the credit column is money in,
    // whatever its sign (some banks print debits as negative numbers).
    const debit = parseAmount_(cell(mapping.debitColumn));
    const credit = parseAmount_(cell(mapping.creditColumn));
    if (debit) {
      type = 'expense';
      amount = Math.abs(debit);
    } else if (credit) {
      type = 'income';
      amount = Math.abs(credit);
    }
  }
  if (amount === null && mapping.amountColumn >= 0) {
    const amountText = cell(mapping.amountColumn);
    const value = parseAmount_(amountText);
    if (value === null) throw new Error(amountText ? '"' + amountText.slice(0, 40) + '" is not an amount.' : 'The amount is empty.');
    const statedType = mapping.typeColumn >= 0 ? normalizeType_(cell(mapping.typeColumn)) : null;
    if (statedType) {
      type = statedType;
    } else if (context.positiveIsExpense) {
      type = value > 0 ? 'expense' : 'income';
    } else {
      type = value < 0 ? 'expense' : 'income';
    }
    amount = Math.abs(value);
  }
  if (amount === null) throw new Error('The amount is empty.');
  if (amount === 0) throw new Error('The amount is zero.');

  const description = cell(mapping.descriptionColumn).slice(0, 250) || 'Imported transaction';
  return {
    date: date,
    dateKey: Utilities.formatDate(date, context.tz, 'yyyy-MM-dd'),
    description: description,
    category: cell(mapping.categoryColumn).slice(0, 100),
    type: type,
    amount: roundMoney_(amount),
    account: cell(mapping.accountColumn).slice(0, 100) || context.account,
    notes: cell(mapping.notesColumn).slice(0, 1000)
  };
}

/** Same day, type, amount and description (case-insensitive) counts as the same transaction. */
function duplicateKey_(transaction) {
  return [
    transaction.dateKey,
    transaction.type,
    roundMoney_(transaction.amount).toFixed(2),
    String(transaction.description).toLowerCase().replace(/\s+/g, ' ').trim()
  ].join('|');
}

/** Parses CSV text (comma, semicolon or tab separated) into rows of equal width. */
function parseCsvText_(csvText) {
  let text = csvText === null || csvText === undefined ? '' : String(csvText);
  if (text.length > IMPORT_LIMITS.MAX_CHARACTERS) {
    throw new Error('This file is too large to import at once (5 MB at most). Split it into smaller files.');
  }
  text = text.replace(/^﻿/, '');
  if (!text.trim()) throw new Error('The file is empty. Choose a CSV file exported from your bank or card provider.');
  const delimiter = detectDelimiter_(text);
  let rows;
  try {
    rows = Utilities.parseCsv(text, delimiter);
  } catch (error) {
    throw new Error('This file could not be read as CSV. Save it from your bank as a comma-separated (.csv) file and try again.');
  }
  rows = rows.filter(function(row) {
    return row.some(function(value) { return String(value).trim() !== ''; });
  });
  if (!rows.length) throw new Error('The file is empty. Choose a CSV file exported from your bank or card provider.');
  const columnCount = rows.reduce(function(max, row) { return Math.max(max, row.length); }, 0);
  rows = rows.map(function(row) {
    const padded = row.map(function(value) { return String(value); });
    while (padded.length < columnCount) padded.push('');
    return padded;
  });
  return { rows: rows, columnCount: columnCount, delimiter: delimiter };
}

/** Picks the separator that appears most often outside quotes in the first line. */
function detectDelimiter_(text) {
  const firstLine = text.split(/\r?\n/).filter(function(line) { return line.trim() !== ''; })[0] || '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine.charAt(i);
    if (ch === '"') quoted = !quoted;
    else if (!quoted && counts.hasOwnProperty(ch)) counts[ch]++;
  }
  if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) return ';';
  if (counts['\t'] > counts[','] && counts['\t'] > counts[';']) return '\t';
  return ',';
}

/** A first row with no dates and no amounts is a header row. */
function looksLikeHeader_(row) {
  return !row.some(function(value) {
    const text = cleanText_(value);
    return text !== '' && (parseAmount_(text) !== null || parseDateText_(text, 'MDY', 'UTC') !== null || parseDateText_(text, 'DMY', 'UTC') !== null);
  });
}

function columnNames_(count) {
  const names = [];
  for (let i = 0; i < count; i++) names.push('Column ' + (i + 1));
  return names;
}

function emptyMapping_() {
  const mapping = {};
  IMPORT_FIELDS.forEach(function(field) { mapping[field] = -1; });
  return mapping;
}

/** Suggests a column for each field from header names such as "Posting Date", "Payee", "Debit". */
function guessMappingFromHeaders_(headers) {
  const mapping = emptyMapping_();
  const names = headers.map(function(header) { return String(header).toLowerCase(); });
  const used = {};
  const pick = function(field, patterns, exclude) {
    for (let p = 0; p < patterns.length; p++) {
      for (let i = 0; i < names.length; i++) {
        if (used[i] || (exclude && exclude.test(names[i]))) continue;
        if (patterns[p].test(names[i])) {
          mapping[field] = i;
          used[i] = true;
          return;
        }
      }
    }
  };
  // English first, then common headers from German, Dutch, French, Spanish, Italian and Portuguese banks.
  pick('typeColumn', [/^type$/, /transaction type/, /dr\s*\/\s*cr|cr\s*\/\s*dr|debit\s*\/\s*credit|credit\s*\/\s*debit/, /direction/]);
  pick('dateColumn', [/^(date|datum|fecha|data)$/, /transaction date|trans\.? date/, /posting date|posted date|post date|value date|booking date|buchungstag|valuta/, /date|datum|fecha/]);
  pick('debitColumn', [/d[eé]bit|withdrawal|money out|paid out|outflow|^soll$|cargo|uscite/]);
  pick('creditColumn', [/cr[eé]dit|deposit|money in|paid in|inflow|^haben$|abono|entrate/], /credit card/);
  pick('amountColumn', [/^amount$/, /amount|betrag|bedrag|montant|importe|importo|valor/, /^value$|^sum$|amt/], /balance|saldo|solde/);
  pick('descriptionColumn', [/^description$/, /description|desc|beschreibung|omschrijving|libell|concepto|descri/, /payee|merchant|narrative|details|particulars|buchungstext|verwendungszweck/, /memo|name|reference|transaction|text/]);
  pick('categoryColumn', [/categ/]);
  pick('accountColumn', [/account|card/]);
  pick('notesColumn', [/note|memo|comment/]);
  // A lone Debit or Credit column next to an Amount column is usually the transaction type.
  if (mapping.amountColumn >= 0 && (mapping.debitColumn < 0) !== (mapping.creditColumn < 0)) {
    mapping.debitColumn = -1;
    mapping.creditColumn = -1;
  }
  return mapping;
}

/** Without a header row: the first column of dates, the first column of amounts and the first text column. */
function guessMappingFromValues_(rows, columnCount) {
  const mapping = emptyMapping_();
  const sample = rows.slice(0, 20);
  const share = function(column, test) {
    const filled = sample.filter(function(row) { return cleanText_(row[column]) !== ''; });
    return filled.length ? filled.filter(function(row) { return test(cleanText_(row[column])); }).length / filled.length : 0;
  };
  for (let c = 0; c < columnCount; c++) {
    const isDate = share(c, function(v) { return parseDateText_(v, 'MDY', 'UTC') || parseDateText_(v, 'DMY', 'UTC'); }) >= 0.8;
    const isAmount = !isDate && share(c, function(v) { return parseAmount_(v) !== null; }) >= 0.8;
    if (isDate && mapping.dateColumn < 0) mapping.dateColumn = c;
    else if (isAmount && mapping.amountColumn < 0) mapping.amountColumn = c;
    else if (!isDate && !isAmount && mapping.descriptionColumn < 0) mapping.descriptionColumn = c;
  }
  return mapping;
}

function normalizeMapping_(options, columnCount) {
  const mapping = emptyMapping_();
  IMPORT_FIELDS.forEach(function(field) {
    const value = options[field];
    const index = value === '' || value === null || value === undefined ? -1 : Number(value);
    mapping[field] = Number.isInteger(index) && index >= 0 && index < columnCount ? index : -1;
  });
  return mapping;
}

/**
 * Works out the day/month order from the values: a first number above 12 means DMY, a second
 * number above 12 means MDY. Ambiguous files follow the spreadsheet's locale.
 */
function detectDateFormat_(values) {
  let iso = 0;
  let dayFirst = 0;
  let monthFirst = 0;
  values.forEach(function(value) {
    const text = cleanText_(value);
    if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(text)) {
      iso++;
      return;
    }
    const match = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(text);
    if (!match) return;
    const first = Number(match[1]);
    const second = Number(match[2]);
    // Only dates that are valid in exactly one order count; impossible dates (13/45) say nothing.
    if (first > 12 && first <= 31 && second >= 1 && second <= 12) dayFirst++;
    else if (second > 12 && second <= 31 && first >= 1 && first <= 12) monthFirst++;
  });
  if (dayFirst > monthFirst) return 'DMY';
  if (monthFirst > dayFirst) return 'MDY';
  if (iso && !dayFirst && !monthFirst) return 'YMD';
  const locale = String(SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetLocale() || 'en_US');
  return /_(US|PH)$|^en_CA$/.test(locale) ? 'MDY' : 'DMY';
}

/**
 * Parses statement dates: 2024-06-15, 06/15/2024 or 15/06/2024 (per dateFormat), 15.06.24,
 * 15 Jun 2024, 15-Jun-24, Jun 15, 2024. A time after the date is ignored.
 * @return {Date|null} Midnight in the spreadsheet time zone
 */
function parseDateText_(value, dateFormat, tz) {
  const text = cleanText_(value);
  if (!text) return null;
  let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(text);
  if (match) return makeDate_(Number(match[1]), Number(match[2]), Number(match[3]), tz);
  match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:\s.*)?$/.exec(text);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = fullYear_(match[3]);
    return dateFormat === 'DMY' ? makeDate_(year, second, first, tz) : makeDate_(year, first, second, tz);
  }
  match = /^(\d{1,2})[\s-]([A-Za-z]{3,9})\.?[\s-],?\s*(\d{2}|\d{4})$/.exec(text);
  if (match && monthFromName_(match[2])) return makeDate_(fullYear_(match[3]), monthFromName_(match[2]), Number(match[1]), tz);
  match = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(text);
  if (match && monthFromName_(match[1])) return makeDate_(Number(match[3]), monthFromName_(match[1]), Number(match[2]), tz);
  return null;
}

function fullYear_(text) {
  const year = Number(text);
  if (text.length === 4) return year;
  return year < 70 ? 2000 + year : 1900 + year;
}

function monthFromName_(name) {
  const prefix = String(name).slice(0, 3).toLowerCase();
  const index = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(prefix);
  return index >= 0 ? index + 1 : 0;
}

/**
 * Export
 */

/**
 * Builds a CSV export.
 * @param {Object} options {dataset: 'transactions' | 'budgets' | 'summary',
 *     period: 'thisMonth' | 'lastMonth' | 'thisYear' | 'last12' | 'all' | 'custom', from, to}
 * @return {Object} {fileName, csv, rowCount, description}
 */
function getExportCsv(options) {
  options = options || {};
  const dataset = ['transactions', 'budgets', 'summary'].indexOf(options.dataset) >= 0 ? options.dataset : 'transactions';
  const model = loadModel_();
  let header;
  let rows;
  let textColumns;
  let description;
  if (dataset === 'budgets') {
    header = ['Category', 'Budget Period', 'Budgeted Amount', 'Spent Amount', 'Remaining', '% Used', 'Status', 'Period Start', 'Period End'];
    textColumns = [0, 1, 6];
    rows = model.budgets.map(function(b) {
      return [b.category, b.period, b.budgeted.toFixed(2), b.spent.toFixed(2), b.remaining.toFixed(2), Math.round(b.ratio * 100), b.status, b.periodStart, b.periodEnd];
    });
    description = 'Budgets for the current period';
  } else if (dataset === 'summary') {
    header = CONFIG.HEADERS.MONTHLY_SUMMARY.slice();
    textColumns = [6];
    rows = monthlySummaryRows_(model).map(function(row) {
      return [
        Utilities.formatDate(row[0], model.tz, 'yyyy-MM'),
        row[1].toFixed(2),
        row[2].toFixed(2),
        row[3].toFixed(2),
        (row[4] * 100).toFixed(1) + '%',
        row[5] === '' ? '' : row[5].toFixed(2),
        row[6],
        row[7]
      ];
    });
    description = 'Monthly totals for every month with transactions';
  } else {
    const range = exportRange_(options, model.todayKey);
    header = ['Date', 'Description', 'Category', 'Type', 'Amount', 'Account', 'Tags', 'Notes'];
    textColumns = [1, 2, 3, 5, 6, 7];
    rows = model.transactions.filter(function(t) {
      return range.all || (t.dateKey && t.dateKey >= range.start && t.dateKey <= range.end);
    }).sort(function(a, b) {
      if (a.dateKey !== b.dateKey) return a.dateKey < b.dateKey ? -1 : 1;
      return a.rowNumber - b.rowNumber;
    }).map(function(t) {
      return [t.dateKey, t.description, t.category, t.type, roundMoney_(t.amount).toFixed(2), t.account, t.tags, t.notes];
    });
    description = 'Transactions: ' + range.label;
  }
  const csv = [header].concat(rows).map(function(row) {
    return row.map(function(value, column) { return csvCell_(value, textColumns.indexOf(column) >= 0); }).join(',');
  }).join('\r\n');
  return {
    fileName: 'BudgetWise-' + dataset + '-' + model.todayKey + '.csv',
    csv: csv,
    rowCount: rows.length,
    description: description
  };
}

function exportRange_(options, todayKey) {
  const monthKey = todayKey.slice(0, 7);
  const year = todayKey.slice(0, 4);
  const monthEnd = function(key) { return key + '-' + daysInMonth_(Number(key.slice(0, 4)), Number(key.slice(5, 7))); };
  switch (options.period) {
    case 'lastMonth': {
      const key = addMonths_(monthKey, -1);
      return { start: key + '-01', end: monthEnd(key), label: formatMonthLabel_(key) };
    }
    case 'thisYear':
      return { start: year + '-01-01', end: year + '-12-31', label: year };
    case 'last12': {
      const first = addMonths_(monthKey, -11);
      return { start: first + '-01', end: monthEnd(monthKey), label: formatMonthLabel_(first) + ' to ' + formatMonthLabel_(monthKey) };
    }
    case 'all':
      return { all: true, label: 'all dates' };
    case 'custom': {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(String(options.from || '')) ? String(options.from) : '';
      const to = /^\d{4}-\d{2}-\d{2}$/.test(String(options.to || '')) ? String(options.to) : '';
      if (!from || !to) throw new Error('Choose both a start date and an end date.');
      if (from > to) throw new Error('The start date must be on or before the end date.');
      return { start: from, end: to, label: from + ' to ' + to };
    }
    default:
      return { start: monthKey + '-01', end: monthEnd(monthKey), label: formatMonthLabel_(monthKey) };
  }
}

/**
 * Quotes a CSV value when needed. Text that starts with = + - @ gets a leading apostrophe so
 * spreadsheet programs opening the file do not run it as a formula.
 */
function csvCell_(value, isText) {
  let text = value === null || value === undefined ? '' : String(value);
  if (isText && /^[=+\-@\t\r]/.test(text)) text = '\'' + text;
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}
