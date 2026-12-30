#!/usr/bin/env python3
"""Tải thư viện, mô hình và phông chữ vào thư mục vendor/ để dùng khi không có mạng.
Chạy một lần (cần mạng):  python3 tai_offline.py
"""
import json, re, shutil, subprocess
from pathlib import Path

GOC = Path(__file__).resolve().parent
VENDOR = GOC / "vendor"
UA = "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/120 Safari/537.36"  # để Google Fonts trả về woff2


def tai(url, dich=None):
    """Tải bằng curl. Không có `dich` thì trả về nội dung."""
    lenh = ["curl", "-fsSL", "--retry", "20", "--retry-all-errors", "-A", UA, url]
    if dich is None:
        return subprocess.run(lenh, check=True, capture_output=True, text=True).stdout
    if dich.exists():
        return
    dich.parent.mkdir(parents=True, exist_ok=True)
    tam = dich.with_name(dich.name + ".part")
    print("Đang tải", dich.relative_to(GOC))
    subprocess.run(lenh + ["-C", "-", "-o", str(tam)], check=True)  # -C -: tải tiếp nếu bị ngắt giữa chừng
    shutil.move(tam, dich)


# 1. Thư viện Transformers.js và file WebAssembly đi kèm
ban = json.loads(tai("https://data.jsdelivr.com/v1/packages/npm/@huggingface/transformers/resolved?specifier=3"))["version"]
for f in ["transformers.min.js", "ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm"]:
    tai(f"https://cdn.jsdelivr.net/npm/@huggingface/transformers@{ban}/dist/{f}", VENDOR / "transformers" / f)

# 2. Mô hình embedding (bản nén q8)
ten = json.loads((GOC / "mo_hinh.json").read_text(encoding="utf-8"))["v2"]["encoder"]
for f in ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model_quantized.onnx"]:
    tai(f"https://huggingface.co/{ten}/resolve/main/{f}", VENDOR / "models" / ten / f)

# 3. Phông chữ
url_css = re.search(r"https://fonts\.googleapis\.com/css2[^\"']+", (GOC / "index.html").read_text(encoding="utf-8")).group(0)
css = tai(url_css)
for url in sorted(set(re.findall(r"url\((https://[^)]+)\)", css))):
    ten_file = url.split("fonts.gstatic.com/")[1].replace("/", "_")
    tai(url, VENDOR / "fonts" / ten_file)
    css = css.replace(url, ten_file)
(VENDOR / "fonts" / "fonts.css").write_text(css, encoding="utf-8")

print("Xong. Mở trang bằng:  python3 -m http.server 8000  rồi vào http://localhost:8000")
