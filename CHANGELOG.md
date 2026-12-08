# Changelog

## 1.1.0 - 2026-12-08

### Fixed

- Add Transaction, Create Budget, View Dashboard, Import Transactions, Export Data, Debt Calculator and Settings in the menu failed (missing HTML files or functions); all of them work now.
- The sidebar went blank as soon as one transaction existed (dates sent to the page arrive as `null`).
- Budget spending never reset for a new week, month or year, counted backdated transactions, ignored rows edited or deleted in the sheet and only updated the first budget of a category. It is now calculated from the Transactions sheet for the current period.
- Months were taken in UTC instead of the spreadsheet's time zone, so transactions on the 1st could land in the wrong month.
- CSV import broke on quoted fields with commas, misread `1,234.56` and `$12.00`, stored bank debits as negative expenses, wrote raw DEBIT/CREDIT types and was very slow; it is rewritten (see Added).
- Invalid amounts (`abc` became `NaN`), negative amounts, impossible dates and unknown types were accepted.
- Duplicate budgets for the same category and period could be created; new budgets ignored spending already recorded.
- The transaction form defaulted to tomorrow's date in the evening in the Americas.
- A 30-second auto-refresh reset the category being chosen in the form.
- "Avg Amount" divided expenses by the number of recent transactions shown instead of the number of expenses.
- The currency setting was ignored (always US dollars).
- Double clicking Save added a transaction twice; messages used blocking `alert()` boxes; loading indicators never showed.
- Text starting with `=`, `+`, `-` or `@` (for example from a bank file) became a live formula.
- Setup re-added example budgets the user had deleted, and wrote categories one row at a time.

### Added

- Recurring transactions: daily, weekly, every 2 weeks, monthly, every 3 months and yearly definitions in a **Recurring Transactions** sheet, a sidebar section to add them, and **Generate due recurring transactions** (sidebar button and Tools menu). Generated transactions have fixed ids, so a second run adds nothing; month-ends are clamped; one run is limited to 60 occurrences per definition.
- Savings goals: a **Savings Goals** sheet and sidebar section; progress is measured from the transactions in the linked category since the start date, with the monthly amount needed.
- Currency: more than 40 currencies (default NGN) with symbols, decimals and number formats for every money column, **Tools > Set currency**, a currency section in the sidebar and in Settings. Display only: nothing is converted.
- Date format setting (YYYY-MM-DD, MM/DD/YYYY or DD/MM/YYYY) applied to the date columns of the BudgetWise sheets.
- Add Transaction and Create Budget dialogs in the menu (quarterly budgets included), next to the same forms in the sidebar.
- Dashboard dialog: month picker, income, expenses, net and savings rate, six-month income vs expenses chart, spending by category, budget status and the month's transactions.
- Import dialog: choose or paste a CSV file, match columns (date, description, amount or debit/credit, type, category, account, notes), choose the date format and sign convention, preview how the first rows will be read, skip duplicates, per-line error report. Blank categories are filled from earlier transactions with the same description.
- Export dialog: download transactions (this month, last month, this year, last 12 months, all, custom range), budgets or the monthly summary as CSV, with a copy-to-clipboard fallback.
- Debt payoff calculator comparing snowball and avalanche: debt-free date, total interest, total paid and payoff month per debt; debts can be saved to a Debts sheet.
- Settings dialog: currency, date format, default account, default budget period, first day of the week, and adding categories.
- A manifest (`appsscript.json`) with the narrowest scopes and the `Etc/UTC` time zone; dates always follow the spreadsheet's own time zone. CSV import and generated recurring transactions grow the Transactions sheet as needed (no 1,000-row limit).
- Quarterly budgets, budget statuses (On track, Near limit, Over budget) and a Monthly Summary sheet filled with real monthly totals.
- "Set up BudgetWise" button in the sidebar when the spreadsheet has not been set up.
- Unit tests (`test/budgetwise.test.mjs`), README, test report and Marketplace listing data.

### Changed

- Add Transaction and Create Budget in the menu open their own dialogs (the sidebar keeps the same forms).
- The sidebar fits the 300 px sidebar width and uses no external fonts or icon libraries.
- Recent transactions are sorted by date across months instead of showing the last rows added this month.
- Example budgets created by Setup carry a note marking them as examples.
- Dates (transaction dates, Created At) are stored as real dates; Budgets and Monthly Summary columns get number and percentage formats.
- Concurrent changes are protected with a document lock; sheets are read and written in batches.
- Internal helper functions are private (not callable from the browser).

### Removed

- The "BudgetWise Dashboard" sheet that Setup created with placeholder headings only; the View Dashboard dialog and the Monthly Summary sheet replace it. Existing sheets are left untouched.
- The unused currency conversion helpers (`exchangeRateFormula`, `writeConversionBlock`) of the currency module and the GOOGLEFINANCE rate note.
- The hidden transaction counters stored in document properties (they counted only add-on entries by entry month and were never shown).

## 1.0.0

- Original release.
