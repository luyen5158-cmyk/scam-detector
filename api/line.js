// 🤖 LINE Bot chống lừa đảo cho người nước ngoài ở Đài Loan (Việt, Anh, Trung)
// Nhận webhook → đối chiếu link/QR với danh sách 165 + mô hình V1 → trả lời bằng reply message.
// Không lưu tin nhắn hay ảnh. Cần biến môi trường: LINE_CHANNEL_SECRET, LINE_CHANNEL_ACCESS_TOKEN

import crypto from "node:crypto";
import { createRequire } from "node:module";
import { chuanBiV1, xacSuatV1, kiemTraDauHieu, ketHop } from "../mo_hinh.js";
import { T } from "../lib/loi_nhan.js";
import { DU_LIEU, timLink, traCuu } from "../lib/kiem_tra_link.js";
import { docQR } from "../lib/doc_qr.js";
import { traLoiMenu } from "../lib/menu.js";

const require = createRequire(import.meta.url);
const v1 = chuanBiV1(require("../mo_hinh.json"));

const TRANG_WEB = "https://scam-detector-q2n8.vercel.app";
const NGUONG_CAO = 0.7;
const NGUONG_NGO = 0.5;
const ANH_TOI_DA = 10 * 1024 * 1024;

// ---------- Ngôn ngữ ----------
/** Đoán từ chữ; trả về null nếu không đủ chắc (ví dụ tin chỉ có link). */
export function doanNgonNgu(tin) {
  const text = timLink(tin).reduce((s, l) => s.replace(l.link, " "), tin); // chữ trong link không tính
  if (/[㐀-鿿]/.test(text)) return "zh";
  if (/[ăâđêôơưàảãạằắẳẵặầấẩẫậèẻẽẹềếểễệìỉĩịòỏõọồốổỗộờớởỡợùủũụừứửữựỳỷỹỵ]/i.test(text)) return "vi";
  return (text.match(/[a-z]{2,}/gi) ?? []).length >= 3 ? "en" : null;
}

/** Ưu tiên chữ trong tin; chữ Latin không dấu thì tin theo ngôn ngữ trong hồ sơ LINE. */
async function chonNgonNgu(text, userId) {
  const doan = doanNgonNgu(text);
  if (doan && doan !== "en") return doan;
  const hoSo = await ngonNguHoSo(userId);
  if (doan === "en") return hoSo === "vi" ? "vi" : "en";
  return hoSo;
}

// ---------- Phân tích ----------
// Không để link đáng ngờ bấm được trong câu trả lời của bot
const voHieu = (s) => String(s).replace(/^https?:\/\//i, "").replace(/\./g, "[.]");

export function phanTich(text) {
  const links = timLink(text);
  const ghiNhan = links.map((l) => ({ ...l, banGhi: traCuu(l) }));
  const { canhBao, linkNguyHiem } = kiemTraDauHieu(text);
  // Mô hình cần có chữ ngoài link thì mới có ý nghĩa
  const chu = links.reduce((s, l) => s.replace(l.link, " "), text).replace(/https?:\/\//g, "").trim();
  const dungMoHinh = chu.length >= 8;
  const p = dungMoHinh ? ketHop(xacSuatV1(text, v1), null, linkNguyHiem) : null;

  let muc = "none";
  if (ghiNhan.some((l) => l.banGhi) || p >= NGUONG_CAO) muc = "high";
  else if (p >= NGUONG_NGO || linkNguyHiem) muc = "mid";
  return { muc, p, ghiNhan, canhBao };
}

export function soanTraLoi(text, lang, dauDong = []) {
  const t = T[lang];
  const { muc, p, ghiNhan, canhBao } = phanTich(text);
  const dong = [...dauDong, t[muc]];
  if (p !== null && muc !== "none") dong.push(`${t.likely}: ${Math.round(p * 100)}%`);

  for (const l of ghiNhan.slice(0, 5)) {
    if (l.banGhi) dong.push("", t.listed(voHieu(l.banGhi.muc), l.banGhi.ngay));
    else dong.push("", t.noRecord(voHieu(l.may)));
  }
  if (!ghiNhan.length && muc === "none") dong.push("", t.noRecordText);

  const dauHieu = canhBao.filter((c) => t.sig[c.loai]);
  if (dauHieu.length) dong.push("", t.signs, ...dauHieu.map((c) => `• ${t.sig[c.loai](voHieu(c.link ?? ""))}`));
  dong.push("", t.todo, ...(muc === "none" ? t.adviceNone : t.adviceRisk).map((x) => `• ${x}`));
  if (ghiNhan.length) dong.push("", t.source(DU_LIEU.tai_ngay));
  if (t.more) dong.push("", `${t.more}: ${TRANG_WEB}`);
  return { text: dong.join("\n"), muc };
}

export function traLoiQR(noiDung, lang) {
  const t = T[lang];
  if (/^https?:\/\/(line\.me\/(R\/)?ti\/|lin\.ee\/)/i.test(noiDung)) return [`${t.none}\n\n${t.lineAdd}\n• ${t.adviceNone.join("\n• ")}`];
  const rutGon = noiDung.length > 200 ? `${noiDung.slice(0, 200)}…` : noiDung;
  return [soanTraLoi(noiDung.slice(0, 2000), lang, [t.qr(voHieu(rutGon)), ""]).text];
}

// ---------- LINE API ----------
async function traLoi(replyToken, texts) {
  const r = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`,
    },
    body: JSON.stringify({ replyToken, messages: texts.slice(0, 5).map((text) => ({ type: "text", text: text.slice(0, 5000) })) }),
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

// ---------- Hồ sơ và ảnh ----------
const auth = () => ({ Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` });

// Chỉ đọc ngôn ngữ để trả lời đúng tiếng; không lưu
async function ngonNguHoSo(userId) {
  if (!userId) return null;
  try {
    const r = await fetch(`https://api.line.me/v2/bot/profile/${encodeURIComponent(userId)}`, { headers: auth(), signal: AbortSignal.timeout(3000) });
    const ma = r.ok ? String((await r.json()).language ?? "").slice(0, 2).toLowerCase() : "";
    return T[ma] ? ma : null;
  } catch {
    return null;
  }
}

async function taiAnh(messageId) {
  const r = await fetch(`https://api-data.line.me/v2/bot/message/${encodeURIComponent(messageId)}/content`, { headers: auth(), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`LINE content ${r.status}`);
  if (Number(r.headers.get("content-length")) > ANH_TOI_DA) throw new Error("anh qua lon");
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > ANH_TOI_DA) throw new Error("anh qua lon");
  return buf;
}

// Chưa biết ngôn ngữ thì gửi cả tiếng Anh và tiếng Trung trong cùng một reply
const cacNgonNgu = (lang) => (lang ? [lang] : ["en", "zh"]);

async function xuLyAnh(ev) {
  const lang = await ngonNguHoSo(ev.source?.userId);
  let noiDung;
  try {
    noiDung = docQR(await taiAnh(ev.message.id));
  } catch (e) {
    console.error("image error:", e.message);
    return traLoi(ev.replyToken, cacNgonNgu(lang).map((l) => T[l].imgError));
  }
  if (!noiDung) return traLoi(ev.replyToken, cacNgonNgu(lang).map((l) => T[l].noQR));
  return traLoi(ev.replyToken, cacNgonNgu(lang).flatMap((l) => traLoiQR(noiDung, l)));
}

async function xuLySuKien(ev) {
  const trongNhom = ev.source?.type === "group" || ev.source?.type === "room";

  if (ev.type === "follow") {
    const lang = await ngonNguHoSo(ev.source?.userId);
    return traLoi(ev.replyToken, (lang ? [lang] : ["zh", "vi", "en"]).map((l) => T[l].hello));
  }
  if (ev.type === "join") return traLoi(ev.replyToken, [T.zh.hello, T.en.hello]);
  if (ev.type !== "message") return;

  if (ev.message.type !== "text") {
    if (trongNhom) return; // trong nhóm không tải ảnh của mọi người
    if (ev.message.type === "image" && ev.message.contentProvider?.type === "line") return xuLyAnh(ev);
    return traLoi(ev.replyToken, cacNgonNgu(await ngonNguHoSo(ev.source?.userId)).map((l) => T[l].notText));
  }

  const text = ev.message.text.trim();
  if (!text) return;

  if (trongNhom) {
    // Trong nhóm: chỉ lên tiếng khi nguy cơ cao
    const lang = doanNgonNgu(text) ?? "zh";
    if (traLoiMenu(text) !== null) return; // chữ trên nút menu, không phải tin cần cảnh báo
    if (phanTich(text).muc === "high") return traLoi(ev.replyToken, [T[lang].group]);
    return;
  }
  if (traLoiMenu(text) !== null) return traLoi(ev.replyToken, [traLoiMenu(text, await ngonNguHoSo(ev.source?.userId))]);

  const lang = await chonNgonNgu(text, ev.source?.userId);
  return traLoi(ev.replyToken, cacNgonNgu(lang).map((l) => soanTraLoi(text, l).text));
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
