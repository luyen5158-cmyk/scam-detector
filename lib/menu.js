// Câu trả lời cho các nút trên Rich Menu. Chữ trên nút gửi đi phải khớp với NUT bên dưới.
const NUT = {
  link: ["kiểm tra link", "check link", "查連結"],
  so: ["kiểm tra số", "check number", "查號碼"],
  baoCao: ["báo cáo", "report", "檢舉"],
  camNang: ["cẩm nang", "tips", "防詐秘笈"],
  goi: ["gọi 165", "call 165", "撥打165"],
  gioiThieu: ["giới thiệu", "about", "關於"],
};
const NGON_NGU = ["vi", "en", "zh"];

const TRA_LOI = {
  vi: {
    link: "🔗 Dán link vào đây, hoặc gửi ảnh mã QR (bấm + rồi chọn ảnh hoặc máy ảnh).",
    so: "📞 Hiện chưa có dữ liệu số điện thoại, tài khoản ngân hàng hay LINE ID, nên mình chưa tra được. Không có ghi nhận không có nghĩa là an toàn. Hãy gọi 165 để hỏi.",
    baoCao: "📝 Mình chưa mở nhận báo cáo. Nếu gặp lừa đảo, hãy gọi 165. Nếu đã chuyển tiền, gọi ngay và liên hệ ngân hàng.",
    camNang: "🛡️ 4 điều nên nhớ\n1. Không đưa mã OTP cho bất kỳ ai.\n2. Ai giục chuyển tiền gấp thì dừng lại và kiểm tra.\n3. Người quen nhắn vay tiền: gọi lại bằng số cũ.\n4. Việc nhẹ lương cao, đầu tư chắc lãi: rất đáng ngờ.",
    goi: "☎️ 165 là đường dây chống lừa đảo của Đài Loan: tel:165",
    gioiThieu: "Mình là trợ lý chống lừa đảo cho người nước ngoài ở Đài Loan. Mình kiểm tra tin nhắn, link và ảnh mã QR, không lưu nội dung bạn gửi. Kết quả chỉ để tham khảo.",
  },
  en: {
    link: "🔗 Paste a link here, or send a picture of a QR code (tap + and choose a photo or the camera).",
    so: "📞 I have no data on phone numbers, bank accounts or LINE IDs yet, so I can't check them. No record does not mean safe. Call 165 to ask.",
    baoCao: "📝 I don't accept reports yet. If you meet a scam, call 165. If you already sent money, call now and contact your bank.",
    camNang: "🛡️ 4 things to remember\n1. Never share a one-time code (OTP).\n2. If someone rushes you to send money, stop and check.\n3. A friend asks for money: call them on their old number.\n4. Easy job with high pay, or guaranteed profit: very suspicious.",
    goi: "☎️ 165 is Taiwan's anti-fraud hotline: tel:165",
    gioiThieu: "I'm an anti-scam assistant for foreigners in Taiwan. I check messages, links and QR code pictures, and I don't store what you send. Results are for reference only.",
  },
  zh: {
    link: "🔗 請貼上連結，或傳送 QR Code 圖片（點 + 選擇照片或相機）。",
    so: "📞 目前沒有電話、銀行帳號或 LINE ID 的資料，因此無法查詢。查無紀錄不代表安全，請撥打 165 詢問。",
    baoCao: "📝 目前尚未開放檢舉。遇到詐騙請撥打 165；若已匯款，請立即撥打並聯絡銀行。",
    camNang: "🛡️ 請記住 4 件事\n1. 不要把 OTP 驗證碼告訴任何人。\n2. 對方催你匯款，先停下來查證。\n3. 親友開口借錢，用原本的號碼回撥確認。\n4. 輕鬆高薪、保證獲利，十分可疑。",
    goi: "☎️ 165 反詐騙專線：tel:165",
    gioiThieu: "我是幫助在台外國人的防詐小幫手，可檢查訊息、連結和 QR Code 圖片，不會保存你傳的內容。結果僅供參考。",
  },
};

/** Trả về câu trả lời nếu tin nhắn đúng là chữ của một nút, ngược lại null. */
export function traLoiMenu(text, ngonNguHoSo) {
  const s = text.trim().toLowerCase();
  for (const [muc, chu] of Object.entries(NUT)) {
    const i = chu.indexOf(s);
    if (i < 0) continue;
    // Chữ trên nút là tiếng Việt/Trung; người dùng tiếng Anh thì theo hồ sơ LINE
    return TRA_LOI[ngonNguHoSo ?? NGON_NGU[i]][muc];
  }
  return null;
}
