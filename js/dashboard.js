// داشبورد مدیریتی — همه اعداد از پایگاه داده واقعی (IndexedDB/SQLite) خوانده می‌شوند؛
// هیچ عدد ساختگی یا از کاتالوگ قدیمی foodProducts نمایش داده نمی‌شود.
import { getInventoryOverview } from "./services/inventory.js";

const toFa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const formatNumber = (n) => toFa(Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","));
const todayFa = () => new Intl.DateTimeFormat("fa-IR").format(new Date());

// کلید ماه شمسی از تاریخ ردیف (شمسی یا میلادی → ماه شمسی تقریبی از تبدیل)
function jalaliMonthKey(row) {
  const raw = String(row.date || row.createdAt || "");
  const jalali = raw.match(/^(\d{3,4})[\/-](\d{1,2})/);
  if (jalali) return `${Number(jalali[1])}/${String(Number(jalali[2])).padStart(2, "0")}`;
  const g = new Date(raw);
  if (!Number.isNaN(g.getTime())) {
    const fmt = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric" });
    const parts = fmt.formatToParts(g);
    const y = parts.find((p) => p.type === "year")?.value?.replace(/\D/g, "") || "";
    const m = parts.find((p) => p.type === "month")?.value?.replace(/\D/g, "") || "";
    if (y && m) return `${Number(y)}/${String(Number(m)).padStart(2, "0")}`;
  }
  return null;
}

function drawMonthlyChart(transactions) {
  const canvas = document.getElementById("monthlyChart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const keys = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const fmt = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric" });
    const parts = fmt.formatToParts(d);
    const y = Number(parts.find((p) => p.type === "year")?.value?.replace(/\D/g, ""));
    const m = Number(parts.find((p) => p.type === "month")?.value?.replace(/\D/g, ""));
    keys.push(`${y}/${String(m).padStart(2, "0")}`);
  }
  const months = Object.fromEntries(keys.map((k) => [k, 0]));
  transactions.forEach((t) => {
    const k = jalaliMonthKey(t);
    if (k && k in months) months[k] += t.type === "in" ? Number(t.amount) || 0 : -(Number(t.amount) || 0);
  });
  const max = Math.max(...Object.values(months).map(Math.abs)) || 1;
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  keys.forEach((k, i) => {
    const val = months[k];
    const barH = Math.abs(val) === 0 ? 0 : Math.max(3, (Math.abs(val) / max) * (h - 34));
    ctx.fillStyle = val >= 0 ? "#0e8467" : "#c45a5a";
    const x = i * (w / keys.length) + 14;
    ctx.fillRect(x, h - barH - 16, Math.min(34, w / keys.length - 28), barH);
    ctx.fillStyle = "#647985";
    ctx.font = "11px Vazirmatn, Tahoma";
    ctx.textAlign = "center";
    ctx.fillText(k.split("/")[1], x + Math.min(34, w / keys.length - 28) / 2, h - 2);
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  const dateEl = document.getElementById("dashboardDate");
  if (dateEl) dateEl.textContent = todayFa();
  try {
    const overview = await getInventoryOverview();
    const active = overview.products.filter((p) => !p.archived);
    document.getElementById("kpiProducts").textContent = toFa(active.length);
    document.getElementById("kpiTransactions").textContent = toFa(overview.stats.activeTransactions);
    document.getElementById("kpiIn").textContent = formatNumber(overview.products.reduce((s, p) => s + (Number(p.totalIn) || 0), 0));
    document.getElementById("kpiOut").textContent = formatNumber(overview.products.reduce((s, p) => s + (Number(p.totalOut) || 0), 0));
    document.getElementById("kpiStock").textContent = formatNumber(overview.products.reduce((s, p) => s + (Number(p.balance) || 0), 0));
    renderLastTransactions(overview.transactions);
    drawMonthlyChart(overview.transactions.filter((t) => !t.voided && t.status !== "voided" && !t.demo));
  } catch (error) {
    console.error("داشبورد", error);
    const tbody = document.getElementById("lastTransactions");
    if (tbody) tbody.innerHTML = `<tr><td colspan="4">خواندن داده‌ها ناموفق بود: ${error.message || "خطای ناشناخته"}</td></tr>`;
  }
});

function renderLastTransactions(data) {
  const tbody = document.getElementById("lastTransactions");
  if (!tbody) return;
  tbody.replaceChildren();
  const rows = data
    .filter((t) => !t.voided && t.status !== "voided" && !t.demo)
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
    .slice(0, 10);
  if (!rows.length) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td colspan="4">هنوز عملیاتی ثبت نشده است.</td>`;
    tbody.appendChild(tr);
    return;
  }
  rows.forEach((t) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${t.productName || ("کارت " + t.productId)}</td>
      <td>${t.type === "in" ? "دریافتی" : "واگذاری"}</td>
      <td>${formatNumber(t.amount)}</td>
      <td>${t.date || todayFa()}</td>
    `;
    tbody.appendChild(tr);
  });
}
