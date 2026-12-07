// صفحه «تاریخچه تغییرات» — جستجو و فیلتر بر اساس تاریخ، کاربر، بخش، نوع عملیات و شماره مدرک؛
// خروجی CSV/Excel و چاپ. داده‌ها فقط خوانده می‌شوند (سابقه ممیزی قابل ویرایش نیست).
import { listAuditEntries } from "../storage/indexeddb.js";
import { getAccountantName, setAccountantName } from "../storage/auditLog.js";
import { jalaliInputToISO } from "../services/inventory.js";
import { attachDatePicker } from "../utils/persianDatePicker.js";
import { showFlash } from "../components/flash.js";

const $ = (s) => document.querySelector(s);
const digits = (s) => String(s ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const fa = (n) => new Intl.NumberFormat("fa-IR").format(Number(n) || 0);
let rows = [];

document.querySelectorAll("[data-jdate]").forEach(attachDatePicker);

$("#accountant-name").value = getAccountantName();
$("#save-accountant").addEventListener("click", () => {
  setAccountantName($("#accountant-name").value);
  showFlash("نام حسابدار فعال ذخیره شد؛ از این پس در تاریخچه تغییرات با همین نام ثبت می‌شود.", "success");
});

async function load() {
  try {
    rows = (await listAuditEntries()) || [];
    rows.sort((a, b) => String(b.ts || "").localeCompare(String(a.ts || "")));
    fillFilters();
    render();
  } catch (error) {
    showFlash("خواندن تاریخچه تغییرات ناموفق بود: " + (error?.message || error), "error");
  }
}
function fillFilters() {
  const sections = [...new Set(rows.map((r) => r.section).filter(Boolean))].sort();
  const accountants = [...new Set(rows.map((r) => r.accountant || r.operator).filter(Boolean))].sort();
  $("#f-section").innerHTML = '<option value="">همه بخش‌ها</option>' + sections.map((x) => `<option>${x}</option>`).join("");
  $("#f-accountant").innerHTML = '<option value="">همه حسابداران</option>' + accountants.map((x) => `<option>${x}</option>`).join("");
}
function filtered() {
  const from = digits($("#f-from").value), to = digits($("#f-to").value);
  const fromIso = jalaliInputToISO(from), toIso = jalaliInputToISO(to);
  const section = $("#f-section").value.trim(), accountant = $("#f-accountant").value.trim();
  const op = $("#f-op").value.trim(), doc = digits($("#f-doc").value).trim();
  const q = $("#f-q").value.trim().toLocaleLowerCase("fa");
  return rows.filter((r) => {
    if (fromIso && String(r.ts || "") < fromIso) return false;
    if (toIso && String(r.ts || "").slice(0, 10) > toIso) return false;
    if (section && r.section !== section) return false;
    if (accountant && (r.accountant || r.operator) !== accountant) return false;
    if (op && !String(r.op || "").includes(op.replace(" (سند معکوس)", ""))) return false;
    if (doc && digits(r.docNumber || "") !== doc) return false;
    if (q) {
      const hay = [r.section, r.page, r.op, r.record, r.field, r.oldValue, r.newValue, r.detail].join(" ").toLocaleLowerCase("fa");
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
function render() {
  const list = filtered();
  const body = $("#audit-body");
  body.replaceChildren();
  list.forEach((r) => {
    const tr = document.createElement("tr");
    const time = document.createElement("td");
    time.textContent = r.tsFa || String(r.ts || "").replace("T", " ").slice(0, 19);
    tr.append(time);
    const opCell = document.createElement("td");
    opCell.textContent = r.accountant || r.operator || "—";
    tr.append(opCell);
    const sec = document.createElement("td");
    sec.textContent = r.section || "—";
    tr.append(sec);
    const op = document.createElement("td");
    op.innerHTML = `<span class="op-pill op-${(r.op || "ویرایش").split(" ")[0]}">${r.op || "ویرایش"}</span>`;
    tr.append(op);
    const rec = document.createElement("td");
    rec.textContent = r.record || "—";
    tr.append(rec);
    const fld = document.createElement("td");
    fld.textContent = r.field || "—";
    tr.append(fld);
    const oldV = document.createElement("td");
    oldV.className = "mono";
    oldV.textContent = r.oldValue || "";
    tr.append(oldV);
    const newV = document.createElement("td");
    newV.className = "mono";
    newV.textContent = r.newValue || "";
    tr.append(newV);
    const doc = document.createElement("td");
    doc.textContent = r.docNumber ? fa(Number(r.docNumber)) : "";
    tr.append(doc);
    const ok = document.createElement("td");
    ok.innerHTML = `<span class="ok-badge ok-${r.ok === 0 ? "0" : "1"}">${r.ok === 0 ? "ناموفق" : "موفق"}</span>` + (r.detail ? `<div class="mono">${r.detail}</div>` : "");
    tr.append(ok);
    body.append(tr);
  });
  if (!list.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 10;
    td.style.cssText = "text-align:center;padding:26px;color:#52606d";
    td.textContent = "تغییری مطابق فیلترهای فعلی یافت نشد؛ با ویرایش هر بخش، ردیف‌های تاریخچه به‌صورت خودکار در همین صفحه ثبت می‌شوند.";
    tr.append(td);
    body.append(tr);
  }
  $("#audit-count").textContent = `${fa(list.length)} ردیف از ${fa(rows.length)} ردیف ثبت‌شده`;
}

["f-from", "f-to", "f-section", "f-accountant", "f-op", "f-doc", "f-q"].forEach((id) => {
  document.getElementById(id).addEventListener("input", render);
  document.getElementById(id).addEventListener("change", render);
});
$("#btn-refresh").addEventListener("click", load);
$("#btn-print").addEventListener("click", () => window.print());
$("#btn-csv").addEventListener("click", () => {
  const list = filtered();
  const header = ["زمان", "حسابدار", "بخش", "صفحه", "عملیات", "رکورد", "فیلد", "مقدار قبلی", "مقدار جدید", "شماره مدرک", "نتیجه", "جزئیات"];
  const esc = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const lines = [header.map(esc).join(",")].concat(list.map((r) => [r.tsFa || r.ts, r.accountant || r.operator, r.section, r.page, r.op, r.record, r.field, r.oldValue, r.newValue, r.docNumber, r.ok === 0 ? "ناموفق" : "موفق", r.detail].map(esc).join(",")));
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "تاریخچه-تغییرات-" + new Intl.DateTimeFormat("fa-IR", { dateStyle: "short" }).format(new Date()).replace(/\//g, "-") + ".csv";
  a.click();
  URL.revokeObjectURL(a.href);
  showFlash(`خروجی CSV با ${fa(list.length)} ردیف آماده شد (قابل بازکردن در Excel).`, "success");
});

load();
