#!/usr/bin/env python3
"""Convert the MOU spreadsheet into data/mou.json for the dashboard.

Usage:
    python3 scripts/build_data.py path/to/mou_data.xlsx

Columns expected on the first sheet (row 1 = header):
    STT | QUỐC GIA | ĐỐI TÁC | QUY MÔ | MOU | NGÀY KÝ | NGƯỜI KÝ | THỜI GIAN HIỆU LỰC
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "mou.json"

# Vietnamese country label -> (display label, English name used by the world map, region)
# Region follows the UN geoscheme (Western Asia counts as Châu Á).
COUNTRIES = {
    "Lào": ("Lào", "Lao PDR", "Châu Á"),
    "Mông Cổ": ("Mông Cổ", "Mongolia", "Châu Á"),
    "Đài Loan": ("Đài Loan", "Taiwan", "Châu Á"),
    "Ấn Độ": ("Ấn Độ", "India", "Châu Á"),
    "Hàn Quốc": ("Hàn Quốc", "Korea", "Châu Á"),
    "Nhật Bản": ("Nhật Bản", "Japan", "Châu Á"),
    "Trung Quốc": ("Trung Quốc", "China", "Châu Á"),
    "Thái Lan": ("Thái Lan", "Thailand", "Châu Á"),
    "Campuchia": ("Campuchia", "Cambodia", "Châu Á"),
    "Singapore": ("Singapore", "Singapore", "Châu Á"),
    "Malaysia": ("Malaysia", "Malaysia", "Châu Á"),
    "Indonesia": ("Indonesia", "Indonesia", "Châu Á"),
    "Sri Lanka": ("Sri Lanka", "Sri Lanka", "Châu Á"),
    "Thổ Nhĩ Kỳ": ("Thổ Nhĩ Kỳ", "Turkey", "Châu Á"),
    "Ả rập Xê út": ("Ả Rập Xê Út", "Saudi Arabia", "Châu Á"),
    "UAE": ("UAE", "United Arab Emirates", "Châu Á"),
    "Qatar": ("Qatar", "Qatar", "Châu Á"),
    "Jordan": ("Jordan", "Jordan", "Châu Á"),
    "Kuwait": ("Kuwait", "Kuwait", "Châu Á"),
    "Azerbaizan": ("Azerbaijan", "Azerbaijan", "Châu Á"),
    "Armenia": ("Armenia", "Armenia", "Châu Á"),
    "Ukraina": ("Ukraina", "Ukraine", "Châu Âu"),
    "Anh": ("Anh", "United Kingdom", "Châu Âu"),
    "UK": ("Anh", "United Kingdom", "Châu Âu"),
    "Nga": ("Nga", "Russia", "Châu Âu"),
    "Pháp": ("Pháp", "France", "Châu Âu"),
    "Hà Lan": ("Hà Lan", "Netherlands", "Châu Âu"),
    "Bungary": ("Bulgaria", "Bulgaria", "Châu Âu"),
    "Đức": ("Đức", "Germany", "Châu Âu"),
    "Hungary": ("Hungary", "Hungary", "Châu Âu"),
    "Rumani": ("Romania", "Romania", "Châu Âu"),
    "Áo": ("Áo", "Austria", "Châu Âu"),
    "Hy Lạp": ("Hy Lạp", "Greece", "Châu Âu"),
    "Ba Lan": ("Ba Lan", "Poland", "Châu Âu"),
    "Ý": ("Ý", "Italy", "Châu Âu"),
    "Lít va": ("Litva", "Lithuania", "Châu Âu"),
    "Thụy Điển": ("Thụy Điển", "Sweden", "Châu Âu"),
    "Thụy Sĩ": ("Thụy Sĩ", "Switzerland", "Châu Âu"),
    "Malta": ("Malta", "Malta", "Châu Âu"),
    "Tây Ban Nha": ("Tây Ban Nha", "Spain", "Châu Âu"),
    "Séc": ("Séc", "Czech Rep.", "Châu Âu"),
    "Croatia": ("Croatia", "Croatia", "Châu Âu"),
    "Argentina": ("Argentina", "Argentina", "Châu Mỹ"),
    "Cuba": ("Cuba", "Cuba", "Châu Mỹ"),
    "Chile": ("Chile", "Chile", "Châu Mỹ"),
    "Mexico": ("Mexico", "Mexico", "Châu Mỹ"),
    "Mỹ": ("Mỹ", "United States", "Châu Mỹ"),
    "Uruguay": ("Uruguay", "Uruguay", "Châu Mỹ"),
    "Brazil": ("Brazil", "Brazil", "Châu Mỹ"),
    "Canada": ("Canada", "Canada", "Châu Mỹ"),
    "Dominica": ("Dominica", "Dominica", "Châu Mỹ"),
    "Colombia": ("Colombia", "Colombia", "Châu Mỹ"),
    "Panama": ("Panama", "Panama", "Châu Mỹ"),
    "Sudan": ("Sudan", "Sudan", "Châu Phi"),
    "Maroc": ("Maroc", "Morocco", "Châu Phi"),
    "Ai Cập": ("Ai Cập", "Egypt", "Châu Phi"),
    "Algeria": ("Algeria", "Algeria", "Châu Phi"),
    "Úc": ("Úc", "Australia", "Châu Đại Dương"),
    "Australia": ("Úc", "Australia", "Châu Đại Dương"),
    "New Zealand": ("New Zealand", "New Zealand", "Châu Đại Dương"),
}
ORGS = {"VSO", "WIPO", "ERIA"}
INTL_ORG = "Tổ chức quốc tế"
DOMESTIC = "Trong nước"

MONTH_RE = [
    re.compile(r"^T(?:hg)?\s*(\d{1,2})\s*[/-]\s*(\d{2,4})$", re.I),  # T5/2013, Thg4-14
]
DMY_RE = re.compile(r"^(\d{1,2})/(\d{1,2})/(\d{4})$")


def clean(v):
    if v is None:
        return ""
    if isinstance(v, str):
        return v.replace("\xa0", " ").strip()
    return v


def parse_date(v):
    """Return (iso_date_or_None, year_or_None, precision, display)."""
    v = clean(v)
    if v == "":
        return None, None, None, ""
    if isinstance(v, dt.datetime):
        d = v.date()
        return d.isoformat(), d.year, "day", d.strftime("%d/%m/%Y")
    if isinstance(v, (int, float)):
        y = int(v)
        return None, y, "year", str(y)
    m = DMY_RE.match(v)
    if m:
        d = dt.date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
        return d.isoformat(), d.year, "day", d.strftime("%d/%m/%Y")
    for rx in MONTH_RE:
        m = rx.match(v)
        if m:
            month, year = int(m.group(1)), int(m.group(2))
            if year < 100:
                year += 2000
            return f"{year:04d}-{month:02d}", year, "month", f"{month:02d}/{year}"
    raise ValueError(f"Unrecognised date: {v!r}")


def parse_term(v, signed_iso):
    """Return (years_or_None, indefinite, auto_renew, bucket, display)."""
    raw = clean(v)
    if isinstance(raw, dt.datetime):
        end = raw.date()
        disp = f"Đến {end.strftime('%d/%m/%Y')}"
        years = None
        if signed_iso and len(signed_iso) == 10:
            start = dt.date.fromisoformat(signed_iso)
            years = round((end - start).days / 365.25, 1)
        return years, False, False, "Dưới 3 năm", disp
    s = str(raw).strip()
    if s == "":
        return None, False, False, "Chưa xác định", "Chưa xác định"
    low = s.lower()
    auto = bool(re.search(r"\bar\b|automatically renewable", low))
    if "không thời hạn" in low:
        return None, True, auto, "Không thời hạn", "Không thời hạn"
    years = None
    m = re.match(r"^(\d{4})\s*-\s*(\d{4})$", s)
    if m:
        years = int(m.group(2)) - int(m.group(1)) + 1
    m = re.match(r"^(\d+)\s*(years?|năm)", low)
    if m:
        years = int(m.group(1))
    m = re.match(r"^(\d+)\s*months?", low)
    if m:
        years = int(m.group(1)) / 12
    if years is None:
        raise ValueError(f"Unrecognised term: {s!r}")
    if years < 3:
        bucket = "Dưới 3 năm"
    elif years == 3:
        bucket = "3 năm"
    elif years <= 5:
        bucket = "4–5 năm"
    else:
        bucket = "Trên 5 năm"
    yrs = int(years) if float(years).is_integer() else years
    disp = f"{yrs} năm" + (" (tự động gia hạn)" if auto else "")
    return years, False, auto, bucket, disp


TITLE_RE = re.compile(
    r"^(?:Q\.?\s*GĐ|PGĐ|GĐ|TTr|ThTr|BTr|BT|PTT|ĐS|TT|Thứ trưởng|Bộ trưởng|"
    r"Vụ trưởng Vụ ĐNA)\.?\s+",
)


def signer_name(v):
    s = clean(v)
    if not s or s.startswith("("):
        return ""
    prev = None
    while prev != s:
        prev = s
        s = TITLE_RE.sub("", s).strip()
    return s


def main(xlsx):
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    ws = wb.worksheets[0]
    rows = list(ws.iter_rows(values_only=True))
    header = [clean(h) for h in rows[0]]
    expected = ["STT", "QUỐC GIA", "ĐỐI TÁC", "QUY MÔ", "MOU", "NGÀY KÝ", "NGƯỜI KÝ", "THỜI GIAN HIỆU LỰC"]
    if header[: len(expected)] != expected:
        raise SystemExit(f"Unexpected header: {header}")

    records = []
    for i, r in enumerate(rows[1:], start=2):
        stt, country, ptype, scope, name, signed, signer, term = (clean(c) for c in r[:8])
        if not name:
            continue
        iso, year, precision, date_disp = parse_date(r[5])
        years, indefinite, auto, bucket, term_disp = parse_term(r[7], iso)

        country = str(country)
        if country in COUNTRIES:
            c_disp, c_en, region = COUNTRIES[country]
        elif country in ORGS:
            c_disp, c_en, region = country, None, INTL_ORG
        elif country == "Việt Nam" or (not country and scope == "Trong nước"):
            c_disp, c_en, region = "Việt Nam", None, DOMESTIC
        elif not country and scope == "Quốc tế":
            c_disp, c_en, region = "", None, INTL_ORG
        elif not country:
            c_disp, c_en, region = "", None, "Chưa xác định"
        else:
            raise SystemExit(f"Row {i}: unknown country {country!r} — add it to COUNTRIES")

        records.append({
            "stt": str(stt) if stt != "" else "",
            "country": c_disp,
            "countryEn": c_en,
            "region": region,
            "partnerType": ptype or "Chưa xác định",
            "scope": scope or "Chưa xác định",
            "name": str(name),
            "date": iso,
            "year": year,
            "datePrecision": precision,
            "dateDisplay": date_disp,
            "signer": str(signer),
            "signerName": signer_name(signer),
            "term": term_disp,
            "termYears": years,
            "termIndefinite": indefinite,
            "autoRenew": auto,
            "termBucket": bucket,
        })

    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "source": Path(xlsx).name,
        "generated": dt.date.today().isoformat(),
        "count": len(records),
        "records": records,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Wrote {len(records)} records to {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
