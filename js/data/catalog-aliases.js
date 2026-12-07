// نگاشت مرکزی نام‌ها به شناسهٔ ثابت کاتالوگ کالا — یک هویت برای هر کالا در کل سامانه.
// اصل مأموریت: هیچ اتصالی با حدس انجام نمی‌شود.
//  • نام‌های مترادفِ «قطعی» (بدون ابهام ماهیت و واحد) در SEED_ALIASES ثبت شده‌اند.
//  • بقیهٔ نام‌ها فقط با تأیید صریح حسابدار در فرم حواله روزانه به کارت متصل می‌شوند
//    و آن نگاشت در localStorage ماندگار است (ALIAS_STORE_KEY).
//  • نگاشت‌های تأییدشدهٔ حسابدار بر seedها اولویت دارند.
import { normalizePersian } from "../utils/persianText.js";

export const ALIAS_STORE_KEY = "accounting-product-aliases-v1";

const keyOf = (name) => normalizePersian(String(name || "")).replace(/[\s\u200c]+/g, "");

// نام نرمال‌شده (بدون فاصله) → شناسه کارت اصلی در کاتالوگ مرکزی (js/data/productCatalog.js)
export const SEED_ALIASES = {
  "نمکغذا": 59,          // نمک طعام
  "شکرغذا": 33,          // شکر سفید
  "شکر": 33,             // شکر سفید
  "ربگوجه": 70,          // رب گوجه فرنگی
  "مرغ": 48,             // گوشت مرغ
  "فلفلدلمه": 38,        // فلفل دلمه‌ای
  "خیارسبز": 15,         // خیار
  "شیرتکنفره": 35,       // شیر پاستوریزه
  "کره": 44,             // کره حیوانی
  "پودرنسکافه": 40,      // قهوه
  "عسل": 36,             // عسل طبیعی
  "تنماهی": 43,          // کنسرو ماهی تن
  "ترشیتکنفره": 68,      // ترشی مخلوط
  // کارت‌های مرکزی مأموریت یکپارچه‌سازی (نسخه ۱.۵): فقط یک کارت برای هر قلم مشترک
  "روغنمایع": 71,        // یک کارت واحد «روغن مایع» برای برنامه غذایی و حواله
  "آردنان": 72,          // آرد نان واحد (صبحانه ۱۴۰ / ناهار ۶۰ / شام ۱۴۰ / ماکارونی ۱۰۰)
  "لوبیا": 73,           // کارت مرکزی لوبیا (انواع، کارت تکراری نمی‌سازند)
  "سبزی": 74,            // سبزی واحد
  "پرتقاللیمویی": 75,    // قلم پنجاه‌وهشتم مستند (سند خوانش ردیف ۴۴ فرم)
};

export function loadAliasMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(ALIAS_STORE_KEY) || "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function saveAliasEntry(name, productId, { unit, productName } = {}) {
  const map = loadAliasMap();
  map[keyOf(name)] = {
    productId: Number(productId),
    productName: String(productName || ""),
    unit: String(unit || ""),
    at: new Date().toISOString(),
  };
  localStorage.setItem(ALIAS_STORE_KEY, JSON.stringify(map));
  return map;
}

export function aliasKey(name) {
  return keyOf(name);
}

// شناسهٔ متصل‌شدهٔ یک نام قلم برنامه (اول نگاشت حسابدار، بعد seed) یا null
export function resolveAlias(name, map = loadAliasMap()) {
  const key = keyOf(name);
  const entry = map[key];
  if (entry && Number(entry.productId) > 0) return Number(entry.productId);
  const seeded = SEED_ALIASES[key];
  return seeded ? Number(seeded) : null;
}
