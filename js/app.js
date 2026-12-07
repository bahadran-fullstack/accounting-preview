import { productCatalog, DEVELOPER_NAME } from "./data/productCatalog.js";
import {
  addTransaction,
  createProductUsingReserveSlot,
  ensureReserveSlots,
  getAllProducts,
  getAllTransactions,
  getAllVouchers,
  registerDocumentNumber,
} from "./storage/indexeddb.js";
import { formatAmount, getInventoryOverview, isoToJalaliInput, todayISO } from "./services/inventory.js";
import { normalizePersian } from "./utils/persianText.js";
import { showFlash } from "./components/flash.js";

const $ = (selector) => document.querySelector(selector);
const fa = (value) => String(value ?? "").replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

function toast(message, type = "success") {
  showFlash(message, type === "error" ? "error" : "success", type === "error" ? 12000 : 6000);
}

function jalaliMonthKey(value) {
  const normalised = String(value ?? "").replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
  const legacy = normalised.match(/^(\d{3,4})[\/-](\d{1,2})[\/-]\d{1,2}/);
  if (legacy && Number(legacy[1]) < 1700) return `${legacy[1]}/${String(Number(legacy[2])).padStart(2, "0")}`;
  try {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "2-digit" }).formatToParts(new Date(value));
    const v = Object.fromEntries(parts.map((x) => [x.type, x.value]));
    return `${v.year}/${v.month}`;
  } catch { return null; }
}
function jalaliMonthLabel(key) {
  const m = String(key || "").match(/(\d{3,4})\/(\d{1,2})/);
  if (!m) return key || "—";
  return `${JALALI_MONTHS[Number(m[2]) - 1] || ""} ${fa(m[1])}`;
}
function todayJalaliKey() {
  const key = jalaliMonthKey(todayISO());
  const day = new Intl.DateTimeFormat("en-US-u-ca-persian", { day: "2-digit" }).format(new Date());
  return `${key}/${String(day).replace(/\D/g, "")}`;
}
function rowDayKey(value) {
  const normalised = String(value ?? "").replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
  const legacy = normalised.match(/^(\d{3,4})[\/-](\d{1,2})[\/-](\d{1,2})/);
  if (legacy && Number(legacy[1]) < 1700) return `${legacy[1]}/${String(Number(legacy[2])).padStart(2, "0")}/${String(Number(legacy[3])).padStart(2, "0")}`;
  try {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
    const v = Object.fromEntries(parts.map((x) => [x.type, x.value]));
    return `${v.year}/${v.month}/${v.day}`;
  } catch { return null; }
}

function setText(selector, value) { const node = $(selector); if (node) node.textContent = value; }

async function refresh() {
  await ensureReserveSlots();
  const allProducts = await getAllProducts();
  const products = allProducts.filter((p) => !p.reserved);
  const realTx = (await getAllTransactions()).filter((t) => !t.demo);
  let vouchers = [];
  try { vouchers = await getAllVouchers(); } catch { vouchers = []; }

  const overview = await getInventoryOverview();
  const balances = new Map(overview.products.filter((p) => !p.reserved).map((p) => [Number(p.id), p]));

  const totalIn = realTx.reduce((sum, row) => sum + (row.type === "in" ? Number(row.amount) || 0 : 0), 0);
  const totalOut = realTx.reduce((sum, row) => sum + (row.type === "out" ? Number(row.amount) || 0 : 0), 0);
  const stockTotal = products.reduce((sum, p) => sum + (balances.get(Number(p.id))?.balance ?? 0), 0);
  const docNumbers = new Set(realTx.map((row) => String(row.documentNumber || "")).filter(Boolean));
  const issuedVouchers = vouchers.filter((v) => v.status === "issued").length;
  const todayKey = todayJalaliKey();
  const monthKey = String(todayKey).split("/").slice(0, 2).join("/");
  const todayTx = realTx.filter((row) => rowDayKey(row.date) === todayKey);
  const monthTx = realTx.filter((row) => String(rowDayKey(row.date) || "").startsWith(monthKey));

  setText("#stat-products", fa(products.length));
  setText("#stat-stock-total", formatAmount(stockTotal));
  setText("#stat-vouchers", fa(issuedVouchers));
  setText("#stat-docs", fa(docNumbers.size));
  setText("#stat-in", formatAmount(totalIn));
  setText("#stat-out", formatAmount(totalOut));
  setText("#stat-today", fa(todayTx.length));
  const lowItems = products.filter((p) => (balances.get(Number(p.id))?.balance ?? 0) <= 10);
  setText("#stat-low", fa(lowItems.length));

  renderLowStock(lowItems, balances);
  renderMonthlyChart(realTx);
  renderCategoryDonut(products);
  renderSummary(todayTx, monthTx, realTx.length);
  setText("#dashboard-updated", `آخرین به‌روزرسانی: ${isoToJalaliInput(todayISO())}`);
}

function renderLowStock(lowItems, balances) {
  const list = $("#low-stock-list");
  if (!list) return;
  list.replaceChildren();
  if (!lowItems.length) {
    const empty = document.createElement("p");
    empty.className = "panel-empty";
    empty.textContent = "همه کارت‌ها موجودی کافی دارند.";
    list.append(empty);
    return;
  }
  lowItems.slice(0, 12).forEach((product) => {
    const row = document.createElement("a");
    row.className = "low-stock-item";
    row.href = `./card.html?id=${encodeURIComponent(product.id)}`;
    const balance = balances.get(Number(product.id))?.balance ?? 0;
    row.innerHTML = `<strong>${product.name}</strong><span>موجودی: ${formatAmount(balance)} ${product.unit}</span>`;
    list.append(row);
  });
}

function renderCategoryDonut(products) {
  const host = $("#category-breakdown");
  if (!host) return;
  const counts = new Map();
  products.forEach((product) => {
    const category = String(product.category || "سایر").trim() || "سایر";
    counts.set(category, (counts.get(category) || 0) + 1);
  });
  const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, item) => sum + item[1], 0);
  if (!total) { host.textContent = "هنوز کارتی برای نمایش وجود ندارد."; return; }
  const colors = ["#167b72", "#3b82a0", "#7c6bb1", "#d18b42", "#4d9b70", "#c66b78", "#7b8b99", "#9b8a52"];
  let cursor = 0;
  const stops = entries.map(([name, count], index) => {
    const start = cursor;
    cursor += (count / total) * 100;
    return colors[index % colors.length] + " " + start.toFixed(2) + "% " + cursor.toFixed(2) + "%";
  });
  host.replaceChildren();
  const layout = document.createElement("div");
  layout.className = "category-chart";
  const donut = document.createElement("div");
  donut.className = "category-donut";
  donut.style.background = "conic-gradient(" + stops.join(",") + ")";
  const center = document.createElement("span");
  center.innerHTML = "<b>" + fa(total) + "</b><small>کارت فعال</small>";
  donut.append(center);
  const legend = document.createElement("div");
  legend.className = "category-legend";
  entries.forEach(([name, count], index) => {
    const row = document.createElement("div");
    const swatch = document.createElement("i");
    swatch.style.background = colors[index % colors.length];
    const label = document.createElement("span");
    label.textContent = name;
    const value = document.createElement("b");
    value.textContent = fa(count) + " · " + fa(Math.round(count / total * 100)) + "٪";
    row.append(swatch, label, value);
    legend.append(row);
  });
  layout.append(donut, legend);
  host.append(layout);
}

function renderMonthlyChart(realTx) {
  const host = $("#chart-monthly");
  if (!host) return;
  const keys = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 15);
    keys.push(jalaliMonthKey(d.toISOString()));
  }
  const data = keys.map((key) => {
    const rows = realTx.filter((row) => jalaliMonthKey(row.date) === key);
    return {
      key,
      label: jalaliMonthLabel(key),
      in: rows.reduce((sum, row) => sum + (row.type === "in" ? Number(row.amount) || 0 : 0), 0),
      out: rows.reduce((sum, row) => sum + (row.type === "out" ? Number(row.amount) || 0 : 0), 0),
    };
  });
  const max = Math.max(1, ...data.flatMap((d) => [d.in, d.out]));
  const width = 660, height = 230, barW = 26;
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "نمودار گردش دریافت و واگذاری ماهانه");
  svg.style.maxWidth = "100%";
  data.forEach((d, i) => {
    const groupX = 46 + i * ((width - 70) / data.length);
    const hIn = Math.round((d.in / max) * 140);
    const hOut = Math.round((d.out / max) * 140);
    const bar = (x, h, color, label, value) => {
      const rect = document.createElementNS(svgNS, "rect");
      rect.setAttribute("x", x); rect.setAttribute("y", 180 - h);
      rect.setAttribute("width", barW); rect.setAttribute("height", Math.max(h, 1));
      rect.setAttribute("fill", color); rect.setAttribute("rx", "4");
      const title = document.createElementNS(svgNS, "title");
      title.textContent = `${label}: ${formatAmount(value)}`;
      rect.append(title);
      svg.append(rect);
    };
    bar(groupX, hIn, "#2e9e7f", "دریافت", d.in);
    bar(groupX + barW + 6, hOut, "#d08b3c", "واگذاری", d.out);
    const text = document.createElementNS(svgNS, "text");
    text.setAttribute("x", groupX + barW + 3); text.setAttribute("y", 200);
    text.setAttribute("text-anchor", "middle"); text.setAttribute("font-size", "11");
    text.setAttribute("fill", "#42566a");
    text.textContent = d.label;
    svg.append(text);
    const valueText = document.createElementNS(svgNS, "text");
    valueText.setAttribute("x", groupX + barW + 3); valueText.setAttribute("y", 170 - Math.max(hIn, hOut));
    valueText.setAttribute("text-anchor", "middle"); valueText.setAttribute("font-size", "9");
    valueText.setAttribute("fill", "#6b7f92");
    valueText.textContent = formatAmount(Math.max(d.in, d.out));
    svg.append(valueText);
  });
  const legend = document.createElementNS(svgNS, "text");
  legend.setAttribute("x", 8); legend.setAttribute("y", 16);
  legend.setAttribute("font-size", "11"); legend.setAttribute("fill", "#2e9e7f");
  legend.textContent = "■ دریافت";
  const legend2 = legend.cloneNode(); legend2.setAttribute("x", 80); legend2.setAttribute("fill", "#d08b3c");
  legend2.textContent = "■ واگذاری";
  svg.append(legend, legend2);
  host.replaceChildren(svg);
}

function renderSummary(todayTx, monthTx, total) {
  const host = $("#summary-box");
  if (!host) return;
  const parts = [
    { label: "عملیات امروز", value: fa(todayTx.length) },
    { label: "عملیات این ماه", value: fa(monthTx.length) },
    { label: "مجموع عملیات واقعی", value: fa(total) },
  ];
  host.replaceChildren();
  parts.forEach((part) => {
    const item = document.createElement("div");
    item.className = "summary-item";
    item.innerHTML = `<strong>${part.value}</strong><span>${part.label}</span>`;
    host.append(item);
  });
}

// ---------- ایجاد کارت جدید (استفاده از ظرفیت کارت‌های آماده) ----------
function openProductDialog() {
  const dialog = $("#product-dialog");
  $("#product-form").reset();
  $("#product-opening").value = "0";
  dialog.showModal();
  $("#product-name").focus();
}
async function saveProduct(event) {
  event.preventDefault();
  const button = $("#save-product-btn");
  const form = event.currentTarget;
  const data = new FormData(form);
  const product = {
    name: String(data.get("name") || "").trim(),
    category: String(data.get("category") || "").trim(),
    unit: String(data.get("unit") || "").trim(),
    initialStock: Number(data.get("initialStock") || 0),
  };
  if (!product.name || !product.category || !product.unit || !Number.isFinite(product.initialStock) || product.initialStock < 0) {
    toast("اطلاعات کالا را کامل و صحیح وارد کنید.", "error");
    return;
  }
  const existing = (await getAllProducts()).filter((p) => !p.reserved);
  if (existing.some((item) => normalizePersian(item.name) === normalizePersian(product.name))) {
    toast("کالایی با این نام قبلاً ثبت شده است.", "error");
    return;
  }
  button.disabled = true;
  button.textContent = "در حال ثبت…";
  try {
    const created = await createProductUsingReserveSlot(product);
    if (product.initialStock > 0) {
      const openingNumber = "9" + String(created.id).padStart(3, "0");
      await addTransaction({
        productId: created.id, date: todayISO(), documentNumber: openingNumber,
        section: "انبار اصلی", type: "in", amount: product.initialStock,
        description: "موجودی افتتاحیه هنگام تعریف کالا",
      });
      try {
        await registerDocumentNumber({ number: openingNumber, date: todayISO(), type: "موجودی افتتاحیه", unit: "انبار اصلی", refId: "tx-opening-" + created.id, note: "افتتاحیه کارت " + created.name });
      } catch (registryError) { console.warn(registryError); }
    }
    $("#product-dialog").close();
    await refresh();
    toast(`کارت «${created.name}» با شماره ${created.id} ساخته شد (آفلاین و پایدار).`);
  } catch (error) {
    console.error(error);
    toast(error.message || "ثبت کارت انجام نشد.", "error");
  } finally {
    button.disabled = false;
    button.textContent = "ثبت کالا";
  }
}

async function backup() {
  try {
    const [products, transactions, vouchers] = await Promise.all([getAllProducts(), getAllTransactions(), getAllVouchers().catch(() => [])]);
    const localKeys = {};
    ["accounting-weekly-plans-by-season-v1", "accounting-daily-voucher-form-v3", "accounting-daily-voucher-archive-v1", "accounting-qaete-shomari-v1"].forEach((key) => {
      const value = localStorage.getItem(key);
      if (value) localKeys[key] = value;
    });
    const backupData = {
      application: "Accounting System",
      formatVersion: 2,
      exportedAt: new Date().toISOString(),
      developer: DEVELOPER_NAME,
      catalog: productCatalog,
      products, transactions, vouchers,
      localStorage: localKeys,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `accounting-backup-${todayISO()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast("فایل پشتیبان دانلود شد. آن را در محل امن نگهداری کنید.");
  } catch (error) {
    console.error(error);
    toast("تهیه نسخه پشتیبان انجام نشد.", "error");
  }
}

$("#new-product-btn")?.addEventListener("click", openProductDialog);
$("#quick-add-product")?.addEventListener("click", openProductDialog);
$("#quick-backup")?.addEventListener("click", backup);
$("#product-form")?.addEventListener("submit", saveProduct);
$("#close-product-dialog")?.addEventListener("click", () => $("#product-dialog").close());
$("#cancel-product-dialog")?.addEventListener("click", () => $("#product-dialog").close());
$("#backup-btn")?.addEventListener("click", backup);
document.querySelectorAll("[data-developer]").forEach((node) => { node.textContent = DEVELOPER_NAME; });
document.querySelector("#menu-toggle")?.addEventListener("click", () => {
  const nav = document.querySelector("#right-menu"), button = document.querySelector("#menu-toggle");
  const closed = nav.hidden; nav.hidden = !closed;
  button.setAttribute("aria-expanded", String(closed));
  button.querySelector("span").textContent = closed ? "−" : "+";
});
if (new URLSearchParams(location.search).get("add") === "1") openProductDialog();

refresh().catch((error) => {
  console.error("Dashboard failed to load:", error);
  toast(error.message || "خطا در راه‌اندازی پایگاه داده.", "error");
});
