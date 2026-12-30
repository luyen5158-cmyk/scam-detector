# 🛡️ AI Scam Message Detector · 運用人工智慧開發詐騙訊息辨識系統 · Hệ thống nhận diện tin nhắn lừa đảo

Hệ thống dùng AI để nhận diện tin nhắn lừa đảo bằng **3 ngôn ngữ**: 中文（繁體）, Tiếng Việt và English.

🔗 **Demo trực tuyến:** https://huggingface.co/spaces/luyenhoang/scam-detector

Người dùng dán tin nhắn vào ô nhập, hệ thống trả về mức độ rủi ro (🔴 / 🟠 / 🟢), các dấu hiệu đáng ngờ phát hiện được và lời khuyên.
Toàn bộ AI chạy ngay trên trình duyệt, nên tin nhắn của người dùng không bị gửi lên máy chủ nào.

---

## Cách hoạt động

Hệ thống kết hợp 3 lớp:

| Lớp | Phương pháp | Thế mạnh |
|---|---|---|
| **V1** | TF-IDF theo ký tự (1–3 ký tự) + Logistic Regression | Bắt từ khóa, định dạng, đường link; không cần tách từ tiếng Trung |
| **V2** | Embedding đa ngôn ngữ (`paraphrase-multilingual-MiniLM-L12-v2`) + Logistic Regression | Hiểu **nghĩa** câu; kiến thức được chia sẻ giữa các ngôn ngữ |
| **Quy tắc** | Kiểm tra link rút gọn, tên miền đuôi lạ, tên miền giả ngân hàng, yêu cầu chuyển sang LINE/Zalo | Giải thích được lý do; bù cho điểm yếu của V2 với đường link |

**Kết quả cuối (V3)** = trung bình xác suất của V1 và V2. Nếu phát hiện link nguy hiểm, mức rủi ro được nâng lên ít nhất 85%.

## LINE Bot: kiểm tra link và mã QR

Bot đối chiếu link (kể cả link trong ảnh mã QR) với danh sách trang lừa đảo của cảnh sát Đài Loan, trả lời bằng Việt, Anh, Trung. Không tìm thấy thì báo "chưa có ghi nhận" và hướng dẫn gọi 165.

- Cập nhật dữ liệu hằng tháng: `python3 scripts/cap_nhat_165.py`, rồi commit `du_lieu_165/ten_mien.json`.
- Kiểm thử: `npm install && node --test test/`
- Khóa bí mật: xem `.env.example`.
- Hạn chế: chưa mở link rút gọn; chưa phân tích ảnh chụp tin nhắn; chưa tra được số điện thoại, tài khoản, LINE ID.

Nguồn dữ liệu (內政部警政署, data.gov.tw), theo [政府資料開放授權條款-第1版](https://data.gov.tw/license):
- 內政部警政署 [165反詐騙諮詢專線_遭停止解析涉詐網站](https://data.gov.tw/dataset/176455)
- 內政部警政署 [165反詐騙諮詢專線_假投資(博弈)網站](https://data.gov.tw/dataset/160055)

## Mô hình hiện tại (cập nhật 31/12/2026)

`mo_hinh.json` được huấn luyện lại bằng `huan_luyen.py`, thêm SMS tiếng Việt thật và 56 câu trò chuyện tự soạn (`du_lieu_tro_chuyen.csv`, kèm bản viết thường).

**597 tin SMS tiếng Việt thật, không dùng để huấn luyện** (158 rác/lừa đảo, 439 tin thường; ngưỡng cảnh báo 50%):

| | Bắt được (cũ → mới) | Báo nhầm (cũ → mới) | F1 (cũ → mới) |
|---|---|---|---|
| Trang web | 75% → 93% | 48% → 10% | 0.487 → 0.838 |
| LINE Bot | 89% → 94% | 84% → 8% | 0.420 → 0.868 |

**243 tin của bộ test ban đầu:**

| Trang web | F1 | zh | vi | en | Báo nhầm |
|---|---|---|---|---|---|
| Cũ | 0.958 | 23/27 | 25/28 | 185/188 | 3/122 |
| Mới | 0.939 | 23/27 | 25/28 | 180/188 | 10/122 |

Lưu ý: 597 tin test cùng nguồn với dữ liệu huấn luyện mới nên kết quả có thể lạc quan hơn thực tế (đã bỏ 68 tin huấn luyện trùng). Tiếng Trung chưa được bổ sung dữ liệu. Notebook và bản Gradio vẫn dùng dữ liệu cũ.

Dữ liệu SMS tiếng Việt: [vietnamese_sms_dataset](https://github.com/trannguyenthaituan251209/vietnamese_sms_dataset) của Trần Nguyễn Thái Tuấn và nhóm tác giả, giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Các chỗ đã ẩn danh được điền số ngẫu nhiên khi huấn luyện.

## Kết quả thực nghiệm (mô hình ban đầu)

Tập test gồm 243 tin nhắn (30% dữ liệu, chia phân tầng theo ngôn ngữ và nhãn).

| Mô hình | F1 chung | Đúng (zh) | Đúng (vi) | Đúng (en) |
|---|---|---|---|---|
| V1 – TF-IDF | 0.932 | 85% | 75% | 97% |
| V2 – Đa ngôn ngữ | 0.942 | 81% | **93%** | 96% |
| **V3 – Kết hợp** | **0.958** | **85%** | 86% | **99%** |

**Nhận xét:**
- Khi thêm dữ liệu tiếng Anh, V1 bị kém đi ở tiếng Trung và tiếng Việt, vì với TF-IDF các ngôn ngữ hoàn toàn tách biệt. V2 khắc phục được điều này nhờ embedding đa ngôn ngữ.
- V2 đôi khi bỏ sót tin có link lạ (ví dụ `http://post-tw.cc`), vì mô hình ngữ nghĩa không chú ý đến đường link. V1 và bộ quy tắc bù cho điểm yếu này, nên kết hợp cả ba cho kết quả tốt và cân bằng nhất.
- Chỉ nhìn kết quả chung là chưa đủ: 188/243 tin test là tiếng Anh, nên con số chung chủ yếu phản ánh tiếng Anh. Vì vậy dự án đánh giá **riêng từng ngôn ngữ**.

## Các file trong repo

| File | Nội dung |
|---|---|
| `nhan_dien_lua_dao_v1.ipynb` | Phiên bản 1: TF-IDF ký tự + Logistic Regression |
| `nhan_dien_lua_dao_v2.ipynb` | Phiên bản 2: embedding đa ngôn ngữ, so sánh V1/V2/V3, xuất mô hình |
| `du_lieu_v2.csv` | Dữ liệu tiếng Trung + tiếng Việt (cột: `text`, `label`, `lang`) |
| `index.html` | Giao diện web chạy trên trình duyệt (đang dùng cho demo) |
| `mo_hinh.js` | Logic V1 (tái hiện đúng cách scikit-learn tính), V2, bộ kiểm tra link |
| `mo_hinh.json` | Tham số đã huấn luyện (12.010 cụm ký tự, IDF, hệ số) |
| `app.py`, `requirements.txt` | Bản Python (Gradio) để chạy trong Google Colab |

## Cách chạy

**Huấn luyện mô hình (Google Colab):**
1. Mở `nhan_dien_lua_dao_v2.ipynb` trên [Google Colab](https://colab.research.google.com).
2. Chạy tất cả các ô. Khi được hỏi file, tải lên `du_lieu_v2.csv`, sau đó tải lên file `spam.csv` (hoặc file `.zip`) của bộ [SMS Spam Collection](https://www.kaggle.com/datasets/uciml/sms-spam-collection-dataset).
3. Ô cuối notebook xuất mô hình thành `mo_hinh.json` để dùng cho trang web.

**Chạy trang web trên máy:**
```bash
python3 -m http.server 8000
# mở http://localhost:8000
```

## Dữ liệu

- **Tiếng Anh:** 600 tin lấy ngẫu nhiên từ bộ [SMS Spam Collection](https://archive.ics.uci.edu/dataset/228/sms+spam+collection) (UCI), gồm 300 spam và 300 ham. Bộ này không có trong repo; hãy tải từ nguồn gốc.
- **Tiếng Trung và tiếng Việt:** 180 tin chia theo 6 dạng lừa đảo (giả người thân, đầu tư, việc làm/làm nhiệm vụ, tình cảm, giả cơ quan nhà nước, link giả), cùng tin thật của ngân hàng, nhà mạng, giao hàng và tin nhắn đời thường. Phần lớn là **dữ liệu mẫu tự soạn** để khởi động dự án.

## Hạn chế và hướng phát triển

- Dữ liệu tiếng Trung và tiếng Việt còn nhỏ và phần lớn là dữ liệu mẫu. Cần bổ sung tin nhắn lừa đảo **thật**, ví dụ từ 165 全民防騙網 hoặc các trang cảnh báo của cơ quan chức năng Việt Nam.
- SMS Spam Collection là tin **quảng cáo rác** ở Anh khoảng năm 2011, không hoàn toàn giống các kiểu **lừa đảo** hiện nay.
- Trên trình duyệt, V2 dùng bản nén `q8` của mô hình embedding nên xác suất V2 có thể lệch nhẹ so với bản Python.
- Hướng phát triển: fine-tune mô hình Transformer đa ngôn ngữ (XLM-R), làm LINE Bot, và phân loại chi tiết theo dạng lừa đảo.

## Công nghệ

Python · scikit-learn · sentence-transformers · Gradio · JavaScript · Transformers.js · Google Colab · Hugging Face Spaces

---

⚠️ *Kết quả do AI dự đoán và có thể sai. Khi nghi ngờ, hãy liên hệ 165 (Đài Loan) hoặc 113 (Việt Nam).*
