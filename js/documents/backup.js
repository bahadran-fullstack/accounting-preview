// پشتیبان‌گیری، بازیابی و انتقال اطلاعات نسخه وب به ویندوز — با گزارش شمارشی و پشتیبان خودکار پیش از بازیابی.
import { exportBackupData, importBackupData, isDesktopEdition } from "../storage/indexeddb.js";
import { showFlash } from "../components/flash.js";

const $ = (s) => document.querySelector(s);
const fa = (n) => new Intl.NumberFormat("fa-IR").format(Number(n) || 0);


function buildExportRows(payload) {
  const rows = [["بخش","شناسه","تاریخ","شماره مدرک","نام / شرح","نوع","مقدار","واحد","وضعیت"]];
  (payload.products || []).forEach((p) => rows.push(["کارت کالا",p.id || p.productId || "",p.date || "",p.documentNumber || "",p.name || p.productName || "", "",p.balance ?? p.initialStock ?? "",p.unit || "",p.reserved ? "ذخیره" : "فعال"]));
  (payload.transactions || []).forEach((t) => rows.push(["گردش کارت",t.id || "",t.date || "",t.documentNumber || t.doc || "",t.productName || t.description || t.desc || "",t.type === "in" ? "دریافتی" : "واگذاری",t.amount ?? "",t.unit || "",t.status || (t.voided ? "باطل‌شده" : "ثبت‌شده")]));
  (payload.vouchers || []).forEach((v) => rows.push(["حواله",v.id || "",v.date || "",v.voucherNumber || v.number || "",v.destination || v.unit || "", "حواله",Array.isArray(v.items) ? v.items.length : "", "",v.status || ""]));
  (payload.cards || []).forEach((card) => rows.push(["کارت ذخیره",card.id || "",card.date || "",card.documentNumber || "",card.name || card.title || "", "",card.balance ?? "",card.unit || "",card.status || ""]));
  (Array.isArray(payload.documentNumbers) ? payload.documentNumbers : []).forEach((d) => rows.push(["شماره مدرک",d.id || "",d.date || "",d.number || "",d.type || d.title || "", "", "", "",d.status || ""]));
  (payload.auditLog || []).forEach((a) => rows.push(["تاریخچه تغییرات",a.id || "",a.tsFa || a.ts || "",a.docNumber || "",a.record || a.section || "",a.op || "",a.newValue || "",a.accountant || a.operator || "",a.ok === 0 ? "ناموفق" : "موفق"]));
  Object.entries(payload.forms || {}).forEach(([key, value]) => rows.push(["فرم و برنامه", "", "", "", key, "داده ذخیره‌شده", value, "", ""]));
  return rows;
}
function csvCell(value) {
  const text = String(value ?? "");
  return '"' + text.replace(/"/g, '""') + '"';
}
function downloadCsv(rows) {
  const csv = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "گزارش-اکسل-حسابداری-" + new Date().toISOString().slice(0,10) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function htmlEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function printPdfReport(rows, win) {
  const body = rows.map((row) => "<tr>" + row.map((cell) => "<td>" + htmlEscape(cell) + "</td>").join("") + "</tr>").join("");
  win.document.open();
  win.document.write('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>گزارش پشتیبان حسابداری</title><style>@page{size:A4 landscape;margin:10mm}body{font-family:Tahoma,sans-serif;color:#183746}h1{font-size:18px}p{font-size:11px;color:#526b76}table{width:100%;border-collapse:collapse;font-size:9px}th,td{border:1px solid #aebfc7;padding:5px;text-align:right}th{background:#eaf3f3}thead{display:table-header-group}tr{break-inside:avoid}</style><h1>گزارش پشتیبان سامانه حسابداری سررشته‌داری</h1><p>تاریخ تهیه: '+htmlEscape(new Date().toLocaleString("fa-IR"))+' · این گزارش برای چاپ یا ذخیره به‌صورت PDF آماده شده است.</p><table><thead><tr>'+rows[0].map((x)=>"<th>"+htmlEscape(x)+"</th>").join("")+'</tr></thead><tbody>'+body.slice(body.indexOf("</tr>")+5)+'</tbody></table></html>');
  win.document.close();
  setTimeout(() => { win.focus(); win.print(); }, 500);
}

const desktop = isDesktopEdition();
if (desktop) {
  $("#btn-db-backup").hidden = false;
  try { window.desktopAPI.dbPath().then((p) => { $("#db-path").hidden = false; $("#db-path").textContent = "مسیر پایگاه داده SQLite: " + p; }).catch(() => {}); } catch {}
}


$("#btn-export-excel").addEventListener("click", async () => {
  try {
    const payload = await exportBackupData();
    downloadCsv(buildExportRows(payload));
    showFlash("گزارش سازگار با Excel دریافت شد.", "success");
  } catch (error) { showFlash("خروجی Excel ناموفق بود: " + (error?.message || error), "error"); }
});
$("#btn-export-pdf").addEventListener("click", async () => {
  const win = window.open("", "_blank");
  if (!win) { showFlash("برای تهیه PDF، بازشدن پنجره جدید را در مرورگر مجاز کنید.", "error"); return; }
  try {
    const payload = await exportBackupData();
    printPdfReport(buildExportRows(payload), win);
  } catch (error) { win.close(); showFlash("تهیه PDF ناموفق بود: " + (error?.message || error), "error"); }
});

$("#btn-export").addEventListener("click", async () => {
  try {
    showFlash("در حال آماده‌سازی پشتیبان کامل…", "success", 1500);
    const payload = await exportBackupData();
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "accounting-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
    showFlash("فایل پشتیبان کامل دریافت شد؛ آن را در محل امن نگه دارید.", "success");
  } catch (error) {
    showFlash("تهیه پشتیبان ناموفق بود: " + (error?.message || error), "error");
  }
});
$("#btn-db-backup").addEventListener("click", async () => {
  try {
    const path = await window.desktopAPI.backupDatabase();
    showFlash("نسخه پشتیبان فایل SQLite در مسیر زیر ذخیره شد:\n" + path, "success");
    $("#db-path").hidden = false;
    $("#db-path").textContent = "پشتیبان: " + path;
  } catch (error) {
    showFlash("تهیه نسخه پشتیبان SQLite ناموفق بود: " + (error?.message || error), "error");
  }
});
$("#btn-restore").addEventListener("click", async () => {
  const fileInput = $("#restore-file");
  if (!fileInput.files || !fileInput.files[0]) { showFlash("ابتدا فایل پشتیبان را انتخاب کنید.", "error"); return; }
  if (!window.confirm("بازیابی اطلاعات انجام شود؟ رکوردهای تکراری وارد نمی‌شوند و پیش از بازیابی، پشتیبان خودکار گرفته می‌شود.")) return;
  try {
    const text = await fileInput.files[0].text();
    const payload = JSON.parse(text);
    // پشتیبان خودکار از وضعیت فعلی پیش از بازیابی
    try {
      const current = await exportBackupData();
      const blob = new Blob([JSON.stringify(current)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "accounting-before-restore-" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".json";
      a.click();
      URL.revokeObjectURL(a.href);
      if (!desktop) await new Promise((r) => setTimeout(r, 600));
    } catch (_) {}
    if (desktop) { try { await window.desktopAPI.backupDatabase(); } catch (_) {} }
    const report = await importBackupData(payload);
    renderReport(report);
    showFlash("بازیابی کامل شد؛ گزارش شمارشی در پایین صفحه نمایش داده شد.", "success");
  } catch (error) {
    showFlash("بازیابی ناموفق بود؛ اطلاعات فعلی دست‌نخورده باقی ماند: " + (error?.message || error), "error");
  }
});
function renderReport(report) {
  const host = $("#restore-report");
  host.style.display = "block";
  const rows = [];
  const sections = [["products", "کارت‌های حسابداری"], ["transactions", "گردش‌های کارت‌ها"], ["cards", "کارت‌های ذخیره‌شده"], ["vouchers", "حواله‌ها"], ["documentNumbers", "شماره مدارک"], ["auditLog", "تاریخچه تغییرات"]];
  sections.forEach(([key, label]) => {
    const r = report[key] || {};
    rows.push(`<tr><td>${label}</td><td>${fa(r.added || 0)}</td><td>${fa(r.skipped || 0)}</td><td>${fa(r.failed || 0)}</td><td>${fa(report.totalsAfter?.[key] || 0)}</td></tr>`);
  });
  const forms = report.forms || {};
  const formRows = Object.entries(forms).map(([k, v]) => `<tr><td>فرم: ${k}</td><td>${v.written ? fa(1) : "۰"}</td><td>${v.written ? "۰" : fa(1)}</td><td>۰</td><td>—</td></tr>`).join("");
  host.innerHTML = `<strong>گزارش نتیجه انتقال</strong><table><thead><tr><th>بخش</th><th>واردشده</th><th>تکراری (نادیده)</th><th>ناموفق</th><th>جمع پس از انتقال</th></tr></thead><tbody>${rows.join("")}${formRows}</tbody></table>` +
    (report.errors?.length ? `<p style="color:#b02a2a">خطاها: ${report.errors.map((e) => String(e)).join("؛ ")}</p>` : "");
}
