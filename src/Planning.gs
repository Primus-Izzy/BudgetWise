/**
 * Recurring transactions and savings goals.
 *
 * Both live in their own sheets ("Recurring Transactions" and "Savings Goals") that the user can
 * also edit by hand. Dates are 'yyyy-MM-dd' keys in the spreadsheet's time zone everywhere, and
 * everything returned to a page is plain data (no Date objects).
 */

/* ------------------------------------------------------------------ *
 * Recurring transactions
 * ------------------------------------------------------------------ */

/**
 * The definitions in the Recurring Transactions sheet, read in one pass. A definition is "due"
 * when it is active and its next date is today or earlier.
 */
function recurringData_(model) {
  const sheet = getSheet_(CONFIG.SHEET_NAMES.RECURRING);
  const lastRow = sheet ? sheet.getLastRow() : 0;
  if (lastRow < 2) return { recurring: [], dueCount: 0 };
  const recurring = [];
  sheet.getRange(2, 1, lastRow - 1, 11).getValues().forEach(function(row, index) {
    if (!cleanText_(row[0]) && !cleanText_(row[2])) return;
    const nextKey = dateKey_(row[8], model.tz);
    const frequency = cleanText_(row[7]).toLowerCase() || 'monthly';
    const active = !(row[1] === false || /^(false|no|n|0|inactive)$/i.test(String(row[1]).trim()));
    const spec = frequencyById_(frequency);
    recurring.push({
      row: index + 2,
      id: cleanText_(row[0]),
      active: active,
      description: cleanText_(row[2]),
      category: cleanText_(row[3]) || 'Uncategorized',
      type: normalizeType_(row[4]) || 'expense',
      amount: parseAmount_(row[5]) || 0,
      account: cleanText_(row[6]) || model.settings.defaultAccount,
      frequency: frequency,
      frequencyLabel: spec ? spec.label : frequency,
      validFrequency: !!spec,
      nextDate: nextKey,
      nextLabel: nextKey ? formatDayLabel_(nextKey, model.todayKey) : 'not set',
      lastGenerated: dateKey_(row[9], model.tz),
      notes: cleanText_(row[10]),
      due: !!(active && spec && nextKey && nextKey <= model.todayKey)
    });
  });
  return {
    recurring: recurring,
    dueCount: recurring.filter(function(item) { return item.due; }).length
  };
}

/**
 * Adds a recurring definition. Nothing is written to the Transactions sheet here: the definition
 * only produces transactions when an occurrence falls due and is generated.
 * @param {Object} definition {description, amount, type, category, frequency, nextDate 'yyyy-mm-dd', account, notes}
 * @return {Object} {success, recurringId, message}
 */
function addRecurringTransaction(definition) {
  definition = definition || {};
  const tz = getTimeZone_();
  const description = cleanText_(definition.description);
  if (!description) throw new Error('Enter a description for the recurring transaction.');
  if (description.length > 250) throw new Error('The description is too long (250 characters at most).');
  const amount = parseAmount_(definition.amount);
  if (amount === null || !(amount > 0)) throw new Error('Amount must be greater than zero.');
  if (amount >= 1e12) throw new Error('The amount is too large.');
  const type = normalizeType_(definition.type === undefined || definition.type === '' ? 'expense' : definition.type);
  if (!type) throw new Error('The type must be "income" or "expense".');
  const frequency = cleanText_(definition.frequency).toLowerCase() || 'monthly';
  if (!frequencyById_(frequency)) throw new Error('Unknown frequency: ' + frequency + '.');
  const nextDate = parseIsoDate_(definition.nextDate, tz);
  if (!nextDate) throw new Error('A valid next date is required.');
  const category = cleanText_(definition.category) || 'Uncategorized';
  const id = Utilities.getUuid();
  withDocumentLock_(function() {
    const sheet = ensureSheet_(CONFIG.SHEET_NAMES.RECURRING);
    sheet.appendRow([
      id,
      true,
      safeText_(description),
      safeText_(category.slice(0, 100)),
      type,
      roundMoney_(amount),
      safeText_(cleanText_(definition.account).slice(0, 100) || getSettings().defaultAccount),
      frequency,
      nextDate,
      '',
      safeText_(cleanText_(definition.notes).slice(0, 1000))
    ]);
  });
  return { success: true, recurringId: id, message: 'Recurring transaction saved. It creates transactions when it falls due and you generate them.' };
}

/**
 * Writes every occurrence that has fallen due into the Transactions sheet.
 *
 * Each generated transaction carries a deterministic id of the form REC-<definition id>-<yyyy-mm-dd>.
 * That id is what makes a second run a no-op: an occurrence whose id is already in the sheet is
 * skipped rather than written again.
 * @return {Object} {success, created, skipped, capped, message}
 */
function materializeDueRecurring() {
  return withDocumentLock_(function() {
    const model = buildModel_();
    const data = recurringData_(model);
    if (!data.recurring.length) {
      return { success: true, created: 0, skipped: 0, capped: 0, message: 'No recurring transactions are defined yet.' };
    }
    const existingIds = {};
    model.transactions.forEach(function(t) {
      if (t.id) existingIds[t.id] = true;
    });
    const createdAt = new Date();
    const newTransactions = [];
    const schedule = {}; // row number -> [next date, last generated]
    let skipped = 0;
    let capped = 0;

    data.recurring.forEach(function(definition) {
      let next = definition.nextDate;
      let last = definition.lastGenerated;
      if (definition.active && next && definition.validFrequency) {
        let occurrences = 0;
        while (next <= model.todayKey) {
          if (occurrences >= CONFIG.MAX_OCCURRENCES_PER_RUN) {
            capped++;
            break;
          }
          const occurrenceId = 'REC-' + definition.id + '-' + next;
          if (existingIds[occurrenceId]) {
            skipped++;
          } else {
            existingIds[occurrenceId] = true;
            newTransactions.push([
              parseIsoDate_(next, model.tz),
              safeText_(definition.description),
              safeText_(definition.category),
              definition.type,
              definition.amount,
              safeText_(definition.account),
              'recurring',
              safeText_(definition.notes),
              createdAt,
              occurrenceId
            ]);
          }
          last = next;
          next = advanceKey_(next, definition.frequency);
          occurrences++;
        }
        schedule[definition.row] = [next, last];
      }
    });

    if (newTransactions.length) {
      const sheet = ensureSheet_(CONFIG.SHEET_NAMES.TRANSACTIONS);
      const startRow = appendRows_(sheet, newTransactions);
      sheet.getRange(startRow, 1, newTransactions.length, 1).setNumberFormat(dateFormat_());
      sheet.getRange(startRow, 5, newTransactions.length, 1).setNumberFormat(moneyFormat_());
      sheet.getRange(startRow, 9, newTransactions.length, 1).setNumberFormat(dateFormat_() + ' hh:mm');
    }
    // Next Date / Last Generated are written row by row, so a blank row in the middle of the sheet
    // cannot shift the dates of the definitions after it.
    const recurringSheet = getSheet_(CONFIG.SHEET_NAMES.RECURRING);
    Object.keys(schedule).forEach(function(row) {
      recurringSheet.getRange(Number(row), 9, 1, 2).setValues([[
        parseIsoDate_(schedule[row][0], model.tz) || '',
        schedule[row][1] ? parseIsoDate_(schedule[row][1], model.tz) : ''
      ]]);
    });
    if (newTransactions.length) syncSheets_(buildModel_());

    let message;
    if (!newTransactions.length) {
      message = skipped > 0
        ? 'Nothing new: ' + skipped + ' due occurrence' + (skipped === 1 ? '' : 's') + ' had already been generated.'
        : 'No recurring transaction is due.';
    } else {
      message = newTransactions.length + ' transaction' + (newTransactions.length === 1 ? '' : 's') + ' generated' +
        (skipped ? ', ' + skipped + ' already existed' : '') + '.';
    }
    if (capped) {
      message += ' ' + capped + ' definition' + (capped === 1 ? '' : 's') + ' hit the limit of ' + CONFIG.MAX_OCCURRENCES_PER_RUN +
        ' occurrences for one run; run it again to continue.';
    }
    return { success: true, created: newTransactions.length, skipped: skipped, capped: capped, message: message };
  });
}

/** Menu: generates what is due and reports how many transactions were created. */
function generateRecurringFromMenu() {
  const ui = SpreadsheetApp.getUi();
  try {
    ui.alert('Recurring transactions', materializeDueRecurring().message, ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('Recurring transactions', 'Could not generate: ' + errorMessage_(error), ui.ButtonSet.OK);
  }
}

function frequencyById_(id) {
  const wanted = String(id === null || id === undefined ? '' : id).toLowerCase();
  for (let i = 0; i < CONFIG.FREQUENCIES.length; i++) {
    if (CONFIG.FREQUENCIES[i].id === wanted) return CONFIG.FREQUENCIES[i];
  }
  return null;
}

/**
 * Moves a 'yyyy-MM-dd' date on by one period. Month-based frequencies clamp to the last day of
 * the target month, so the 31st does not jump into the next month (31 Jan becomes 28 Feb, or
 * 29 Feb in a leap year). A clamped date becomes the new anchor, so a 31st that lands on a 28th
 * stays on the 28th afterwards.
 */
function advanceKey_(key, frequency) {
  const spec = frequencyById_(frequency) || frequencyById_('monthly');
  const parts = key.split('-').map(Number);
  if (spec.days) {
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + spec.days)).toISOString().slice(0, 10);
  }
  const monthIndex = parts[0] * 12 + (parts[1] - 1) + spec.months;
  const year = Math.floor(monthIndex / 12);
  const month = monthIndex % 12 + 1;
  return dayKey_(year, month, Math.min(parts[2], daysInMonth_(year, month)));
}

/** A date cell as a 'yyyy-MM-dd' key in the spreadsheet's time zone; '' when it is not a date. */
function dateKey_(value, tz) {
  const date = toDate_(value, tz);
  return date ? Utilities.formatDate(date, tz, 'yyyy-MM-dd') : '';
}

/**
 * Appends rows below the last used row in one write, adding grid rows first when the sheet is
 * full (a new sheet has 1,000 rows; writing past them fails).
 * @return {number} the first row written
 */
function appendRows_(sheet, rows) {
  const startRow = sheet.getLastRow() + 1;
  const missing = startRow + rows.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
  sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
  return startRow;
}

/* ------------------------------------------------------------------ *
 * Savings goals
 * ------------------------------------------------------------------ */

/**
 * Adds a savings goal. Progress is not stored: it is measured from the transactions every time
 * the goal is read.
 * @param {Object} goal {name, targetAmount, targetDate 'yyyy-mm-dd', category, startDate 'yyyy-mm-dd' (default today), notes}
 * @return {Object} {success, goalId, message}
 */
function addSavingsGoal(goal) {
  goal = goal || {};
  const tz = getTimeZone_();
  const name = cleanText_(goal.name);
  if (!name) throw new Error('Enter a name for the goal.');
  if (name.length > 100) throw new Error('The goal name is too long (100 characters at most).');
  const targetAmount = parseAmount_(goal.targetAmount);
  if (targetAmount === null || !(targetAmount > 0)) throw new Error('Target amount must be greater than zero.');
  if (targetAmount >= 1e12) throw new Error('The target amount is too large.');
  const targetDate = parseIsoDate_(goal.targetDate, tz);
  if (!targetDate) throw new Error('A valid target date is required.');
  const todayKey = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const startText = cleanText_(goal.startDate);
  const startDate = startText ? parseIsoDate_(startText, tz) : parseIsoDate_(todayKey, tz);
  if (!startDate) throw new Error('The start date is not a valid date.');
  const category = cleanText_(goal.category);
  if (!category) throw new Error('Link the goal to a category, otherwise progress cannot be measured from real transactions.');
  const id = Utilities.getUuid();
  withDocumentLock_(function() {
    const sheet = ensureSheet_(CONFIG.SHEET_NAMES.GOALS);
    sheet.appendRow([id, safeText_(name), roundMoney_(targetAmount), targetDate, safeText_(category.slice(0, 100)), startDate, 'Active', safeText_(cleanText_(goal.notes).slice(0, 1000))]);
  });
  return { success: true, goalId: id, message: 'Savings goal saved.' };
}

/**
 * Each goal with progress computed from the transactions that exist.
 *
 * Progress is the sum of the transactions in the goal's linked category dated on or after the
 * goal's start date. When there are none, progress is zero and the goal says so: no projection
 * is invented.
 */
function goalsData_(model) {
  const sheet = getSheet_(CONFIG.SHEET_NAMES.GOALS);
  const lastRow = sheet ? sheet.getLastRow() : 0;
  if (lastRow < 2) return [];
  const todayParts = model.todayKey.split('-').map(Number);
  const todayUtc = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2]);
  const goals = [];
  sheet.getRange(2, 1, lastRow - 1, 8).getValues().forEach(function(row, index) {
    const name = cleanText_(row[1]);
    if (!name) return;
    const targetAmount = parseAmount_(row[2]) || 0;
    const targetKey = dateKey_(row[3], model.tz);
    const category = cleanText_(row[4]);
    const startKey = dateKey_(row[5], model.tz);
    let saved = 0;
    let contributions = 0;
    model.transactions.forEach(function(t) {
      if (!t.dateKey || t.category.toLowerCase() !== category.toLowerCase()) return;
      if (startKey && t.dateKey < startKey) return;
      saved += Math.abs(t.amount);
      contributions++;
    });
    saved = roundMoney_(saved);
    const remaining = roundMoney_(Math.max(0, targetAmount - saved));
    let daysLeft = null;
    if (targetKey) {
      const parts = targetKey.split('-').map(Number);
      daysLeft = Math.round((Date.UTC(parts[0], parts[1] - 1, parts[2]) - todayUtc) / 86400000);
    }
    const monthsLeft = daysLeft === null ? null : daysLeft / 30.44;
    goals.push({
      row: index + 2,
      id: cleanText_(row[0]),
      name: name,
      targetAmount: targetAmount,
      targetDate: targetKey,
      targetLabel: targetKey ? formatDayLabel_(targetKey, model.todayKey) : 'not set',
      category: category,
      startDate: startKey,
      status: cleanText_(row[6]) || 'Active',
      notes: cleanText_(row[7]),
      saved: saved,
      contributions: contributions,
      remaining: remaining,
      percent: targetAmount > 0 ? Math.min(100, Math.round(saved / targetAmount * 1000) / 10) : 0,
      daysLeft: daysLeft,
      // Only meaningful while there is time left; otherwise the page says the date has passed.
      requiredPerMonth: (remaining > 0 && monthsLeft !== null && monthsLeft > 0) ? roundMoney_(remaining / monthsLeft) : null,
      achieved: targetAmount > 0 && saved >= targetAmount,
      overdue: daysLeft !== null && daysLeft < 0 && saved < targetAmount,
      note: contributions === 0
        ? 'No transactions in "' + category + '" since the start date, so progress is zero.'
        : contributions + ' transaction' + (contributions === 1 ? '' : 's') + ' in "' + category + '" counted.'
    });
  });
  return goals;
}
