import { productCatalog } from "../data/productCatalog.js";
import {
  getAllProducts,
  getAllVouchers,
  getVoucher,
  createVoucher,
  updateVoucher,
  issueVoucher as issueStoredVoucher,
  cancelVoucher,
} from "../storage/indexeddb.js";

export { getAllVouchers, getVoucher, createVoucher, updateVoucher, cancelVoucher };

export async function issueVoucher(id) {
  const stored = await getAllProducts();
  const opening = Object.fromEntries(productCatalog.map((item) => [Number(item.id), Number(item.stock || 0)]));
  stored.forEach((item) => { opening[Number(item.id)] = Number(item.initialStock ?? item.stock ?? 0); });
  return issueStoredVoucher(id, opening);
}
