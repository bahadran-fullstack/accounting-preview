// مهاجرت امن طرح داده برنامه هفتگی (نسخه ۱ → نسخه ۲) — مشترک بین صفحه برنامه، مأخذ حواله و پشتیبان.
// قواعد مهاجرت (بدون تخریب):
//  • برنامه‌های ذخیره‌شدهٔ نسخه ۱ (۵۸ ردیف با تکرار «شیر تک نفره») به ساختار ۵۸ قلم یکتا منتقل می‌شوند.
//  • مقادیر ردیف تکراری دومِ شیر با ردیف یکتای شیر «ادغام عددی» می‌شود:
//      عدد+عدد = جمع، عدد+(*/خالی) = عدد، (*/خالی)+(*/خالی) = «*» — هیچ اطلاعاتی دور ریخته نمی‌شود.
//  • ردیف «پرتقال لیمویی» (قلم ۵۸ مستند) با مقدار «*» برای روزها اضافه می‌شود
//    (خوانش روزهای فرم ناخوانا است؛ جمع هفتگی مستند ۲۵۰/۲۵۰/۷۵ در سند خوانش ثبت است).
//  • برنامه‌های نسخه ۲ با پرچم version:2 ذخیره می‌شوند تا دوباره مهاجرت نشوند.
import { MEAL_PLAN_NAMES, MEAL_PLAN_NAMES_V1, V1_TO_V2_INDEX, V2_ORANGE_INDEX } from "../data/mealPlanNames.js";

const STORE_KEY = "accounting-weekly-plans-by-season-v1";
const SEASONS = ["بهار", "تابستان", "پاییز", "زمستان"];

function isLegacyItems(items) {
  return Array.isArray(items) && items.length === 58
    && String(items[0]?.name || "").trim() === "برنج هندی"
    && String(items[39]?.name || "").trim() === "شیر تک نفره";
}

function mergeCell(a, b) {
  const read = (v) => {
    const s = String(v ?? "").trim();
    if (s === "" || s === "*") return null;
    const n = Number(s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/g, "."));
    return Number.isFinite(n) && n !== 0 ? n : null;
  };
  const x = read(a), y = read(b);
  if (x === null && y === null) return "*";
  if (x === null) return String(y);
  if (y === null) return String(x);
  return String(x + y);
}

function migratePlan(plan) {
  if (!plan || plan.version === 2 || !isLegacyItems(plan.items)) return plan;
  const legacy = plan.items;
  const values = new Array(58).fill(null);
  legacy.forEach((item, v1) => {
    const target = V1_TO_V2_INDEX[v1];
    if (target < 0) return; // تکراری شیر — بعداً ادغام
    values[target] = [...(item.values || [])];
  });
  // ادغام ردیف تکراری شیر (v1[39]) در ردیف یکتای شیر (v2[35])
  const dup = legacy[39];
  if (dup && Array.isArray(values[35])) {
    (dup.values || []).forEach((cell, i) => {
      values[35][i] = mergeCell(values[35][i], cell);
    });
  }
  const items = values.map((row, i) => ({
    id: i + 1,
    name: row ? String(legacy.find((_, v1) => V1_TO_V2_INDEX[v1] === i)?.name ?? MEAL_PLAN_NAMES[i]) : MEAL_PLAN_NAMES[i],
    values: row || Array(21).fill("*"),
  }));
  items[V2_ORANGE_INDEX].name = MEAL_PLAN_NAMES[V2_ORANGE_INDEX];
  // توضیح مستند مهاجرت روی خود برنامه — بدون تغییر وضعیت و مأخذ
  const notes = Array.isArray(plan.migrationNotes) ? plan.migrationNotes.slice() : [];
  notes.push("مهاجرت نسخه ۲: تکرار «شیر تک نفره» ادغام شد و قلم «پرتقال لیمویی» (مستند فرم کاغذی ردیف ۴۴) افزوده شد.");
  return { ...plan, version: 2, items, migrationNotes: notes };
}

// خواندن + مهاجرت + ذخیرهٔ یک‌بارهٔ همه فصل‌ها
export function readAndMigratePlans() {
  let plans = {};
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (raw && typeof raw === "object") plans = raw;
  } catch { plans = {}; }
  let changed = false;
  SEASONS.forEach((season) => {
    const plan = plans[season];
    if (plan && plan.version !== 2) {
      plans[season] = migratePlan(plan);
      if (plans[season] !== plan) changed = true;
    }
  });
  if (changed) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(plans)); } catch {}
  }
  return plans;
}

export function isPlanSchemaV2(plan) {
  return Boolean(plan && plan.version === 2);
}

// نام‌های نسخه ۱ برای سازگاری خواننده‌های قدیمی
export { MEAL_PLAN_NAMES_V1 };
