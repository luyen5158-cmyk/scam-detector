// Đối chiếu link với danh sách của cảnh sát Đài Loan (165, data.gov.tw).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export const DU_LIEU = require("../du_lieu_165/ten_mien.json");
const MUC = new Map(Object.entries(DU_LIEU.muc));

// Bắt cả link không có http://, ví dụ "post-tw.cc/abc". Bỏ qua địa chỉ email.
const LINK_RE = /(?<![@\p{L}\p{N}_.-])(?:https?:\/\/)?(?:[a-z0-9\u00c0-\u024f-]+\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]+)(?::\d+)?(?:\/[^\s，。、"'<>]*)?(?![@\p{N}_])/giu;

/** 'HTTP://www.Abc.com/x?y' -> { may: 'abc.com', duong: 'x' } */
export function chuanHoa(link) {
  try {
    const u = new URL(/^https?:\/\//i.test(link) ? link : `http://${link}`);
    const may = u.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    return { may, duong: u.pathname.replace(/^\/|\/$/g, "").toLowerCase() };
  } catch {
    return null;
  }
}

export function timLink(text) {
  const thay = new Map();
  for (const m of text.match(LINK_RE) ?? []) {
    const link = m.replace(/[.,;:!?)\]]+$/, "");
    const c = chuanHoa(link);
    if (c && !thay.has(`${c.may}/${c.duong}`)) thay.set(`${c.may}/${c.duong}`, { link, ...c });
  }
  return [...thay.values()];
}

/** Trả về bản ghi trong danh sách, hoặc null (null KHÔNG có nghĩa là an toàn). */
export function traCuu({ may, duong }) {
  if (may === "gov.tw" || may.endsWith(".gov.tw")) return null;
  const nhan = may.split(".");
  const ung = [];
  const phan = duong ? duong.split("/") : [];
  for (let i = phan.length; i > 0; i--) ung.push(`${may}/${phan.slice(0, i).join("/")}`);
  // tên miền đầy đủ rồi đến tên miền cha: a.b.xyz.com -> b.xyz.com -> xyz.com
  for (let i = 0; i <= nhan.length - 2; i++) ung.push(nhan.slice(i).join("."));
  for (const k of ung) {
    const v = MUC.get(k);
    if (v === undefined) continue;
    const nguon = DU_LIEU.nguon.find((n) => n.ky_hieu === v[0]);
    return { muc: k, ngay: v.slice(1), ma: nguon.ma };
  }
  return null;
}
