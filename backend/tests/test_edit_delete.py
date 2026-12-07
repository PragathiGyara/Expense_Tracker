import pytest

from .test_transactions import ids


@pytest.fixture
def setup(client):
    data = ids(client)
    data["src"] = client.post("/income-sources", json={"name": "Acme"}).json()["id"]
    tx = client.post(
        "/transactions",
        json={
            "type": "expense",
            "amount": 120,
            "date": "2026-12-03",
            "categoryId": data["cat"]["Food"],
            "subcategoryId": data["sub"][("Food", "Lunch")],
            "itemPurpose": "Thali",
            "paymentModeId": data["mode"]["Online"],
            "paymentAppId": data["app"]["Google Pay"],
            "accountId": data["acc"]["SBI"],
        },
    ).json()
    data["tx"] = tx["id"]
    return data


def tx(client, data):
    return client.get(f"/transactions/{data['tx']}").json()


# ---------- Transactions ----------


def test_edit_transaction(client, setup):
    res = client.put(
        f"/transactions/{setup['tx']}",
        json={"type": "expense", "amount": 150.25, "date": "2026-12-04", "itemPurpose": "Dinner"},
    )
    assert res.status_code == 200, res.text
    edited = res.json()
    assert edited["amount"] == 150.25 and edited["itemPurpose"] == "Dinner" and edited["categoryId"] is None
    assert edited["updatedAt"] >= edited["createdAt"]


def test_edit_applies_same_rules(client, setup):
    res = client.put(f"/transactions/{setup['tx']}", json={"type": "income", "amount": 1, "date": "2026-12-04"})
    assert res.status_code == 422


def test_delete_transaction(client, setup):
    assert client.delete(f"/transactions/{setup['tx']}").status_code == 204
    assert client.get(f"/transactions/{setup['tx']}").status_code == 404
    assert client.delete(f"/transactions/{setup['tx']}").status_code == 404


# ---------- Renames show up on transactions ----------


def test_rename_category_and_subcategory(client, setup):
    food = setup["cat"]["Food"]
    assert client.patch(f"/categories/{food}", json={"name": "Meals"}).json()["name"] == "Meals"
    lunch = setup["sub"][("Food", "Lunch")]
    assert client.patch(f"/subcategories/{lunch}", json={"name": "Midday"}).json()["name"] == "Midday"
    meals = next(c for c in client.get("/categories").json() if c["id"] == food)
    assert "Midday" in [s["name"] for s in meals["subcategories"]]
    assert tx(client, setup)["categoryId"] == food  # same id, so the transaction now shows "Meals"


def test_rename_clashes(client, setup):
    assert client.patch(f"/categories/{setup['cat']['Food']}", json={"name": "travel"}).status_code == 409
    # Renaming to itself (e.g. changing case) is fine.
    assert client.patch(f"/categories/{setup['cat']['Food']}", json={"name": "FOOD"}).status_code == 200
    lunch = setup["sub"][("Food", "Lunch")]
    assert client.patch(f"/subcategories/{lunch}", json={"name": "dinner"}).status_code == 409


def test_account_rename_and_opening_balance(client, setup):
    sbi = setup["acc"]["SBI"]
    res = client.patch(f"/accounts/{sbi}", json={"openingBalance": -250.5})
    assert res.json()["openingBalance"] == -250.5 and res.json()["openingBalanceSet"] is True
    res = client.patch(f"/accounts/{sbi}", json={"name": "SBI Savings"})
    assert res.json()["name"] == "SBI Savings" and res.json()["openingBalance"] == -250.5
    assert client.patch(f"/accounts/{sbi}", json={"name": "hdfc"}).status_code == 409


def test_payment_mode_update(client, setup):
    cash = setup["mode"]["Cash"]
    res = client.patch(f"/payment-modes/{cash}", json={"usesApp": True})
    assert res.json() == {"id": cash, "name": "Cash", "usesApp": True}
    assert client.patch(f"/payment-modes/{cash}", json={"name": "Card"}).json()["name"] == "Card"


def test_rename_app_and_source(client, setup):
    assert client.patch(f"/payment-apps/{setup['app']['PhonePe']}", json={"name": "Paytm"}).json()["name"] == "Paytm"
    assert client.patch(f"/income-sources/{setup['src']}", json={"name": "Acme Ltd"}).json()["name"] == "Acme Ltd"


# ---------- Delete rules ----------


def test_account_in_use_cannot_be_deleted(client, setup):
    res = client.delete(f"/accounts/{setup['acc']['SBI']}")
    assert res.status_code == 409 and "used by 1 transaction" in res.json()["detail"]
    assert client.delete(f"/accounts/{setup['acc']['Wallet']}").status_code == 204


def test_deleting_category_uncategorises_transactions(client, setup):
    assert client.delete(f"/categories/{setup['cat']['Food']}").status_code == 204
    t = tx(client, setup)
    assert t["categoryId"] is None and t["subcategoryId"] is None
    assert "Food" not in [c["name"] for c in client.get("/categories").json()]


def test_deleting_subcategory_keeps_category(client, setup):
    assert client.delete(f"/subcategories/{setup['sub'][('Food', 'Lunch')]}").status_code == 204
    t = tx(client, setup)
    assert t["categoryId"] == setup["cat"]["Food"] and t["subcategoryId"] is None


def test_deleting_mode_and_app_clears_them(client, setup):
    assert client.delete(f"/payment-modes/{setup['mode']['Online']}").status_code == 204
    assert client.delete(f"/payment-apps/{setup['app']['Google Pay']}").status_code == 204
    t = tx(client, setup)
    assert t["paymentModeId"] is None and t["paymentAppId"] is None


def test_cannot_touch_another_users_items(client, setup):
    other = client.post("/auth/signup", json={"userId": "other", "password": "pass1"}).json()["id"]
    as_other = {"X-User-Id": str(other)}
    assert client.patch(f"/categories/{setup['cat']['Food']}", json={"name": "X"}, headers=as_other).status_code == 404
    assert client.delete(f"/transactions/{setup['tx']}", headers=as_other).status_code == 404
    assert client.delete(f"/subcategories/{setup['sub'][('Food', 'Lunch')]}", headers=as_other).status_code == 404
