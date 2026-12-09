# Publishing BudgetWise on the Google Workspace Marketplace

This guide takes BudgetWise from this repository to a public listing on the
[Google Workspace Marketplace](https://workspace.google.com/marketplace). Steps 1 to 3 are done once
per Google account; the rest once per add-on. Google's reference:
[Publish an add-on](https://developers.google.com/workspace/add-ons/how-tos/publish-add-on-overview),
[Configure the Marketplace SDK](https://developers.google.com/workspace/marketplace/enable-configure-sdk),
[Create a store listing](https://developers.google.com/workspace/marketplace/create-listing).

**OAuth verification needed:** yes, sensitive-scope verification (free; Google asks for a demo video and it typically takes up to about 10 days).
Check the classification Google shows for each scope on the consent screen's Data Access page; it is authoritative.

## 1. Prepare your computer (once)

1. Install [Node.js](https://nodejs.org) 22 or later and [Git](https://git-scm.com).
2. Turn on the Apps Script API for your Google account: <https://script.google.com/home/usersettings>.
3. In this folder: `npm install`, then `npm run deploy -- login` (opens a browser to sign in).

## 2. Website and domain (once for all add-ons)

The listing needs a homepage, privacy policy, terms of service and support URL. They are already
written for BudgetWise and served by GitHub Pages:

| Page | URL |
|---|---|
| Homepage | https://primus-izzy.github.io/BudgetWise/ |
| Privacy policy | https://primus-izzy.github.io/BudgetWise/privacy.html |
| Terms of service | https://primus-izzy.github.io/BudgetWise/terms.html |
| Support | https://github.com/Primus-Izzy/BudgetWise/issues |

They are published from the `Primus-Izzy.github.io` repository (Settings > Pages > Deploy from
branch `main`, folder `/`). For the OAuth consent screen, Google must see that you own the domain:
in [Google Search Console](https://search.google.com/search-console) add the URL-prefix property
`https://primus-izzy.github.io/`, choose *HTML file* verification, and put the downloaded file in `publish/site-extra/` of
the GSheet-Addons repository (the website is rebuilt from that repository each time it is published,
so a file committed straight to `Primus-Izzy.github.io` would be removed). Once the website has been
published again with the file, press Verify. One verification covers all add-ons.

## 3. Create the Apps Script project

```bash
npm run deploy -- setup
npm run deploy -- push
```

`setup` creates a standalone Apps Script project called "BudgetWise" and writes `.clasp.json`
(keep it; it is ignored by git). To try the add-on before publishing: `npm run deploy -- open`, then
in the Apps Script editor **Deploy > Test deployments > Install**, open any spreadsheet and use
**Extensions > BudgetWise**.

## 4. Google Cloud project

1. In the [Google Cloud console](https://console.cloud.google.com/projectcreate) create a project
   named `budgetwise`. Note its **project number** (Dashboard).
   Publishing needs this *standard* project; the default one Apps Script creates cannot be used.
2. In the Apps Script editor: **Project Settings > Google Cloud Platform (GCP) Project > Change
   project**, paste the project number, and confirm.

## 5. OAuth consent screen (Google Auth Platform)

In the Cloud console open **Google Auth Platform** (formerly *OAuth consent screen*):

- **Branding**: App name `BudgetWise` (50 characters max, must not contain "Google"); user support
  email; app logo `docs/assets/logo-120.png`; app homepage, privacy policy and terms links from the
  table above; authorized domain `primus-izzy.github.io`; developer contact email.
- **Audience**: User type **External**, then **Publish app** so the status is *In production* (an app
  left in *Testing* or set to *Internal* is a common rejection reason).
- **Data access**: add exactly these scopes (the same list as `src/appsscript.json`):

| Scope | What users see | Justification to paste |
|---|---|---|
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | View and manage the spreadsheet you use the add-on in | Reads and writes the BudgetWise sheets (transactions, budgets, categories, monthly summary, recurring transactions, savings goals, debts) in the spreadsheet where the add-on is used. No other spreadsheet is accessed. |
| `https://www.googleapis.com/auth/script.container.ui` | Display and run third-party web content in prompts and sidebars inside Google applications | Shows the BudgetWise menu, sidebar and dialogs inside Google Sheets. |

- **Verification**: submit the app for verification. Record a short screen video (unlisted YouTube
  link) that shows installing BudgetWise, the consent screen with the scopes above, and each feature
  that uses them.
  You can configure the Marketplace listing while verification is pending, but cannot publish until
  it is approved.

## 6. Google Workspace Marketplace SDK

1. **APIs & Services > Library**: enable **Google Workspace Marketplace SDK**.
2. Create a version to publish:
   ```bash
   npm run deploy -- release "BudgetWise 1.1.0"
   ```
   It prints the **Script ID** and **version number**.
3. Marketplace SDK > **App Configuration**:
   - App visibility: **Public**. This choice is permanent.
   - Installation settings: Individual + Admin install.
   - App integration: **Google Workspace add-on > Editor add-on > Sheets add-on**: enter the Script
     ID and the version number.
   - OAuth scopes: the same scopes as in step 5.
   - Developer information: name, website `https://primus-izzy.github.io/BudgetWise/`, email.
4. Marketplace SDK > **Store Listing**:

| Field | Value |
|---|---|
| App name | BudgetWise |
| Short description (200 characters max) | Track income and expenses, set budgets, recurring transactions and savings goals, import bank CSV files, see a monthly dashboard and plan debt payoff, in your own sheet. |
| Detailed description | the `description` text in `marketplace.json` (copy below) |
| Category | Accounting & finance |
| Application icon 128x128 | `docs/assets/icon-128.png` |
| Application icon 32x32 | `docs/assets/icon-32.png` |
| Card banner 220x140 | `docs/assets/banner-220x140.png` |
| Screenshots (1280x800) | `docs/assets/screenshot-1.png`; add real screenshots from your own spreadsheets too |
| Terms of service URL | https://primus-izzy.github.io/BudgetWise/terms.html |
| Privacy policy URL | https://primus-izzy.github.io/BudgetWise/privacy.html |
| Support URL | https://github.com/Primus-Izzy/BudgetWise/issues |

Detailed description to paste:

```text
BudgetWise turns a Google Sheets spreadsheet into a simple personal budget. Setup creates Transactions, Budgets, Categories and Monthly Summary sheets with default categories and a few clearly marked example budgets you can change or delete.

Add income and expenses from a short form in the sidebar, or type them straight into the Transactions sheet. Set a weekly, monthly, quarterly or yearly limit for any expense category: BudgetWise counts the current period's spending from your transactions and shows what is left, the percentage used and whether you are on track, near the limit or over budget.

The sidebar shows this month's income, expenses, net amount and savings rate, your budgets and recent transactions. The dashboard lets you pick a month to see its totals, a six-month income vs expenses chart, spending by category and the month's transactions. The Monthly Summary sheet keeps one row per month with totals, savings rate and budget variance.

Define recurring transactions such as rent, salary or a subscription once and generate each occurrence when it falls due; generating twice never duplicates a transaction. Set savings goals with a target amount and date: progress is measured from your real transactions in a category you link, with the monthly pace needed to finish on time.

Choose the currency you work in (naira, dollars, pounds, euros, more than 40 including a few cryptocurrencies) and amounts are shown and formatted accordingly. Changing the currency re-formats your figures; it never converts them.

Import statements downloaded from your bank or card provider as CSV files: match the columns, check how the first rows will be read, and import. BudgetWise understands quoted fields, US and European number and date formats, separate debit and credit columns, and skips transactions you already have. Export transactions, budgets or the monthly summary as CSV at any time.

The debt payoff calculator compares the snowball and avalanche methods for your debts and an extra monthly payment, with the debt-free date, total interest and the month each debt is paid off.

Your data stays in your spreadsheet. BudgetWise only accesses the spreadsheet you use it in and calls no outside services.

Features:
- Transactions sheet with a quick add form and validation
- Weekly, monthly, quarterly and yearly budgets per category with live spending, remaining amount and status
- Recurring transactions generated when due, never twice
- Savings goals measured from real transactions in a linked category
- Choice of more than 40 currencies with matching number formats (display only, nothing is converted)
- Sidebar overview of this month's income, expenses, net amount and savings rate
- Dashboard with month picker, six-month income vs expenses chart and spending by category
- Monthly Summary sheet updated automatically
- CSV import from banks and card providers with column matching, preview and duplicate detection
- CSV export of transactions, budgets and the monthly summary
- Debt payoff calculator comparing snowball and avalanche
- Settings for currency, date format, default account, default budget period, week start and categories

How to use:
1. Open a spreadsheet and choose Extensions > BudgetWise > Setup BudgetWise.
2. Open the sidebar with Extensions > BudgetWise > Open BudgetWise and click + Add transaction to record income or an expense.
3. Click New budget to set a spending limit for a category, or edit the example budgets in the Budgets sheet.
4. In the sidebar, add a recurring transaction (rent, salary) and click Generate when it is due, or use Tools > Generate due recurring transactions.
5. Add a savings goal in the sidebar: pick a target, a date and the category whose transactions count toward it.
6. Use Tools > Import Transactions to bring in a CSV statement from your bank: match the columns, check the preview, then import.
7. Choose Quick Actions > View Dashboard to see a month's totals and charts.
8. Use Tools > Export Data to download your data as CSV and Tools > Debt Calculator to plan paying off debts.
9. Choose your currency with Tools > Set currency or in Settings, where you can also change the date format, default account and week start.

BudgetWise is free and open source: https://github.com/Primus-Izzy/BudgetWise
```

5. Press **Publish**. Google reviews the listing (and the OAuth verification if needed) and emails
   you the result.

## 7. Releasing updates

```bash
npm test && npm run test:ui
npm run deploy -- release "What changed"
```

Then change the version number on the Marketplace SDK **App Configuration** page and save. Do not
create a new *deployment* for updates; editor add-ons are published by version number.
