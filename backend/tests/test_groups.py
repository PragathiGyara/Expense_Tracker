"""Several expenses added together as one group."""


def line(item, amount, **extra):
    return {"type": "expense", "amount": amount, "date": "2026-12-10", "itemPurpose": item, "payee": "DMart", **extra}


def test_add_a_group(client):
    res = client.post("/transaction-groups", json=[line("Milk", 60), line("Bread", 45.5)])
    assert res.status_code == 201, res.text
    txs = res.json()
    assert [t["itemPurpose"] for t in txs] == ["Milk", "Bread"]
    group_id = txs[0]["groupId"]
    assert group_id and all(t["groupId"] == group_id for t in txs)
    # They are ordinary transactions.
    assert {t["itemPurpose"] for t in client.get("/transactions").json()} == {"Milk", "Bread"}


def test_all_or_nothing(client):
    res = client.post("/transaction-groups", json=[line("Milk", 60), line("", 10)])
    assert res.status_code == 422
    assert res.json()["detail"][0]["field"] == "lines[1].itemPurpose"
    assert client.get("/transactions").json() == []
    assert client.post("/transaction-groups", json=[]).status_code == 422
    # New groups can't claim existing transactions.
    other = client.post("/transactions", json=line("Tea", 10)).json()["id"]
    assert client.post("/transaction-groups", json=[line("Milk", 60) | {"id": other}]).status_code == 422


def test_editing_a_group_never_duplicates(client):
    milk, bread = client.post("/transaction-groups", json=[line("Milk", 60), line("Bread", 45)]).json()
    group = milk["groupId"]
    res = client.put(
        f"/transaction-groups/{group}/transactions",
        json=[line("Milk", 65) | {"id": milk["id"]}, line("Eggs", 90)],
    )
    assert res.status_code == 200, res.text
    txs = client.get("/transactions").json()
    assert sorted((t["itemPurpose"], t["amount"]) for t in txs) == [("Eggs", 90), ("Milk", 65)]
    assert all(t["groupId"] == group for t in txs)
    assert milk["id"] in {t["id"] for t in txs} and bread["id"] not in {t["id"] for t in txs}

    # Only this group's transactions can be listed by id.
    tea = client.post("/transactions", json=line("Tea", 10)).json()["id"]
    res = client.put(f"/transaction-groups/{group}/transactions", json=[line("Tea", 10) | {"id": tea}])
    assert res.status_code == 422


def test_delete_group_and_ownership(client):
    milk, _ = client.post("/transaction-groups", json=[line("Milk", 60), line("Bread", 45)]).json()
    client.post("/transactions", json=line("Tea", 10))
    assert client.delete(f"/transaction-groups/{milk['groupId']}").status_code == 204
    assert [t["itemPurpose"] for t in client.get("/transactions").json()] == ["Tea"]
    assert client.delete(f"/transaction-groups/{milk['groupId']}").status_code == 404
    assert client.put("/transaction-groups/999/transactions", json=[line("x", 1)]).status_code == 404
