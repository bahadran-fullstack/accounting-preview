import { productCatalog } from "../data/productCatalog.js";
import { beforePersist } from "../storage/auditLog.js";
import { normalizePersian } from "../utils/persianText.js";
import {
  createVoucher,
  cancelVoucher,
  reissueVoucherWithItems,
  registerDocumentNumber,
  updateDocumentNumberStatus,
  normalizeDocumentNumber,
  isDocumentNumberTaken,
} from "../storage/indexeddb.js";
import { issueVoucher } from "../modules/voucher-db.js";
import { resolvePlanSource } from "../services/planSource.js";
import { getTransactionsByProduct } from "../storage/indexeddb.js";
import { showFlash } from "../components/flash.js";
import { faDigits, attachPersianNumberInput } from "../utils/persianInput.js";
import { attachDatePicker } from "../utils/persianDatePicker.js";

const STORE_KEY = "accounting-weekly-plans-by-season-v1";
const LEGACY_WEEKLY_KEY = "accounting-weekly-plan-fa-v2";
const KEY = "accounting-daily-voucher-form-v3";
const ARCHIVE_KEY = "accounting-daily-voucher-archive-v1";
const DAYS = ["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"];
const MEALS = ["صبحانه","ناهار","شام"];
const MEAL_KEYS = ["breakfast", "lunch", "dinner"];
const SEASONS = ["بهار","تابستان","پاییز","زمستان"];
const $ = (s) => document.querySelector(s);
const digits = (s) => String(s ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/g, ".");
const fmtG = (n) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 }).format(Number(n) || 0);
// نمایش مقدار با دقت تطبیقی: مقادیر بسیار ریز (مانند زعفران با واحد سوت) صفر نمایش داده نمی‌شوند.
const fmtQty = (n) => {
  const x = Number(n) || 0;
  if (x !== 0 && Math.abs(x) < 0.01) return new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 6, maximumSignificantDigits: 3 }).format(x);
  return fmtG(x);
};
const fmtKgQty = (n) => {
  const x = Number(n) || 0;
  if (x !== 0 && Math.abs(x) < 0.01) return new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 6, maximumSignificantDigits: 3 }).format(x);
  return fmtKg(x);
};
const fmtKg = (n) => new Intl.NumberFormat("fa-IR", { minimumFractionDigits: 0, maximumFractionDigits: 3 }).format(Number(n) || 0);

function jalaliToday() {
  const p = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const v = Object.fromEntries(p.map((x) => [x.type, x.value]));
  return `${v.year}/${v.month}/${v.day}`;
}
function seasonFromJalali(dateStr) {
  const m = digits(dateStr || "").match(/^\d{4}[\/-](\d{1,2})/);
  if (!m) return null;
  const month = Number(m[1]);
  if (month >= 1 && month <= 3) return "بهار";
  if (month >= 4 && month <= 6) return "تابستان";
  if (month >= 7 && month <= 9) return "پاییز";
  if (month >= 10 && month <= 12) return "زمستان";
  return null;
}

let state;
try { state = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem("accounting-daily-voucher-form-v2") || "null"); } catch {}
if (!state) state = { meta: { organization: "سررشته‌داری", unit: "", season: "پاییز", day: "شنبه", docNumber: "", breakfastCount: "", lunchCount: "", dinnerCount: "" }, items: [] };
const params = new URLSearchParams(location.search);
if (!state.meta.date) state.meta.date = jalaliToday();
if (params.get("day")) state.meta.day = params.get("day");
if (params.get("season") && SEASONS.includes(params.get("season"))) state.meta.season = params.get("season");
if (params.get("archive")) {
  try {
    const archive = readArchive();
    const a = archive.find((x) => x.id === params.get("archive"));
    if (a) { state = { ...a, meta: { ...state.meta, ...a.meta }, archiveId: a.id }; }
  } catch {}
}

Object.entries(state.meta || {}).forEach(([k, v]) => { const el = document.querySelector(`[data-meta="${k}"]`); if (el) el.value = v ?? ""; });

const rows = $("#rows");
rows.addEventListener("input", (event) => {
  const input = event.target.closest(".qty-input");
  if (!input) return;
  const rowIndex = Number(input.dataset.row);
  const mealIndex = Number(input.dataset.meal);
  const item = state.items[rowIndex];
  if (!item || !Number.isInteger(mealIndex) || mealIndex < 0 || mealIndex > 2) return;
  const raw = digits(input.value).trim();
  item.amounts[mealIndex] = raw === "" ? "" : (Number(raw) > 0 ? Number(raw) : "");
  recalc();
  save(true);
});
function readArchive() {
  try { const x = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || "[]"); return Array.isArray(x) ? x : []; } catch { return []; }
}
function writeArchive(list) { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list)); }

function readWeekly() {
  // منبع برنامه بر اساس وضعیت تأیید حسابدار تعیین می‌شود؛ اگر برنامه فصل جاری تأیید نشده باشد،
  // برنامه تأییدشده فصل قبلی به‌صورت «استفاده موقت» منبع می‌شود و این موضوع در فرم نمایش داده می‌شود.
  const resolved = resolvePlanSource(state.meta.season);
  state.planSource = resolved.plan ? { season: resolved.season, source: resolved.source, reason: resolved.reason, status: resolved.plan.status || "", title: resolved.plan.title || "" } : { season: state.meta.season, source: "همان فصل", reason: "برنامه فصل جاری ثبت نشده", status: "" };
  if (resolved.plan && Array.isArray(resolved.plan.items)) return resolved.plan;
  try { return JSON.parse(localStorage.getItem(LEGACY_WEEKLY_KEY) || "null"); } catch { return null; }
}
function count(mealKey) { return Math.max(0, Number(digits($(`[data-meta="${mealKey}Count"]`).value)) || 0); }
function dayIndex() { return Math.max(0, DAYS.indexOf($('[data-meta="day"]').value)); }

function getRowsFromWeekly() {
  const plan = readWeekly();
  if (!plan || !Array.isArray(plan.items)) return [];
  const d = dayIndex();
  // غذا (ناهار) همین روز از برنامه هفتگی — برای قاعده برنج
  const lunchDish = cleanName(plan.menus?.[d] || ""); // منوی روز در سطح روز ذخیره می‌شود (فرم کاغذی تفکیک وعده ندارد)
  return plan.items.map((item) => {
    const amounts = MEALS.map((_, m) => {
      const raw = String(item.values?.[d * 3 + m] ?? "").trim();
      const v = Number(digits(raw)) || 0;
      return v > 0 ? v : "";
    });
    // قاعده مأخذ برنج در ناهار: به‌طور معمول ۱۷۰ گرم؛ استثنا: عدس‌پلو با ۱۴۰ گرم.
    if (cleanName(item.name).includes("برنج")) {
      if (lunchDish.includes("عدس")) amounts[1] = 140;
      else if (amounts[1] === "") amounts[1] = 170;
    }
    return { name: item.name, amounts };
  }).filter((item) => item.amounts.some((v) => v !== ""));
}

// نام قلم برنامه را به کالای کارت‌های حسابداری می‌بندد؛ بدون حدس — فقط تطبیق نام نرمال‌شده.
function cleanName(name) {
  return normalizePersian(String(name || "").replace(/\(ناواضح\)|؟|\(نامعلوم\)/g, "")).replace(/\s+/g, " ").trim();
}
function buildProductMap() {
  const map = new Map();
  (productCatalog || []).forEach((p) => map.set(cleanName(p.name), { id: Number(p.id), unit: p.unit, name: p.name }));
  return map;
}
function matchProduct(name, map) {
  const key = cleanName(name);
  if (!key) return null;
  if (map.has(key)) return map.get(key);
  for (const [candidate, product] of map) {
    if (candidate.length >= 4 && key.length >= 4 && (key.includes(candidate) || candidate.includes(key))) return product;
  }
  return null;
}

function recalc() {
  const totals = [0, 0, 0];
  let grand = 0;
  [...rows.children].forEach((tr, i) => {
    const item = state.items[i];
    let rowTotal = 0;
    item.amounts.forEach((v, m) => {
      const sum = v === "" ? 0 : (Number(v) || 0) * count(MEAL_KEYS[m]);
      totals[m] += sum;
      rowTotal += sum;
      const cell = tr.querySelector(`[data-sum="${m}"]`);
      if (cell) cell.textContent = sum ? fmtQty(sum) : "";
    });
    const grandCell = tr.querySelector(".grand");
    if (grandCell) grandCell.textContent = rowTotal ? fmtQty(rowTotal) : "";
    grand += rowTotal;
  });
  totals.forEach((v, i) => { const el = $(`#meal-total-${i}`); if (el) el.textContent = fmtQty(v); });
  const mainTotal = $("#grand-total");
  if (mainTotal) mainTotal.textContent = fmtQty(grand);
  const kgTotal = $("#grand-total-kg");
  if (kgTotal) kgTotal.textContent = fmtKgQty(grand / 1000);
}

function render() {
  rows.replaceChildren();
  state.items.forEach((item, i) => {
    const tr = document.createElement("tr");
    const no = document.createElement("td");
    no.textContent = new Intl.NumberFormat("fa-IR").format(i + 1);
    tr.append(no);
    const name = document.createElement("td");
    name.className = "name";
    name.textContent = item.name;
    tr.append(name);
    item.amounts.forEach((v, m) => {
      const qty = document.createElement("td");
      qty.className = "qty";
      const editor = document.createElement("input");
      editor.type = "text";
      editor.inputMode = "decimal";
      editor.autocomplete = "off";
      editor.className = "qty-input";
      editor.dataset.row = String(i);
      editor.dataset.meal = String(m);
      editor.setAttribute("aria-label", item.name + " / " + MEALS[m]);
      editor.value = v === "" ? "" : String(v);
      qty.append(editor);
      tr.append(qty);
      const sum = document.createElement("td");
      sum.className = "sum";
      sum.dataset.sum = String(m);
      tr.append(sum);
    });
    const total = document.createElement("td");
    total.className = "grand sum";
    tr.append(total);
    rows.append(tr);
  });
  recalc();
  const status = state.status === "cancelled" ? " — این حواله ابطال شده است و فقط برای مشاهده باز شده." : state.status === "issued" ? " — حواله ثبت‌شده است؛ ثبت مجدد فقط اختلاف مقادیر را به کارت‌ها اعمال می‌کند." : "";
  const src = state.planSource ? " — " + state.planSource.reason : "";
  $("#source-note").textContent = state.items.length + " قلم دارای مأخذ برای " + state.meta.day + " فراخوانی شد" + src + "." + status;
  const cancelBtn = $("#cancel-voucher");
  if (cancelBtn) cancelBtn.hidden = !state.archiveId || state.status !== "issued";
  const issueBtn = $("#issue");
  if (issueBtn) issueBtn.textContent = state.archiveId && state.status === "issued" ? "ثبت تغییرات و اعمال اختلاف" : "ثبت";
}

function collectMeta() {
  state.meta = {};
  document.querySelectorAll("[data-meta]").forEach((el) => (state.meta[el.dataset.meta] = el.value));
  const auto = seasonFromJalali(state.meta.date);
  if (auto && !SEASONS.includes(state.meta.season)) state.meta.season = auto;
  return state.meta;
}

function startNewVoucher() {
  collectMeta();
  state.archiveId = null;
  state.voucherId = null;
  state.number = null;
  state.status = null;
  state.edits = [];
  state.issuedAt = null;
  state.meta.docNumber = "";
  state.meta.breakfastCount = "";
  state.meta.lunchCount = "";
  state.meta.dinnerCount = "";
  for (const key of ["docNumber", "breakfastCount", "lunchCount", "dinnerCount"]) {
    const field = document.querySelector(`[data-meta="${key}"]`);
    if (field) { field.disabled = false; field.readOnly = false; field.value = ""; }
  }
  state.items = getRowsFromWeekly();
  render();
  save(true);
  showFlash("فرم حواله جدید آماده شد؛ تعداد نفرات و شماره مدرک را وارد کنید.", "success");
}

function save(silent = false) {
  collectMeta();
  localStorage.setItem(KEY, JSON.stringify(state));
  if (!silent) alert("فرم حواله روزانه ذخیره شد.");
}

function sync() {
  state.items = getRowsFromWeekly();
  render();
  save(true);
}

function buildVoucherItems(matched) {
  // matched=false → همه اقلام برای آرشیو؛ matched=true → فقط اقلام دارای کارت برای کسر موجودی
  const map = buildProductMap();
  const list = [];
  const unmatched = [];
  state.items.forEach((item) => {
    const gramsPerMeal = item.amounts.map((v, m) => (v === "" ? 0 : (Number(v) || 0) * count(MEAL_KEYS[m])));
    const totalGrams = gramsPerMeal.reduce((a, b) => a + b, 0);
    if (totalGrams <= 0) return;
    // بدون گردکردن — اقلام بسیار ریز (زعفران/سوت) نباید صفر شوند.
    const kg = totalGrams / 1000;
    const product = matchProduct(item.name, map);
    if (matched && !product) return;
    if (matched && product) {
      list.push({ productId: product.id, productName: item.name, unit: product.unit || "کیلوگرم", quantity: kg, notes: "خروج طبق حواله روزانه " + state.meta.season + " / " + state.meta.day });
    } else {
      list.push({ name: item.name, amounts: [...item.amounts], gramsPerMeal, kg, productId: product ? product.id : null, unit: product ? product.unit : "" });
    }
    if (!product) unmatched.push(item.name);
  });
  return { list, unmatched };
}

async function issue() {
  save(true);
  if (!state.items.length) { showFlash("برای این فصل و روز در برنامه هفتگی مأخذ عددی ثبت نشده است.", "error"); return; }
  // اگر کاربر شماره مدرک دیگری وارد کرده، این یک حوالهٔ تازه است نه ویرایش حوالهٔ قبلی.
  if (state.archiveId && state.number && String(state.number) !== String(state.meta.docNumber || "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))) {
    state.archiveId = null; state.voucherId = null; state.status = null; state.edits = []; state.issuedAt = null;
  }
  const meta = state.meta || {};
  const date = digits(meta.date || "").trim();
  let docNumber = "";
  try { docNumber = normalizeDocumentNumber(meta.docNumber); } catch (e) { showFlash("شماره مدرک: " + e.message, "error"); return; }
  if (!date) { showFlash("تاریخ حواله را وارد کنید.", "error"); return; }
  if (!String(meta.unit || "").trim()) { showFlash("نام یگان یا قسمت را وارد کنید.", "error"); return; }
  const counts = MEAL_KEYS.map((k) => count(k));
  if (counts.every((c) => c === 0)) { showFlash("تعداد نفرات حداقل یک وعده باید بیشتر از صفر باشد.", "error"); return; }

  const archive = readArchive();
  const duplicateCombo = archive.find((x) => x.id !== state.archiveId && x.status !== "cancelled" && digits(x.meta?.date || x.date || "") === date && String(x.meta?.unit || "").trim() === String(meta.unit).trim());
  if (duplicateCombo) { showFlash(`برای «${meta.unit}» در تاریخ ${meta.date} قبلاً حواله شماره مدرک ${duplicateCombo.number || "—"} ثبت شده است. برای تغییر، همان حواله را ویرایش کنید یا نام قسمت/تاریخ را تغییر دهید.`, "error"); return; }

  const taken = await isDocumentNumberTaken(docNumber, state.archiveId && state.archiveId.startsWith("daily-") ? state.archiveId : null);
  if (taken && !(state.archiveId && state.status === "issued")) { showFlash(`شماره مدرک «${docNumber}» قبلاً در سامانه ثبت شده است. هر شماره مدرک فقط یک‌بار قابل استفاده است؛ شماره پیشنهاد بعدی در جای شماره مدرک نمایش داده می‌شود.`, "error"); return; }

  const matchedBuild = buildVoucherItems(true);
  if (!matchedBuild.list.length) {
    const names = buildVoucherItems(false).list.map((x) => x.name).slice(0, 10).join("، ");
    showFlash("هیچ قلمی به کارت‌های حسابداری متصل نشد؛ کسر موجودی انجام نمی‌شود.\nاقلام بدون کارت: " + (names || "—") + "\nنام دستی واردشده به هیچ کارت شناخته‌شده‌ای متصل نیست؛ کسر اشتباه از کارت دیگر انجام نمی‌شود.", "error");
    return;
  }

  // پیش‌کش اتمیک موجودی همه اقلام، قبل از هر ثبت — با اعلام دقیق کالا و مقدار کسری.
  // اگر حتی یک قلم کسری داشته باشد هیچ قلمی ثبت نمی‌شود و شماره مدرک مصرف/رزرو نمی‌شود.
  const balanceOfProduct = async (pid) => {
    const ledger = await getTransactionsByProduct(pid);
    const real = ledger.filter((row) => !row.voided && row.status !== "voided" && !row.demo);
    let balance = real.reduce((sum, row) => {
      const amount = Number(row.amount) || 0;
      return sum + (row.type === "in" ? amount : -amount);
    }, 0);
    // مطابق هسته حسابداری: اگر کالا هنوز هیچ گردشی ندارد، موجودی افتتاحیه فهرست اولیه
    // هنگام نخستین ثبت حواله به‌صورت خودکار ثبت می‌شود و باید در بررسی کسری لحاظ شود.
    if (!real.length) {
      const { productCatalog } = await import("../data/productCatalog.js");
      balance += Number(productCatalog.find((p) => Number(p.id) === Number(pid))?.stock) || 0;
    }
    return balance;
  };
  const neededByProduct = new Map();
  matchedBuild.list.forEach((item) => {
    const pid = Number(item.productId);
    neededByProduct.set(pid, (neededByProduct.get(pid) || 0) + (Number(item.quantity) || 0));
  });
  const shortages = [];
  for (const [pid, need] of neededByProduct) {
    const balance = await balanceOfProduct(pid);
    if (balance < need) {
      const name = matchedBuild.list.find((x) => Number(x.productId) === pid)?.productName || ("کارت " + pid);
      shortages.push(`کالا «${name}»: موجودی فعلی ${fmtKgQty(balance)} — موردنیاز ${fmtKgQty(need)} — کسری ${fmtKgQty(need - balance)}`);
    }
  }
  if (shortages.length) {
    showFlash("ثبت حواله انجام نشد — موجودی کافی نیست و هیچ قلمی کسر نشد:\n" + shortages.join("\n") + "\nپس از اصلاح موجودی یا مقدار، همان حواله با همین شماره مدرک قابل ثبت مجدد است.", "error");
    return;
  }

  const id = state.archiveId || "daily-" + docNumber;
  let voucherId = state.voucherId || null;
  try {
    if (voucherId && state.status === "issued") {
      // ویرایش: فقط اختلاف اعمال می‌شود؛ گردش قبلی با «ویرایش حواله» باطل و گردش جدید ثبت می‌شود.
      await reissueVoucherWithItems(voucherId, matchedBuild.list, {}, "ویرایش حواله روزانه");
    } else {
      const created = await createVoucher({ voucherNumber: docNumber, date: meta.date, destination: meta.unit, notes: "حواله روزانه " + state.meta.season + " / " + state.meta.day + " — یگان " + meta.unit + (state.planSource ? " — مأخذ: " + state.planSource.reason : ""), items: matchedBuild.list });
      voucherId = created;
      await issueVoucher(voucherId, {});
      // شماره مدرک فقط پس از ثبت موفق حواله در پرونده مرکزی ثبت می‌شود تا در شکست ثبت، مصرف‌شده اعلام نشود.
      await registerDocumentNumber({ number: docNumber, date: meta.date, type: "حواله روزانه", unit: meta.unit, refId: id, refUrl: "./pages/daily-voucher.html?archive=" + encodeURIComponent(id) });
    }
  } catch (error) {
    console.error(error);
    if (voucherId && state.status !== "issued") { try { await cancelVoucher(voucherId, "ثبت نهایی ناموفق — حذف پیش‌نویس"); } catch {} }
    showFlash("ثبت حواله انجام نشد: " + (error.message || "خطای ناشناخته") + "\nشماره مدرک «" + docNumber + "» مصرف نشده و برای ثبت مجدد آزاد است.", "error");
    return;
  }

  const detail = buildVoucherItems(false);
  const record = {
    id,
    number: docNumber,
    voucherId,
    status: "issued",
    date,
    day: meta.day,
    season: meta.season,
    planSource: state.planSource || null,
    meta: { ...meta, voucherNumber: state.meta.voucherNumber || "" },
    items: detail.list,
    unmatched: detail.unmatched,
    issuedAt: state.issuedAt || new Date().toISOString(),
    edits: state.edits || [],
    mealCounts: { breakfast: counts[0], lunch: counts[1], dinner: counts[2] },
  };
  if (state.archiveId && state.status === "issued") {
    record.edits = [...(state.edits || []), { at: new Date().toISOString(), note: "ویرایش و اعمال اختلاف مقادیر" }];
  }
  const finalArchive = readArchive().filter((x) => x.id !== id);
  finalArchive.push(record);
  writeArchive(finalArchive);
  state.archiveId = id;
  state.voucherId = voucherId;
  state.number = docNumber;
  state.status = "issued";
  state.issuedAt = record.issuedAt;
  save(true);
  const kgTotal = detail.list.reduce((a, b) => a + (Number(b.kg) || 0), 0);
  showFlash(`حواله با شماره مدرک ${docNumber} ثبت شد و مقدار اقلام از کارت‌های حسابداری کسر گردید.\nمجموع: ${fmtKgQty(kgTotal)} کیلوگرم از ${detail.list.filter((x) => x.productId).length} کارت` + (detail.unmatched.length ? `\nاقلام بدون کارت (کسر نشد): ${detail.unmatched.join("، ")}` : "") + "\nدر حال انتقال به مدیریت حواله‌ها…", "success");
  setTimeout(() => { location.href = "./vouchers.html"; }, 1600);
}

async function cancelVoucherFlow() {
  if (!state.archiveId || state.status !== "issued") return;
  const reason = window.prompt("علت ابطال حواله را بنویسید (گردش موجودی به‌طور کامل برگشت داده می‌شود):", "اصلاح حواله");
  if (!reason) return;
  try {
    if (state.voucherId) await cancelVoucher(state.voucherId, reason);
    await updateDocumentNumberStatus(state.number, "ابطال‌شده (شماره همچنان ثبت‌شده و غیرقابل استفاده مجدد است)");
    const archive = readArchive().map((x) => x.id === state.archiveId ? { ...x, status: "cancelled", cancelledAt: new Date().toISOString(), cancelReason: reason } : x);
    writeArchive(archive);
    state.status = "cancelled";
    save(true);
    render();
    showFlash("حواله ابطال شد؛ اثر آن روی موجودی کارت‌ها برگشت داده شد و شماره مدرک همچنان ثبت‌شده و غیرقابل استفاده مجدد است.", "error");
  } catch (error) {
    showFlash("ابطال انجام نشد: " + (error.message || "خطای ناشناخته"), "error");
  }
}

// ناوبری کلیدهای جهت‌دار بین تعداد نفرات (رفتار یکسان با جدول‌های سامانه)؛
// در میانه عدد، رفتار طبیعی نشانگر حفظ می‌شود و مقدار پیش از جابه‌جایی ذخیره می‌شود.
const countInputs = MEAL_KEYS.map((k) => document.querySelector(`[data-meta="${k}Count"]`)).filter(Boolean);
countInputs.forEach((el, i) => {
  attachPersianNumberInput(el);
  el.addEventListener("keydown", (event) => {
    const caret = el.selectionStart == null ? 0 : el.selectionStart;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (el.value && caret > 0 && caret < el.value.length) return;
      event.preventDefault();
      const dir = event.key === "ArrowLeft" ? 1 : -1;
      const next = countInputs[(i + dir + countInputs.length) % countInputs.length];
      el.dispatchEvent(new Event("change", { bubbles: true }));
      next.focus();
      if (next.select) next.select();
    }
  });
});
const docNumberInput = $('[data-meta="docNumber"]');
if (docNumberInput) {
  docNumberInput.disabled = false;
  docNumberInput.readOnly = false;
  docNumberInput.removeAttribute("disabled");
  docNumberInput.removeAttribute("readonly");
  docNumberInput.setAttribute("autocomplete", "off");
}
if (docNumberInput) attachPersianNumberInput(docNumberInput);
const dateInput = $('[data-meta="date"]');
if (dateInput) attachDatePicker(dateInput);
// پیشنهاد شماره مدرک بعدی: شماره‌ها از ۱ در ابتدای سال شروع و بدون صفر ابتدایی ادامه پیدا می‌کنند.
(async () => {
  try {
    const el = docNumberInput;
    if (!el || state.meta.docNumber || (state.archiveId && state.status === "issued")) return;
    const { listDocumentNumbers } = await import("../storage/indexeddb.js");
    const regs = await listDocumentNumbers();
    const currentYear = digits(jalaliToday()).split("/")[0];
    const used = regs
      .map((r) => ({ n: digits(String(r.number || "")).trim(), d: digits(String(r.date || "")) }))
      .filter((x) => /^\d+$/.test(x.n) && (!x.d || x.d.split("/")[0] === currentYear))
      .map((x) => Number(x.n));
    const next = used.length ? Math.max(...used) + 1 : 1;
    el.placeholder = `پیشنهاد: ${faDigits(String(next))}`;
    el.title = `شماره بعدی طبق پرونده سال ${faDigits(currentYear)}: ${faDigits(String(next))}`;
  } catch {}
})();

// ممیزی فرم حواله: هر تغییر فیلد هنگام خروج از سلول در «تاریخچه تغییرات» ثبت می‌شود
document.querySelectorAll("[data-meta]").forEach((el) => {
  el.addEventListener("change", () => {
    beforePersist(KEY, state).catch(() => {});
  });
});

document.querySelectorAll("[data-meta]").forEach((el) => {
  el.addEventListener("input", () => {
    if (el.dataset.meta.endsWith("Count")) recalc();
    if (el.dataset.meta === "docNumber") el.value = el.value.replace(/[^0-9۰-۹٠-٩]/g, "");
    save(true);
  });
  el.addEventListener("change", () => {
    if (el.dataset.meta === "day" || el.dataset.meta === "season") sync();
    else save(true);
  });
});
$("#new-voucher").onclick = startNewVoucher;
$("#save").onclick = () => save();
$("#issue").onclick = issue;
$("#cancel-voucher").onclick = cancelVoucherFlow;
$("#print").onclick = () => { save(true); window.print(); };
if (params.get("new") === "1") startNewVoucher();
else if (params.get("day") || params.get("season") || params.get("archive") || !state.items?.length) sync(); else render();
