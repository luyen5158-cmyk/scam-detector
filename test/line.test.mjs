import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import QRCode from "qrcode";
import { DU_LIEU, timLink, traCuu, chuanHoa } from "../lib/kiem_tra_link.js";
import { docQR } from "../lib/doc_qr.js";
import handler, { doanNgonNgu, soanTraLoi } from "../api/line.js";

process.env.LINE_CHANNEL_SECRET = "bi-mat-thu";
process.env.LINE_CHANNEL_ACCESS_TOKEN = "token-thu";
// một tên miền thật trong danh sách (không có đường dẫn)
const XAU = Object.keys(DU_LIEU.muc).find((k) => !k.includes("/") && k.split(".").length === 2 && DU_LIEU.muc[k][0] === "A");
const AN_TOAN = /an toàn\b(?!\.)|is safe|safe to|安全無虞/i;

async function goi(events, { anh, hoSo, chuKy } = {}) {
  const gui = [];
  globalThis.fetch = async (url, opt = {}) => {
    if (url.includes("/message/reply")) { gui.push(...JSON.parse(opt.body).messages.map((m) => m.text)); return new Response("{}"); }
    if (url.includes("/profile/")) return new Response(JSON.stringify(hoSo ? { language: hoSo } : {}));
    if (url.includes("/content")) return anh ? new Response(anh) : new Response("", { status: 404 });
    throw new Error(`goi la: ${url}`);
  };
  const raw = Buffer.from(JSON.stringify({ events }));
  const req = Readable.from([raw]);
  req.method = "POST";
  req.headers = { "x-line-signature": chuKy ?? crypto.createHmac("sha256", "bi-mat-thu").update(raw).digest("base64") };
  const res = { statusCode: 0, setHeader() {}, end() {} };
  await handler(req, res);
  return { ma: res.statusCode, gui };
}
const tin = (text, type = "user") => ({ type: "message", replyToken: "r", source: { type, userId: "U1" }, message: { type: "text", text } });
const anhTin = { type: "message", replyToken: "r", source: { type: "user", userId: "U1" }, message: { type: "image", id: "1", contentProvider: { type: "line" } } };

test("chữ ký sai bị từ chối và không trả lời", async () => {
  const k = await goi([tin("hello there friend")], { chuKy: "sai" });
  assert.equal(k.ma, 401); assert.equal(k.gui.length, 0);
});

test("tra danh sách: đúng tên miền, tên miền con, www, chữ hoa; không chặn nhầm", () => {
  for (const s of [XAU, `http://www.${XAU.toUpperCase()}/abc?x=1`, `https://a.b.${XAU}`]) assert.ok(traCuu(timLink(s)[0]), s);
  for (const s of ["https://www.google.com/search", "https://www.npa.gov.tw", "https://line.me/ti/p/abc", `https://x${XAU}.example.com`])
    assert.equal(traCuu(timLink(s)[0]), null, s);
  assert.equal(timLink("gửi mail tới ten@example.com nhé").length, 0);
  assert.equal(chuanHoa("http://[sai"), null);
});

test("link trong danh sách: cảnh báo cao, ghi nguồn, link không bấm được", async () => {
  for (const [hoSo, chuoi] of [["vi", "Nguy cơ lừa đảo cao"], ["zh", "高度疑似詐騙"], ["en", "High scam risk"]]) {
    const { gui } = await goi([tin(`http://${XAU}`)], { hoSo });
    assert.equal(gui.length, 1); assert.ok(gui[0].includes(chuoi), gui[0]);
    assert.ok(gui[0].includes("data.gov.tw")); assert.ok(gui[0].includes("165"));
    assert.ok(!gui[0].includes(XAU) && gui[0].includes(XAU.replace(/\./g, "[.]")));
  }
});

test("link không có trong danh sách: 'chưa có ghi nhận', không nói an toàn, có 165", () => {
  for (const lang of ["vi", "en", "zh"]) {
    const { text, muc } = soanTraLoi("https://example.org/trang", lang);
    assert.equal(muc, "none"); assert.ok(text.includes("165")); assert.ok(!AN_TOAN.test(text.replace(/không có nghĩa là an toàn|does not mean it is safe/gi, "")), text);
    assert.ok(!text.includes("%"));
  }
  assert.ok(soanTraLoi("https://example.org", "vi").text.includes("Chưa có ghi nhận"));
});

test("nhận diện ngôn ngữ", () => {
  assert.equal(doanNgonNgu("Bạn đã trúng thưởng"), "vi");
  assert.equal(doanNgonNgu("您中獎了"), "zh");
  assert.equal(doanNgonNgu("You have won a prize"), "en");
  assert.equal(doanNgonNgu("https://abc.com"), null);
});

test("ảnh mã QR: đọc được, kể cả ảnh lớn, và đối chiếu danh sách", async () => {
  for (const width of [300, 2400]) {
    const png = await QRCode.toBuffer(`https://${XAU}/pay`, { width });
    assert.equal(docQR(png), `https://${XAU}/pay`);
  }
  const png = await QRCode.toBuffer(`https://${XAU}/pay`);
  const { gui } = await goi([anhTin], { anh: png, hoSo: "zh" });
  assert.equal(gui.length, 1); assert.ok(gui[0].includes("高度疑似詐騙"), gui[0]); assert.ok(!gui[0].includes(XAU));
});

test("ảnh không có QR, ảnh hỏng, tải lỗi đều trả lời và nhắc 165", async () => {
  const trang = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");
  for (const anh of [trang, Buffer.from("khong phai anh"), null]) {
    const { gui, ma } = await goi([anhTin], { anh, hoSo: "vi" });
    assert.equal(ma, 200); assert.equal(gui.length, 1); assert.ok(gui[0].includes("165"));
  }
});

test("trong nhóm: im lặng với tin thường và ảnh, lên tiếng với link trong danh sách", async () => {
  assert.equal((await goi([tin("Mai đi ăn không cả nhà", "group")])).gui.length, 0);
  assert.equal((await goi([{ ...anhTin, source: { type: "group" } }])).gui.length, 0);
  assert.equal((await goi([tin(`vào đây nhận quà ${XAU}`, "group")])).gui.length, 1);
});

test("nút menu trả lời đúng tiếng, không hứa điều chưa có", async () => {
  assert.ok((await goi([tin("Kiểm tra số")])).gui[0].includes("chưa tra được"));
  assert.ok((await goi([tin("查號碼")])).gui[0].includes("165"));
  assert.ok((await goi([tin("Báo cáo")], { hoSo: "en" })).gui[0].includes("I don't accept reports"));
  assert.equal((await goi([tin("Cẩm nang", "group")])).gui.length, 0);
});
