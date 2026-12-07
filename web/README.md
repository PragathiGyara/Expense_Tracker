# Expense Tracker — Web

The browser version of the Expense Tracker, built with Vite, React and TypeScript.
It has the same features as the mobile app in `../mobile`: dashboard, add/edit transactions,
history, analysis, budgets/goals/recurring, and settings.

You log in first. Transactions, categories, accounts, payment modes/apps and income sources are
saved on the backend (`../backend`) under the logged-in user, so the backend must be running.
Quick-pick items, preferences, budgets, goals and recurring transactions are still kept in this
browser, separately for each user, until they move to the backend too.

The backend address defaults to `http://127.0.0.1:9045`; set `VITE_API_URL` to change it
(see `.env.example`). Every backend call is logged in the browser console (F12 → Console).

## Install dependencies

```bash
npm install
```

## Run the app

```bash
npm run dev
```

## Build for production

```bash
npm run build     # type-checks, then writes the site to dist/
npm run preview   # serves dist/ locally
```
