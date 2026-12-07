import { listDocumentNumbers, getAllVouchers, getAllTransactions, openDatabase } from "../storage/indexeddb.js";

const $ = (s) => document.querySelector(s);
const digits = (s) => String(s ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const fa = (n) => new Intl.NumberFormat("fa-IR").format(Number(n) || 0);

let registry = [];
let query = "";
let typeFilter = "";

// شماره پیشنهادی مدرک بعدی: آخرین شماره عددی ثبت‌شده + ۱ (مثلاً ۳۶۹ → ۳۷۰)
function nextSuggestedNumber() {
  const numeric = registry.map((r) => Number(r.number)).filter((n) => Number.isFinite(n) && n > 0);
  return numeric.length ? Math.max(...numeric) + 1 : 1;
}

function refUrlFor(record) {
  if (record.refUrl) return record.refUrl;
  if (record.refId && String(record.refId).startsWith("daily-")) return "./daily-voucher.html?archive=" + encodeURIComponent(record.refId);
  return "";
}

async function load() {
  try {
    const [stored, vouchers, transactions] = await Promise.all([listDocumentNumbers(), getAllVouchers(), getAllTransactions()]);
    const seen = new Set();
    const rows = [];
    stored.forEach((r) => { seen.add(r.number); rows.push({ number: r.number, date: r.date, type: r.type, unit: r.unit, status: r.status || "ثبت‌شده", refUrl: refUrlFor(r), refId: r.refId }); });
    vouchers.forEach((v) => {
      const number = String(v.voucherNumber || "").trim();
      if (!/^\d+$/.test(digits(number)) || seen.has(digits(number))) return;
      seen.add(digits(number));
      rows.push({ number: digits(number), date: v.date, type: "حواله", unit: v.destination, status: v.status === "cancelled" ? "ابطال‌شده" : v.status === "issued" ? "ثبت‌شده" : "پیش‌نویس", refUrl: "./daily-voucher.html?archive=" + encodeURIComponent(v.id), refId: "v" + v.id });
    });
    transactions.forEach((t) => {
      const number = digits(String(t.documentNumber || "").trim());
      if (!/^\d+$/.test(number) || seen.has(number)) return;
      seen.add(number);
      rows.push({ number, date: t.date, type: "گردش کارت (" + (t.type === "in" ? "دریافت" : "واگذاری") + ")", unit: t.section, status: t.voided ? "ابطال‌شده" : "ثبت‌شده", refUrl: "./card.html?id=" + encodeURIComponent(t.productId), refId: "t" + t.id });
    });
    rows.sort((a, b) => Number(b.number) - Number(a.number));
    registry = rows;
  } catch (error) {
    console.error(error);
    registry = [];
    $("#count-note").textContent = "خطا در خواندن پایگاه داده: " + (error.message || "");
  }
  render();
}

function render() {
  const body = $("#doc-body");
  body.replaceChildren();
  const q = query.trim();
  const rows = registry.filter((r) => {
    if (typeFilter && r.type !== typeFilter) return false;
    return !q || [r.number, r.date, r.type, r.unit, r.status].some((v) => String(v || "").includes(q));
  });
  rows.forEach((r) => {
    const tr = document.createElement("tr");
    const numTd = document.createElement("td");
    numTd.className = "num";
    numTd.textContent = fa(Number(r.number));
    tr.append(numTd);
    [r.date || "—", r.type || "—", r.unit || "—"].forEach((v) => { const td = document.createElement("td"); td.textContent = v; tr.append(td); });
    const statusTd = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "badge " + (r.status === "ابطال‌شده" ? "cancelled" : "ok");
    badge.textContent = r.status || "ثبت‌شده";
    statusTd.append(badge);
    tr.append(statusTd);
    const linkTd = document.createElement("td");
    if (r.refUrl) {
      const a = document.createElement("a");
      a.className = "vlink";
      a.href = r.refUrl;
      a.textContent = "مشاهده سند";
      linkTd.append(a);
    } else linkTd.textContent = "—";
    tr.append(linkTd);
    body.append(tr);
  });
  if (!rows.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6;
    td.className = "empty";
    td.textContent = q ? "موردی با این جستجو پیدا نشد." : "هنوز شماره مدرکی ثبت نشده است. با صدور حواله روزانه یا ثبت گردش کارت، شماره‌ها اینجا جمع می‌شوند.";
    tr.append(td);
    body.append(tr);
  }
  $("#count-note").textContent = fa(registry.length) + " شماره مدرک ثبت‌شده در کل سامانه — ظرفیت نامحدود";
  // شماره پیشنهادی بعدی + فیلتر نوع سند + دکمه چاپ — دفتر مرکزی مشترک همه عملیات حسابداری
  let chip = $("#next-number-chip");
  if (!chip) {
    chip = document.createElement("span");
    chip.id = "next-number-chip";
    chip.className = "page-hero-date";
    chip.title = "دفتر مرکزی شماره مدرک — مشترک بین حواله، رسید دریافت، قبض واگذاری، خریداری از شهر و اسناد خواربار و پوشاک";
    const search = $("#doc-search");
    if (search && search.parentElement) search.parentElement.append(chip);
  }
  chip.textContent = "شماره پیشنهادی مدرک بعدی: " + fa(nextSuggestedNumber());
  const search = $("#doc-search");
  if (search && !$("#doc-type-filter")) {
    const filter = document.createElement("select");
    filter.id = "doc-type-filter";
    filter.className = "tool-select";
    filter.setAttribute("aria-label", "فیلتر بر اساس نوع سند");
    filter.add(new Option("همه انواع سند", ""));
    [...new Set(registry.map((r) => r.type).filter(Boolean))].sort().forEach((type) => filter.add(new Option(type, type)));
    filter.value = typeFilter;
    filter.addEventListener("change", () => { typeFilter = filter.value; render(); });
    search.after(filter);
    const printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.className = "btn btn-outline";
    printBtn.id = "doc-print-btn";
    printBtn.textContent = "🖨 چاپ دفتر";
    printBtn.addEventListener("click", () => window.print());
    filter.after(printBtn);
  }
}

$("#doc-search").addEventListener("input", (e) => { query = e.target.value; render(); });
load();
