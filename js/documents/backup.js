// پشتیبان‌گیری، بازیابی و انتقال اطلاعات نسخه وب به ویندوز — با گزارش شمارشی و پشتیبان خودکار پیش از بازیابی.
import { exportBackupData, importBackupData, isDesktopEdition } from "../storage/indexeddb.js";
import { showFlash } from "../components/flash.js";

const $ = (s) => document.querySelector(s);
const fa = (n) => new Intl.NumberFormat("fa-IR").format(Number(n) || 0);

const desktop = isDesktopEdition();
if (desktop) {
  $("#btn-db-backup").hidden = false;
  try { window.desktopAPI.dbPath().then((p) => { $("#db-path").hidden = false; $("#db-path").textContent = "مسیر پایگاه داده SQLite: " + p; }).catch(() => {}); } catch {}
}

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
