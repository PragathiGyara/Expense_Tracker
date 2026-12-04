def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_defaults(client):
    res = client.get("/preferences")
    assert res.status_code == 200
    assert res.json() == {"currencySymbol": "₹", "salaryAtMonthEnd": False}


def test_partial_update_keeps_other_fields(client):
    res = client.patch("/preferences", json={"salaryAtMonthEnd": True})
    assert res.json() == {"currencySymbol": "₹", "salaryAtMonthEnd": True}

    res = client.patch("/preferences", json={"currencySymbol": " $ "})
    assert res.json() == {"currencySymbol": "$", "salaryAtMonthEnd": True}

    # Saved, not just echoed back.
    assert client.get("/preferences").json() == {"currencySymbol": "$", "salaryAtMonthEnd": True}


def test_rejects_bad_currency(client):
    assert client.patch("/preferences", json={"currencySymbol": ""}).status_code == 422
    assert client.patch("/preferences", json={"currencySymbol": "TOOLONG"}).status_code == 422
    assert client.patch("/preferences", json={"salaryAtMonthEnd": "maybe"}).status_code == 422
