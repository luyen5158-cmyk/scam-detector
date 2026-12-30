// Đọc mã QR trong ảnh. Ảnh chỉ nằm trong bộ nhớ, không ghi ra đĩa.
import jsQR from "jsqr";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";

function giaiMaAnh(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return jpeg.decode(buf, { useTArray: true, maxResolutionInMP: 30, maxMemoryUsageInMB: 512 });
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    if (buf.readUInt32BE(16) * buf.readUInt32BE(20) > 30e6) throw new Error("anh qua lon");
    return PNG.sync.read(buf);
  }
  throw new Error("dinh dang anh khong ho tro");
}

function thuNho({ data, width, height }, rong) {
  const h = Math.max(1, Math.round((height * rong) / width));
  const ra = new Uint8ClampedArray(rong * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < rong; x++) {
      const i = (Math.floor((y * height) / h) * width + Math.floor((x * width) / rong)) * 4;
      ra.set(data.subarray(i, i + 4), (y * rong + x) * 4);
    }
  return { data: ra, width: rong, height: h };
}

/** Trả về nội dung mã QR, hoặc null nếu ảnh không có mã đọc được. */
export function docQR(buf) {
  const anh = giaiMaAnh(buf);
  // jsQR hay trượt với ảnh chụp rất lớn, nên thử thêm vài cỡ nhỏ hơn
  for (const rong of [anh.width, 1200, 800, 500]) {
    if (rong > anh.width) continue;
    const a = rong === anh.width ? anh : thuNho(anh, rong);
    const kq = jsQR(new Uint8ClampedArray(a.data.buffer, a.data.byteOffset, a.data.length), a.width, a.height);
    if (kq?.data) return kq.data;
  }
  return null;
}
