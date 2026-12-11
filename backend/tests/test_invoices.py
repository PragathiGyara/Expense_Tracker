PDF = b"%PDF-1.4\n1 0 obj << >> endobj\n%%EOF\n"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 20


def upload(client, name, data, content_type="application/pdf", headers=None):
    return client.post("/invoices", files={"file": (name, data, content_type)}, headers=headers or {})


def test_upload_list_open_delete(client):
    res = upload(client, "grocery bill.pdf", PDF)
    assert res.status_code == 201, res.text
    invoice = res.json()
    assert invoice["filename"] == "grocery bill.pdf"
    assert invoice["contentType"] == "application/pdf"
    assert invoice["sizeBytes"] == len(PDF)
    assert invoice["status"] == "uploaded"

    assert [i["id"] for i in client.get("/invoices").json()] == [invoice["id"]]

    file = client.get(f"/invoices/{invoice['id']}/file")
    assert file.status_code == 200
    assert file.content == PDF
    assert file.headers["content-type"] == "application/pdf"

    assert client.delete(f"/invoices/{invoice['id']}").status_code == 204
    assert client.get("/invoices").json() == []
    assert client.get(f"/invoices/{invoice['id']}/file").status_code == 404


def test_images_accepted_and_newest_first(client):
    first = upload(client, "a.pdf", PDF).json()
    second = upload(client, "receipt.png", PNG, "image/png").json()
    assert second["contentType"] == "image/png"
    assert [i["id"] for i in client.get("/invoices").json()] == [second["id"], first["id"]]


def test_type_is_checked_by_content_not_name(client):
    res = upload(client, "fake.pdf", b"hello, not a pdf")
    assert res.status_code == 415
    assert "PDF, JPG and PNG" in res.json()["detail"]


def test_empty_and_too_large_files_rejected(client):
    assert upload(client, "empty.pdf", b"").status_code == 422
    assert upload(client, "big.pdf", PDF + b"0" * (10 * 1024 * 1024)).status_code == 413


def test_file_name_cannot_escape_upload_folder(client):
    res = upload(client, "../../etc/passwd.pdf", PDF)
    assert res.status_code == 201
    assert res.json()["filename"] == "passwd.pdf"


def test_invoices_are_per_user(client):
    other = client.post("/auth/signup", json={"userId": "someone", "password": "secret123"}).json()["id"]
    mine = upload(client, "mine.pdf", PDF).json()
    assert client.get("/invoices", headers={"X-User-Id": str(other)}).json() == []
    assert client.get(f"/invoices/{mine['id']}/file", headers={"X-User-Id": str(other)}).status_code == 404
    assert client.delete(f"/invoices/{mine['id']}", headers={"X-User-Id": str(other)}).status_code == 404
