import pytest


def ids(client):
    """Name → id lookups for the seeded lists."""
    cats = client.get("/categories").json()
    return {
        "cat": {c["name"]: c["id"] for c in cats},
        "sub": {(c["name"], s["name"]): s["id"] for c in cats for s in c["subcategories"]},
        "acc": {a["name"]: a["id"] for a in client.get("/accounts").json()},
        "mode": {m["name"]: m["id"] for m in client.get("/payment-modes").json()},
        "app": {a["name"]: a["id"] for a in client.get("/payment-apps").json()},
    }


@pytest.fixture
def lookup(client):
    data = ids(client)
    data["src"] = client.post("/income-sources", json={"name": "Acme Corp"}).json()["id"]
    return data


def error_fields(res):
    assert res.status_code == 422, res.text
    return {e["field"] for e in res.json()["detail"]}


# ---------- Seeded lists ----------


def test_defaults_are_seeded(client):
    data = ids(client)
    assert set(data["cat"]) == {"Food", "Travel", "Shopping", "Bills", "Salary", "Freelance", "Interest", "Gifts"}
    assert ("Food", "Lunch") in data["sub"]
    assert set(data["acc"]) == {"SBI", "HDFC", "Wallet"}
    assert client.get("/payment-modes").json()[0] == {"id": data["mode"]["Online"], "name": "Online", "usesApp": True}
    assert client.get("/income-sources").json() == []


def test_duplicate_names_rejected_ignoring_case(client):
    assert client.post("/income-sources", json={"name": "Acme"}).status_code == 201
    assert client.post("/income-sources", json={"name": " acme "}).status_code == 409
    assert client.post("/accounts", json={"name": "sbi"}).status_code == 409


# ---------- Income ----------


def test_income_saved_with_user_and_ids(client, lookup):
    res = client.post(
        "/transactions",
        json={
            "type": "income",
            "amount": 85000,
            "date": "2026-12-01",
            "categoryId": lookup["cat"]["Salary"],
            "incomeSourceId": lookup["src"],
            "accountId": lookup["acc"]["SBI"],
        },
    )
    assert res.status_code == 201, res.text
    tx = res.json()
    assert tx["userId"] == 1
    assert tx["amount"] == 85000
    assert tx["categoryId"] == lookup["cat"]["Salary"]
    assert client.get(f"/transactions/{tx['id']}").json() == tx


def test_income_requires_category_source_and_account(client, lookup):
    res = client.post("/transactions", json={"type": "income", "amount": 100, "date": "2026-12-01"})
    assert error_fields(res) == {"categoryId", "incomeSourceId", "accountId"}


def test_income_rejects_expense_category_and_expense_fields(client, lookup):
    res = client.post(
        "/transactions",
        json={
            "type": "income",
            "amount": 100,
            "date": "2026-12-01",
            "categoryId": lookup["cat"]["Food"],
            "incomeSourceId": lookup["src"],
            "accountId": lookup["acc"]["SBI"],
            "paymentModeId": lookup["mode"]["Cash"],
            "itemPurpose": "Tea",
        },
    )
    assert error_fields(res) == {"categoryId", "paymentModeId", "itemPurpose"}


# ---------- Expense ----------


def test_expense_with_subcategory_and_app(client, lookup):
    res = client.post(
        "/transactions",
        json={
            "type": "expense",
            "amount": 99.5,
            "date": "2026-12-03",
            "categoryId": lookup["cat"]["Food"],
            "subcategoryId": lookup["sub"][("Food", "Lunch")],
            "itemPurpose": " Thali ",
            "payee": "Cafe",
            "paymentModeId": lookup["mode"]["Online"],
            "paymentAppId": lookup["app"]["Google Pay"],
            "accountId": lookup["acc"]["HDFC"],
        },
    )
    assert res.status_code == 201, res.text
    assert res.json()["amount"] == 99.5
    assert res.json()["itemPurpose"] == "Thali"


def test_expense_only_needs_amount_date_and_item(client):
    res = client.post("/transactions", json={"type": "expense", "amount": 20, "date": "2026-12-03", "itemPurpose": "Tea"})
    assert res.status_code == 201, res.text


def test_expense_rules(client, lookup):
    res = client.post(
        "/transactions",
        json={
            "type": "expense",
            "amount": 50,
            "date": "2026-12-03",
            "categoryId": lookup["cat"]["Food"],
            "subcategoryId": lookup["sub"][("Travel", "Cab")],  # wrong category
            "paymentModeId": lookup["mode"]["Cash"],  # Cash doesn't use an app
            "paymentAppId": lookup["app"]["PhonePe"],
            "accountId": 9999,  # doesn't exist
        },
    )
    assert error_fields(res) == {"itemPurpose", "subcategoryId", "paymentAppId", "accountId"}


# ---------- Transfer ----------


def test_transfer(client, lookup):
    body = {"type": "transfer", "amount": 5000, "date": "2026-12-04", "accountId": lookup["acc"]["SBI"]}
    assert error_fields(client.post("/transactions", json=body)) == {"toAccountId"}
    body["toAccountId"] = lookup["acc"]["SBI"]
    assert error_fields(client.post("/transactions", json=body)) == {"toAccountId"}
    body["toAccountId"] = lookup["acc"]["Wallet"]
    body["categoryId"] = lookup["cat"]["Food"]
    assert error_fields(client.post("/transactions", json=body)) == {"categoryId"}
    del body["categoryId"]
    assert client.post("/transactions", json=body).status_code == 201


# ---------- Sent to / received from people ----------


def test_money_sent_to_a_person(client, lookup):
    body = {"type": "sent", "amount": 5000, "date": "2026-12-05"}
    assert error_fields(client.post("/transactions", json=body)) == {"payee"}
    body |= {
        "payee": " Mom ",
        "itemPurpose": "Diwali",
        "paymentModeId": lookup["mode"]["Online"],
        "paymentAppId": lookup["app"]["Google Pay"],
        "accountId": lookup["acc"]["HDFC"],
    }
    res = client.post("/transactions", json=body)
    assert res.status_code == 201, res.text
    assert (res.json()["type"], res.json()["payee"], res.json()["itemPurpose"]) == ("sent", "Mom", "Diwali")
    # Not spending: no categories, income sources or "to" accounts.
    bad = body | {
        "categoryId": lookup["cat"]["Food"],
        "incomeSourceId": lookup["src"],
        "toAccountId": lookup["acc"]["SBI"],
    }
    assert error_fields(client.post("/transactions", json=bad)) == {"categoryId", "incomeSourceId", "toAccountId"}


def test_money_received_from_a_person(client, lookup):
    body = {"type": "received", "amount": 2000, "date": "2026-12-05"}
    assert error_fields(client.post("/transactions", json=body)) == {"payee", "accountId"}
    body |= {"payee": "Dad", "accountId": lookup["acc"]["SBI"]}
    assert client.post("/transactions", json=body).status_code == 201
    # How it was paid is only recorded for money going out.
    bad = body | {"paymentModeId": lookup["mode"]["Online"]}
    assert error_fields(client.post("/transactions", json=bad)) == {"paymentModeId"}
    assert [t["type"] for t in client.get("/transactions", params={"type": "received"}).json()] == ["received"]


# ---------- Amount ----------


@pytest.mark.parametrize("amount", [0, -5, 10.555, "abc"])
def test_bad_amounts(client, amount):
    res = client.post("/transactions", json={"type": "expense", "amount": amount, "date": "2026-12-03", "itemPurpose": "x"})
    assert res.status_code == 422


def test_amount_stored_exactly(client):
    for amount in (0.1, 0.2, 1234567.89):
        res = client.post("/transactions", json={"type": "expense", "amount": amount, "date": "2026-12-03", "itemPurpose": "x"})
        assert res.json()["amount"] == amount


# ---------- Listing ----------


def test_list_newest_first_with_filters(client, lookup):
    for d in ("2026-11-10", "2026-12-03", "2026-12-01"):
        client.post("/transactions", json={"type": "expense", "amount": 1, "date": d, "itemPurpose": "x"})
    dates = [t["date"] for t in client.get("/transactions").json()]
    assert dates == ["2026-12-03", "2026-12-01", "2026-11-10"]
    dates = [t["date"] for t in client.get("/transactions", params={"from": "2026-12-01", "to": "2026-12-02"}).json()]
    assert dates == ["2026-12-01"]
    assert client.get("/transactions", params={"type": "income"}).json() == []
    assert client.get("/transactions/9999").status_code == 404


# ---------- Category order ----------


def test_reorder_categories(client):
    before = [c["id"] for c in client.get("/categories").json()]
    new = client.post("/categories", json={"name": "Pets", "kind": "expense"}).json()["id"]
    assert [c["id"] for c in client.get("/categories").json()] == before + [new]

    wanted = [new] + before[::-1]
    res = client.put("/categories/order", json={"ids": wanted})
    assert res.status_code == 200, res.text
    assert [c["id"] for c in res.json()] == wanted
    assert [c["id"] for c in client.get("/categories").json()] == wanted

    # Must list every category exactly once.
    assert client.put("/categories/order", json={"ids": wanted[1:]}).status_code == 422
    assert client.put("/categories/order", json={"ids": wanted + [wanted[0]]}).status_code == 422
    assert client.put("/categories/order", json={"ids": wanted[:-1] + [99999]}).status_code == 422


def test_times_are_sent_as_utc(client):
    tx = client.post("/transactions", json={"type": "expense", "amount": 1, "date": "2026-12-03", "itemPurpose": "x"}).json()
    assert tx["createdAt"].endswith("Z") and tx["updatedAt"].endswith("Z")
    assert client.get("/transactions").json()[0]["createdAt"] == tx["createdAt"]
