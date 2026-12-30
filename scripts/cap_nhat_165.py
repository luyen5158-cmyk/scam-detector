#!/usr/bin/env python3
"""Tải danh sách trang lừa đảo của cảnh sát Đài Loan và ghi vào du_lieu_165/ten_mien.json.
Chạy lại hằng tháng:  python3 scripts/cap_nhat_165.py
Giấy phép dữ liệu: 政府資料開放授權條款-第1版 (bắt buộc ghi nguồn).
"""
import csv, datetime, io, json, re, subprocess, sys
from pathlib import Path

DICH = Path(__file__).resolve().parent.parent / "du_lieu_165" / "ten_mien.json"
csv.field_size_limit(10**8)

def tai(url):
    return subprocess.run(["curl", "-fsSL", "--retry", "5", "--retry-all-errors", url], check=True, capture_output=True).stdout

def bang(ma):
    meta = json.loads(tai(f"https://data.gov.tw/api/v2/rest/dataset/{ma}"))["result"]
    chu = tai(meta["distribution"][0]["resourceDownloadUrl"]).decode("utf-8-sig", "replace")
    return meta, list(csv.reader(io.StringIO(chu)))

def lam_sach(o):
    """'HTTP://www.Abc.com/x/?y' -> 'abc.com/x'. Trả về None nếu không phải địa chỉ web."""
    s = o.strip().lower().lstrip("?＞> ")
    s = re.sub(r"^[a-z]+://", "", s).split("#")[0].split("?")[0].rstrip("/.")
    s = re.sub(r"^www\.", "", s)
    may, _, duong = s.partition("/")
    may = may.split(":")[0]
    if "." not in may or " " in may:
        return None
    try:
        may = may.encode("idna").decode()
    except UnicodeError:
        return None
    return f"{may}/{duong}" if duong else may

def nam_thang(roc):          # '11511' (lịch Dân Quốc) -> '2026-11'
    return f"{int(roc[:-2]) + 1911}-{roc[-2:]}"

def main():
    muc, nguon = {}, []
    # (mã bộ dữ liệu, ký hiệu, cột địa chỉ, cột ngày, hàm đổi ngày, số dòng tối thiểu)
    for ma, kh, cot, cot_ngay, doi, it_nhat in [
        (160055, "B", 1, 4, lambda v: v[:7].replace("/", "-"), 20000),
        (176455, "A", 1, 0, nam_thang, 50000),       # đọc sau để được ưu tiên
    ]:
        meta, dong = bang(ma)
        if len(dong) < it_nhat:
            sys.exit(f"Bộ {ma} chỉ có {len(dong)} dòng, có vẻ tải lỗi. Giữ nguyên dữ liệu cũ.")
        moi_nhat = ""
        for x in dong[2:]:
            if len(x) <= max(cot, cot_ngay):
                continue
            dia_chi = lam_sach(x[cot])
            try:
                ngay = doi(x[cot_ngay].strip())
            except ValueError:
                ngay = ""
            if dia_chi:
                muc[dia_chi] = kh + ngay
                moi_nhat = max(moi_nhat, ngay)
        nguon.append({"ky_hieu": kh, "ma": ma, "ten": meta["title"], "ban_ghi_moi_nhat": moi_nhat})
    DICH.parent.mkdir(exist_ok=True)
    DICH.write_text(json.dumps({"tai_ngay": datetime.date.today().isoformat(), "nguon": nguon, "muc": muc},
                               ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(muc), "địa chỉ;", [(n["ma"], n["ban_ghi_moi_nhat"]) for n in nguon])

if __name__ == "__main__":
    main()
