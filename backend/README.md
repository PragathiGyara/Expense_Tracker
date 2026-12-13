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
.venv/bin/fastapi dev app/main.py --port 9045
```

The API runs at http://127.0.0.1:9045. Interactive docs, where you can try every endpoint, are at
http://127.0.0.1:9045/docs.

## Reading invoices

`POST /invoices/{id}/read` reads digital PDFs on this server, with no outside service (see
`app/invoice_reader.py`). It understands GST tax invoices laid out like Swiggy Instamart's: numbered
item rows, an "Invoice Value" line, charges, then the amount paid. It checks that the items and
charges add up to the amount paid. Scanned PDFs, other layouts and totals that don't add up get
"Not able to process this document. Please add the transactions manually." and status `unreadable`.

## Tests

```bash
.venv/bin/python -m pytest
```

Tests use a throwaway database, never `expense_tracker.db`.

## Logs

The server logs every request, every database change and every rejection, both in the terminal
and in `logs/backend.log`. Each request gets a short id (`[a610fd]`) so you can match its lines:

```
[fe6da1] → POST /transactions  from web app (http://localhost:5173)  body={"type": "income", ...}
[fe6da1] DB INSERT transactions {"type": "income", "amount_paise": 8500000, ...}
[fe6da1] ← 201 POST /transactions  32ms
[6025e1] → POST /transactions  from API docs page  body={"type": "income", "amount": 100, ...}
[6025e1] ← 422 POST /transactions  3ms  reason={"detail": [{"field": "categoryId", ...}]}
```

`from …` says who called: `web app`, `API docs page`, `curl`, or `tests`.
Follow the file live with `tail -f logs/backend.log`. Passwords and tokens are always shown as `***`.

## Endpoints so far

| Method | Path                                  | What it does                                               |
|--------|---------------------------------------|------------------------------------------------------------|
| GET    | `/health`                             | `{"status": "ok"}` when the server is up                   |
| POST   | `/auth/signup`                        | Create a user: `{"userId": "...", "password": "..."}`      |
| POST   | `/auth/login`                         | Check a user ID and password; returns `{"id", "userId"}`   |
| GET    | `/preferences`                        | Currency symbol and the salary-at-month-end setting        |
| PATCH  | `/preferences`                        | Change either field; fields you leave out stay as they are |
| GET    | `/categories`                         | Categories with their subcategories, in the user's order   |
| POST   | `/categories`                         | Add a category (`name`, `kind`: expense/income)            |
| PATCH  | `/categories/{id}`                    | Rename (`name`)                                            |
| PUT    | `/categories/order`                   | Set the order (`ids`: every category id, in order)         |
| DELETE | `/categories/{id}`                    | Delete it and its subcategories; transactions become uncategorised |
| POST   | `/categories/{id}/subcategories`      | Add a subcategory                                          |
| PATCH  | `/subcategories/{id}`                 | Rename                                                     |
| DELETE | `/subcategories/{id}`                 | Delete; transactions keep their category                   |
| GET    | `/accounts`                           | Accounts                                                   |
| POST   | `/accounts`                           | Add an account                                             |
| PATCH  | `/accounts/{id}`                      | Rename and/or set `openingBalance`                         |
| DELETE | `/accounts/{id}`                      | Delete; refused (409) while transactions use it            |
| GET    | `/payment-modes`                      | Payment modes                                              |
| POST   | `/payment-modes`                      | Add a payment mode (`name`, `usesApp`)                     |
| PATCH  | `/payment-modes/{id}`                 | Rename and/or change `usesApp`                             |
| DELETE | `/payment-modes/{id}`                 | Delete; cleared on transactions that used it               |
| GET    | `/payment-apps`                       | Payment apps                                               |
| POST   | `/payment-apps`                       | Add a payment app                                          |
| PATCH / DELETE | `/payment-apps/{id}`          | Rename / delete (cleared on transactions)                  |
| GET    | `/income-sources`                     | Income sources ("Received from")                           |
| POST   | `/income-sources`                     | Add an income source                                       |
| PATCH / DELETE | `/income-sources/{id}`        | Rename / delete (cleared on transactions)                  |
| POST   | `/transactions`                       | Save a transaction (rules per type below)                  |
| GET    | `/transactions?from=&to=&type=`       | List transactions, newest first; all filters optional      |
| GET    | `/transactions/{id}`                  | One transaction                                            |
| PUT    | `/transactions/{id}`                  | Replace a transaction (same rules as saving)               |
| DELETE | `/transactions/{id}`                  | Delete a transaction                                       |
| POST   | `/invoices`                           | Upload an invoice: form field `file`, a PDF up to 10 MB, and optionally `name` |
| GET    | `/invoices`                           | Uploaded invoices, newest first                            |
| PATCH  | `/invoices/{id}`                      | Set or clear the invoice's own `name` (the file name stays) |
| POST   | `/invoices/{id}/read`                 | Read the PDF and suggest expense lines (saved as `reading`; no transactions yet) |
| PUT    | `/invoices/{id}/transactions`         | Save the reviewed lines, all or none. Lines with `id` update that transaction, lines without are created, and the invoice's other transactions are deleted, so saving again never duplicates |
| GET    | `/invoices/{id}/file`                 | The uploaded file itself                                   |
| DELETE | `/invoices/{id}`                      | Delete the invoice and its file                            |
| POST   | `/transaction-groups`                 | Add several expenses together as one group (list of transactions) |
| PUT    | `/transaction-groups/{id}/transactions` | Make the group exactly these lines (`id` edits, none adds, unlisted deleted) |
| DELETE | `/transaction-groups/{id}`            | Delete the group and its transactions                      |

**Which user's data:** send the `id` from login in an `X-User-Id` header; without it, requests use
user 1. Nothing verifies the header yet, so login only decides whose data you see. Passwords are
stored hashed, never as plain text. Each new user starts with their own copy of the default lists.

JSON field names are camelCase (`currencySymbol`, `categoryId`) to match the web app.
Names in each list are unique, ignoring case; adding a duplicate returns 409.

On first start the server creates user 1 and the web app's starter lists (categories,
accounts SBI/HDFC/Wallet, payment modes Online/Cash, apps Google Pay/PhonePe).

### Transaction rules

| Field             | Expense   | Income       | Transfer            | Sent         | Received     |
|-------------------|-----------|--------------|---------------------|--------------|--------------|
| amount, date      | required  | required     | required            | required     | required     |
| categoryId        | optional  | **required** | not allowed         | not allowed  | not allowed  |
| subcategoryId     | optional  | optional     | not allowed         | not allowed  | not allowed  |
| itemPurpose       | required  | not allowed  | optional (a note)   | optional     | optional     |
| payee             | optional  | not allowed  | not allowed         | **required** | **required** |
| incomeSourceId    | —         | **required** | not allowed         | not allowed  | not allowed  |
| paymentModeId/App | optional  | not allowed  | not allowed         | optional     | not allowed  |
| accountId         | optional  | **required** | required ("from")   | optional     | **required** |
| toAccountId       | —         | not allowed  | required, ≠ from    | not allowed  | not allowed  |

`sent` and `received` are money given to or received from family and friends (the person goes in
`payee`). They change account balances but count as neither spending nor income.

Amounts are rupees with up to 2 decimals and are stored as whole paise. Problems come back as
`422` with every issue listed: `{"detail": [{"field": "categoryId", "message": "Choose a category."}]}`.

## Settings

| Variable       | Default                                      |
|----------------|----------------------------------------------|
| `DATABASE_URL` | `sqlite:///<this folder>/expense_tracker.db` |
| `LOG_LEVEL`    | `INFO` (use `DEBUG` for more, `WARNING` for errors only) |
| `LOG_FILE`     | `<this folder>/logs/backend.log`; set it empty to log to the terminal only |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` (the web dev server) |
| `UPLOAD_DIR`   | `<this folder>/uploads`; uploaded invoices are saved in a subfolder per user |
