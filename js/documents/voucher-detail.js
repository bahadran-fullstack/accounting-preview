import { getVoucher, issueVoucher, cancelVoucher } from "../modules/voucher-db.js";
import { formatAmount, formatOperationDate } from "../services/inventory.js";
const $ = (selector) => document.querySelector(selector);
const id = Number(new URLSearchParams(location.search).get("id"));
let voucher = null;
function show(message) { $("#voucher-message").textContent = message; }
async function refresh() {
  voucher = await getVoucher(id);
  if (!voucher) throw new Error("حواله موردنظر پیدا نشد.");
  document.title = `حواله ${voucher.voucherNumber} | سامانه حسابداری`;
  $("#voucher-title").textContent = `حواله شماره ${voucher.voucherNumber}`;
  $("#voucher-subtitle").textContent = voucher.notes || "—";
  const status = $("#voucher-status"); status.className = `status-pill ${voucher.status}`;
  status.textContent = voucher.status === "issued" ? "ثبت نهایی" : voucher.status === "cancelled" ? "باطل‌شده" : "پیش‌نویس";
  const meta = $("#voucher-meta"); meta.replaceChildren();
  [["تاریخ", formatOperationDate(voucher.date)], ["مقصد", voucher.destination], ["تعداد اقلام", formatAmount(voucher.items.length,0)], ["زمان ایجاد", voucher.createdAt ? new Date(voucher.createdAt).toLocaleString("fa-IR") : "—"]].forEach(([label,value]) => {
    const box=document.createElement("div"), small=document.createElement("small"), strong=document.createElement("strong");
    small.textContent=label; strong.textContent=value || "—"; box.append(small,strong); meta.append(box);
  });
  const body=$("#voucher-detail-items"); body.replaceChildren();
  voucher.items.forEach((item) => {
    const tr=document.createElement("tr");
    [item.productId,item.productName,formatAmount(item.quantity),item.unit,item.notes || "—"].forEach((value)=>{const td=document.createElement("td");td.textContent=value;tr.append(td);});
    body.append(tr);
  });
  $("#issue-voucher").hidden = voucher.status !== "draft";
  $("#cancel-voucher").hidden = voucher.status === "cancelled";
}
$("#issue-voucher").addEventListener("click", async () => {
  if (!confirm("ثبت نهایی حواله، گردش خروجی برای تمام اقلام ایجاد می‌کند. در صورت کسری موجودی، هیچ بخشی ثبت نخواهد شد. ادامه می‌دهید؟")) return;
  try { await issueVoucher(id); await refresh(); show("حواله ثبت نهایی شد و گردش‌های خروجی به کارت کالاها افزوده شدند."); }
  catch (error) { show(error.message || "ثبت نهایی حواله ناموفق بود."); }
});
$("#cancel-voucher").addEventListener("click", async () => {
  const reason = prompt("علت ابطال حواله را وارد کنید:", "اصلاح حواله");
  if (reason === null) return;
  if (!reason.trim()) { show("ثبت علت ابطال الزامی است."); return; }
  if (!confirm("حواله با حفظ سوابق باطل می‌شود و گردش‌های مرتبط از موجودی خارج خواهند شد. ادامه می‌دهید؟")) return;
  try { await cancelVoucher(id, reason.trim()); await refresh(); show("حواله با حفظ سوابق باطل شد."); }
  catch (error) { show(error.message || "ابطال حواله ناموفق بود."); }
});
$("#print-voucher").addEventListener("click", () => window.print());
if (!Number.isSafeInteger(id) || id <= 0) show("شناسه حواله در نشانی صفحه معتبر نیست.");
else refresh().catch((error) => show(error.message));
