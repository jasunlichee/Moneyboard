# Moneyboard

Moneyboard helps you see where your money went, plan monthly bills and decide how much you can spend while staying on track for a year-end savings goal.

## Download and install

**[Download Moneyboard for Mac (.dmg)](https://github.com/jasunlichee/Moneyboard/releases/latest/download/Moneyboard.dmg)** · [All releases](https://github.com/jasunlichee/Moneyboard/releases)

Requires a Mac with **Apple silicon**. Check **Apple menu → About This Mac** for an Apple M-series chip. No developer tools, account or bank login required.

1. Open **Moneyboard.dmg** in Downloads.
2. Drag **Moneyboard** onto the **Applications** folder in the window that opens.
3. Eject the Moneyboard disk in Finder, then open **Moneyboard** from Applications.

> **If macOS can’t verify the developer**
> This build is ad hoc signed and hasn’t been notarized by Apple. Only proceed if you trust this release and downloaded it from this repository. After trying to open the app, go to **System Settings → Privacy & Security**, scroll to **Security**, and choose **Open Anyway** for Moneyboard. [Apple’s guide to opening apps safely](https://support.apple.com/en-us/102445)

### Set up your first month

1. Follow the setup guide to enter take-home pay, pay frequency, bills and due dates. Add your current balance and year-end goal if you want to track savings. You can skip setup and return later.
2. Download unlocked monthly PDF statements from your bank. Moneyboard supports **Chase credit cards, Citi Costco, Wells Fargo credit cards and Wells Fargo Everyday Checking**.
3. Choose **Statements → Open folder** and drop the PDFs directly into the folder that opens. Moneyboard checks every five seconds while open and leaves your files in place.
4. Check **Statements** for import errors, then open **Overview** and select a month to explore your spending. Include a checking statement to see daily bank balances.

**Privacy** — The download works offline and keeps your records on this Mac. It does not include Thrifty sync. Keep your original PDFs as a backup.

![Daily spending with stacked category bars for June](docs/screenshots/daily-spending.png)

*All screenshots use a fictional demo profile. No bank connection is required.*

## Explore the dashboard

### Daily spending

Choose a month or a full year. Each bar stacks that day’s categories from largest to smallest. Hover to see the amounts, or click a day to filter purchases. Switch to **Bank balance** to see posted checking balances alongside the savings target.

#### Full year in dark mode

The tallest bars make recurring bills and one-time expenses easy to spot across all 12 months. Select a month below the chart to zoom in.

![Full-year Daily Spending chart in dark mode with daily category stacks from January through December](docs/screenshots/daily-spending-year.png)

### Monthlies

Plan income from multiple jobs and reserve money for rent, subscriptions and other bills. Moneyboard matches imported charges to planned expenses and suggests repeat charges for review.

![Monthly pay, planned bills and recurring charges in dark mode](docs/screenshots/monthlies.png)

### Goals

Set a year-end balance and a monthly spending cap. Moneyboard reserves bills and required savings first, then applies the cap to the remaining allowance. In this example, the household has spent $1,351.78 of its $1,400 allowance, leaving **$48.22**. Completed months show the category breakdown and closing balance.

![June income, spending, savings needed and remaining allowance](docs/screenshots/goals.png)

### Transactions

Choose an existing category or create one with an icon and color. Review similar purchases across accounts, select the ones to change, and optionally remember the merchant for future imports.

![Change category dialog with selectable matching purchases](docs/screenshots/categories.png)

## First launch

Open Moneyboard.app on an Apple Silicon Mac. The optional setup guide accepts USD take-home pay for each income source, fixed monthly costs and due days, a current balance and a year-end balance goal. It shows monthly totals before you finish. Choose Open folder to find the statement inbox in Finder. You can skip setup and reopen it from the sidebar.

Existing profiles open directly on the dashboard. Reopening the guide lets you add new jobs and bills. Edit existing entries in Monthlies. Removing a planned bill leaves statement history intact. Use Undo before leaving Monthlies to restore the last removal. A detected recurring payment can still appear under Recurring charges until marked as canceled.

The app stores entries and settings in the local WebKit profile without additional encryption. It does not store PDFs. Clearing website data can erase records. No cloud sync or network service is required.

Monthly totals use transaction dates. Partial months are possible. The parser checks positive purchase totals and skips recognized card payments. Check credits and categories manually. Fees, interest, cash advances and unusual statement layouts are outside the tested scope. Recurring suggestions require matching charges on the same account and calendar day in consecutive months.

## Automatic imports

Drop unlocked PDFs (up to 50 MB each) directly into `~/Moneyboard/Statements`. Open it in Finder from Statements → Open folder. Moneyboard checks at launch, on focus and every five seconds while running. It leaves source files untouched. Subfolders, hidden files and symbolic links are ignored.

Use Refresh, Ctrl+R or ⌘R from any page to rescan the folder and retry failed imports. The library deduplicates by bank, last four digits and closing date. Removing a PDF does not remove its imported transactions. Removing a library entry leaves its unchanged PDF marked as processed. Use Import PDFs to restore that entry manually.



## Monthlies

Set each job's amount per pay period, frequency and reference pay date. Manual income averages the annualized amount over 12 months. Enter 0% for take-home wages. A nonzero estimated tax rate is applied only to that manual job.

Wells Fargo Everyday Checking imports reconcile additions and subtractions separately. Recognized transfers and card payments are excluded. Review deposits, excluded transfers and tax details under Statements. Monthlies shows manually planned jobs and recurring bills. Matching payroll replaces corresponding scheduled wages in Overview. Use the optional name override when the employer or merchant description differs from your label. Imported charges replace matched planned bills once. Check for partial months and duplicate bills before relying on the totals.

Detect taxes identifies labeled tax payments and refunds and enables optional gross pay and non-tax deduction fields. Estimated withholding is the remaining difference after subtracting net pay and other deductions from gross pay. A checking statement alone cannot establish payroll withholding.

## Annual savings path

Overview uses the last balance before January 1 as the opening estimate, falling back to the first available balance in that year. The baseline date is shown. Each month covers one twelfth of the positive difference between the opening balance and the annual goal. Daily targets interpolate between month ends. Starting above the goal keeps the path at the opening amount. Zero disables the goal. Pace compares the last known balance in the year through the selected period with its target on that date.

## Overview spending

The chart and purchase list follow the selected month or full year. Bank balance uses checking postings including repayments. Daily spending totals imported charges by transaction date and omits repayments. Credits are listed separately and reduce net spending. Select a day or category to filter the list, then Clear to see the whole period. Statements provide merchant descriptions and amounts, typically without itemized receipt details.

## Editing categories and appearance

Click a transaction’s category on Overview or Transactions. Choose a category or create one. The original is always included. Check similar transactions from any imported month or account, or use Add all. Apply saves the selected rows only. Future imports are unaffected unless you enable Remember. Cancel leaves the transactions unchanged.

Use the lower-left theme button to switch between light and dark mode. The choice is saved locally.

## Local merchant categorization

The app uses your saved transaction categories first. It then checks normalized merchant names against local rules and a classifier trained on synthetic descriptions. Unknown merchants and ambiguous payment platforms stay in Other. Dining includes restaurants, cafés and food delivery. Purchases from general marketplaces cannot reliably be identified from a merchant description alone.

When editing a category, check **Remember this category** to apply your choice to future imports with the matching merchant key. Unchecked historical matches are left alone. To remove the default, edit a matching transaction, uncheck Remember, and apply. The app does not transmit your transaction history for training.

The fallback model uses [DoDataThings US Bank Transaction Categories v2](https://huggingface.co/datasets/DoDataThings/us-bank-transaction-categories-v2), a synthetic dataset released under the MIT license. To rebuild, download transactions-synthetic.csv and run `python3 scripts/train_merchants.py /path/to/transactions-synthetic.csv`. The script retains merchant prefixes with at least 18 examples and at least 99% agreement within the training data. Agreement is a training filter, not a real-world accuracy claim.

Readable merchant names appear above the original description when the two differ. Transactions search matches either name. Checking descriptions are taken from the dated transaction row. Wrapped continuation lines may not be present. The source PDFs stay unchanged.


The period picker opens a calendar grid. Arrows move by year in annual view or by month after selecting a month. Select Full year in Overview or Transactions to return to yearly navigation.

Recurring charges use the selected month and previous month when the latest account statement covers the billing day. Otherwise the app checks the preceding two consecutive months, with no older fallback. The dates are shown on each suggestion. Add to plan explicitly includes a bill in the manual budget. Missing statement coverage and shifted billing dates can hide active subscriptions.

Service and bank icons are cached locally from public site favicons. Brand marks belong to their respective owners. No remote icon requests are made at runtime.


## For developers

### Build on macOS

Install Xcode with its command-line tools, stable Rust and Node.js. From the repository root, run the following commands.

```sh
cargo fetch --locked
sh package.sh
open Moneyboard.app
```

The build uses local ad hoc signing. The default checkout works offline after dependencies are installed. It does not include a Firebase configuration.

### Optional Thrifty sync

This integration needs a compatible Thrifty iOS app and Firebase project. To enable it, create the ignored file `ui/thrifty-firebase.json` locally with the Firebase client configuration fields `apiKey` and `projectId`, then rebuild. The browser sign-in page in `src/signin.html` reads the same client configuration. Never use service account credentials or private keys. Firebase client settings are bundled into configured builds. Keep those builds private.

Review [the owner-only Firestore rules](firestore.rules) before enabling sync. Deploy them separately to your own project, preserving any other required rules.

#### Try syncing

1. Open the updated Thrifty iOS app and sign in. Finish account setup there first.
2. Choose **Connect Thrifty** in Moneyboard. Use the same Google, Apple or email/password sign-in as on the phone. Google and Apple use Firebase in the system browser. The localhost handoff expires after three minutes.
3. Verify the account and both budget values. **Start sync** makes Moneyboard’s monthly cap authoritative for this account. Leave statement sharing off for an initial test.
4. Add a small purchase in Thrifty. Use **Sync now** or Moneyboard's Refresh button, or wait up to one minute. Check the account panel and the current month in Goals. A phone purchase with matching normalized merchant, date and cents is reconciled one-to-one with an imported transaction. Different posting days or names may need review. Only statement rows contribute to the bank chart and past months.
5. **Disconnect** removes the in-memory session and provisional phone rows. Previous cloud writes remain. Quit and reopen requires a new sign-in.

The optional history switch sends parsed statement rows, bank names, last four digits, categories, icons and merchant rules to the selected account. Once enabled, this local profile restricts history sharing to that Firebase UID. It does not delete uploaded documents when local statements are removed. No PDFs, pay schedules, account balances or annual targets are uploaded. The app reads the signed-in user's profile, which contains Thrifty's months, and uses current-month purchases. The phone receives matched bill IDs on the next sync. It may briefly count a new bill before then.

The desktop uses Firebase Auth and Firestore REST with the user's ID token. The iOS listener uses the same users/{uid} profile and users/{uid}/statements collection. Access must be limited to the authenticated owner in Firestore rules. This repository does not deploy rules. Google and Apple require localhost to remain authorized, the Firebase hosted auth handler and provider web configuration. The desktop sign-in session stays in memory. The browser may independently retain its own provider sign-in.

### Development checks

Rust tests cover folder changes and the local browser callback. The UI tests use Playwright with Google Chrome and synthetic fixtures. Run them from the project root.

```sh
cargo test --offline
npm install --no-save --no-package-lock playwright
for test in tests/*.cjs; do node "$test" || exit 1; done
```

Regenerate the screenshots with `node scripts/screenshots.cjs`. The script runs in a fresh browser context, blocks network requests and uses only generated demo data.
