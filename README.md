# BudgetWise

**Author:** [Isreal Oyarinde](https://github.com/Primus-Izzy)

## 1. Summary

BudgetWise is a personal finance add-on for Google Sheets that helps you create budgets, track expenses, and visualize your spending habits. It provides a simple and intuitive interface for managing your finances, all within the familiar environment of Google Sheets.

## 2. Core Features

*   **Budgeting:**
    *   Create monthly or weekly budgets for different spending categories.
    *   Track your actual spending against your budget.
*   **Expense Tracking:**
    *   Easily track your expenses using a simple form.
    *   Categorize your expenses to see where your money is going.
*   **Financial Dashboard:**
    *   A visual dashboard that shows your income, expenses, and savings at a glance.
    *   Charts and graphs to help you understand your spending habits.
*   **Recurring transactions:**
    *   Define rent, salary or a subscription once — amount, category, frequency and next date — on a `Recurring Transactions` sheet. Nothing appears in the ledger until an occurrence falls due.
    *   Generating what is due writes every missed occurrence in one batch and moves each definition's next date forward. Each generated row carries a deterministic id (`REC-<definition>-<date>`), so running it twice creates no duplicates.
    *   Month-based frequencies clamp to the last day of a short month rather than skipping into the next one.
*   **Savings goals:**
    *   A target amount, a target date and a linked category. Progress is computed from the transactions that actually exist in that category since the goal's start date, never stored, and never estimated — a goal with no matching transactions says so.
    *   Where time remains, the monthly contribution needed to finish on schedule is shown; once the date has passed, that is stated instead.
*   **Currency:**
    *   36 fiat currencies and 6 crypto denominations, chosen per spreadsheet, applied to sheet number formats and the sidebar alike. Switching re-formats existing figures; it does not convert them.
*   **Transaction Importer:**
    *   Import transactions from your bank or credit card statement (as a CSV file). Parsing uses `Utilities.parseCsv`, so quoted fields containing commas or newlines import correctly.
    *   The whole file is parsed first and then written in a single `setValues` call, with budgets and analytics each updated once for the entire import rather than once per row. A 500-row import costs a handful of API calls instead of roughly 1500.

## 3. Technical Stack

*   **Backend:** Google Apps Script.
*   **Frontend:** A sidebar built with HTML Service for the dashboard and other features.
*   **Data Storage:** All data will be stored in the user's Google Sheet.

## 4. Implementation Roadmap

### Phase 1: Core Budgeting and Expense Tracking (MVP)
*   Implement the core functionality of creating budgets and tracking expenses.
*   Create a simple dashboard that shows your income and expenses.

### Phase 2: Financial Dashboard
*   Enhance the dashboard with charts and graphs.

### Phase 3: Transaction Importer
*   Add the ability to import transactions from a CSV file.

### Phase 4: Debt Snowball Calculator
*   Add a tool to help users create a plan to pay off their debts using the debt snowball method.

## 5. Market and Competition

*   **Target Audience:** Individuals who want to take control of their personal finances.
*   **Key Competitors:** There are many personal finance apps available, such as Mint, YNAB (You Need a Budget), and Personal Capital. However, BudgetWise provides a simple and free solution that is deeply integrated with Google Sheets.
*   **Competitive Advantage:**
    *   **Deep Integration with Google Sheets:** The entire workflow is contained within Google Sheets.
    *   **Customizable:** Because it's built on top of Google Sheets, the budget tracker is highly customizable.
    *   **Cost-Effective:** A free alternative to paid personal finance apps.

## 6. Go-To-Market Strategy

*   **Positioning:** "The easiest way to manage your money in Google Sheets."
*   **Distribution:** Publish on the Google Workspace Marketplace.
*   **Content:** Create tutorials on how to use BudgetWise to create a budget, track expenses, and save money.

## 7. Technical Feasibility and Quotas

*   The application is technically feasible using Google Apps Script.
*   **Quotas to consider:**
    *   There are no major quota limitations for this type of add-on.
*   **Important Considerations:**
    *   The add-on will need to handle financial data securely and privately.
    *   The user interface should be designed to be as clear and simple as possible.
