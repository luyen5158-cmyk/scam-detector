// 🤖 LINE Bot: 詐騙檢查小幫手
// Nhận tin nhắn từ LINE (webhook) → chạy mô hình V1 + bộ kiểm tra link → trả lời.
//  - Chat riêng: luôn trả lời kết quả phân tích.
//  - Nhóm chat: chỉ lên tiếng khi tin nhắn có nguy cơ CAO (để không làm phiền).
// Cần 2 biến môi trường trên Vercel: LINE_CHANNEL_SECRET, LINE_CHANNEL_ACCESS_TOKEN

import crypto from "node:crypto";
import { createRequire } from "node:module";
import { chuanBiV1, xacSuatV1, kiemTraDauHieu, ketHop } from "../mo_hinh.js";

const require = createRequire(import.meta.url);
const v1 = chuanBiV1(require("../mo_hinh.json"));

const TRANG_WEB = "https://scam-detector-lilac.vercel.app";
const NGUONG_CAO = 0.7;
const NGUONG_NGO = 0.5;

// ---------- Đoán ngôn ngữ của tin nhắn để trả lời cùng ngôn ngữ ----------
function doanNgonNgu(text) {
  if (/[㐀-鿿]/.test(text)) return "zh";
  if (/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text)) return "vi";
  return "en";
}

const T = {
  zh: {
    high: "🔴 高度疑似詐騙", mid: "🟠 有可疑跡象", low: "🟢 未發現明顯詐騙跡象",
    likely: "詐騙可能性", signs: "發現的跡象：", todo: "建議：",
    adviceHigh: ["不要點擊訊息中的連結", "不要轉帳，也不要提供 OTP 驗證碼", "有疑慮請撥打 165 反詐騙專線"],
    adviceMid: ["先不要照著訊息要求做", "自行查詢官方客服電話確認", "對方自稱親友時，用原本的號碼回撥確認"],
    adviceLow: ["看起來正常，但若有人要求轉帳或驗證碼，仍請提高警覺"],
    sig: {
      rut_gon: (l) => `短網址 ${l} 會隱藏真實網站`,
      duoi_la: (l) => `網域 ${l} 結尾少見，常見於詐騙網站`,
      gia_dang: (l) => `網域 ${l} 疑似仿冒銀行或郵局`,
      co_link: (l) => `含有連結 ${l}，確定是官方網站再點`,
      lien_he: () => `要求加 LINE／Zalo／Telegram，是常見詐騙手法`,
    },
    more: "完整分析", disclaimer: "※ 結果由 AI 預測，可能有誤。",
    group: (p) => `⚠️ 詐騙檢查小幫手提醒：上面這則訊息很可能是詐騙（${p}）。請不要點擊連結、不要轉帳，有疑慮請撥打 165。`,
    hello: "你好！我是詐騙檢查小幫手 🛡️\n\n把收到的可疑訊息「轉傳」或貼給我，我會幫你判斷是不是詐騙。\n支援中文、Tiếng Việt、English。\n\n也可以把我加入家人群組，遇到高風險訊息我會主動提醒。",
    joined: "大家好！我是詐騙檢查小幫手 🛡️\n群組裡出現高度疑似詐騙的訊息時，我會提醒大家。平常我不會發言。",
    notText: "目前我只能檢查文字訊息喔。請把訊息內容複製後貼給我。",
  },
  vi: {
    high: "🔴 Nguy cơ lừa đảo cao", mid: "🟠 Có dấu hiệu đáng ngờ", low: "🟢 Chưa thấy dấu hiệu lừa đảo",
    likely: "Khả năng lừa đảo", signs: "Dấu hiệu phát hiện:", todo: "Bạn nên:",
    adviceHigh: ["Không bấm vào đường link trong tin nhắn", "Không chuyển tiền, không đọc mã OTP cho ai", "Khi nghi ngờ, gọi 113 hoặc số tổng đài in trên thẻ ngân hàng"],
    adviceMid: ["Đừng làm theo yêu cầu trong tin nhắn ngay", "Tự tìm số tổng đài chính thức để xác minh", "Nếu người gửi tự xưng là người quen, gọi lại bằng số cũ"],
    adviceLow: ["Tin nhắn có vẻ bình thường, nhưng vẫn cẩn thận nếu ai đó đòi chuyển tiền hoặc mã xác nhận"],
    sig: {
      rut_gon: (l) => `Link rút gọn ${l} che giấu trang web thật`,
      duoi_la: (l) => `Tên miền ${l} có đuôi lạ, hay gặp ở web lừa đảo`,
      gia_dang: (l) => `Tên miền ${l} bắt chước ngân hàng hoặc bưu điện`,
      co_link: (l) => `Có đường link ${l}, chỉ bấm nếu chắc là trang chính thức`,
      lien_he: () => `Mời chuyển sang LINE/Zalo/Telegram, một thủ đoạn thường gặp`,
    },
    more: "Xem phân tích đầy đủ", disclaimer: "※ Kết quả do AI dự đoán và có thể sai.",
    group: (p) => `⚠️ Trợ lý kiểm tra lừa đảo nhắc: tin nhắn phía trên rất có thể là lừa đảo (${p}). Đừng bấm link, đừng chuyển tiền.`,
    hello: "Xin chào! Mình là trợ lý kiểm tra tin nhắn lừa đảo 🛡️\n\nHãy chuyển tiếp hoặc dán tin nhắn đáng ngờ cho mình, mình sẽ kiểm tra giúp.\nHỗ trợ 中文, Tiếng Việt, English.\n\nBạn cũng có thể thêm mình vào nhóm gia đình, mình sẽ cảnh báo khi có tin nguy cơ cao.",
    joined: "Chào cả nhà! Mình là trợ lý kiểm tra lừa đảo 🛡️\nMình chỉ lên tiếng khi trong nhóm có tin nhắn nguy cơ lừa đảo cao.",
    notText: "Hiện mình chỉ kiểm tra được tin nhắn dạng chữ. Bạn hãy sao chép nội dung rồi dán cho mình nhé.",
  },
  en: {
    high: "🔴 High scam risk", mid: "🟠 Looks suspicious", low: "🟢 No clear signs of a scam",
    likely: "Scam likelihood", signs: "What I found:", todo: "What to do:",
    adviceHigh: ["Don't tap any link in the message", "Don't send money or share a one-time code (OTP)", "If in doubt, call your bank on the number on your card"],
    adviceMid: ["Don't act on the message right away", "Look up the official number yourself and call to check", "If they claim to be someone you know, call them on their old number"],
    adviceLow: ["Looks normal, but stay careful if anyone asks for money or a verification code"],
    sig: {
      rut_gon: (l) => `Short link ${l} hides the real site`,
      duoi_la: (l) => `Domain ${l} has an unusual ending common on scam sites`,
      gia_dang: (l) => `Domain ${l} imitates a bank or postal service`,
      co_link: (l) => `Contains the link ${l}; open it only if you're sure it's official`,
      lien_he: () => `Asks you to move to LINE/Zalo/Telegram, a common scam tactic`,
    },
    more: "Full analysis", disclaimer: "※ AI predictions can be wrong.",
    group: (p) => `⚠️ Scam check: the message above is very likely a scam (${p}). Don't tap links or send money.`,
    hello: "Hi! I'm the scam message checker 🛡️\n\nForward or paste a suspicious message to me and I'll check it.\nI understand 中文, Tiếng Việt and English.\n\nAdd me to a family group and I'll warn everyone about high-risk messages.",
    joined: "Hi everyone! I'm the scam message checker 🛡️\nI'll only speak up when a message in this group looks like a likely scam.",
    notText: "I can only check text messages for now. Please copy the message text and paste it here.",
  },
};

// ---------- Phân tích ----------
export function phanTich(text) {
  const p1 = xacSuatV1(text, v1);
  const { canhBao, linkNguyHiem } = kiemTraDauHieu(text);
  const p = ketHop(p1, null, linkNguyHiem); // bot dùng V1 + kiểm tra link (V2 quá nặng cho máy chủ miễn phí)
  return { p, canhBao };
}

export function soanTraLoi(text) {
  const lang = doanNgonNgu(text);
  const t = T[lang];
  const { p, canhBao } = phanTich(text);
  const muc = p >= NGUONG_CAO ? "high" : p >= NGUONG_NGO ? "mid" : "low";
  const pct = `${Math.round(p * 100)}%`;
  const dong = [`${t[muc]}`, `${t.likely}: ${pct}`];
  if (canhBao.length) {
    dong.push("", t.signs, ...canhBao.map((c) => `• ${t.sig[c.loai](c.link ?? "")}`));
  }
  const loiKhuyen = { high: t.adviceHigh, mid: t.adviceMid, low: t.adviceLow }[muc];
  dong.push("", t.todo, ...loiKhuyen.map((x) => `• ${x}`));
  dong.push("", `${t.more}: ${TRANG_WEB}`, t.disclaimer);
  return { text: dong.join("\n"), p, lang };
}

// ---------- LINE API ----------
async function traLoi(replyToken, texts) {
  const r = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`,
    },
    body: JSON.stringify({ replyToken, messages: texts.map((text) => ({ type: "text", text: text.slice(0, 5000) })) }),
  });
  if (!r.ok) console.error("LINE reply error", r.status, await r.text());
}

function chuKyHopLe(rawBody, signature) {
  const secret = process.env.LINE_CHANNEL_SECRET || "";
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("base64");
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function docBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === "string" ? Buffer.from(c) : c);
  return Buffer.concat(chunks);
}

async function xuLySuKien(ev) {
  const trongNhom = ev.source?.type === "group" || ev.source?.type === "room";

  if (ev.type === "follow") return traLoi(ev.replyToken, [T.zh.hello, T.vi.hello]);
  if (ev.type === "join") return traLoi(ev.replyToken, [T.zh.joined]);
  if (ev.type !== "message") return;

  if (ev.message.type !== "text") {
    if (!trongNhom) return traLoi(ev.replyToken, [T.zh.notText + "\n\n" + T.vi.notText]);
    return;
  }

  const text = ev.message.text.trim();
  if (!text) return;
  const kq = soanTraLoi(text);

  if (trongNhom) {
    // Trong nhóm: chỉ cảnh báo khi nguy cơ cao
    if (kq.p >= NGUONG_CAO) return traLoi(ev.replyToken, [T[kq.lang].group(`${Math.round(kq.p * 100)}%`)]);
    return;
  }
  return traLoi(ev.replyToken, [kq.text]);
}

// ---------- Hàm chính của Vercel ----------
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end("詐騙檢查小幫手 webhook is running.");
  }
  const raw = await docBody(req);
  if (!chuKyHopLe(raw, req.headers["x-line-signature"])) {
    res.statusCode = 401;
    return res.end("Invalid signature");
  }
  let body;
  try { body = JSON.parse(raw.toString("utf8")); } catch { res.statusCode = 400; return res.end("Bad JSON"); }

  await Promise.all((body.events || []).map((ev) => xuLySuKien(ev).catch((e) => console.error(e))));
  res.statusCode = 200;
  res.end("OK");
}
