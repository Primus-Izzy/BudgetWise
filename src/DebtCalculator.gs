/**
 * BudgetWise - Debt payoff calculator
 * Author: Isreal Oyarinde
 * Description: Compares the debt snowball (smallest balance first) and debt avalanche (highest
 * interest rate first) payoff strategies month by month.
 */

const DEBT_LIMITS = {
  MAX_DEBTS: 50,
  MAX_MONTHS: 600 // 50 years
};

/**
 * Data for the calculator dialog.
 * @return {Object} {currency: {code, name, symbol, decimals}, debts}
 */
function getDebtCalculatorData() {
  return { currency: getSelectedCurrency(), debts: getDebts() };
}

/**
 * Debts saved in the Debts sheet.
 * @return {Array<Object>} [{name, balance, apr, minimumPayment}]
 */
function getDebts() {
  const sheet = getSheet_(CONFIG.SHEET_NAMES.DEBTS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues().filter(function(row) {
    return row.some(function(value) { return cleanText_(value) !== '' || typeof value === 'number'; });
  }).map(function(row) {
    return {
      name: cleanText_(row[0]),
      balance: parseAmount_(row[1]),
      apr: parseAmount_(row[2]),
      minimumPayment: parseAmount_(row[3])
    };
  });
}

/**
 * Replaces the rows of the Debts sheet (created when missing).
 * @param {Array<Object>} debts [{name, balance, apr, minimumPayment}]
 * @return {Object} {success, count, message}
 */
function saveDebts(debts) {
  const clean = validateDebts_(debts);
  withDocumentLock_(function() {
    const sheet = ensureSheet_(CONFIG.SHEET_NAMES.DEBTS);
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, 4).clearContent();
    sheet.getRange(2, 1, clean.length, 4).setValues(clean.map(function(debt) {
      return [safeText_(debt.name), debt.balance, debt.apr, debt.minimumPayment];
    }));
  });
  return { success: true, count: clean.length, message: 'Saved ' + clean.length + ' debt' + (clean.length === 1 ? '' : 's') + ' to the Debts sheet.' };
}

/**
 * Projects both payoff strategies month by month.
 * @param {Array<Object>} debts [{name, balance, apr (yearly %, e.g. 19.99), minimumPayment}]
 * @param {number|string} extraPayment Amount paid on top of the minimum payments every month
 * @return {Object} {totalBalance, monthlyPayment, snowball, avalanche, interestSaved, monthsSaved}
 */
function calculateDebtPayoff(debts, extraPayment) {
  const clean = validateDebts_(debts);
  const extra = extraPayment === '' || extraPayment === null || extraPayment === undefined ? 0 : parseAmount_(extraPayment);
  if (extra === null || extra < 0) throw new Error('The extra monthly payment must be zero or more.');
  const monthlyPayment = roundMoney_(clean.reduce(function(sum, debt) { return sum + debt.minimumPayment; }, 0) + extra);
  const firstMonthInterest = roundMoney_(clean.reduce(function(sum, debt) { return sum + roundMoney_(debt.balance * debt.apr / 1200); }, 0));
  if (monthlyPayment <= firstMonthInterest) {
    throw new Error('A monthly payment of ' + monthlyPayment.toFixed(2) + ' does not cover the ' + firstMonthInterest.toFixed(2) +
      ' of interest the debts add each month, so they would never be paid off. Increase the minimum payments or the extra payment.');
  }
  const snowball = projectPayoff_(clean, extra, 'snowball');
  const avalanche = projectPayoff_(clean, extra, 'avalanche');
  const startMonth = Utilities.formatDate(new Date(), getTimeZone_(), 'yyyy-MM');
  return {
    totalBalance: roundMoney_(clean.reduce(function(sum, debt) { return sum + debt.balance; }, 0)),
    monthlyPayment: monthlyPayment,
    extraPayment: roundMoney_(extra),
    snowball: describePlan_(snowball, startMonth),
    avalanche: describePlan_(avalanche, startMonth),
    interestSaved: roundMoney_(snowball.totalInterest - avalanche.totalInterest),
    monthsSaved: snowball.months - avalanche.months
  };
}

function validateDebts_(debts) {
  if (!Array.isArray(debts)) throw new Error('Add at least one debt.');
  const isBlank = function(value) { return value === null || value === undefined || cleanText_(value) === ''; };
  const rows = debts.filter(function(debt) {
    return debt && !(isBlank(debt.name) && isBlank(debt.balance) && isBlank(debt.apr) && isBlank(debt.minimumPayment));
  });
  if (!rows.length) throw new Error('Add at least one debt with its balance, interest rate and minimum payment.');
  if (rows.length > DEBT_LIMITS.MAX_DEBTS) throw new Error('The calculator handles up to ' + DEBT_LIMITS.MAX_DEBTS + ' debts.');
  return rows.map(function(debt, i) {
    const name = cleanText_(debt.name).slice(0, 100) || 'Debt ' + (i + 1);
    const balance = parseAmount_(debt.balance);
    if (balance === null || !(balance > 0)) throw new Error(name + ': enter a balance greater than zero.');
    const apr = parseAmount_(debt.apr);
    if (apr === null || apr < 0 || apr > 100) throw new Error(name + ': enter a yearly interest rate (APR) between 0 and 100.');
    const minimumPayment = parseAmount_(debt.minimumPayment);
    if (minimumPayment === null || !(minimumPayment > 0)) throw new Error(name + ': enter a minimum monthly payment greater than zero.');
    return { name: name, balance: roundMoney_(balance), apr: apr, minimumPayment: roundMoney_(minimumPayment) };
  });
}

/**
 * Month by month: interest is added to every balance (rounded to cents), every debt gets its
 * minimum payment, and everything left of the monthly payment (the extra payment plus the
 * minimums of debts already paid off) goes to the first unpaid debt in strategy order.
 * Snowball orders by balance (smallest first), avalanche by APR (highest first).
 */
function projectPayoff_(debts, extraPayment, strategy) {
  const accounts = debts.map(function(debt, index) {
    return {
      index: index,
      name: debt.name,
      startingBalance: debt.balance,
      balance: debt.balance,
      apr: debt.apr,
      monthlyRate: debt.apr / 1200,
      minimumPayment: debt.minimumPayment,
      interestPaid: 0,
      paidOffMonth: 0
    };
  });
  const order = accounts.slice().sort(strategy === 'avalanche'
    ? function(a, b) { return b.apr - a.apr || a.balance - b.balance || a.index - b.index; }
    : function(a, b) { return a.balance - b.balance || b.apr - a.apr || a.index - b.index; });
  const monthlyPayment = roundMoney_(accounts.reduce(function(sum, a) { return sum + a.minimumPayment; }, 0) + extraPayment);
  let month = 0;
  let totalInterest = 0;
  let totalPaid = 0;
  const pay = function(account, amount) {
    account.balance = roundMoney_(account.balance - amount);
    totalPaid = roundMoney_(totalPaid + amount);
    if (account.balance <= 0) {
      account.balance = 0;
      account.paidOffMonth = month;
    }
  };
  while (accounts.some(function(a) { return a.balance > 0; })) {
    if (month >= DEBT_LIMITS.MAX_MONTHS) {
      throw new Error('With these payments the debts are not paid off within 50 years. Increase the minimum payments or the extra payment.');
    }
    month++;
    accounts.forEach(function(a) {
      if (a.balance <= 0) return;
      const interest = roundMoney_(a.balance * a.monthlyRate);
      a.balance = roundMoney_(a.balance + interest);
      a.interestPaid = roundMoney_(a.interestPaid + interest);
      totalInterest = roundMoney_(totalInterest + interest);
    });
    let available = monthlyPayment;
    accounts.forEach(function(a) {
      if (a.balance <= 0) return;
      const amount = Math.min(a.minimumPayment, a.balance, available);
      pay(a, amount);
      available = roundMoney_(available - amount);
    });
    order.forEach(function(a) {
      if (a.balance <= 0 || available <= 0) return;
      const amount = Math.min(available, a.balance);
      pay(a, amount);
      available = roundMoney_(available - amount);
    });
  }
  return {
    strategy: strategy,
    months: month,
    totalInterest: totalInterest,
    totalPaid: totalPaid,
    order: order.map(function(a) {
      return { name: a.name, startingBalance: a.startingBalance, apr: a.apr, paidOffMonth: a.paidOffMonth, interestPaid: a.interestPaid };
    })
  };
}

/** Adds month labels ("Mar 2027") counted from the current month. */
function describePlan_(plan, startMonth) {
  const label = function(months) {
    const key = addMonths_(startMonth, months);
    return CONFIG.MONTH_NAMES[Number(key.slice(5, 7)) - 1].slice(0, 3) + ' ' + key.slice(0, 4);
  };
  return {
    months: plan.months,
    debtFreeLabel: label(plan.months),
    totalInterest: plan.totalInterest,
    totalPaid: plan.totalPaid,
    order: plan.order.map(function(debt) {
      return {
        name: debt.name,
        startingBalance: debt.startingBalance,
        apr: debt.apr,
        paidOffMonth: debt.paidOffMonth,
        paidOffLabel: label(debt.paidOffMonth),
        interestPaid: debt.interestPaid
      };
    })
  };
}
