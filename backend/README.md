# Expense Tracker — Backend

A FastAPI server that stores the Expense Tracker's data in SQLite (`expense_tracker.db`,
created on first run in this folder).

## Setup (once)

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

## Run

```bash
.venv/bin/fastapi dev app/main.py
```

The API runs at http://127.0.0.1:8000. Interactive docs, where you can try every endpoint, are at
http://127.0.0.1:8000/docs.

## Tests

```bash
.venv/bin/python -m pytest
```

Tests use a throwaway database, never `expense_tracker.db`.

## Endpoints so far

| Method | Path                                  | What it does                                               |
|--------|---------------------------------------|------------------------------------------------------------|
| GET    | `/health`                             | `{"status": "ok"}` when the server is up                   |
| GET    | `/preferences`                        | Currency symbol and the salary-at-month-end setting        |
| PATCH  | `/preferences`                        | Change either field; fields you leave out stay as they are |
| GET    | `/categories`                         | Categories with their subcategories                        |
| POST   | `/categories`                         | Add a category (`name`, `kind`: expense/income)            |
| POST   | `/categories/{id}/subcategories`      | Add a subcategory                                          |
| GET    | `/accounts`                           | Accounts                                                   |
| POST   | `/accounts`                           | Add an account                                             |
| GET    | `/payment-modes`                      | Payment modes                                              |
| POST   | `/payment-modes`                      | Add a payment mode (`name`, `usesApp`)                     |
| GET    | `/payment-apps`                       | Payment apps                                               |
| POST   | `/payment-apps`                       | Add a payment app                                          |
| GET    | `/income-sources`                     | Income sources ("Received from")                           |
| POST   | `/income-sources`                     | Add an income source                                       |
| POST   | `/transactions`                       | Save a transaction (rules per type below)                  |
| GET    | `/transactions?from=&to=&type=`       | List transactions, newest first; all filters optional      |
| GET    | `/transactions/{id}`                  | One transaction                                            |

JSON field names are camelCase (`currencySymbol`, `categoryId`) to match the web app.
Names in each list are unique, ignoring case; adding a duplicate returns 409.

On first start the server creates user 1 and the web app's starter lists (categories,
accounts SBI/HDFC/Wallet, payment modes Online/Cash, apps Google Pay/PhonePe).

### Transaction rules

| Field             | Expense   | Income       | Transfer            |
|-------------------|-----------|--------------|---------------------|
| amount, date      | required  | required     | required            |
| categoryId        | optional  | **required** | not allowed         |
| subcategoryId     | optional  | optional     | not allowed         |
| itemPurpose       | required  | not allowed  | optional (a note)   |
| payee             | optional  | not allowed  | not allowed         |
| incomeSourceId    | —         | **required** | not allowed         |
| paymentModeId/App | optional  | not allowed  | not allowed         |
| accountId         | optional  | **required** | required ("from")   |
| toAccountId       | —         | not allowed  | required, ≠ from    |

Amounts are rupees with up to 2 decimals and are stored as whole paise. Problems come back as
`422` with every issue listed: `{"detail": [{"field": "categoryId", "message": "Choose a category."}]}`.

## Settings

| Variable       | Default                                      |
|----------------|----------------------------------------------|
| `DATABASE_URL` | `sqlite:///<this folder>/expense_tracker.db` |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` (the web dev server) |
