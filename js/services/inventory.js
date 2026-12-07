import { productCatalog, DEVELOPER_NAME } from "../data/productCatalog.js";
import {
  addTransaction,
  getAllProducts,
  getAllTransactions,
  getTransactionsByProduct,
} from "../storage/indexeddb.js";

const baseById = new Map(productCatalog.map((product) => [Number(product.id), product]));
const faDigits = "۰۱۲۳۴۵۶۷۸۹";

export { DEVELOPER_NAME };

export function toPersianDigits(value) {
  return String(value ?? "").replace(/\d/g, (digit) => faDigits[Number(digit)]);
}

export function formatAmount(value, maximumFractionDigits = 3) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return "۰";
  // مقادیر بسیار ریز (مانند زعفران با واحد سوت) نباید به صفر گرد شوند.
  if (number !== 0 && Math.abs(number) < 0.001) {
    return new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 6, maximumSignificantDigits: 3 }).format(number);
  }
  return new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits,
    minimumFractionDigits: 0,
  }).format(number);
}

export function todayISO() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function formatOperationDate(value) {
  if (!value) return "—";
  const source = String(value);
  const normalised = source.replace(/[۰-۹]/g, (digit) => String(faDigits.indexOf(digit)));
  // Preserve legacy Jalali text dates that cannot safely be parsed as Gregorian.
  if (/^\d{3,4}[\/-]\d{1,2}[\/-]\d{1,2}$/.test(normalised) && Number(normalised.slice(0, 4)) < 1700) {
    return toPersianDigits(normalised.replace(/-/g, "/"));
  }
  const date = /^\d{4}-\d{2}-\d{2}$/.test(normalised)
    ? new Date(`${normalised}T12:00:00`)
    : new Date(normalised);
  if (Number.isNaN(date.getTime())) return source;
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

function jalaliDateToGregorianKey(year, month, day) {
  let jy = Number(year) + 1595;
  const jm = Number(month);
  let days = -355668 + 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + Number(day);
  days += jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186;

  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  while (gm < 12 && gd > monthDays[gm]) {
    gd -= monthDays[gm];
    gm++;
  }
  return `${gy}-${String(gm + 1).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
}

export function operationDateKey(value) {
  if (!value) return "";
  const source = String(value);
  const normalised = source.replace(/[۰-۹]/g, (digit) => String(faDigits.indexOf(digit)));
  if (/^\d{4}-\d{2}-\d{2}/.test(normalised)) return normalised.slice(0, 10);
  const jalali = normalised.match(/^(\d{3,4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  if (jalali) return jalaliDateToGregorianKey(jalali[1], jalali[2], jalali[3]);
  const parsed = new Date(normalised);
  return Number.isNaN(parsed.getTime()) ? source : parsed.toISOString().slice(0, 10);
}

// نمایش شمسی برای ورودی‌های فرم؛ تاریخ ذخیره‌سازی همچنان ISO برای مرتب‌سازی دقیق باقی می‌ماند.
export function isoToJalaliInput(value) {
  if (!value) return "";
  const normalised = String(value).replace(/[۰-۹]/g, (digit) => String(faDigits.indexOf(digit)));
  let date;
  if (/^\d{4}-\d{2}-\d{2}/.test(normalised)) date = new Date(`${normalised.slice(0, 10)}T12:00:00`);
  else if (/^\d{4}[\/-]\d{1,2}[\/-]\d{1,2}$/.test(normalised) && Number(normalised.slice(0, 4)) < 1700) return toPersianDigits(normalised.replace(/-/g, "/"));
  else date = new Date(normalised);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

// تبدیل ورودی شمسی کاربر به ISO برای ذخیره‌سازی؛ خروجی null یعنی تاریخ نامعتبر است.
export function jalaliInputToISO(text) {
  const normalised = String(text ?? "").replace(/[۰-۹]/g, (digit) => String(faDigits.indexOf(digit))).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).trim().replace(/-/g, "/");
  const match = normalised.match(/^(\d{3,4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (month > 6 && day > 30) return null;
  if (month === 12 && day > 30) return null;
  return jalaliDateToGregorianKey(year, month, day);
}

export function operationDateForInput(value) {
  if (!value) return "";
  const normalised = String(value).replace(/[۰-۹]/g, (digit) => String(faDigits.indexOf(digit)));
  if (!/^\d{4}-\d{2}-\d{2}/.test(normalised) && !/^\d{3,4}[\/-]\d{1,2}[\/-]\d{1,2}$/.test(normalised)) return "";
  return isoToJalaliInput(value);
}

export function getProductSymbol(product) {
  const category = String(product.category || "").toLowerCase();
  if (category.includes("غلات")) return "🌾";
  if (category.includes("حبوبات")) return "🫘";
  if (category.includes("سبزی")) return "🥬";
  if (category.includes("میوه")) return "🍎";
  if (category.includes("پروتئین")) return "🍗";
  if (category.includes("لبنیات")) return "🥛";
  if (category.includes("نوشیدنی")) return "🫖";
  if (category.includes("روغن")) return "🫗";
  if (category.includes("ادویه")) return "🧂";
  return "📦";
}

export function normaliseProductId(row) {
  if (row?.productId != null && Number.isFinite(Number(row.productId))) return Number(row.productId);
  const legacy = String(row?.cardId || "");
  const match = legacy.match(/(\d+)$/);
  return match ? Number(match[1]) : null;
}

function isActive(row) {
  return !row.voided && row.status !== "voided" && !row.demo;
}

function fingerprint(row, productId) {
  return [
    productId,
    operationDateKey(row.date || row.createdAt),
    row.type,
    Number(row.amount || 0).toFixed(6),
    String(row.documentNumber || row.doc || "").trim(),
    String(row.section || "").trim(),
    String(row.description || row.desc || "").trim(),
  ].join("|").toLowerCase();
}

// Old prototypes used several localStorage keys. Import without deleting the source;
// this is idempotent and runs only when a product card is opened.
export async function importLegacyLocalStorage(productId) {
  if (!("localStorage" in window)) return 0;
  const id = Number(productId);
  const keys = [
    `accounting_product_${id}`,
    `transactions_card_${id}`,
    `transactions_${id}`,
    `card_card_${id}_transactions`,
    `card_${id}_transactions`,
  ];
  const current = await getTransactionsByProduct(id);
  const known = new Set(current.map((row) => fingerprint(row, id)));
  let imported = 0;

  for (const key of keys) {
    let parsed;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      parsed = JSON.parse(raw);
    } catch (_) {
      continue;
    }
    const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.transactions) ? parsed.transactions : [];
    for (const legacy of rows) {
      const amount = Number(legacy.amount || 0);
      const inAmount = Number(legacy.in || 0);
      const outAmount = Number(legacy.out || 0);
      const common = {
        productId: id,
        date: legacy.date || legacy.createdAt || todayISO(),
        documentNumber: legacy.documentNumber || legacy.doc || "ثبت‌شده در نسخه قبلی",
        section: legacy.section || "انبار اصلی",
        description: legacy.description || legacy.desc || "انتقال از داده‌های نسخه قبلی",
        createdAt: legacy.createdAt || new Date().toISOString(),
        legacyImported: true,
      };
      const records = [];
      if (legacy.type === "in" || legacy.type === "out") {
        records.push({ ...common, type: legacy.type, amount: amount || inAmount || outAmount });
      } else {
        if (inAmount > 0) records.push({ ...common, type: "in", amount: inAmount, description: common.description + " (دریافتی)" });
        if (outAmount > 0) records.push({ ...common, type: "out", amount: outAmount, description: common.description + " (واگذاری)" });
      }
      for (const record of records) {
        if (!Number.isFinite(record.amount) || record.amount <= 0) continue;
        const keyValue = fingerprint(record, id);
        if (known.has(keyValue)) continue;
        await addTransaction(record, { allowNegative: true, allowDuplicateDocument: true });
        known.add(keyValue);
        imported++;
      }
    }
  }
  return imported;
}

export async function getInventoryOverview() {
  const [storedProducts, transactions] = await Promise.all([getAllProducts(), getAllTransactions()]);
  const customProducts = storedProducts
    .filter((item) => Number(item.id) > 70 || item.isCustom)
    .filter((item) => !item.archived && !item.reserved);

  // کاتالوگ مرکزی: برای کارت‌های پایه (۱ تا ۷۰) نام/واحد/دستهٔ ذخیره‌شدهٔ حسابدار
  // بر فایل استاتیک اولویت دارد (ویرایش حسابدار قبلاً زیر فایل استاتیک دفن می‌شد)؛
  // کارت‌های آرشیوشده از فهرست فعال کنار گذاشته می‌شوند ولی گردش تاریخی‌شان محفوظ است.
  const storedById = new Map();
  storedProducts
    .filter((item) => !item.reserved && Number(item.id) > 0)
    .forEach((item) => storedById.set(Number(item.id), item));

  const products = [
    ...productCatalog
      .map((product) => {
        const pid = Number(product.id);
        const stored = storedById.get(pid);
        if (stored?.archived) return null;
        return {
          ...product,
          ...(stored
            ? {
                name: stored.name || product.name,
                unit: stored.unit || product.unit,
                category: stored.category || product.category,
              }
            : {}),
          initialStock: Number(product.stock || 0),
          isCustom: false,
        };
      })
      .filter(Boolean),
    ...customProducts.filter((item) => !baseById.has(Number(item.id))),
  ];

  const byProduct = new Map();
  for (const transaction of transactions) {
    const id = normaliseProductId(transaction);
    if (!id) continue;
    if (!byProduct.has(id)) byProduct.set(id, []);
    byProduct.get(id).push(transaction);
  }

  const snapshots = products.map((product) => {
    const rows = byProduct.get(Number(product.id)) || [];
    const active = rows.filter(isActive);
    const totalIn = active.reduce((sum, row) => sum + (row.type === "in" ? Number(row.amount || 0) : 0), 0);
    const totalOut = active.reduce((sum, row) => sum + (row.type === "out" ? Number(row.amount || 0) : 0), 0);
    const opening = Number(product.initialStock ?? product.stock ?? 0);
    // اگر کارت فقط ردیف آزمایشی داشته باشد، موجودی واقعی همان موجودی اولیه می‌ماند.
    const balance = (totalIn || totalOut) ? totalIn - totalOut : opening;
    const latest = [...rows].sort((a, b) =>
      operationDateKey(b.date || b.createdAt).localeCompare(operationDateKey(a.date || a.createdAt))
    )[0];
    return {
      ...product,
      id: Number(product.id),
      balance,
      totalIn,
      totalOut,
      transactionCount: rows.length,
      activeTransactionCount: active.length,
      lastActivity: latest?.date || latest?.createdAt || null,
      symbol: getProductSymbol(product),
      status: balance <= 0 ? "empty" : balance < Math.max(opening * 0.2, 1) ? "low" : "good",
    };
  });

  const categories = [...new Set(snapshots.map((product) => product.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "fa"));
  return {
    products: snapshots.sort((a, b) => a.name.localeCompare(b.name, "fa")),
    categories,
    transactions,
    stats: {
      products: snapshots.length,
      categories: categories.length,
      zeroStock: snapshots.filter((product) => product.balance <= 0).length,
      totalTransactions: transactions.length,
      activeTransactions: transactions.filter(isActive).length,
    },
  };
}
