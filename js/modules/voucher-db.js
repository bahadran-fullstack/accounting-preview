import { productCatalog } from "../data/productCatalog.js";
import {
  getAllProducts,
  getAllVouchers,
  getVoucher,
  createVoucher,
  updateVoucher,
  issueVoucher as issueStoredVoucher,
  cancelVoucher,
  getProductIdsHavingTransactions,
} from "../storage/indexeddb.js";

export { getAllVouchers, getVoucher, createVoucher, updateVoucher, cancelVoucher };

export async function issueVoucher(id) {
  // نقشهٔ موجودی افتتاحیه فقط برای کارت‌هایی ساخته می‌شود که «هیچ گردش فعالی ندارند»؛
  // کارت دارای گردش، افتتاحیه را داخل همان تاریخچه دارد و تزریق مجدد با مقادیر
  // کهنهٔ فیلد stock/initialStock (که با دریافت‌های بعدی به‌روز نمی‌شوند) ممنوع است.
  // این اختلاف، ریشهٔ اصلی خطای کاذب «کمبود موجودی پس از ثبت دریافت» بود.
  const [stored, havingRows] = await Promise.all([getAllProducts(), getProductIdsHavingTransactions()]);
  const opening = Object.fromEntries((productCatalog || []).map((item) => [Number(item.id), Number(item.stock || 0)]));
  stored.forEach((item) => {
    const pid = Number(item.id);
    if (!Number.isInteger(pid) || pid <= 0) return;
    const initial = Number(item.initialStock);
    opening[pid] = initial > 0 ? initial : (Number(item.stock) || 0);
  });
  (havingRows instanceof Set ? [...havingRows] : [...(havingRows || [])]).forEach((pid) => {
    opening[Number(pid)] = 0;
  });
  return issueStoredVoucher(id, opening);
}
