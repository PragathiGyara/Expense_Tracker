from app.invoice_reader import NotProcessable, read_pdf
from tests.pdf_maker import make_pdf

PDF = b"%PDF-1.4\n1 0 obj << >> endobj\n%%EOF\n"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 20


def upload(client, name, data, content_type="application/pdf", headers=None, label=None):
    form = {"name": label} if label is not None else None
    return client.post("/invoices", files={"file": (name, data, content_type)}, data=form, headers=headers or {})


def test_upload_list_open_delete(client):
    res = upload(client, "grocery bill.pdf", PDF)
    assert res.status_code == 201, res.text
    invoice = res.json()
    assert invoice["filename"] == "grocery bill.pdf"
    assert invoice["name"] == ""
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


def test_only_pdfs_accepted_and_newest_first(client):
    first = upload(client, "a.pdf", PDF).json()
    second = upload(client, "b.pdf", PDF).json()
    assert [i["id"] for i in client.get("/invoices").json()] == [second["id"], first["id"]]
    res = upload(client, "receipt.png", PNG, "image/png")
    assert res.status_code == 415
    assert res.json()["detail"] == "Only PDF files can be uploaded."


def test_type_is_checked_by_content_not_name(client):
    res = upload(client, "fake.pdf", b"hello, not a pdf")
    assert res.status_code == 415
    assert res.json()["detail"] == "Only PDF files can be uploaded."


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


def test_own_name_on_upload_and_rename(client):
    invoice = upload(client, "IMG_2041.pdf", PDF, label="  Dec groceries  ").json()
    assert invoice["name"] == "Dec groceries"
    assert invoice["filename"] == "IMG_2041.pdf"

    res = client.patch(f"/invoices/{invoice['id']}", json={"name": "Big Bazaar, Dec"})
    assert res.status_code == 200
    assert res.json()["name"] == "Big Bazaar, Dec"
    assert res.json()["filename"] == "IMG_2041.pdf"

    # Clearing it brings back just the file name.
    assert client.patch(f"/invoices/{invoice['id']}", json={"name": ""}).json()["name"] == ""

    assert client.patch(f"/invoices/{invoice['id']}", json={"name": "x" * 101}).status_code == 422
    assert upload(client, "a.pdf", PDF, label="x" * 101).status_code == 422


def test_rename_is_per_user(client):
    other = client.post("/auth/signup", json={"userId": "someone", "password": "secret123"}).json()["id"]
    mine = upload(client, "mine.pdf", PDF).json()
    res = client.patch(f"/invoices/{mine['id']}", json={"name": "hijack"}, headers={"X-User-Id": str(other)})
    assert res.status_code == 404


# ---------- Reading digital PDFs ----------

# Laid out like a Swiggy Instamart GST tax invoice: (x, top, text), in points from the top left.
INSTAMART = [
    (370, 40, "TAX INVOICE"),
    (35, 88, "Invoice To: Test Person Seller Name: Fresh Retail Pvt Ltd - Kalyan"),
    (35, 220, "Date of Invoice: 03-12-2026 Category: B2C"),
    (20, 273, "Sr Description of HSN/SAC Taxable Additional"),
    (20, 296, "No Goods Code Value Cess"),
    (20, 339, "1. Amul Masti Dahi Cup 1 NOS 33049990 24.76 0 24.76 2.5 0.62 2.5 0.62 0 0 0 26"),
    (55, 371, "Pringles Original Potato"),
    (20, 382, "2. 1 NOS 19059090 52.38 3.81 48.57 2.5 1.21 2.5 1.21 0 0 0 51"),
    (63, 393, "Chips Crispy Snack"),
    (55, 426, "iD Fresh Malabar"),
    (20, 437, "3. 1 NOS 19059090 49 0 49 0 0 0 0 0 0 0 49"),
    (72, 448, "Parota"),
    (700, 490, "Invoice Value 126"),
    (630, 520, "Handling Fee (Inclusive of GST) 12.6"),
    (790, 550, "138.6"),
    (18, 600, "Amount in words: One Hundred Thirty Eight Rupees Sixty Paise Only"),
]


def test_reads_an_instamart_style_invoice():
    reading = read_pdf(make_pdf(INSTAMART))
    assert reading["merchant"] == "Fresh Retail Pvt Ltd - Kalyan"
    assert reading["date"] == "2026-12-03"
    assert reading["total"] == 138.6
    assert [(l["item"], l["amount"]) for l in reading["lines"]] == [
        ("Amul Masti Dahi Cup", 26),
        ("Pringles Original Potato Chips Crispy Snack", 51),  # name wrapped above and below its row
        ("iD Fresh Malabar Parota", 49),
        ("Handling Fee (Inclusive of GST)", 12.6),
    ]


def test_a_discount_after_the_table_is_spread_over_the_lines():
    lines = [l for l in INSTAMART if not l[2].startswith(("Handling", "138.6"))]
    lines += [(630, 520, "Coupon Discount -26"), (790, 550, "100")]
    reading = read_pdf(make_pdf(lines))
    amounts = [l["amount"] for l in reading["lines"]]
    assert len(amounts) == 3 and all(a > 0 for a in amounts)
    assert round(sum(amounts), 2) == 100


def _not_processable(pdf: bytes) -> str:
    try:
        read_pdf(pdf)
    except NotProcessable as err:
        return str(err)
    raise AssertionError("expected NotProcessable")


def test_scans_and_unknown_layouts_are_not_processable():
    assert "no text" in _not_processable(make_pdf([]))  # a scan: pages without text
    assert "Invoice Value" in _not_processable(make_pdf([(20, 100, "Thank you for shopping with us, total Rs 250")]))
    assert "not a readable PDF" in _not_processable(PDF)


def test_totals_that_dont_add_up_are_not_processable():
    wrong = [(x, top, "Invoice Value 999") if text.startswith("Invoice Value") else (x, top, text) for x, top, text in INSTAMART]
    assert "add up" in _not_processable(make_pdf(wrong))


def test_read_endpoint_suggests_lines_and_remembers_categories(client):
    # Bought before, filed under Food › Snacks.
    food = next(c for c in client.get("/categories").json() if c["name"] == "Food")
    snacks = next(s["id"] for s in food["subcategories"] if s["name"] == "Snacks")
    client.post("/transactions", json={
        "type": "expense", "amount": 26, "date": "2026-11-01", "itemPurpose": "amul masti dahi cup",
        "categoryId": food["id"], "subcategoryId": snacks,
    })

    invoice = upload(client, "instamart.pdf", make_pdf(INSTAMART)).json()
    res = client.post(f"/invoices/{invoice['id']}/read")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "read"
    lines = body["reading"]["lines"]
    assert (lines[0]["category"], lines[0]["subcategory"]) == ("Food", "Snacks")
    assert (lines[1]["category"], lines[1]["subcategory"]) == (None, None)
    assert client.get("/invoices").json()[0]["reading"] == body["reading"]


def test_read_endpoint_reports_unreadable_pdfs(client):
    invoice = upload(client, "scan.pdf", make_pdf([])).json()
    res = client.post(f"/invoices/{invoice['id']}/read")
    assert res.status_code == 422
    assert res.json()["detail"] == "Not able to process this document. Please add the transactions manually."
    saved = client.get("/invoices").json()[0]
    assert (saved["status"], saved["reading"]) == ("unreadable", None)


def _expense(item, amount, **extra):
    return {"type": "expense", "amount": amount, "date": "2026-12-09", "itemPurpose": item, "payee": "Fresh Mart", **extra}


def _save(client, invoice_id, lines, **kwargs):
    return client.put(f"/invoices/{invoice_id}/transactions", json=lines, **kwargs)


def test_save_transactions_links_them_to_the_invoice(client):
    invoice = upload(client, "bill.pdf", PDF).json()
    res = _save(client, invoice["id"], [_expense("Milk", 68), _expense("Bread", 45.5)])
    assert res.status_code == 200, res.text
    saved = res.json()
    assert [t["itemPurpose"] for t in saved] == ["Milk", "Bread"]
    assert all(t["invoiceId"] == invoice["id"] for t in saved)
    listed = client.get("/invoices").json()[0]
    assert (listed["status"], listed["addedCount"]) == ("added", 2)
    assert listed["transactionIds"] == [t["id"] for t in saved]


def test_saving_again_edits_the_same_records_and_never_duplicates(client):
    invoice = upload(client, "bill.pdf", PDF).json()
    milk, bread, fee = _save(client, invoice["id"], [_expense("Milk", 68), _expense("Bread", 45), _expense("Fee", 12)]).json()

    # Change milk, drop bread, keep the fee, add eggs.
    res = _save(client, invoice["id"], [
        {**_expense("Milk 1L", 70), "id": milk["id"]},
        {**_expense("Fee", 12), "id": fee["id"]},
        _expense("Eggs", 84),
    ])
    assert res.status_code == 200, res.text
    after = res.json()
    assert after[0]["id"] == milk["id"] and after[0]["itemPurpose"] == "Milk 1L" and after[0]["amount"] == 70
    assert after[1]["id"] == fee["id"]
    assert after[2]["itemPurpose"] == "Eggs"

    all_tx = client.get("/transactions").json()
    assert sorted(t["itemPurpose"] for t in all_tx) == ["Eggs", "Fee", "Milk 1L"]
    assert bread["id"] not in {t["id"] for t in all_tx}

    # Saving the very same lines again changes nothing and adds nothing.
    same = [{**_expense(t["itemPurpose"], t["amount"]), "id": t["id"]} for t in after]
    assert _save(client, invoice["id"], same).status_code == 200
    assert len(client.get("/transactions").json()) == 3
    assert client.get("/invoices").json()[0]["addedCount"] == 3


def test_only_this_invoices_transactions_can_be_edited(client):
    first = upload(client, "a.pdf", PDF).json()
    second = upload(client, "b.pdf", PDF).json()
    tx = _save(client, first["id"], [_expense("Milk", 68)]).json()[0]
    manual = client.post("/transactions", json=_expense("Tea", 20)).json()

    for other_id in (tx["id"], manual["id"]):
        res = _save(client, second["id"], [{**_expense("Hijack", 1), "id": other_id}])
        assert res.status_code == 422
        assert res.json()["detail"][0]["field"] == "lines[0].id"
    res = _save(client, first["id"], [{**_expense("A", 1), "id": tx["id"]}, {**_expense("B", 2), "id": tx["id"]}])
    assert res.status_code == 422
    assert len(client.get("/transactions").json()) == 2


def test_save_transactions_is_all_or_nothing(client):
    invoice = upload(client, "bill.pdf", PDF).json()
    res = _save(client, invoice["id"], [_expense("Milk", 68), _expense("", 45.5)])
    assert res.status_code == 422
    assert res.json()["detail"] == [
        {"field": "lines[1].itemPurpose", "message": "Line 2: Enter what the expense was for."}
    ]
    assert client.get("/transactions").json() == []
    assert client.get("/invoices").json()[0]["status"] == "uploaded"


def test_deleting_transactions_or_the_invoice(client):
    invoice = upload(client, "bill.pdf", PDF).json()
    tx = _save(client, invoice["id"], [_expense("Milk", 68)]).json()[0]
    # Deleted in History: the invoice is no longer "added".
    client.delete(f"/transactions/{tx['id']}")
    assert client.get("/invoices").json()[0]["status"] == "uploaded"

    tx = _save(client, invoice["id"], [_expense("Milk", 68)]).json()[0]
    # Deleting the invoice keeps its transactions, unlinked.
    client.delete(f"/invoices/{invoice['id']}")
    assert client.get(f"/transactions/{tx['id']}").json()["invoiceId"] is None


def test_save_transactions_needs_lines_and_own_invoice(client):
    invoice = upload(client, "bill.pdf", PDF).json()
    assert _save(client, invoice["id"], []).status_code == 422
    other = client.post("/auth/signup", json={"userId": "someone", "password": "secret123"}).json()["id"]
    res = _save(client, invoice["id"], [_expense("Milk", 68)], headers={"X-User-Id": str(other)})
    assert res.status_code == 404
