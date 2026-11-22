"""
🛡️ Hệ thống nhận diện tin nhắn lừa đảo – Web demo
運用人工智慧開發詐騙訊息辨識系統

Mô hình V3 = trung bình của:
  - V1: TF-IDF theo ký tự + Logistic Regression  (giỏi bắt từ khóa, định dạng, đường link)
  - V2: Embedding đa ngôn ngữ + Logistic Regression (giỏi hiểu nghĩa câu)
Cộng thêm một bộ kiểm tra link đáng ngờ theo quy tắc (rule-based).

Cần 2 file nằm cùng thư mục: mo_hinh_v1.joblib, mo_hinh_v2.joblib
"""
import re

import gradio as gr
import joblib
from sentence_transformers import SentenceTransformer

# ---------- 1. Tải mô hình ----------
mo_hinh_v1 = joblib.load("mo_hinh_v1.joblib")
mo_hinh_v2 = joblib.load("mo_hinh_v2.joblib")
encoder = SentenceTransformer("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")

# ---------- 2. Bộ kiểm tra link và dấu hiệu đáng ngờ ----------
URL_RE = re.compile(r"(https?://[^\s，。、]+|www\.[^\s，。、]+)", re.I)
TEN_MIEN_RE = re.compile(r"\b[\w-]+(?:\.[\w-]+)*\.(?:top|cc|xyz|icu|vip|shop|click|link|live|online|site|buzz)\b", re.I)
LINK_RUT_GON = ("bit.ly", "reurl.cc", "tinyurl", "t.co/", "goo.gl", "lihi", "pse.is", "is.gd", "cutt.ly")
RUT_GON_RE = re.compile(r"\b(?:bit\.ly|reurl\.cc|tinyurl\.com|goo\.gl|lihi\d?\.cc|pse\.is|is\.gd|cutt\.ly|t\.co)/[^\s，。、]*", re.I)
DUOI_LA = (".top", ".cc", ".xyz", ".icu", ".vip", ".shop", ".click", ".link", ".live", ".online", ".site", ".buzz")
TU_GIA_DANG = ("bank", "verify", "secure", "login", "xacthuc", "sinhtrac", "post", "gift",
               "prize", "redelivery", "safe", "vcb", "esun", "usps")
LIEN_HE_RE = re.compile(r"(加\s*LINE|加賴|加我的?\s*LINE|LINE\s*[:：]|\bzalo\b|telegram|whatsapp)", re.I)


def kiem_tra_dau_hieu(tin_nhan):
    """Trả về (danh sách cảnh báo, có link nguy hiểm hay không)."""
    canh_bao, link_nguy_hiem = [], False
    tim_thay = (URL_RE.findall(tin_nhan)
                + [m.group(0) for m in TEN_MIEN_RE.finditer(tin_nhan)]
                + RUT_GON_RE.findall(tin_nhan))

    # Gom theo tên miền để mỗi link chỉ cảnh báo một lần
    cac_link = {}
    for link in tim_thay:
        ten_mien = re.sub(r"^https?://", "", link.lower()).split("/")[0]
        cac_link.setdefault(ten_mien, link)

    for ten_mien, link in cac_link.items():
        thap = link.lower()
        if any(r in thap for r in LINK_RUT_GON):
            canh_bao.append(f"🔗 **Link rút gọn** `{link}`: che giấu địa chỉ thật của trang web")
            link_nguy_hiem = True
        elif ten_mien.endswith(DUOI_LA):
            canh_bao.append(f"🔗 **Tên miền đuôi lạ** `{ten_mien}`: hay được dùng cho web lừa đảo")
            link_nguy_hiem = True
        elif "-" in ten_mien and any(t in ten_mien for t in TU_GIA_DANG):
            canh_bao.append(f"🔗 **Tên miền giả dạng** `{ten_mien}`: bắt chước ngân hàng hoặc bưu điện")
            link_nguy_hiem = True
        else:
            canh_bao.append(f"🔗 Có đường link `{link}`: chỉ bấm nếu chắc chắn đó là trang chính thức")

    if LIEN_HE_RE.search(tin_nhan):
        canh_bao.append("💬 **Yêu cầu chuyển sang LINE / Zalo / Telegram**: thủ đoạn thường gặp của kẻ lừa đảo")

    return canh_bao, link_nguy_hiem


# ---------- 3. Hàm dự đoán chính ----------
def du_doan(tin_nhan):
    tin_nhan = (tin_nhan or "").strip()
    if not tin_nhan:
        return {}, "👆 Hãy dán một tin nhắn vào ô bên trái."

    p1 = float(mo_hinh_v1.predict_proba([tin_nhan])[0][1])
    vec = encoder.encode([tin_nhan], normalize_embeddings=True)
    p2 = float(mo_hinh_v2.predict_proba(vec)[0][1])
    p = (p1 + p2) / 2                      # V3 = trung bình V1 và V2

    canh_bao, link_nguy_hiem = kiem_tra_dau_hieu(tin_nhan)
    if link_nguy_hiem:
        p = max(p, 0.85)                   # có link nguy hiểm → nâng mức rủi ro

    if p >= 0.7:
        ket_luan = "## 🔴 Nguy cơ lừa đảo CAO"
        loi_khuyen = ("**Không** bấm link, **không** chuyển tiền, **không** cung cấp mã OTP hay mật khẩu.\n\n"
                      "🇹🇼 Gọi **165** (反詐騙專線) · 🇻🇳 Gọi **113** hoặc báo cho ngân hàng của bạn")
    elif p >= 0.5:
        ket_luan = "## 🟠 Đáng ngờ, hãy cẩn thận"
        loi_khuyen = "Hãy xác minh qua **kênh chính thức** (gọi số tổng đài in trên thẻ hoặc trên website) trước khi làm theo."
    else:
        ket_luan = "## 🟢 Có vẻ an toàn"
        loi_khuyen = "Mô hình không thấy dấu hiệu lừa đảo rõ ràng, nhưng vẫn nên cẩn thận với yêu cầu chuyển tiền."

    chi_tiet = [ket_luan, loi_khuyen]
    if canh_bao:
        chi_tiet.append("### Dấu hiệu phát hiện được\n" + "\n".join(f"- {c}" for c in canh_bao))
    chi_tiet.append(f"<sub>Chi tiết: V1 (ký tự) = {p1:.0%} · V2 (ngữ nghĩa) = {p2:.0%} · "
                    f"Kết quả cuối = {p:.0%}. Kết quả do AI dự đoán và có thể sai.</sub>")

    return {"⚠️ Lừa đảo / 詐騙 / Scam": p, "✅ Bình thường / 正常 / Safe": 1 - p}, "\n\n".join(chi_tiet)


# ---------- 4. Giao diện web ----------
VI_DU = [
    ["【中華郵政】您的包裹地址不完整，無法投遞，請點擊 http://post-tw.cc 更新資料"],
    ["老師帶單穩賺不賠，每月保證獲利30%，加LINE：@stock888 立即入群"],
    ["今天晚上一起吃飯嗎？我七點下班"],
    ["[Vietcombank] Tài khoản của quý khách tạm ngưng, xác thực tại http://vcb-xacthuc.com"],
    ["Mẹ ơi con đổi số rồi, mẹ chuyển giúp con 5 triệu đóng học phí gấp nhé"],
    ["Tối nay đi ăn lẩu không? 7 giờ nhé"],
    ["Congratulations! You've won a $1000 gift card. Click bit.ly/xyz to claim"],
]

with gr.Blocks(title="Scam Detector · 詐騙訊息辨識") as demo:
    gr.Markdown(
        "# 🛡️ Nhận diện tin nhắn lừa đảo · 詐騙訊息辨識 · Scam Detector\n"
        "Hỗ trợ **中文（繁體）· Tiếng Việt · English**. "
        "Mô hình kết hợp TF-IDF ký tự và embedding đa ngôn ngữ, kèm bộ kiểm tra link đáng ngờ."
    )
    with gr.Row():
        with gr.Column():
            o_nhap = gr.Textbox(lines=6, label="Dán tin nhắn cần kiểm tra · 貼上訊息 · Paste a message")
            with gr.Row():
                nut_xoa = gr.ClearButton(value="Xóa · 清除 · Clear")
                nut_kiem_tra = gr.Button("Kiểm tra · 檢查 · Check", variant="primary")
        with gr.Column():
            o_ket_qua = gr.Label(label="Kết quả AI")
            o_chi_tiet = gr.Markdown()
    gr.Examples(examples=VI_DU, inputs=o_nhap, label="Ví dụ · 範例 · Examples")

    nut_kiem_tra.click(du_doan, inputs=o_nhap, outputs=[o_ket_qua, o_chi_tiet])
    o_nhap.submit(du_doan, inputs=o_nhap, outputs=[o_ket_qua, o_chi_tiet])
    nut_xoa.add([o_nhap, o_ket_qua, o_chi_tiet])

if __name__ == "__main__":
    demo.launch()
