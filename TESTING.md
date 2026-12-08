# BudgetWise test report

Version 1.1.0, tested 2026-12-08. This version is built on the owner's latest BudgetWise (the August 2026 remediation in `/home/user/gsheet/BudgetWise`: currency, recurring transactions, savings goals, four dialogs, a batched import) with the fixes and features of our earlier review of the January copy applied on top.

## How it was tested

| Layer | Command | What it does | Result |
|---|---|---|---|
| Static checks | `npm run check` (also part of `npm test`) | Parses all server and client code, checks every `google.script.run` target, menu handler and HTML file reference, typechecks Apps Script API calls against the official typings, checks the manifest scopes against the code, inline handlers and unescaped `innerHTML`. | 0 errors, 0 warnings |
| Runtime smoke tests | `npm test` (`test/smoke.test.mjs`) | Loads the code in the Apps Script mock, builds the menu in `AuthMode.NONE` and `FULL`, runs `onInstall`, runs every menu item on a sample spreadsheet, alone and one after another. | pass |
| Unit tests | `npm test` (`test/budgetwise.test.mjs`) | 30 tests of the add-on's behaviour through the mock runtime (list below). | 30/30 pass |
| Browser test (generic) | `npm run test:ui` (`test-ui/ui.test.mjs`) | Renders the sidebar and every dialog in headless Chromium with `google.script.run` wired to the real server code, fills the forms and clicks every button. | 8/8 pages pass |
| Browser test (flows) | `npm run test:ui` (`test-ui/budgetwise-flows.test.mjs`) | Scripted session in a 300 px sidebar: saves a recurring definition, generates it, adds a savings goal and checks its progress, changes the currency, adds a transaction, then uses the Add Transaction and Create Budget dialogs. No page errors. | pass |
| Manual browser run | Playwright script (not committed) | Drove the real flows with realistic data: added a transaction from the sidebar form, switched dashboard months, imported a US bank CSV through the column-matching step, calculated and saved a two-debt plan, changed settings and added a category, exported all transactions. Screenshots were reviewed at the real sidebar width (300 px). | no page errors |

Totals: `npm test` 49 tests, 49 pass, 0 fail; `npm run test:ui` 10 tests, 10 pass, 0 fail (the generic test counts as 1 plus its 8 pages, and the flows test 1).

The debt calculator figures were cross-checked against an independent implementation (Python, exact decimal arithmetic) and, for the single-debt case, against a hand-written amortization schedule.

### What the unit tests cover

1. Setup creates the Transactions, Budgets, Categories and Monthly Summary sheets with the right headers, 14 categories and six example budgets that each carry an "Example budget" note; the placeholder dashboard sheet is gone; running Setup twice adds nothing.
2. Before Setup the sidebar data call works, reports `needsSetup` and creates no sheets; a header-only Transactions sheet gives zero totals.
3. `addTransaction` writes a typed row (date at midnight in the spreadsheet time zone, numeric amount, default account, UUID) and the sidebar receives plain data, not `null`.
4. Invalid input (non-numeric, zero or negative amount, blank description, impossible or malformed date, unknown type) is rejected with a friendly message and nothing is written.
5. Text that looks like a formula, number or date is stored as text (no formula injection).
6. Budgets count only expenses of the current period: last month, income, other categories and last year are excluded, category matching ignores case, statuses Near limit / Over budget / On track, yearly budgets.
7. Weekly budgets count this week only and follow the "weeks start on" setting.
8. Months are bucketed in the spreadsheet time zone (Asia/Tokyo and Pacific/Honolulu).
9. `createBudget` validation, duplicate rejection (case-insensitive), spending already recorded is counted, quarterly budgets.
10. CSV import: quoted commas, negative and parenthesised amounts, thousands separators, unreadable rows reported with line numbers.
11. CSV import: semicolon separator, day-first dates, decimal commas, German headers, debit and credit columns.
12. Re-importing a file skips duplicates; blank categories are learned from earlier transactions.
13. `previewCsvImport` mapping and date-format suggestions, `checkCsvImport` dry run writes nothing, friendly errors for empty, header-only and incompletely mapped files.
14. Monthly Summary rows: totals, savings rate, budget variance, top category, count.
15. Dashboard data: chosen month, six-month trend, category shares, invalid month falls back to the current month.
16. CSV export: custom date range, quoting, formula neutralisation, date-range validation, budgets export.
17. Debt payoff: single debt matches the amortization schedule (11 months, 58.98 interest); snowball vs avalanche order, payoff months and interest for a two-debt case.
18. Debt calculator rejects unpayable plans and invalid debts; saving to and loading from the Debts sheet.
19. Settings defaults (NGN, `YYYY-MM-DD`), validation (unknown currency, period, date format), storage (the currency in its own document property), default account used; `addCategory` duplicate and type checks.
20. Currency: NGN by default; changing it re-formats Transactions, Budgets, Monthly Summary, Recurring Transactions and Savings Goals and renames their headers without changing any stored amount; unknown codes are refused.
21. The **Set currency** menu item: accepts a code, ignores Cancel, refuses unknown codes.
22. The date format setting is applied to the date columns, including rows added afterwards.
23. A recurring definition is saved and validated (description, amount, type, frequency, impossible dates) and creates no transaction until generated.
24. Generating due recurring transactions: right dates and ids, the schedule moves on, budgets follow, a second run adds nothing, a rewound schedule skips what exists.
25. Recurring dates: month-end clamping (leap year, anchor stays), every frequency, paused definitions, the 60-occurrence cap and continuing on the next run.
26. Recurring transactions in a time zone east of UTC (UTC+14) and the **Generate due recurring transactions** menu item's messages.
27. Savings goals: validation (category required), progress from the linked category since the start date (case-insensitive), monthly pace, achieved, overdue, zero-progress note.
28. Recurring definitions and goals store text that looks like a formula as text.
29. A CSV import of 1,200 rows (the sheet is full at 1,000 rows).
30. The Add Transaction and Create Budget dialogs: defaults (today in the spreadsheet's time zone, default account and period, currency, categories) and the menu items that open them.

## Starting point: the owner's version

The owner's BudgetWise is the January original plus: a manifest, `onInstall`, `createAddonMenu()`, four dialogs (`AddTransaction`, `CreateBudget`, `Dashboard`, `Settings`), `Currency.gs` (41 currencies, number formats, a currency picker), **recurring transactions** and **savings goals** (sheets, server code and a sidebar section each), a **Set currency** menu item, a **Generate due recurring transactions** menu item, a batched `importTransactions` using `Utilities.parseCsv`, `sanitizeRowValues_` on new transactions and budgets, and accessibility labels. It dropped the Export Data and Debt Calculator menu items (their functions never existed) and opens the sidebar for Import Transactions. Its manifest set `"timeZone": "Africa/Lagos"`; it is `Etc/UTC` here.

### What the owner's version already fixed, and what became of it

| Owner's change | Owner's file:line | Result here |
|---|---|---|
| The four missing dialogs written (our bug 1) | `AddTransaction.html`, `CreateBudget.html`, `Dashboard.html`, `Settings.html` | The **Add Transaction** and **Create Budget** dialogs are kept (and fixed, see N6). Their `Dashboard` and `Settings` are replaced by ours, which show everything theirs showed and more (month picker, trend chart, category shares, budget status; week start, categories); our Settings gained their currency picker (the full currency list) and their **Date format** field. |
| `Currency.gs`, currency in the sidebar, Settings and sheets | `Currency.gs`, `Code.gs:1499-1611`, `Sidebar.html:1012-1057` | Kept as the single source of truth (document property `BUDGETWISE_CURRENCY`, default NGN) and used by every page. The unused `exchangeRateFormula` and `writeConversionBlock` were removed (reported dead by their `dead.js`; BudgetWise reads no exchange rates). Our own 30-code currency setting is gone. |
| Recurring transactions | `Code.gs:1055-1351`, `Sidebar.html:624-696, 874-940, 1080-1192, 1515-1546` | Kept, rewritten in `Planning.gs` on spreadsheet-time-zone date keys and plain data: same sheet and columns, same ids (`REC-<id>-<yyyy-mm-dd>`), frequencies, 60-occurrence cap and menu item. |
| Savings goals | `Code.gs:1353-1490`, `Sidebar.html:645-669, 941-990, 1194-1250, 1548-1576` | Kept in `Planning.gs`: same sheet, same rule (transactions in the linked category from the start date). |
| **Set currency** and **Generate due recurring transactions** menu items | `Code.gs:70-71, 1294-1303, 1583-1611` | Kept. |
| `Utilities.parseCsv` and one batched write (our bug 8, partly) | `Code.gs:859-951` | Superseded by our import (column mapping, preview, sign conventions, duplicate detection), which also uses `Utilities.parseCsv` and one write. The owner's sidebar quick action **Import CSV** (fixed column order, `Sidebar.html:1587-1633`) now opens the Import dialog, as does **Tools > Import Transactions**. |
| `sanitizeRowValues_` on new transactions and budgets (our bug 17, partly) | `Code.gs:384, 481`, `Code.gs:1707-1730` | Replaced by `safeText_`, applied to every user text written (also categories, recurring, goals, import). |
| `onInstall`, manifest, `createAddonMenu()` (our bug 28) | `Code.gs:1739-1741`, `appsscript.json` | Kept (time zone changed to `Etc/UTC`). |
| Accessible labels and `—` instead of `$0` placeholders | `Sidebar.html:577-587, 777-813` | Kept. |
| A **Date Format** setting | `Settings.html:134-140`, `Code.gs:1009` | The owner stored it and nothing used it. It now decides the date format of every date column in the BudgetWise sheets. |

Of our 28 bugs, the owner's version had fully fixed 2 (1 and 28), partly fixed 4 (2, 8, 13, 17) and left 22 present. All are fixed here. Owner's locations (`Code.gs` unless stated):

| Our bug # | Owner's version |
|---|---|
| 1 | Fixed. |
| 2 | Partly: Import opens the sidebar (`1650-1654`); the Export Data and Debt Calculator items were removed, not implemented. |
| 3 | Present: `getBudgetWiseData` (`1676-1704`) and `getTransactions` (`411-455`) return `Date` cells; recurring and goal dates too. |
| 4 | Present: `422-433` (`getMonth()` in the script time zone); the new recurring and goal code also uses script-time-zone dates. |
| 5 | Present: `updateBudgetSpending` (`542-585`) and `applyBudgetSpendingBatch` (`815-857`) still add to a running total. |
| 6, 7 | Present: `368-380` (`parseFloat` of any amount), `464-505` (duplicate check compares the raw period; `NaN` accepted). |
| 8 | Partly fixed: `parseCsv` and the batched write; still `parseFloat('1,234.56')` is 1, `'$12.00'` is skipped, negatives are stored as negative expenses, raw types, no duplicate detection, fixed column order (`859-951`). |
| 9 | Present: `Sidebar.html:1587-1633` (no mapping, no preview). |
| 10, 11, 12 | Present: `716` (`categoryBreakdown[category][type]`); `447, 1682` (reverse of this month's rows); `769-813`. |
| 13 | Partly fixed: the currency is used; default account, default budget period and the date format were stored and ignored. |
| 14, 15, 16 | Present: `344-354` and `CONFIG.SHEET_NAMES.DASHBOARD` (placeholder sheet, empty Monthly Summary); `962-988` (examples re-added, unlabelled); `588-613` (14 `appendRow`s). |
| 17 | Partly fixed: `384, 481` only; `addCategory` (`663`), the import (`885-894`), recurring and goals (`appendRow` of raw text) are not covered. |
| 18, 19 | Present: `384, 481, 602, 663` (`toISOString()`); `81-90` (`setWidth(450)`, template data never used). |
| 20-27 | Present: `Sidebar.html:999, 1469` (`valueAsDate = new Date()`); `1009` (`setInterval` 30 s); `1381-1383` (average over the shown transactions); `1662-1677` (`alert()`); `515-519, 710-713` (`.loading` hidden); `1443-1444` (no failure handler); `7-8` (Google Fonts and Font Awesome); `44-114` and `max-width: 500px` (not 300 px). |
| 28 | Fixed. |

### New problems found in the owner's additions (all fixed)

| # | Owner's file:line | Symptom | Fix |
|---|---|---|---|
| N1 | `Code.gs:1062-1111, 1405-1490, 1676-1704` | `getRecurringTransactions`, `getSavingsGoals` and `getBudgetWiseData` return `Date` objects (`nextDate`, `lastGenerated`, `targetDate`, `startDate`): through `google.script.run` the whole result is `null`, so the sidebar shows nothing as soon as one recurring definition or goal exists. | Plain `yyyy-MM-dd` keys and labels (tests 23 and 27 call the functions through `callFromClient`). The two public getters had no other caller and were removed (reported dead by `dead.js`); the sidebar gets both lists from `getBudgetWiseData`. |
| N2 | `Code.gs:1167-1292, 1319-1351` | "Today", due dates, month arithmetic and the occurrence ids use the script's local time, not the spreadsheet's: a due definition could be missed or generated a day late, and the id and the transaction date could disagree. | All date logic uses date keys in the spreadsheet's time zone (test 26 runs in UTC+14). |
| N3 | `Code.gs:926, 1251` | `materializeDueRecurring` and the import write with `getRange(lastRow + 1, ...)`: once the Transactions sheet has used its 1,000 rows the write fails ("The coordinates of the range are outside the dimensions of the sheet"). | `appendRows_` inserts rows first (test 29). Our own `importTransactions` had the same bug; it was found here and fixed (the January original wrote row by row). |
| N4 | `Code.gs:1499-1507`, `Currency.gs` (header, `writeConversionBlock`), `Settings.html:127-130`, `Code.gs:647` | The currency note said cross-currency rates come from GOOGLEFINANCE, although BudgetWise reads no rates; `writeConversionBlock` and `addCategory` were never called. | The note says that changing the currency re-formats and does not convert; the dead helpers are removed; `addCategory` is used by the Settings dialog. |
| N5 | `appsscript.json:2` | `"timeZone": "Africa/Lagos"` hard-coded. | `Etc/UTC`. |
| N6 | `AddTransaction.html:7, 130, 148, 197`, `CreateBudget.html:7` | Default date from `valueAsDate = new Date()` (the browser's UTC date); account fixed to "Primary" (ignoring Settings); every category offered for either type; no quarterly period; Google Fonts loaded from the dialogs. | Defaults from `getFormDefaults()` (spreadsheet date, default account and period, currency code), categories filtered by type, quarterly added, no external font. |
| N7 | `Dashboard.html:194, 206, 276` | All amounts formatted as US dollars; `getTransactions` returns `Date` cells, so the "Recent transactions" list never rendered. | Our dashboard (currency object, plain data). |
| N8 | `Code.gs:1020-1040` (`saveSettings`) | Stored whatever the dialog sent (any period, any currency string, no validation). | Validated: currency and date format from their lists, period, week start. |
| N9 | `Code.gs:1540-1581` (`applyCurrencyFormatting`) | Formatted only the rows that existed, so rows added later showed bare numbers. | Whole columns (`E2:E` etc.). |
| N10 | `Settings.html:202`, `Code.gs:1009` | The dialog fell back to `MM/DD/YYYY` while the server default was `YYYY-MM-DD`, and nothing used the setting. | One default and the setting is used. |

## Bugs found in the original code

Line numbers refer to the original import (commit `cec3bd1`).

| # | Where | Symptom | Fix |
|---|---|---|---|
| 1 | `Code.gs:51-53, 60`, `852-897` | Menu items Add Transaction, Create Budget, View Dashboard and Settings loaded `AddTransaction.html`, `CreateBudget.html`, `Dashboard.html` and `Settings.html`, which did not exist ("No HTML file named ... was found"). | Add Transaction and Create Budget open the sidebar with that form; Dashboard and Settings dialogs written. |
| 2 | `Code.gs:55-57` | Import Transactions, Export Data and Debt Calculator called `showImportTransactions()`, `exportFinancialData()` and `showDebtCalculator()`, which did not exist. | Implemented the three dialogs and their server code. |
| 3 | `Code.gs:353-358`, `908-917` | `getBudgetWiseData()` returned the raw `Date` cells of transactions; `google.script.run` then delivers `null`, so as soon as one transaction existed the sidebar threw and showed nothing. | All data sent to pages is plain (dates as `yyyy-MM-dd` and labels). |
| 4 | `Code.gs:337-348` | Months were taken with `getMonth()` in the script time zone (UTC), so in time zones east of UTC a transaction on the 1st was counted in the previous month (and the reverse west of UTC). | Dates are keyed with `Utilities.formatDate` in the spreadsheet time zone. |
| 5 | `Code.gs:457-494` | Budget spending was incremented on every add and never reset: monthly budgets kept growing month after month (e.g. 167% after two rents), backdated transactions counted toward the current budget, only the first budget of a category was updated, edits or deletions in the sheet were never reflected, and Status was always "Active". | Spending is computed from the Transactions sheet for the period that contains today (weekly, monthly, quarterly, yearly) and written in one batch with a real status. |
| 6 | `Code.gs:283` | `addTransaction` accepted `'abc'` (stored `NaN`), negative amounts, invalid dates and any type. | Validation with friendly messages. |
| 7 | `Code.gs:381`, `402-404` | `createBudget` accepted `NaN` or negative amounts; the duplicate check compared against the raw request period (undefined when none was sent), letting duplicates through; a new budget started at 0 spent even when the category already had spending. | Validation, case-insensitive duplicate check on the normalized period, spending recalculated. |
| 8 | `Code.gs:722-765` | CSV import split lines on commas, so quoted fields such as `"AMAZON, INC"` shifted columns and the row was silently rejected; `parseFloat('1,234.56')` gave 1 and `'$12.00'` gave 0 (rejected); negative bank amounts were stored as negative expenses, which lowered total spending; raw `DEBIT`/`CREDIT` types were stored as is; one `appendRow`, budget re-read and property write per row (very slow on real statements); no duplicate detection; errors were only counted. | Rewritten with `Utilities.parseCsv`, delimiter detection, robust amount and date parsing, column mapping, sign conventions, duplicate detection, one batch write and per-line error messages. |
| 9 | `Sidebar.html:617`, `1089-1135` | "Import CSV" imported the file immediately with a fixed column order (Date, Description, Amount, Category, Type) and no preview (the code said "in production, you'd want a configuration modal"). | Import dialog with column matching and a preview of how rows will be read. |
| 10 | `Code.gs:631` | `categoryBreakdown[category][type] += amount` produced `NaN` for any type other than `income`/`expense` (e.g. imported `Debit`). | Types are normalized everywhere. |
| 11 | `Code.gs:362`, `911` | "Recent transactions" were the last appended rows (`reverse()`), not the latest dates, and only from the current month, so the list was empty at the start of every month. | Sorted by date (newest first) across months. |
| 12 | `Code.gs:684-708`, `834-845` | `updateTransactionAnalytics` counted only add-on entries, keyed by the month they were entered (UTC) rather than their date, and the result was never shown. | Removed (dead and wrong). |
| 13 | `Code.gs:820-832`, `Sidebar.html:723, 777, 1147-1152` | Settings (currency, default account, budget period) were stored but never used: the sidebar always showed US dollars and "$" labels. A damaged settings property made every call fail. | Settings dialog; currency, default account, default period and week start are used; settings are validated and parsed safely. |
| 14 | `Code.gs:259-269`, `237-253` | Setup created a "BudgetWise Dashboard" sheet holding only placeholder headings that were never filled, and a "Monthly Summary" sheet that stayed empty. | Placeholder sheet no longer created; Monthly Summary is filled with real monthly totals. |
| 15 | `Code.gs:776-793` | Example budgets with arbitrary amounts were re-added by every Setup run in which they were missing (bringing back budgets the user deleted) and were not marked as examples. | Added only to a newly created Budgets sheet, each with an "Example budget" note, and announced in the Setup message. |
| 16 | `Code.gs:503-524` | Default categories were written with 14 separate `appendRow` calls and re-added whenever no category was active. | One `setValues`, only into an empty Categories sheet. |
| 17 | `Code.gs:290-304`, `571-582`, `737-745` | Descriptions, categories and CSV fields were written as entered: text starting with `=` became a live formula (formula injection from a bank file), `1234` became a number. | Text values that would be interpreted are written as text. |
| 18 | `Code.gs:299, 396, 517, 578` | "Created At/Created Date" were stored as UTC ISO text. | Stored as dates. |
| 19 | `Code.gs:67-76` | `showSidebar()` computed all data for a template variable the page never used (every sidebar open read the sheets twice); `setWidth(450)` has no effect on sidebars. | Removed. |
| 20 | `Sidebar.html:806, 1034` | `valueAsDate = new Date()` set the default date to the UTC date, so in the evening in the Americas the form defaulted to tomorrow. | Default date is today in the spreadsheet time zone (from the server). |
| 21 | `Sidebar.html:811` | `setInterval(loadBudgetWiseData, 30000)` reloaded every 30 seconds, rebuilding the category lists (the category being chosen in the form was reset) and running a server call every 30 seconds while the sidebar was open. | Removed; data reloads after each change and on Refresh, and selections are kept. |
| 22 | `Sidebar.html:965-967` | "Avg Amount" divided this month's expenses by the number of recent transactions shown (at most 10, income included). | Average expense = total expenses / number of expenses this month. |
| 23 | `Sidebar.html:1160-1175` | Loading indicators did nothing and messages used `alert()`; buttons stayed active during a save, so a double click added the transaction twice. | Buttons are disabled while saving; inline status messages. |
| 24 | `Sidebar.html:515-519`, `637-640` | `.loading { display: none }` hid the loading indicators. | Visible loading states. |
| 25 | `Sidebar.html:1009` | `google.script.run.showDashboard()` had no failure handler. | Every call has a failure handler that shows the error. |
| 26 | `Sidebar.html:7-8` | The sidebar loaded fonts from Google Fonts and icons from cdnjs.cloudflare.com (third-party requests from the user's browser). | No external resources. |
| 27 | `Sidebar.html:44-114` | Layout was designed for 450 px; Sheets sidebars are 300 px, so the summary values overflowed. | Compact layout for 300 px. |
| 28 | (no file) | No `appsscript.json` and no `onInstall(e)` in the original import. | Added in the repository scaffolding commit (`b923c55`) with the narrowest scopes. |

## Known limitations

- Budgets show the current week, month, quarter or year only; past periods are not stored. The Monthly Summary's budget variance uses today's budgets for every month.
- One display currency per spreadsheet; amounts are not converted between currencies.
- Import reads CSV text (comma, semicolon or tab separated), not OFX/QFX, up to 10,000 rows or 5 MB per file. Duplicate detection matches date, type, amount and description; two genuinely identical transactions in a later import are skipped unless the option is unticked.
- Category matching uses the category name (case-insensitive); renaming a category in the Categories sheet does not rename it in past transactions.
- The CSV download relies on the browser allowing downloads from the dialog; if blocked, the text can be copied instead.
- The debt calculator uses monthly interest (APR / 12, rounded to cents) and constant minimum payments; real statements (daily interest, falling minimums, fees) differ slightly.
- Recurring definitions generate on demand (sidebar button or menu item), not on a schedule; there is no time-driven trigger. A definition with a next date years in the past generates at most 60 occurrences per run (run it again to continue).
- A savings goal counts every transaction in its linked category from the start date, whatever the type; it does not model withdrawals.
- The date format setting changes how dates are displayed in the sheets; the sidebar and dashboard use short labels such as "Dec 5".
- If the spreadsheet already has a sheet called Transactions, Budgets, Categories or Monthly Summary, Setup reuses it; columns are found by header name.

## Mock runtime notes

No changes to the mock were needed. The mock's `getRange` rejects writes past the sheet's grid, as Google does; that is how the 1,000-row import bug (N3) was found. Values returned by `rt.call` are objects of the script's own JavaScript realm, so the tests compare structured results through `rt.callFromClient` (a JSON round trip, exactly like `google.script.run`).

## Owner's checkers (copied to the scratch folder, run on `src/`)

`wiring`, `callgraph`, `apisig`, `honesty`, `scopes`, `addon`, `tz`, `xss`, `ux`, `smoke`, `run`, `idtest`, `crud`, `formula`, `silent`, `blast`, `undo`, `preview`, `locale`, `finance`, `logic`, `injection`, `stub`, `dead`: no real findings. The ones that report something, and why that is not a defect:

- `callgraph` reports `_()`: its parser misreads a string with quotes in `Import.gs` (`'"' + amountText.slice(0, 40) + '" is not an amount.'`).
- `ux` reports a wide table (`DebtCalculator.html`, 5 columns "in a 300px sidebar"): the calculator is a modal dialog of 880 px (`showDebtCalculator` opens it through `showDialog_`, which the checker does not follow). Its tiny-font finding (`.stat-label` at 10 px in the sidebar) was real and fixed (11 px).
- `crud` reports that `addTransaction` and `createBudget` threw `Utilities.parseDate is not a function` and `Unsupported A1 notation in mock: C2:E`, and `addCategory` rejected the checker's generic arguments: their `gasmock.js` lacks `Utilities.parseDate` and open-ended ranges such as `C2:E`, both of which exist in Apps Script. Because of the same gaps their `injection` check could not run its payloads through BudgetWise (0 payloads). Our unit tests 3, 4, 5, 9 and 28 do the same round trips and the formula-injection checks with our mock, which is built from the official typings.
- `formula` lists `applyFormatting_` and `normalizeCells_` as "not callable" (they take arguments); `blast` lists one transform as not callable for the same reason.
- `dead` reported `getRecurringTransactions`, `getSavingsGoals` (removed), and, on the owner's version, `addCategory` and `writeConversionBlock`.
- `idtest`, `undo`, `preview`, `locale`, `finance`, `logic` find nothing to exercise (BudgetWise generates ids with `Utilities.getUuid()`; the debt calculator is covered by test 17, which compares it with an independent amortization schedule).

## Manual checklist in Google Sheets

1. Install a test deployment, open a new spreadsheet, run **Extensions > BudgetWise > Setup BudgetWise**: six sheets appear (Transactions, Budgets, Categories, Monthly Summary, Recurring Transactions, Savings Goals), the alert mentions the currency (Nigerian Naira by default) and the example budgets, and the sidebar opens.
2. In **File > Settings**, set the time zone to one far from yours (e.g. Asia/Tokyo). Add a transaction dated the 1st of this month: the Transactions sheet shows that date and the sidebar counts it in this month.
3. Type a transaction directly into the Transactions sheet, click **Refresh** in the sidebar: totals and budgets include it. Delete the row and refresh: it disappears from the budget.
4. **Quick Actions > Add Transaction** and **Quick Actions > Create Budget** open their dialogs with today's date (in the spreadsheet's time zone) and the currency code; save one of each and check the Transactions and Budgets sheets.
5. **Quick Actions > View Dashboard**: figures match the sidebar; switch to another month.
6. **Tools > Import Transactions** with a real bank CSV: check the suggested columns and the preview, import, then import the same file again (all rows reported as already present).
7. **Tools > Export Data**: download transactions for this month and open the file.
8. **Tools > Debt Calculator**: enter two debts, calculate, save; reopen and check the debts load from the Debts sheet.
9. **Settings**: switch the currency to EUR, the date format to DD/MM/YYYY and the week start to Sunday; check the number and date formats of the Transactions, Budgets and Monthly Summary columns (also for a row you add afterwards), the sidebar amounts and the weekly budgets. Then use **Tools > Set currency** and the sidebar's **Currency** section to go back to NGN. No amount may change, only its format.
10. **Recurring**: in the sidebar add "Rent" as a monthly expense whose next date was three months ago; the button says it has definitions due. Generate: the Transactions sheet gets the missing occurrences tagged `recurring`, Next Date moves past today, the budget for that category follows. Generate again (and use **Tools > Generate due recurring transactions**): nothing is added. Set Active to FALSE in the Recurring Transactions sheet: nothing is generated for it.
11. **Savings goals**: add a goal linked to Savings with a start date last month; add a Savings transaction: the goal's progress, remaining amount and monthly pace change; a goal whose date has passed says so.
12. Formula injection (the owner's `LIVE_TEST_FINDINGS.md` found 25 add-on functions storing the standard payloads as live formulas, BudgetWise among them): add a transaction, a category, a recurring definition and a goal whose text is `=HYPERLINK("http://example.com","x")` or `=IMPORTXML("http://example.com","//a")`, and import a CSV row with such a description: every cell must show the text, not a link or an import.
13. Open the spreadsheet in another browser profile where the add-on is installed but not yet used: the menu appears (AuthMode.NONE) without errors.
