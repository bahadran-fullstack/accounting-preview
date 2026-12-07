import { productCatalog } from "../data/productCatalog.js";
import { resolveAlias, loadAliasMap, saveAliasEntry } from "../data/catalog-aliases.js";
import { beforePersist } from "../storage/auditLog.js";
import { normalizePersian } from "../utils/persianText.js";
import {
  createVoucher,
  updateVoucher,
  getAllProducts,
  addProduct,
  cancelVoucher,
  reissueVoucherWithItems,
  registerDocumentNumber,
  updateDocumentNumberStatus,
  normalizeDocumentNumber,
  isDocumentNumberTaken,
} from "../storage/indexeddb.js";
import { issueVoucher } from "../modules/voucher-db.js";
import { resolvePlanSource } from "../services/planSource.js";
import { getFood, foodComposition } from "../services/foods.js";
import { showFlash } from "../components/flash.js";
import { faDigits, attachPersianNumberInput } from "../utils/persianInput.js";
import { attachDatePicker, jalaliMonthLength } from "../utils/persianDatePicker.js?v=141";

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
function compareJalaliDates(a, b) {
  const parse = (value) => {
    const m = digits(value || "").match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  const left = parse(a), right = parse(b);
  if (!left || !right) return null;
  for (let i = 0; i < 3; i++) { if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1; }
  return 0;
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

const params = new URLSearchParams(location.search);
const createBlankVoucherState = () => ({
  meta: {
    organization: "سررشته‌داری", unit: "",
    season: seasonFromJalali(jalaliToday()) || "پاییز",
    day: "شنبه", date: jalaliToday(), docNumber: "",
    breakfastCount: "۲۴", lunchCount: "۲۴", dinnerCount: "۲۴"
  },
  items: [],
  mode: "plan",
  manualItems: []
});
let state;
if (params.get("new") === "1") {
  // ایجاد حواله مستقل؛ هیچ شناسه یا وضعیت حواله قبلی به فرم جدید منتقل نمی‌شود.
  state = createBlankVoucherState();
} else {
  try { state = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem("accounting-daily-voucher-form-v2") || "null"); } catch {}
}
if (!state) state = createBlankVoucherState();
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
  const map = new Map();
  // ۱) مأخذ کلاسیک: جدول ۵۸ قلم برنامه (مقادیر ذخیره‌شدهٔ همان روز و وعده)
  plan.items.forEach((item) => {
    const amounts = MEALS.map((_, m) => {
      const raw = String(item.values?.[d * 3 + m] ?? "").trim();
      const v = Number(digits(raw)) || 0;
      return v > 0 ? v : "";
    });
    // مأخذ پیش‌فرض برنج ناهار در همه فصل‌ها: شنبه تا پنجشنبه ۱۷۰ و جمعه ۳۰؛ مقادیر صریح ذخیره‌شده حفظ می‌شوند.
    if (cleanName(item.name).includes("برنج") && amounts[1] === "") {
      if (d === 6) amounts[1] = 30;
      else if (lunchDish.includes("عدس")) amounts[1] = 140;
      else amounts[1] = 170;
    }
    if (amounts.some((v) => v !== "")) map.set(cleanName(item.name), { name: item.name, amounts, unit: "گرم" });
  });
  // ۲) ترکیب وعده‌ها از «لیست غذاها» — منبع اصلی؛ برای همان وعده روی مأخذ کلاسیک اولویت دارد.
  // غذای هر گروه فقط در وعدهٔ مجاز خودش خوانده می‌شود (قفل گروه).
  const dishes = (plan.dishes && plan.dishes[d]) || {};
  MEALS.forEach((_, m) => {
    const dishId = dishes[m];
    if (!dishId) return;
    const food = getFood(dishId);
    if (!food) { console.warn("غذای انتخابی برنامه پیدا نشد:", dishId); return; }
    if (food.group !== MEALS[m]) { console.warn("غذای خارج از گروه وعده نادیده گرفته شد:", food.name, MEALS[m]); return; }
    const overrides = (plan.dishAmounts && plan.dishAmounts[d] && plan.dishAmounts[d][m]) || {};
    foodComposition(food).forEach((ing, ix) => {
      const per = overrides[ix] ?? ing.amountPerPerson;
      if (!Number.isFinite(Number(per)) || Number(per) <= 0) return;
      const key = cleanName(ing.name);
      const entry = map.get(key) || { name: ing.name, amounts: ["", "", ""], unit: "گرم" };
      if (ing.unit === "واحد") entry.unit = "واحد";
      entry.amounts[m] = Number(per);
      // اتصال کارت از لیست غذاها — اولویت اول نگاشت حواله (تصمیم مستند حسابدار، نه حدس)
      if (ing.productId && !entry.productId) entry.productId = Number(ing.productId);
      map.set(key, entry);
    });
  });
  return [...map.values()].filter((item) => item.amounts.some((v) => v !== ""));
}

// نام قلم برنامه را به کالای کارت‌های حسابداری می‌بندد؛ بدون حدس — فقط تطبیق نام نرمال‌شده.
function cleanName(name) {
  return normalizePersian(String(name || "").replace(/\(ناواضح\)|؟|\(نامعلوم\)/g, "")).replace(/\s+/g, " ").trim();
}
async function buildProductMap() {
  const byName = new Map();
  const byId = new Map();
  const add = (product) => {
    // کارت‌های آرشیوشده از نگاشت حواله حذف می‌شوند تا به‌اشتباه کسر نشوند.
    if (product.archived) return;
    const key = cleanName(product.name);
    if (!key || !Number.isInteger(Number(product.id)) || Number(product.id) <= 0) return;
    const value = { id: Number(product.id), unit: product.unit || "کیلوگرم", name: product.name };
    byId.set(value.id, value);
    const previous = byName.get(key);
    if (previous && Number(previous.id) !== Number(value.id)) byName.set(key, { ambiguous: true, name: product.name });
    else if (!previous?.ambiguous) byName.set(key, value);
  };
  (productCatalog || []).forEach(add);
  // کارت‌های ساخته‌شده/تغییریافته توسط حسابدار نیز باید در حواله قابل شناسایی باشند.
  try { (await getAllProducts()).filter((p) => !p.reserved && p.name).forEach(add); } catch (error) { console.warn("خواندن کارت‌های حسابداری برای حواله ناموفق بود", error); }
  return { byName, byId };
}
function matchProduct(name, map, byId) {
  // اتصال کالا فقط با نام دقیق و یکتا یا نگاشت تأییدشدهٔ حسابدار (نگاشت مرکزی نام‌ها)
  // مجاز است؛ تطبیق تقریبی می‌تواند موجودی کارت اشتباه را کم کند.
  const key = cleanName(name);
  if (key && map.has(key)) {
    const exact = map.get(key);
    return exact?.ambiguous ? null : exact;
  }
  const aliasId = resolveAlias(name);
  if (aliasId && byId?.has(aliasId)) return byId.get(aliasId);
  return null;
}

// گفت‌وگوی نگاشت اقلام بدون کارت: سیستم فقط «پیشنهاد» می‌دهد؛ اتصال نهایی با
// تصمیم حسابدار ثبت می‌شود (نگاشت ماندگار) یا کارت جدید ساخته می‌شود — هرگز حدس سیستمی.
function openMappingDialog(unmatchedNames, map, byId) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "mapping-dialog";
    dialog.innerHTML = "";
    const head = document.createElement("div");
    head.className = "dialog-head";
    head.innerHTML = "<h3>اتصال اقلام برنامه غذایی به کارت‌های کاتالوگ مرکزی</h3>";
    const body = document.createElement("div");
    body.className = "dialog-body mapping-body";
    const note = document.createElement("p");
    note.className = "panel-subtitle";
    note.textContent = "برای هر قلم، کارت اصلی را انتخاب کنید یا کارت جدید بسازید. این نگاشت یک‌بار ثبت و برای حواله‌های بعدی استفاده می‌شود. تا تکمیل نگاشت، هیچ موجودی کسر نمی‌شود.";
    body.append(note);
    const choices = [];
    const allCandidates = [...byId.values()].filter((p) => !p.archived);
    const itemKeyOf = (n) => cleanName(n);
    unmatchedNames.forEach((rawName) => {
      const row = document.createElement("div");
      row.className = "mapping-row";
      const title = document.createElement("strong");
      title.textContent = rawName;
      row.append(title);
      const controls = document.createElement("div");
      controls.className = "mapping-controls";
      const select = document.createElement("select");
      select.className = "tool-select";
      select.dataset.role = "target";
      const itemKey = itemKeyOf(rawName);
      const ranked = allCandidates
        .map((p) => {
          const pk = cleanName(p.name);
          const score = pk === itemKey ? 3 : (pk.includes(itemKey) || itemKey.includes(pk)) ? 2 : 0;
          return { p, score };
        })
        .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name, "fa"))
        .slice(0, 10);
      const placeholder = document.createElement("option");
      placeholder.value = ""; placeholder.textContent = "— انتخاب کارت اصلی (پیشنهادهای سیستم) —";
      select.append(placeholder);
      ranked.forEach(({ p }) => {
        const option = document.createElement("option");
        option.value = String(p.id);
        option.textContent = p.name + " (واحد: " + (p.unit || "—") + ")#card-" + p.id;
        select.append(option);
      });
      const createOption = document.createElement("label");
      createOption.className = "mapping-new";
      createOption.innerHTML = '<input type="radio" name="map-' + String(rawName).length + '-' + encodeURIComponent(rawName).slice(0, 12) + '" value="link" checked> اتصال به کارت انتخابی';
      const newCardOption = document.createElement("label");
      newCardOption.className = "mapping-new";
      newCardOption.innerHTML = '<input type="radio" value="create"> ایجاد کارت جدید با همین نام';
      const unitSelect = document.createElement("select");
      unitSelect.className = "tool-select";
      unitSelect.dataset.role = "unit";
      unitSelect.hidden = true;
      ["کیلوگرم", "گرم", "عدد", "لیتر", "بطری", "قوطی", "بسته", "شیشه", "کیسه"].forEach((u) => {
        const option = document.createElement("option");
        option.value = u; option.textContent = "واحد کارت جدید: " + u;
        unitSelect.append(option);
      });
      const modeRadios = [createOption, newCardOption].map((label) => label.querySelector("input"));
      modeRadios.forEach((radio) => {
        radio.name = createOption.querySelector("input").name;
        radio.addEventListener("change", () => {
          const mode = modeRadios.find((r) => r.checked)?.value || "link";
          select.disabled = mode !== "link";
          unitSelect.hidden = mode !== "create";
        });
      });
      controls.append(select, createOption, newCardOption, unitSelect);
      row.append(controls);
      body.append(row);
      choices.push({ name: rawName, select, modeRadios, unitSelect });
    });
    const actions = document.createElement("div");
    actions.className = "dialog-actions";
    const cancel = document.createElement("button");
    cancel.type = "button"; cancel.className = "btn btn-outline"; cancel.textContent = "انصراف (حواله ثبت نمی‌شود)";
    const confirm = document.createElement("button");
    confirm.type = "button"; confirm.className = "btn btn-teal"; confirm.textContent = "ثبت نگاشت‌ها و ادامه حواله";
    actions.append(cancel, confirm);
    dialog.append(head, body, actions);
    document.body.append(dialog);
    dialog.showModal();
    cancel.addEventListener("click", () => { dialog.close(); dialog.remove(); resolve(false); });
    confirm.addEventListener("click", async () => {
      try {
        for (const choice of choices) {
          const mode = choice.modeRadios.find((r) => r.checked)?.value || "link";
          if (mode === "create") {
            const unit = choice.unitSelect.value || "کیلوگرم";
            const created = await addProduct({ name: choice.name, category: "برنامه غذایی", unit, stock: 0, initialStock: 0 });
            const newId = Number(created?.id);
            if (!newId) throw new Error("ایجاد کارت جدید برای «" + choice.name + "» ناموفق بود.");
            saveAliasEntry(choice.name, newId, { unit, productName: choice.name });
          } else {
            const targetId = Number(choice.select.value);
            if (!targetId) {
              showFlash("برای قلم «" + choice.name + "» کارت اصلی انتخاب نشد؛ نگاشت کامل نیست و حواله ثبت نشد.", "error", 0);
              return;
            }
            const target = byId.get(targetId);
            saveAliasEntry(choice.name, targetId, { unit: target?.unit || "", productName: target?.name || "" });
          }
        }
        dialog.close(); dialog.remove();
        resolve(true);
      } catch (error) {
        showFlash("ثبت نگاشت انجام نشد: " + (error.message || "خطای ناشناخته"), "error", 0);
      }
    });
  });
}

function recalc() {
  const totals = [0, 0, 0];
  let grand = 0;
  [...rows.children].forEach((tr, i) => {
    const item = state.items[i] || {};
    const amounts = item.amounts || [];
    let rowTotal = 0;
    MEALS.forEach((_, m) => {
      const v = amounts[m];
      const sum = (v === "" || v == null) ? 0 : (Number(v) || 0) * count(MEAL_KEYS[m]);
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
  renderModeBar();
  state.items.forEach((item, i) => {
    const tr = document.createElement("tr");
    const no = document.createElement("td");
    no.textContent = new Intl.NumberFormat("fa-IR").format(i + 1);
    tr.append(no);
    const name = document.createElement("td");
    name.className = "name";
    name.textContent = item.name;
    if (state.mode === "manual") {
      if (item.unit) {
        const unitChip = document.createElement("span");
        unitChip.className = "unit-chip";
        unitChip.textContent = "واحد: " + item.unit;
        name.append(document.createElement("br"), unitChip);
      }
      const del = document.createElement("button");
      del.type = "button";
      del.className = "row-del no-print";
      del.textContent = "حذف";
      del.title = "حذف قلم از حواله مستقل";
      del.addEventListener("click", () => {
        state.manualItems.splice(i, 1);
        state.items = state.manualItems;
        render();
        save(true);
      });
      name.append(document.createElement("br"), del);
    }
    tr.append(name);
    const amounts = item.amounts || [];
    amounts.forEach((v, m) => {
      const qty = document.createElement("td");
      qty.className = "qty";
      if (state.mode === "manual") {
        const input = document.createElement("input");
        input.className = "qty-input no-print";
        input.value = v === "" || v == null ? "" : fmtQty(v);
        input.inputMode = "decimal";
        input.setAttribute("aria-label", item.name + " مقدار هر نفر");
        input.addEventListener("change", () => {
          const val = Number(digits(input.value)) || 0;
          item.amounts[m] = val === 0 ? "" : val;
          state.manualItems[i] = item;
          recalc();
          save(true);
        });
        qty.append(input);
      } else {
        qty.textContent = v === "" || v == null ? "" : fmtQty(v);
      }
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
  const sourceNote = state.mode === "manual"
    ? "حواله مستقل با " + faDigits(String(state.items.length)) + " قلم دستی — مقادیر بر مبنای گرم برای هر نفر؛ ثبت با همان کنترل‌های اتمیک و شماره مدرک مرکزی." + status
    : state.items.length
      ? faDigits(String(state.items.length)) + " قلم دارای مأخذ برای " + state.meta.day + " فراخوانی شد" + src + "." + status
      : "برای روز " + state.meta.day + " در برنامه غذایی فصل " + (state.planSource?.season || state.meta.season) + " هیچ مأخذ عددی ثبت نشده است؛ برنامه هفتگی را تکمیل و تأیید کنید یا حواله مستقل بسازید.";
  $("#source-note").textContent = sourceNote;
  if (!state.items.length) showFlash(sourceNote, "error", 9000);
  const cancelBtn = $("#cancel-voucher");
  if (cancelBtn) cancelBtn.hidden = !state.archiveId || state.status !== "issued";
  const issueBtn = $("#issue");
  if (issueBtn) issueBtn.textContent = state.archiveId && state.status === "issued" ? "ثبت تغییرات و اعمال اختلاف" : "ثبت";
}

// ---------- حواله مستقل: نوار انتخاب حالت + افزودن قلم با واحد خودکار از کارت ----------
async function renderModeBar() {
  const bar = $("#voucher-mode-bar");
  if (!bar) return;
  bar.replaceChildren();
  const planBtn = document.createElement("button");
  planBtn.type = "button";
  planBtn.className = "mode-btn" + (state.mode !== "manual" ? " active" : "");
  planBtn.textContent = "مأخذ برنامه هفتگی";
  planBtn.addEventListener("click", () => { if (state.mode !== "plan") { state.mode = "plan"; sync(); } });
  const manualBtn = document.createElement("button");
  manualBtn.type = "button";
  manualBtn.className = "mode-btn" + (state.mode === "manual" ? " active" : "");
  manualBtn.textContent = "حواله مستقل — اقلام دستی";
  manualBtn.title = "ترکیب دلخواه با افزودن، حذف و ویرایش اقلام؛ واحد هر کالا از کارت حسابداری خوانده می‌شود";
  manualBtn.addEventListener("click", () => { if (state.mode !== "manual") { state.mode = "manual"; sync(); } });
  bar.append(planBtn, manualBtn);
  if (state.mode !== "manual") return;
  const add = document.createElement("button");
  add.type = "button";
  add.className = "mode-btn add";
  add.textContent = "＋ افزودن قلم";
  add.addEventListener("click", openManualItemDialog);
  bar.append(add);
  const hint = document.createElement("span");
  hint.className = "mode-hint";
  hint.textContent = "واحد هر کالا خودکار از کارت حسابداری خوانده می‌شود؛ تطبیق فقط با شماره کارت یا نگاشت مرکزی انجام می‌شود.";
  bar.append(hint);
}

async function openManualItemDialog() {
  let products = [];
  try { products = (await getAllProducts()).filter((p) => !p.reserved && !p.archived && p.name); } catch { products = []; }
  const dialog = document.createElement("dialog");
  dialog.innerHTML = `<div class="dialog-head"><h3>افزودن قلم به حواله مستقل</h3><button type="button" class="dialog-close" aria-label="بستن">×</button></div>
    <form method="dialog" class="dialog-body"><div class="form-grid">
      <div class="field full"><label>کالا (از کارت‌های حسابداری — واحد خودکار نمایش داده می‌شود) *</label><select name="card">${products.map((p) => `<option value="${p.id}">${p.name} (${p.unit || "—"})</option>`).join("")}</select></div>
      <div class="field"><label>مقدار هر نفر — صبحانه</label><input name="b" inputmode="decimal" value=""></div>
      <div class="field"><label>مقدار هر نفر — ناهار</label><input name="l" inputmode="decimal" value=""></div>
      <div class="field"><label>مقدار هر نفر — شام</label><input name="d" inputmode="decimal" value=""></div>
    </div>
    <p class="field-hint">مقادیر بر مبنای گرم برای هر نفر است (اقلام شمارشی به تعداد). اگر مقداری برای وعده‌ای نمی‌خواهید، همان خانه را خالی بگذارید.</p>
    <div class="dialog-actions"><button class="btn btn-outline" type="button" value="cancel">انصراف</button><button class="btn btn-teal" type="submit" value="ok">افزودن</button></div></form>`;
  document.body.append(dialog);
  dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close("cancel"));
  dialog.addEventListener("close", () => {
    if (dialog.returnValue !== "ok") return;
    const cardId = Number(dialog.querySelector('[name="card"]').value);
    const card = products.find((p) => Number(p.id) === cardId);
    if (!card) { showFlash("کالا انتخاب نشده است.", "error"); return; }
    const digits = (v) => { const n = Number(String(v ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,٫]/g, ".")); return Number.isFinite(n) && n > 0 ? n : ""; };
    const item = {
      name: card.name,
      amounts: [digits(dialog.querySelector('[name="b"]').value), digits(dialog.querySelector('[name="l"]').value), digits(dialog.querySelector('[name="d"]').value)],
      unit: card.unit || "",
      productId: Number(card.id),
    };
    if (!item.amounts.some((v) => v !== "")) { showFlash("حداقل مقدار یک وعده را وارد کنید.", "error"); return; }
    state.manualItems.push(item);
    state.items = state.manualItems;
    render();
    save(true);
  }, { once: true });
  dialog.showModal();
}

function collectMeta() {
  state.meta = {};
  document.querySelectorAll("[data-meta]").forEach((el) => (state.meta[el.dataset.meta] = el.value));
  const auto = seasonFromJalali(state.meta.date);
  if (auto && !SEASONS.includes(state.meta.season)) state.meta.season = auto;
  return state.meta;
}
function save(silent = false) {
  collectMeta();
  localStorage.setItem(KEY, JSON.stringify(state));
  if (!silent) alert("فرم حواله روزانه ذخیره شد.");
}

function sync() {
  if (state.mode !== "manual") state.mode = "plan";
  if (!Array.isArray(state.manualItems)) state.manualItems = [];
  state.items = state.mode === "manual" ? state.manualItems : getRowsFromWeekly();
  render();
  save(true);
}

function quantityForProductUnit(totalPlanAmount, unit) {
    const normalized = normalizePersian(String(unit || "")).replace(/[\s‌]/g, "").toLocaleLowerCase("fa");
  if (["گرم", "g", "gr"].includes(normalized)) return totalPlanAmount;
  if (["کیلوگرم", "کیلو", "kg"].includes(normalized)) return totalPlanAmount / 1000;
  if (["تن", "ton"].includes(normalized)) return totalPlanAmount / 1000000;
  // برنامه غذایی مقادیر را بر مبنای گرم ذخیره می‌کند؛ تبدیل به عدد/بطری/لیتر بدون ضریب مصوب ناامن است.
  return null;
}

async function buildVoucherItems(matched) {
  const { byName, byId } = await buildProductMap();
  const list = [];
  const unmatched = [];
  const unsupportedUnits = [];
  state.items.forEach((item) => {
    const isUnitBased = item.unit === "واحد"; // اقلام شمارشی مانند دلستر: ۱ واحد برای هر نفر، بدون تبدیل به کیلوگرم
    const gramsPerMeal = item.amounts.map((v, m) => (v === "" ? 0 : (Number(v) || 0) * count(MEAL_KEYS[m])));
    const totalGrams = gramsPerMeal.reduce((a, b) => a + b, 0);
    if (totalGrams <= 0) return;
    const linkedId = Number(item.productId) || null;
    const product = (linkedId && byId.has(linkedId) && !byId.get(linkedId).ambiguous)
      ? byId.get(linkedId)
      : matchProduct(item.name, byName, byId);
    if (!product) {
      unmatched.push(item.name);
      if (!matched) list.push({ name: item.name, amounts: [...item.amounts], gramsPerMeal, productId: null, unit: "" });
      return;
    }
    const unit = product.unit || "";
    let quantity;
    if (isUnitBased) {
      const COUNT_UNITS = ["عدد", "بطری", "قوطی", "بسته", "شیشه", "کیسه"];
      if (!COUNT_UNITS.includes(normalizePersian(String(unit)))) {
        unsupportedUnits.push(item.name + " (" + unit + ")");
        if (!matched) list.push({ name: item.name, amounts: [...item.amounts], gramsPerMeal, productId: product.id, unit });
        return;
      }
      quantity = totalGrams; // جمع شمارشی: تعداد نفرات × مقدار هر نفر (واحد)
    } else {
      quantity = quantityForProductUnit(totalGrams, unit);
      if (quantity === null) {
        unsupportedUnits.push(item.name + " (" + unit + ")");
        if (!matched) list.push({ name: item.name, amounts: [...item.amounts], gramsPerMeal, productId: product.id, unit });
        return;
      }
    }
    list.push(matched
      ? { productId: product.id, productName: item.name, unit, quantity, amounts: [...item.amounts], gramsPerMeal, notes: "خروج طبق حواله روزانه " + state.meta.season + " / " + state.meta.day }
      : { name: item.name, amounts: [...item.amounts], gramsPerMeal, kg: quantity, quantity, productId: product.id, unit });
  });
  return { list, unmatched, unsupportedUnits };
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
  const dateParts = digits(date).match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  try {
    if (!dateParts || Number(dateParts[2]) < 1 || Number(dateParts[2]) > 12 || Number(dateParts[3]) < 1 || Number(dateParts[3]) > jalaliMonthLength(Number(dateParts[1]), Number(dateParts[2]))) {
      showFlash("تاریخ شمسی معتبر نیست؛ روز و ماه را از تقویم انتخاب کنید.", "error"); return;
    }
  } catch { showFlash("سال واردشده خارج از محدوده تقویم شمسی است.", "error"); return; }
  if (compareJalaliDates(date, jalaliToday()) === 1) { showFlash("تاریخ حواله نمی‌تواند از تاریخ امروز جلوتر باشد. تاریخ امروز یا یکی از تاریخ‌های گذشته را انتخاب کنید.", "error"); return; }
  if (!String(meta.unit || "").trim()) { showFlash("نام یگان یا قسمت را وارد کنید.", "error"); return; }
  const counts = MEAL_KEYS.map((k) => count(k));
  if (counts.every((c) => c === 0)) { showFlash("تعداد نفرات حداقل یک وعده باید بیشتر از صفر باشد.", "error"); return; }

  // چند حواله مستقل می‌توانند برای یک تاریخ و یک یگان صادر شوند؛ یکتایی شماره مدرک کنترل اصلی است.
  const taken = await isDocumentNumberTaken(docNumber, state.archiveId && state.archiveId.startsWith("daily-") ? state.archiveId : null);
  if (taken && !(state.archiveId && state.status === "issued")) { showFlash(`شماره مدرک «${docNumber}» قبلاً در سامانه ثبت شده است. هر شماره مدرک فقط یک‌بار قابل استفاده است؛ شماره پیشنهاد بعدی در جای شماره مدرک نمایش داده می‌شود.`, "error"); return; }

  let matchedBuild = await buildVoucherItems(true);
  if (matchedBuild.unmatched.length) {
    // اقلام بدون کارت: به‌جای توقف خاموش، حسابدار نگاشت را یک‌بار تصمیم می‌گیرد.
    // تا ثبت کامل نگاشت‌ها هیچ موجودی کسر نمی‌شود (انصراف = هیچ).
    const { byName, byId } = await buildProductMap();
    const resolved = await openMappingDialog(matchedBuild.unmatched, byName, byId);
    if (!resolved) {
      showFlash("حواله ثبت نشد: نگاشت اقلام بدون کارت کامل نشد. هیچ قلمی کسر نشده است.\nاقلام بدون کارت: " + matchedBuild.unmatched.join("، ") + "\nبرای اتصال، نام دقیق کالا در کاتالوگ مرکزی را انتخاب یا کارت جدید بسازید.", "error", 0);
      return;
    }
    matchedBuild = await buildVoucherItems(true);
    if (matchedBuild.unmatched.length) {
      showFlash("پس از ثبت نگاشت، هنوز قلم‌هایی بدون کارت دقیق وجود دارد و حواله ثبت نشد (هیچ قلمی کسر نشده):\n" + matchedBuild.unmatched.join("، "), "error", 0);
      return;
    }
  }
  if (matchedBuild.unsupportedUnits.length) {
    showFlash("حواله برای جلوگیری از کسر اشتباه ثبت نشد. هیچ قلمی کسر نشده است.\nواحد نیازمند تعریف ضریب تبدیل از گرم: " + matchedBuild.unsupportedUnits.join("، ") + "\nواحد کارت باید گرم، کیلوگرم یا تن باشد؛ واحدهای شمارشی بدون ضریب مصوب قابل تبدیل از گرم نیستند.", "error", 0);
    return;
  }
  if (!matchedBuild.list.length) {
    showFlash("هیچ قلم قابل ثبت با شناسه و واحد معتبر وجود ندارد؛ هیچ موجودی کسر نشد.", "error", 0);
    return;
  }

  // کنترل موجودی و ثبت خروجی در یک تراکنش اتمیک داخل IndexedDB انجام می‌شود.
  // کنترل موازی و غیراتمیک این فرم حذف شده تا موجودی افتتاحیه/گردش‌های ابطال‌شده باعث خطای کاذب نشوند.

  const id = state.archiveId || "daily-" + docNumber;
  let voucherId = state.voucherId || null;
  const voucherNotes = "حواله روزانه " + state.meta.season + " / " + state.meta.day + " — یگان " + meta.unit + (state.planSource ? " — مأخذ: " + state.planSource.reason : "");
  try {
    if (voucherId && state.status === "issued") {
      // ویرایش حواله ثبت‌شده: فقط اختلاف گردش‌ها اعمال می‌شود.
      await reissueVoucherWithItems(voucherId, matchedBuild.list, {}, "ویرایش حواله روزانه");
      // بازیابی حالتی که گردش‌ها ثبت شده‌اند اما ثبت شماره مدرک در پرونده مرکزی با خطای موقت روبه‌رو شده است.
      if (!(await isDocumentNumberTaken(docNumber))) {
        await registerDocumentNumber({ number: docNumber, date: meta.date, type: "حواله روزانه", unit: meta.unit, refId: id, refUrl: "./pages/daily-voucher.html?archive=" + encodeURIComponent(id) });
      }
    } else if (voucherId && state.status === "draft") {
      // اگر ثبت قبلی به علت کسری/خطای موقت شکست خورده، همان پیش‌نویس با همان شماره اصلاح و دوباره ثبت می‌شود.
      await updateVoucher(voucherId, { voucherNumber: docNumber, date: meta.date, destination: meta.unit, notes: voucherNotes, items: matchedBuild.list });
      await issueVoucher(voucherId, {});
      state.status = "issued";
      await registerDocumentNumber({ number: docNumber, date: meta.date, type: "حواله روزانه", unit: meta.unit, refId: id, refUrl: "./pages/daily-voucher.html?archive=" + encodeURIComponent(id) });
    } else {
      const created = await createVoucher({ voucherNumber: docNumber, date: meta.date, destination: meta.unit, notes: voucherNotes, items: matchedBuild.list });
      voucherId = created;
      state.voucherId = voucherId;
      state.status = "draft";
      save(true);
      await issueVoucher(voucherId, {});
      state.status = "issued";
      // شماره مدرک فقط پس از ثبت موفق گردش‌ها در پرونده مرکزی ثبت می‌شود.
      await registerDocumentNumber({ number: docNumber, date: meta.date, type: "حواله روزانه", unit: meta.unit, refId: id, refUrl: "./pages/daily-voucher.html?archive=" + encodeURIComponent(id) });
    }
  } catch (error) {
    console.error(error);
    // پیش‌نویس ناموفق حذف/باطل نمی‌شود؛ برای تلاش مجدد با همان شماره نگه داشته می‌شود.
    if (voucherId) {
      state.voucherId = voucherId;
      if (state.status !== "issued") state.status = "draft";
      save(true);
    }
    showFlash("ثبت حواله انجام نشد: " + (error.message || "خطای ناشناخته") + "\nپیش‌نویس و شماره مدرک حفظ شد؛ پس از اصلاح علت خطا، دوباره ثبت را بزنید.\nاین پیام تا زمان بستن باقی می‌ماند.", "error", 0);
    return;
  }

  const detail = await buildVoucherItems(false);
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
  showFlash(`حواله با شماره مدرک ${docNumber} ثبت شد و مقدار هر قلم با واحد همان کارت از موجودی کسر گردید.\nتعداد کارت‌های به‌روزشده: ${faDigits(String(detail.list.filter((x) => x.productId).length))}` + (detail.unmatched.length ? `\nاقلام بدون کارت (کسر نشد): ${detail.unmatched.join("، ")}` : "") + "\nدر حال انتقال به مدیریت حواله‌ها…", "success");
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
$("#save").onclick = () => save();
$("#issue").onclick = issue;
$("#cancel-voucher").onclick = cancelVoucherFlow;
$("#print").onclick = () => { save(true); window.print(); };
if (params.get("day") || params.get("season") || params.get("archive") || !state.items?.length) sync(); else render();
