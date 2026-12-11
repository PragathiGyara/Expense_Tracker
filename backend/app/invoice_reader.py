"""Reads digital PDF invoices on this server (no outside service) and suggests one expense per line.

Only PDFs that contain real text can be read: bills downloaded from apps and websites, such as
Swiggy Instamart's GST tax invoices. Scans and photos have no text, and other layouts may not match;
both get "not able to process", and the user adds the transactions by hand.

How a PDF is read:
1. pdfplumber pulls out the text, line by line, with each line's position on the page.
2. Item rows are the lines that start with a serial number ("3. Moov Cool Spray 1 NOS 30049011 …").
   The item name is the text before the quantity and unit ("1 NOS"); the amount paid is the last
   number on the row (the "Total Amount" column).
3. Long item names wrap onto lines just above or below their row; each such line joins the
   nearest row.
4. "Invoice Value" ends the item table. Lines after it with a name and an amount are charges
   ("Handling Fee (Inclusive of GST) 12.6"), and the line holding just a number is the amount paid.
5. Self-check: the items must add up to the invoice value, and that plus the charges to the amount
   paid. If anything doesn't add up, the invoice is reported as not processable rather than guessed.
"""

import re
from dataclasses import dataclass, field
from io import BytesIO

import pdfplumber


class NotProcessable(Exception):
    """The PDF can't be turned into transactions. The message says why (for the log)."""


# GST unit codes (UQC) seen after the quantity, e.g. "1 NOS".
UNITS = {"NOS", "PCS", "KGS", "GMS", "LTR", "MLT", "BOX", "PAC", "UNT", "BTL", "CAN", "SET", "PRS", "DOZ", "BAG", "ROL", "TUB", "OTH"}

_NUMBER = re.compile(r"^-?\d[\d,]*(\.\d+)?$")
_ROW = re.compile(r"^(\d{1,3})\.\s+(.*)$")
_CHARGE = re.compile(r"^([A-Za-z][^\d]*?.*?)\s+(-?\d[\d,]*(?:\.\d+)?)$")
_DATE = re.compile(r"(?:Date of Invoice|Invoice Date|Date)\s*:?\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})", re.I)
_SELLER = re.compile(r"Seller Name\s*:\s*(.+?)\s*$", re.I | re.M)
# Table header words that can sit in the item-name column; never part of an item name.
_HEADER = re.compile(r"^(Sr|No|Description|Goods|Code|Quantity)\b", re.I)

# Item names wrapping onto their own lines start left of this (points from the page's left edge).
NAME_COLUMN_MAX_X = 150


def _amount(text: str) -> float:
    return float(text.replace(",", ""))


@dataclass
class _Line:
    top: float  # from the top of the first page, so pages follow on
    x0: float
    text: str


@dataclass
class _Row:
    top: float
    name_parts: list[tuple[float, str]] = field(default_factory=list)
    amount: float = 0.0


def _lines(data: bytes) -> list[_Line]:
    try:
        with pdfplumber.open(BytesIO(data)) as pdf:
            lines, offset = [], 0.0
            for page in pdf.pages:
                for line in page.extract_text_lines():
                    lines.append(_Line(line["top"] + offset, line["x0"], line["text"].strip()))
                offset += float(page.height)
            return lines
    except Exception as err:  # noqa: BLE001 - any failure to open it means we can't read it
        raise NotProcessable(f"not a readable PDF ({err})") from err


def _parse_row(top: float, rest: str) -> _Row | None:
    """'Moov Cool Spray 1 NOS 30049011 160 … 150' → name 'Moov Cool Spray', amount 150."""
    tokens = rest.split()
    for i in range(len(tokens) - 2):
        if _NUMBER.match(tokens[i]) and tokens[i + 1].upper() in UNITS and tokens[i + 2].isdigit():
            if not _NUMBER.match(tokens[-1]):
                return None
            row = _Row(top=top, amount=_amount(tokens[-1]))
            if i:
                row.name_parts.append((top, " ".join(tokens[:i])))
            return row
    return None


def read_pdf(data: bytes) -> dict:
    """The invoice's lines and totals, or NotProcessable. Same shape the review screen expects."""
    lines = _lines(data)
    full_text = "\n".join(line.text for line in lines)
    if len(re.sub(r"\s", "", full_text)) < 30:
        raise NotProcessable("no text in the PDF (a scan or picture)")

    end = next((i for i, line in enumerate(lines) if line.text.lower().startswith("invoice value")), None)
    if end is None:
        raise NotProcessable('no "Invoice Value" line, so not a layout this app knows')
    invoice_value_text = lines[end].text.split()[-1]
    if not _NUMBER.match(invoice_value_text):
        raise NotProcessable("the invoice value isn't a number")
    invoice_value = _amount(invoice_value_text)

    # Item rows, then the wrapped parts of their names.
    rows: list[_Row] = []
    row_indexes = set()
    for i, line in enumerate(lines[:end]):
        match = _ROW.match(line.text)
        if match and (row := _parse_row(line.top, match.group(2))):
            rows.append(row)
            row_indexes.add(i)
    if not rows:
        raise NotProcessable("no item rows found")

    first_top = rows[0].top - 40  # wrapped names can start a little above the first row
    for i, line in enumerate(lines[:end]):
        if i in row_indexes or line.top < first_top or line.x0 > NAME_COLUMN_MAX_X or _HEADER.match(line.text):
            continue
        nearest = min(rows, key=lambda r: abs(r.top - line.top))
        nearest.name_parts.append((line.top, line.text))

    items = []
    for row in rows:
        name = " ".join(text for _, text in sorted(row.name_parts))
        if not name or row.amount < 0:
            raise NotProcessable("an item row has no name or a negative amount")
        items.append({"item": name[:200], "amount": row.amount})

    # Charges after the table, up to the amount paid (the first line that is only a number).
    charges, paid = [], None
    for line in lines[end + 1 :]:
        if _NUMBER.match(line.text):
            paid = _amount(line.text)
            break
        match = _CHARGE.match(line.text)
        if match:
            charges.append({"item": match.group(1).strip()[:200], "amount": _amount(match.group(2))})
    if paid is None:
        raise NotProcessable("no amount paid after the invoice value")

    # The self-check.
    if abs(sum(i["amount"] for i in items) - invoice_value) > 0.05:
        raise NotProcessable(f"items add up to {sum(i['amount'] for i in items)}, not the invoice value {invoice_value}")
    if abs(invoice_value + sum(c["amount"] for c in charges) - paid) > 0.05:
        raise NotProcessable(f"invoice value and charges don't add up to the amount paid {paid}")

    # Discounts after the table (negative charges) are spread over the items, so no line is negative.
    discount = -sum(c["amount"] for c in charges if c["amount"] < 0)
    lines_out = items + [c for c in charges if c["amount"] > 0]
    if discount:
        positive_total = sum(line["amount"] for line in lines_out)
        for line in lines_out:
            line["amount"] = round(line["amount"] - discount * line["amount"] / positive_total, 2)
        lines_out[-1]["amount"] = round(lines_out[-1]["amount"] + paid - sum(l["amount"] for l in lines_out), 2)

    date_match = _DATE.search(full_text)
    date = None
    if date_match:
        day, month, year = (int(g) for g in date_match.groups())
        if 1 <= day <= 31 and 1 <= month <= 12:
            date = f"{year:04d}-{month:02d}-{day:02d}"
    seller = _SELLER.search(full_text)

    return {
        "isInvoice": True,
        "merchant": seller.group(1).strip()[:100] if seller else "",
        "date": date,
        "currency": "INR",
        "total": paid,
        "paymentMode": None,
        "lines": [{**line, "category": None, "subcategory": None} for line in lines_out],
        "notes": "",
    }
