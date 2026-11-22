// 🛡️ Logic nhận diện tin nhắn lừa đảo, chạy hoàn toàn trên trình duyệt
// V1: TF-IDF theo ký tự (1–3 ký tự) + Logistic Regression (tái hiện đúng cách sklearn tính)
// V2: embedding đa ngôn ngữ (transformers.js) + Logistic Regression
// V3: trung bình V1, V2 + bộ kiểm tra link đáng ngờ

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

// ---------- V1 ----------
export function chuanBiV1(m) {
  const index = new Map();
  m.v1.ngrams.forEach((g, i) => index.set(g, i));
  return { ...m.v1, index };
}

export function xacSuatV1(tinNhan, v1) {
  // Giống sklearn: chữ thường, gộp >=2 khoảng trắng liền nhau thành 1 dấu cách
  const text = tinNhan.toLowerCase().replace(/\s\s+/g, " ");
  const kyTu = Array.from(text); // đếm theo ký tự Unicode như Python
  const dem = new Map();
  const [minN, maxN] = v1.ngram_range;
  for (let n = minN; n <= Math.min(maxN, kyTu.length); n++) {
    for (let i = 0; i + n <= kyTu.length; i++) {
      const j = v1.index.get(kyTu.slice(i, i + n).join(""));
      if (j !== undefined) dem.set(j, (dem.get(j) || 0) + 1);
    }
  }
  let chuan = 0;
  const trongSo = [];
  for (const [j, tf] of dem) {
    const w = tf * v1.idf[j];
    trongSo.push([j, w]);
    chuan += w * w;
  }
  chuan = Math.sqrt(chuan);
  let z = v1.intercept;
  if (chuan > 0) for (const [j, w] of trongSo) z += (w / chuan) * v1.coef[j];
  return sigmoid(z);
}

// ---------- V2 ----------
export function xacSuatV2(vector, v2) {
  let z = v2.intercept;
  for (let i = 0; i < v2.coef.length; i++) z += vector[i] * v2.coef[i];
  return sigmoid(z);
}

// ---------- Bộ kiểm tra link và dấu hiệu đáng ngờ ----------
const URL_RE = /(https?:\/\/[^\s，。、]+|www\.[^\s，。、]+)/gi;
const TEN_MIEN_RE = /\b[\w-]+(?:\.[\w-]+)*\.(?:top|cc|xyz|icu|vip|shop|click|link|live|online|site|buzz)\b/gi;
const RUT_GON_RE = /\b(?:bit\.ly|reurl\.cc|tinyurl\.com|goo\.gl|lihi\d?\.cc|pse\.is|is\.gd|cutt\.ly|t\.co)\/[^\s，。、]*/gi;
const LINK_RUT_GON = ["bit.ly", "reurl.cc", "tinyurl", "t.co/", "goo.gl", "lihi", "pse.is", "is.gd", "cutt.ly"];
const DUOI_LA = [".top", ".cc", ".xyz", ".icu", ".vip", ".shop", ".click", ".link", ".live", ".online", ".site", ".buzz"];
const TU_GIA_DANG = ["bank", "verify", "secure", "login", "xacthuc", "sinhtrac", "post", "gift",
  "prize", "redelivery", "safe", "vcb", "esun", "usps"];
const LIEN_HE_RE = /(加\s*LINE|加賴|加我的?\s*LINE|LINE\s*[:：]|\bzalo\b|telegram|whatsapp)/i;

export function kiemTraDauHieu(tinNhan) {
  const canhBao = [];
  let linkNguyHiem = false;
  const timThay = [
    ...(tinNhan.match(URL_RE) || []),
    ...(tinNhan.match(TEN_MIEN_RE) || []),
    ...(tinNhan.match(RUT_GON_RE) || []),
  ];
  const cacLink = new Map(); // gom theo tên miền để mỗi link chỉ cảnh báo một lần
  for (const link of timThay) {
    const tenMien = link.toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
    if (!cacLink.has(tenMien)) cacLink.set(tenMien, link);
  }
  for (const [tenMien, link] of cacLink) {
    const thap = link.toLowerCase();
    if (LINK_RUT_GON.some((r) => thap.includes(r))) {
      canhBao.push({ loai: "rut_gon", link });
      linkNguyHiem = true;
    } else if (DUOI_LA.some((d) => tenMien.endsWith(d))) {
      canhBao.push({ loai: "duoi_la", link: tenMien });
      linkNguyHiem = true;
    } else if (tenMien.includes("-") && TU_GIA_DANG.some((t) => tenMien.includes(t))) {
      canhBao.push({ loai: "gia_dang", link: tenMien });
      linkNguyHiem = true;
    } else {
      canhBao.push({ loai: "co_link", link });
    }
  }
  if (LIEN_HE_RE.test(tinNhan)) canhBao.push({ loai: "lien_he" });
  return { canhBao, linkNguyHiem };
}

// ---------- V3: kết hợp ----------
export function ketHop(p1, p2, linkNguyHiem) {
  let p = p2 === null ? p1 : (p1 + p2) / 2;
  if (linkNguyHiem) p = Math.max(p, 0.85);
  return p;
}
