import sqlite3

from app.database import DATABASE_URL


def signup(client, user_id="pragathi", password="secret1"):
    return client.post("/auth/signup", json={"userId": user_id, "password": password})


def test_signup_then_login(client):
    res = signup(client)
    assert res.status_code == 201, res.text
    user = res.json()
    assert user["userId"] == "pragathi" and isinstance(user["id"], int)

    res = client.post("/auth/login", json={"userId": "Pragathi", "password": "secret1"})
    assert res.status_code == 200
    assert res.json() == user


def test_wrong_password_or_unknown_user(client):
    signup(client)
    for body in ({"userId": "pragathi", "password": "nope1"}, {"userId": "ghost", "password": "secret1"}):
        res = client.post("/auth/login", json=body)
        assert res.status_code == 401
        assert res.json()["detail"] == "Wrong user ID or password."


def test_duplicate_user_id_ignoring_case(client):
    signup(client)
    assert signup(client, "PRAGATHI").status_code == 409


def test_input_rules(client):
    assert signup(client, "ab").status_code == 422  # too short
    assert signup(client, "has space").status_code == 422
    assert signup(client, password="123").status_code == 422  # password too short


def test_password_not_stored_as_plain_text(client):
    signup(client)
    path = DATABASE_URL.removeprefix("sqlite:///")
    stored = sqlite3.connect(path).execute("SELECT password_hash FROM users WHERE username='pragathi'").fetchone()[0]
    assert "secret1" not in stored and stored.startswith("pbkdf2_sha256$")


def test_each_user_gets_own_lists_and_transactions(client):
    me = signup(client).json()["id"]
    other = signup(client, "someone", "secret2").json()["id"]
    as_me = {"X-User-Id": str(me)}
    as_other = {"X-User-Id": str(other)}

    # Each new user starts with the default lists, and their own copies of them.
    my_accounts = client.get("/accounts", headers=as_me).json()
    other_accounts = client.get("/accounts", headers=as_other).json()
    assert [a["name"] for a in my_accounts] == ["SBI", "HDFC", "Wallet"]
    assert {a["id"] for a in my_accounts}.isdisjoint(a["id"] for a in other_accounts)

    tx = {"type": "expense", "amount": 10, "date": "2026-12-04", "itemPurpose": "Tea"}
    res = client.post("/transactions", json={**tx, "accountId": my_accounts[0]["id"]}, headers=as_me)
    assert res.status_code == 201 and res.json()["userId"] == me
    assert len(client.get("/transactions", headers=as_me).json()) == 1
    assert client.get("/transactions", headers=as_other).json() == []

    # Can't use someone else's account.
    res = client.post("/transactions", json={**tx, "accountId": my_accounts[0]["id"]}, headers=as_other)
    assert res.status_code == 422


def test_unknown_user_header(client):
    assert client.get("/accounts", headers={"X-User-Id": "999"}).status_code == 401
