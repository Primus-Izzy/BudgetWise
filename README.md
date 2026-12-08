# BudgetWise

**Author:** [Isreal Oyarinde](https://github.com/Primus-Izzy)

Track income and expenses, set budgets and see where your money goes, all inside a Google Sheets spreadsheet you own.

Repository: https://github.com/Primus-Izzy/BudgetWise · Website: https://primus-izzy.github.io/BudgetWise/

## Features

- **Transactions sheet**: add income and expenses from a short form in the sidebar, or type them straight into the sheet. Dates, amounts and types are validated.
- **Budgets**: set a weekly, monthly, quarterly or yearly limit per expense category. BudgetWise counts the spending of the current period from the Transactions sheet and fills in Spent, Remaining, % Used and a status (On track, Near limit, Over budget), so rows you edit or delete by hand are always reflected.
- **Recurring transactions**: define rent, salary or a subscription once (daily, weekly, every 2 weeks, monthly, every 3 months or yearly) and click **Generate** when occurrences are due. Each generated transaction has a fixed id, so generating twice never duplicates one; month-ends are handled (31 January becomes 28 or 29 February). One run creates at most 60 occurrences per definition.
- **Savings goals**: a target amount and date for a category you link; progress is the sum of the transactions in that category since the start date, with the monthly amount needed to finish on time. Nothing is projected from thin air: a goal with no transactions shows zero.
- **Currency**: more than 40 currencies (naira by default, dollars, pounds, euros and others, including a few cryptocurrencies) set the symbol, decimals and the number format of the money columns. Changing it re-formats figures; it never converts them.
- **Sidebar overview**: this month's income, expenses, net amount and savings rate, budget progress bars, the ten most recent transactions and monthly stats.
- **Dashboard**: pick any month to see its totals, a six-month income vs expenses chart, spending by category, budget status and the month's transactions.
- **Monthly Summary sheet**: one row per month with total income, total expenses, net amount, savings rate, budget variance, top category and transaction count, kept up to date automatically.
- **CSV import**: import statements downloaded from your bank or card provider. Choose which column holds the date, description and amount (or separate debit and credit columns), check how the first rows will be read, then import. Handles quoted fields, comma, semicolon and tab separators, US and European number and date formats, and skips transactions that are already in the sheet.
- **CSV export**: download transactions (for a date range), budgets or the monthly summary as a CSV file.
- **Debt payoff calculator**: enter your debts and an extra monthly payment to compare the snowball (smallest balance first) and avalanche (highest interest first) methods: debt-free date, total interest and the month each debt is paid off. Debts can be saved to a Debts sheet.
- **Settings**: currency, date format used in the sheets, default account, default budget period, first day of the week for weekly budgets, and your own categories.
- **Add Transaction and Create Budget dialogs** from the menu, as well as the same forms in the sidebar.

## Install

**Google Workspace Marketplace:** coming soon.

### Try it from source

**(a) Without any tools**

1. Create a new Google Sheets spreadsheet.
2. Open **Extensions > Apps Script**.
3. In **Project Settings** (gear icon), tick **Show "appsscript.json" manifest file in editor**.
4. For each file in [`src/`](src/), create a file with the same name in the editor (script files for `.gs`, HTML files for `.html`) and paste its contents. Replace the contents of `appsscript.json` with [`src/appsscript.json`](src/appsscript.json). The files are `Code.gs`, `Currency.gs`, `Planning.gs`, `Import.gs`, `DebtCalculator.gs`, `Sidebar.html`, `AddTransaction.html`, `CreateBudget.html`, `Dashboard.html`, `Import.html`, `Export.html`, `DebtCalculator.html`, `Settings.html`, `Money.html`, `Styles.html` and `appsscript.json`.
5. Name the project **BudgetWise** (click "Untitled project" at the top), save, then reload the spreadsheet. The menu appears under **Extensions > BudgetWise** (a script pasted into a spreadsheet shows its menu under the project's name).

**(b) With clasp**

1. Turn on the Apps Script API at https://script.google.com/home/usersettings (once).
2. In this folder run:
   ```bash
   npm install
   npm run deploy -- login
   npm run deploy -- setup
   npm run deploy -- push
   ```
3. In the Apps Script editor (`npm run deploy -- open`), choose **Deploy > Test deployments > Install**, then open any spreadsheet and use **Extensions > BudgetWise**.

## Usage

1. **Extensions > BudgetWise > Setup BudgetWise** creates the Transactions, Budgets, Categories, Monthly Summary, Recurring Transactions and Savings Goals sheets, adds 14 default categories and six example monthly budgets (Housing, Transportation, Food & Dining, Utilities, Entertainment, Savings). The example budgets carry a note saying so: change their amounts or delete the rows. Setup never overwrites sheets that already exist.
2. **Extensions > BudgetWise > Open BudgetWise** opens the sidebar. Use **+ Add transaction** (or **Quick Actions > Add Transaction** in the menu) to record income or an expense.
3. **New budget** (or **Quick Actions > Create Budget**) sets a spending limit for an expense category and period. To change a limit later, edit the Budgeted Amount cell in the Budgets sheet; BudgetWise fills in the other columns.
4. **Recurring** (sidebar): **+ Add** saves a definition (nothing is written to Transactions yet). When one is due the button says **Generate N due definitions**; the menu item **Tools > Generate due recurring transactions** does the same. You can also edit the Recurring Transactions sheet by hand (set Active to FALSE to pause a definition).
5. **Savings goals** (sidebar): **+ Add**, choose the target, the target date, the category whose transactions count and the date to count from.
6. **Quick Actions > View Dashboard** shows the totals and charts for the month you pick.
7. **Tools > Import Transactions**: choose a CSV file from your bank (or paste its text), check the suggested columns, date format and whether negative amounts are money out, look at the preview of the first rows, then click **Import transactions**. Blank categories are filled from earlier transactions with the same description, otherwise "Uncategorized". Imported rows are tagged `imported`.
8. **Tools > Export Data**: choose what to export and click **Download CSV**. If your browser blocks the download, use **Copy to clipboard**.
9. **Tools > Debt Calculator**: enter each debt's balance, interest rate (APR) and minimum payment, add an optional extra monthly payment and click **Calculate payoff plans**. **Save debts to sheet** keeps them in a Debts sheet for next time.
10. **Tools > Set currency** (or the Currency section of the sidebar, or **Settings**) switches the display currency. **Settings** also sets the date format, default account, default budget period and the day weeks start on, and adds categories.

You can also work directly in the sheets: type transactions into the Transactions sheet (Date, Description, Category, Type = `income` or `expense`, positive Amount) and click **Refresh** in the sidebar. A negative expense amount counts as a refund. The Spent Amount, Remaining, % Used and Status columns of the Budgets sheet and the whole Monthly Summary sheet are calculated by BudgetWise and overwritten on each update.

## Permissions

| Scope | Why |
|---|---|
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | Read and write the BudgetWise sheets (Transactions, Budgets, Categories, Monthly Summary, Recurring Transactions, Savings Goals, Debts) in the spreadsheet where you use the add-on. No other spreadsheet is accessed. |
| `https://www.googleapis.com/auth/script.container.ui` | Show the BudgetWise menu, sidebar and dialogs inside Google Sheets. |

## Privacy

All data stays in your spreadsheet in your Google account. Settings (default account, budget period, week start, date format) and the chosen currency are saved in the spreadsheet's document properties. CSV files you import are read in your browser and sent only to the add-on's own Apps Script code to be written into your spreadsheet; exports are built in your browser. BudgetWise calls no external services, loads no third-party scripts, fonts or trackers (no exchange rates are read: the currency only changes how amounts are shown), and collects no analytics.

## Development

```bash
npm install
npm test          # static checks, runtime smoke tests and unit tests (node:test)
npm run test:ui   # renders every sidebar and dialog in headless Chromium (needs: npx playwright install chromium)
npm run check     # readable static-check report
```

Layout:

- `src/`: the add-on (Apps Script server code `*.gs`, HTML pages, `appsscript.json`)
- `test/`: unit tests (`budgetwise.test.mjs`) and the generic static and smoke tests
- `test-ui/`: browser tests: every sidebar and dialog, and a scripted session (`budgetwise-flows.test.mjs`)
- `tools/`: the Apps Script mock runtime, static checker, browser harness and clasp deploy helper
- `specs/`: original design documents (many ideas there are not implemented; the features above describe what the add-on does)

See [TESTING.md](TESTING.md) for the test report and [CHANGELOG.md](CHANGELOG.md) for changes.

## Contributing

Issues and pull requests are welcome on GitHub: https://github.com/Primus-Izzy/BudgetWise. Please run `npm test` and `npm run test:ui` before opening a pull request.

## License

MIT, see [LICENSE](LICENSE).
