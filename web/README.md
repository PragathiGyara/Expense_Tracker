# Expense Tracker — Web

The browser version of the Expense Tracker, built with Vite, React and TypeScript.
It has the same features as the mobile app in `../mobile`: dashboard, add/edit transactions,
history, analysis, budgets/goals/recurring, and settings.

Data is kept in the browser's `localStorage`, under the same keys the mobile app uses, so data
saved by the Expo web build (`npm run web` in `../mobile`) carries over.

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
