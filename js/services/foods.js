// ==================================================================
// سرویس «لیست غذاها» — مأموریت یکپارچه‌سازی ۱.۵
// هر غذا فقط به گروه مجاز خودش تعلق دارد (صبحانه/ناهار/شام) و سیستم اجازه
// نمی‌دهد غذای یک گروه در وعدهٔ دیگر انتخاب شود.
// هر ماده: نام قلم + مقدار برای هر نفر + واحد + کارت حسابداری مرتبط.
// ذخیره‌سازی: localStorage با کلید accounting-foods-v2 (به‌صورت خودکار داخل
// پشتیبان JSON قالب accounting-backup-v1 می‌رود) + آینهٔ SQLite در نسخه ویندوز.
// حذف غذا = بایگانی (سوابق برنامه و حواله‌های تاریخی دست‌نخورده می‌مانند).
// حذف دائمی فقط برای غذای بدون ارجاع در برنامه هفتگی مجاز است.
// ==================================================================
const STORE_KEY = "accounting-foods-v2";
export const FOOD_GROUPS = ["صبحانه", "ناهار", "شام"];
export const INGREDIENT_UNITS = ["گرم", "واحد"];
const FOODS_CHANGED = "accounting:foods-changed";

function nowIso() { return new Date().toISOString(); }
function digitsOf(v) { return String(v ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/g, "."); }

function readRaw() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (raw && typeof raw === "object" && Array.isArray(raw.foods)) return raw;
  } catch {}
  return null;
}
function writeRaw(data) {
  localStorage.setItem(STORE_KEY, JSON.stringify(data));
  // آینه در SQLite نسخه ویندوز (kv) — در نسخه وب بی‌اثر است.
  import("../storage/indexeddb.js").then(({ saveFormSnapshot, isDesktopEdition }) => {
    if (isDesktopEdition()) saveFormSnapshot(STORE_KEY, JSON.stringify(data)).catch(() => {});
  }).catch(() => {});
  notify();
}
function notify() {
  try { localStorage.setItem("accounting-data-stamp", String(Date.now())); } catch {}
  // dispatch معوق: شنونده‌ها (رندر صفحات) باید خارج از چرخهٔ رویداد change/blur اجرا شوند
  // وگرنه replaceChildren حین پردازش رویداد، نود در حال جابه‌جایی را خراب می‌کند.
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    setTimeout(() => {
      try {
        window.dispatchEvent(new CustomEvent(FOODS_CHANGED, { detail: { store: "foods", at: Date.now() } }));
        window.dispatchEvent(new CustomEvent("accounting:data-changed", { detail: { op: "foods", at: Date.now() } }));
      } catch {}
    }, 0);
  }
}

// ---------- seed پیش‌فرض (نمونه‌های قابل اصلاح از دستور مأموریت) ----------
// مقادیر اولیه صرفاً «پیشنهاد» هستند و از رابط کاربری قابل ویرایش‌اند؛
// اتصال به کارت فقط برای نام‌های قطعی انجام شده؛ بقیه null (نگاشت با حسابدار).
export const DEFAULT_FOODS = [
  {
    name: "کره و مربا", group: "صبحانه",
    ingredients: [
      { name: "کره", amountPerPerson: 25, unit: "گرم", productId: 44 },
      { name: "مربا", amountPerPerson: 40, unit: "گرم", productId: null },
      { name: "آرد نان", amountPerPerson: 140, unit: "گرم", productId: 72 },
      { name: "شیر (اختیاری)", amountPerPerson: 200, unit: "گرم", productId: 35 },
    ],
  },
  {
    name: "قورمه‌سبزی", group: "ناهار",
    ingredients: [
      { name: "برنج", amountPerPerson: 170, unit: "گرم", productId: 7 },
      { name: "روغن", amountPerPerson: 25, unit: "گرم", productId: 71 },
      { name: "سبزی", amountPerPerson: 100, unit: "گرم", productId: 74 },
      { name: "آرد نان", amountPerPerson: 60, unit: "گرم", productId: 72 },
      { name: "لوبیا", amountPerPerson: 85, unit: "گرم", productId: 73 },
      { name: "دلستر", amountPerPerson: 1, unit: "واحد", productId: null },
    ],
  },
  {
    name: "کتلت", group: "شام",
    ingredients: [
      { name: "کتلت", amountPerPerson: 200, unit: "گرم", productId: null },
      { name: "روغن", amountPerPerson: 15, unit: "گرم", productId: 71 },
      { name: "آرد نان", amountPerPerson: 140, unit: "گرم", productId: 72 },
      { name: "خیارشور", amountPerPerson: 45, unit: "گرم", productId: null },
      { name: "سس", amountPerPerson: 20, unit: "گرم", productId: null },
    ],
  },
  {
    name: "عدسی", group: "ناهار",
    ingredients: [
      { name: "عدس", amountPerPerson: 100, unit: "گرم", productId: 37 },
      { name: "برنج", amountPerPerson: 140, unit: "گرم", productId: 7 },
      { name: "روغن", amountPerPerson: 25, unit: "گرم", productId: 71 },
      { name: "پیاز", amountPerPerson: 30, unit: "گرم", productId: 64 },
    ],
  },
];

function ensureSeed(data) {
  if (data.foods.length) return data;
  DEFAULT_FOODS.forEach((food, index) => {
    data.foods.push({
      id: index + 1,
      name: food.name,
      group: food.group,
      archived: false,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      ingredients: food.ingredients.map((ing) => ({ ...ing })),
    });
  });
  data.seeded = true;
  return data;
}

export function loadFoodsData() {
  let data = readRaw();
  if (!data) {
    data = { format: "accounting-foods-v2", foods: [] };
    ensureSeed(data);
    writeRaw(data);
  }
  return data;
}

export function listFoods(options = {}) {
  const { group, includeArchived = false } = options;
  const { foods } = loadFoodsData();
  return foods
    .filter((food) => (includeArchived ? true : !food.archived))
    .filter((food) => !group || food.group === group)
    .sort((a, b) => String(a.name).localeCompare(String(b.name), "fa"));
}

export function getFood(id) {
  const { foods } = loadFoodsData();
  return foods.find((food) => Number(food.id) === Number(id)) || null;
}

function validateFood(input) {
  const name = String(input.name || "").trim();
  if (!name) throw new Error("نام غذا الزامی است.");
  if (!FOOD_GROUPS.includes(input.group)) {
    throw new Error("گروه غذا باید یکی از صبحانه، ناهار یا شام باشد؛ غذای هر گروه فقط در وعدهٔ مجاز خودش قابل انتخاب است.");
  }
  const ingredients = Array.isArray(input.ingredients) ? input.ingredients : [];
  ingredients.forEach((ing, index) => {
    if (!String(ing.name || "").trim()) throw new Error(`نام مادهٔ ردیف ${index + 1} الزامی است.`);
    const amount = Number(digitsOf(ing.amountPerPerson));
    if (!Number.isFinite(amount) || amount <= 0) throw new Error(`مقدار هر نفر برای «${ing.name}» باید عددی مثبت باشد.`);
    if (!INGREDIENT_UNITS.includes(ing.unit)) throw new Error(`واحد «${ing.name}» باید گرم یا واحد باشد.`);
    ing.amountPerPerson = amount;
    ing.productId = ing.productId == null ? null : Number(ing.productId);
  });
  return { name, group: input.group, ingredients };
}

export function addFood(input) {
  const data = loadFoodsData();
  const clean = validateFood(input);
  const duplicate = data.foods.some((food) => food.name === clean.name && !food.archived);
  if (duplicate) throw new Error(`غذای «${clean.name}» از قبل در لیست غذاها وجود دارد.`);
  const id = Math.max(0, ...data.foods.map((food) => Number(food.id) || 0)) + 1;
  const food = { id, ...clean, archived: false, createdAt: nowIso(), updatedAt: nowIso() };
  data.foods.push(food);
  writeRaw(data);
  return food;
}

export function updateFood(id, input) {
  const data = loadFoodsData();
  const food = data.foods.find((row) => Number(row.id) === Number(id));
  if (!food) throw new Error("غذای موردنظر پیدا نشد.");
  const clean = validateFood(input);
  const duplicate = data.foods.some((row) => row.name === clean.name && !row.archived && Number(row.id) !== Number(id));
  if (duplicate) throw new Error(`غذای «${clean.name}» از قبل وجود دارد.`);
  Object.assign(food, clean, { updatedAt: nowIso() });
  writeRaw(data);
  return food;
}

export function archiveFood(id) {
  const data = loadFoodsData();
  const food = data.foods.find((row) => Number(row.id) === Number(id));
  if (!food) throw new Error("غذای موردنظر پیدا نشد.");
  food.archived = true;
  food.updatedAt = nowIso();
  writeRaw(data);
  return food;
}

export function restoreFood(id) {
  const data = loadFoodsData();
  const food = data.foods.find((row) => Number(row.id) === Number(id));
  if (!food) throw new Error("غذای موردنظر پیدا نشد.");
  food.archived = false;
  food.updatedAt = nowIso();
  writeRaw(data);
  return food;
}

// حذف دائمی فقط برای غذای بدون ارجاع در برنامه هفتگی (سوابق اسناد هرگز حذف نمی‌شوند)
export async function deleteFood(id, planReferencesFood) {
  const data = loadFoodsData();
  const index = data.foods.findIndex((row) => Number(row.id) === Number(id));
  if (index < 0) throw new Error("غذای موردنظر پیدا نشد.");
  const food = data.foods[index];
  const referenced = typeof planReferencesFood === "function" ? planReferencesFood(food) : false;
  if (referenced) {
    throw new Error(`غذای «${food.name}» در برنامه غذایی هفتگی استفاده شده است؛ به‌جای حذف، بایگانی کنید تا سوابق برنامه و حواله‌ها سالم بماند.`);
  }
  data.foods.splice(index, 1);
  writeRaw(data);
  return true;
}

// ترکیب یک غذا برای مصرف حواله و برنامه هفتگی
export function foodComposition(food) {
  if (!food) return [];
  return (food.ingredients || []).map((ing) => ({
    name: String(ing.name || "").trim(),
    amountPerPerson: Number(ing.amountPerPerson) || 0,
    unit: ing.unit === "واحد" ? "واحد" : "گرم",
    productId: ing.productId == null ? null : Number(ing.productId),
  }));
}

export function onFoodsChanged(handler) {
  if (typeof window === "undefined" || !window.addEventListener) return () => {};
  window.addEventListener(FOODS_CHANGED, handler);
  return () => window.removeEventListener(FOODS_CHANGED, handler);
}
