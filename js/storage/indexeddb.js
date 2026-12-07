// Shared IndexedDB layer for the browser preview.
// The final Windows edition will move this data model to SQLite.
// IMPORTANT: keep the database name stable so existing browser data remains available.
const DB_NAME = "AccountingSystemDB";
let dbInstance = null;
let openingPromise = null;

// بوت‌استرپ کاتالوگ مرکزی — فقط برای «پایگاه دادهٔ تازه»:
//  • ۷۰ کارت پایه از js/data/productCatalog.js در فروشگاه products ثبت می‌شود.
//  • کارت «برنج ایرانی درجه یک» (id 6) به‌صورت آرشیو ثبت می‌شود (تکراری با برنج هندی؛
//    گردش‌های تاریخی حذف نمی‌شوند).
//  • کارت «برنج هندی» (id 7) موجودی اولیهٔ هدف ۵۰۰۰ کیلوگرم می‌گیرد و یک سند افتتاحیهٔ
//    واقعی با تاریخ ۱۴۰۵/۰۱/۰۱ برای آن ثبت می‌شود.
// پایگاه‌های دارای دادهٔ کاربر هرگز دست‌نخورده باقی می‌مانند.
const CATALOG_BOOTSTRAP_FLAG = "accounting-catalog-bootstrap-v1";

async function ensureCatalogBootstrap() {
  let already = false;
  try { already = localStorage.getItem(CATALOG_BOOTSTRAP_FLAG) === "1"; } catch (_) { already = false; }
  if (already) return;
  const db = dbInstance;
  if (!db) return;
  const count = await new Promise((resolve, reject) => {
    const tx = db.transaction("products", "readonly");
    const request = tx.objectStore("products").count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("شمارش کارت‌های موجود ناموفق بود."));
  });
  if (Number(count) === 0) {
    const now = new Date().toISOString();
    const seedRows = (productCatalog || []).map((item) => ({
      id: Number(item.id),
      name: item.name,
      category: item.category || "",
      unit: item.unit || "",
      stock: Number(item.stock || 0),
      initialStock: 0,
      icon: item.icon || "",
      code: "PRD-" + String(item.id).padStart(3, "0"),
      isCustom: false,
      archived: Number(item.id) === 6,
      status: Number(item.id) === 6 ? "غیرفعال — کارت تکراری برنج" : "فعال",
      createdAt: now,
      updatedAt: now,
    }));
    const rice = seedRows.find((row) => row.id === 7);
    if (rice) rice.initialStock = 5000;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["products", "transactions"], "readwrite");
      const products = tx.objectStore("products");
      const movements = tx.objectStore("transactions");
      seedRows.forEach((row) => products.put(row));
      if (rice) {
        movements.add({
          productId: 7, cardId: "card_7", type: "in", amount: 5000, date: "1405/01/01",
          documentNumber: "افتتاحیه", section: "افتتاحیه",
          description: "موجودی اولیه برنج هندی — پایگاه داده تازه (۵٬۰۰۰ کیلوگرم)",
          openingStock: true, createdAt: now,
        });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("ثبت بوت‌استرپ کاتالوگ ناموفق بود."));
      tx.onabort = () => reject(tx.error || new Error("بوت‌استرپ کاتالوگ لغو شد."));
    });
    console.info("کاتالوگ مرکزی (۷۰ کارت پایه) در پایگاه دادهٔ تازه ایجاد شد.");
  }
  try { localStorage.setItem(CATALOG_BOOTSTRAP_FLAG, "1"); } catch (_) {}
}


// ---------- مهاجرت افزوده‌ای کاتالوگ مرکزی نسخه ۲ (مأموریت یکپارچه‌سازی ۱.۵) ----------
// برای پایگاه‌های «موجود» هم اجرا می‌شود (برخلاف بوت‌استرپ که فقط پایگاه تازه است):
//  • کارت‌های مرکزی جدید (روغن مایع ۷۱، آرد نان ۷۲، لوبیا ۷۳، سبزی ۷۴، پرتقال لیمویی ۷۵)
//    فقط در صورتی ثبت می‌شوند که نه با شناسه و نه با نام نرمال‌شده موجود نباشند.
//  • کارت‌های «انواع روغن» (۲۰-۲۴) که هیچ گردشی ندارند، به‌جای نمایش تکراری بایگانی می‌شوند
//    (هیچ چیز حذف نمی‌شود؛ کارت دارای گردش دست‌نخورده می‌ماند).
const CATALOG_MIGRATION_FLAG = "accounting-catalog-migration-v2";
async function __local_ensureCentralCatalogMigration() {
  let done = false;
  try { done = localStorage.getItem(CATALOG_MIGRATION_FLAG) === "1"; } catch (_) { done = false; }
  if (done || !dbInstance) return { added: 0, archived: 0 };
  const products = await __local_getAllProducts();
  const norm = (n) => normalizePersian(String(n || "")).replace(/\s+/g, " ").trim().toLocaleLowerCase("fa-IR");
  const now = new Date().toISOString();
  const additions = [];
  (productCatalog || []).filter((c) => Number(c.id) >= 71).forEach((item) => {
    const byId = products.some((p) => Number(p.id) === Number(item.id));
    const byName = products.some((p) => !p.reserved && norm(p.name) === norm(item.name));
    if (!byId && !byName) {
      additions.push({
        id: Number(item.id), name: item.name, category: item.category || "", unit: item.unit || "کیلوگرم",
        stock: 0, initialStock: 0, icon: item.icon || "", code: "PRD-" + String(item.id).padStart(3, "0"),
        isCustom: false, archived: false, status: "فعال — کارت مرکزی مأموریت یکپارچه‌سازی",
        createdAt: now, updatedAt: now,
      });
    }
  });
  const allTx = await __local_getAllTransactions();
  const txCount = (pid) => allTx.filter((r) => Number(r.productId) === Number(pid) || r.cardId === "card_" + Number(pid)).length;
  const archivedNow = [];
  for (const p of products) {
    if (!p || p.reserved || p.archived) continue;
    if (![20, 21, 22, 23, 24].includes(Number(p.id))) continue;
    if (txCount(p.id) === 0) archivedNow.push(Number(p.id));
  }
  await new Promise((resolve, reject) => {
    const tx = dbInstance.transaction(["products"], "readwrite");
    const store = tx.objectStore("products");
    additions.forEach((row) => store.put(row));
    archivedNow.forEach((pid) => {
      const existing = products.find((row) => Number(row.id) === pid);
      if (existing) store.put({ ...existing, archived: true, status: "بایگانی — قاعده یکتایی «روغن مایع» (کارت مرکزی ۷۱)", updatedAt: now });
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("مهاجرت کاتالوگ ناموفق بود."));
    tx.onabort = () => reject(tx.error || new Error("مهاجرت کاتالوگ لغو شد."));
  });
  try { localStorage.setItem(CATALOG_MIGRATION_FLAG, "1"); } catch (_) {}
  if (additions.length || archivedNow.length) {
    console.info("مهاجرت کاتالوگ نسخه ۲:", additions.length + " کارت افزوده، " + archivedNow.length + " کارت روغنِ بدون گردش بایگانی شد.");
  }
  // ---------- مهاجرت نسخه ۳: فهرست کارت‌های فعال فقط اقلام اصلی برنامه غذایی ----------
  // قاعده: کارت‌های خارج از فهرست ۵۸ قلمِ برنامه که هیچ گردشی ندارند بایگانی می‌شوند؛
  // کارت‌های دارای گردش، کارت‌های متصل لیست غذاها و هدف نگاشت‌های حسابدار (seed و ذخیره‌شده) فعال می‌مانند.
  // هیچ چیز حذف نمی‌شود؛ بازگردانی از فیلتر بایگانی فهرست کارت‌ها ممکن است.
  const M3_FLAG = "accounting-catalog-migration-v3";
  let m3done = false;
  try { m3done = localStorage.getItem(M3_FLAG) === "1"; } catch (_) {}
  if (!m3done) {
    try {
      const { MEAL_PLAN_NAMES } = await import("../data/mealPlanNames.js");
      const aliasMod = await import("../data/catalog-aliases.js");
      const programNames = new Set(MEAL_PLAN_NAMES.map((n) => norm(n)));
      const linked = new Set(Object.values(aliasMod.SEED_ALIASES || {}).map((id) => Number(id)));
      Object.values(aliasMod.loadAliasMap() || {}).forEach((entry) => { if (entry && entry.productId) linked.add(Number(entry.productId)); });
      let foodsLinked = new Set();
      try {
        const foodsStore = JSON.parse(localStorage.getItem("accounting-foods-v2") || "{}");
        foodsLinked = new Set((foodsStore.foods || []).flatMap((f) => (f.ingredients || []).map((i) => Number(i.productId)).filter((id) => id)));
      } catch (_) {}
      const archivedM3 = [];
      for (const p of products) {
        if (!p || p.reserved || p.archived) continue;
        if (txCount(p.id) > 0) continue; // دارای گردش: دست‌نخورده
        if (linked.has(Number(p.id)) || foodsLinked.has(Number(p.id))) continue;
        if (programNames.has(norm(p.name))) continue;
        archivedM3.push(Number(p.id));
      }
      if (archivedM3.length) {
        await new Promise((resolve, reject) => {
          const tx = dbInstance.transaction(["products"], "readwrite");
          const store = tx.objectStore("products");
          archivedM3.forEach((pid) => {
            const existing = products.find((row) => Number(row.id) === pid);
            if (existing) store.put({ ...existing, archived: true, status: "بایگانی — خارج از اقلام برنامه غذایی (بدون گردش)؛ بازگردانی از فیلتر بایگانی", updatedAt: now });
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error("مهاجرت v3 ناموفق بود."));
          tx.onabort = () => reject(tx.error || new Error("مهاجرت v3 لغو شد."));
        });
        console.info("مهاجرت کاتالوگ نسخه ۳:", archivedM3.length + " کارت غیربرنامه‌ایِ بدون گردش بایگانی شد.");
      }
      try { localStorage.setItem(M3_FLAG, "1"); } catch (_) {}
    } catch (error) { console.warn("مهاجرت کاتالوگ نسخه ۳ ناموفق بود", error); }
  }
  return { added: additions.length, archived: archivedNow.length };
}

function ensureSchema(db, upgradeTransaction) {
  if (!db.objectStoreNames.contains("products")) {
    db.createObjectStore("products", { keyPath: "id" });
  }
  if (!db.objectStoreNames.contains("transactions")) {
    db.createObjectStore("transactions", { keyPath: "id", autoIncrement: true });
  }
  if (!db.objectStoreNames.contains("cards")) {
    db.createObjectStore("cards", { keyPath: "id" });
  }
  if (!db.objectStoreNames.contains("vouchers")) {
    const vouchers = db.createObjectStore("vouchers", { keyPath: "id", autoIncrement: true });
    vouchers.createIndex("voucherNumber", "voucherNumber", { unique: true });
    vouchers.createIndex("date", "date", { unique: false });
    vouchers.createIndex("status", "status", { unique: false });
  }
  if (!db.objectStoreNames.contains("documentNumbers")) {
    db.createObjectStore("documentNumbers", { keyPath: "number" });
  }
  if (!db.objectStoreNames.contains("auditLog")) {
    db.createObjectStore("auditLog", { keyPath: "id", autoIncrement: true });
  }
  const products = upgradeTransaction.objectStore("products");
  if (!products.indexNames.contains("code")) products.createIndex("code", "code", { unique: false });
  const transactions = upgradeTransaction.objectStore("transactions");
  if (!transactions.indexNames.contains("productId")) transactions.createIndex("productId", "productId", { unique: false });
  if (!transactions.indexNames.contains("cardId")) transactions.createIndex("cardId", "cardId", { unique: false });
  if (!transactions.indexNames.contains("date")) transactions.createIndex("date", "date", { unique: false });
}

function hasRequiredSchema(db) {
  if (!db.objectStoreNames.contains("products") || !db.objectStoreNames.contains("transactions") || !db.objectStoreNames.contains("cards") || !db.objectStoreNames.contains("vouchers") || !db.objectStoreNames.contains("documentNumbers") || !db.objectStoreNames.contains("auditLog")) return false;
  const tx = db.transaction(["products", "transactions"], "readonly");
  return tx.objectStore("products").indexNames.contains("code") &&
    tx.objectStore("transactions").indexNames.contains("productId") &&
    tx.objectStore("transactions").indexNames.contains("cardId") &&
    tx.objectStore("transactions").indexNames.contains("date");
}

async function __local_openDatabase() {
  if (dbInstance) return dbInstance;
  if (openingPromise) return openingPromise;
  openingPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("مرورگر از ذخیره‌سازی محلی پشتیبانی نمی‌کند."));
      return;
    }
    // Open without a requested version so an older v2 database is never downgraded.
    const request = indexedDB.open(DB_NAME);
    request.onupgradeneeded = (event) => ensureSchema(event.target.result, event.target.transaction);
    request.onerror = () => reject(request.error || new Error("بازکردن پایگاه داده ناموفق بود."));
    request.onblocked = () => reject(new Error("پایگاه داده در پنجره دیگری باز است؛ پنجره‌های دیگر برنامه را ببندید."));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); if (dbInstance === db) dbInstance = null; };
      if (hasRequiredSchema(db)) {
        dbInstance = db;
        resolve(dbInstance);
        return;
      }
      const nextVersion = db.version + 1;
      db.close();
      const upgradeRequest = indexedDB.open(DB_NAME, nextVersion);
      upgradeRequest.onupgradeneeded = (event) => ensureSchema(event.target.result, event.target.transaction);
      upgradeRequest.onerror = () => reject(upgradeRequest.error || new Error("ارتقای ساختار ذخیره‌سازی ناموفق بود."));
      upgradeRequest.onblocked = () => reject(new Error("برای ارتقای ذخیره‌سازی، پنجره‌های دیگر برنامه را ببندید."));
      upgradeRequest.onsuccess = () => {
        dbInstance = upgradeRequest.result;
        dbInstance.onversionchange = () => { dbInstance.close(); dbInstance = null; };
        resolve(dbInstance);
      };
    };
  }).then((db) => ensureCatalogBootstrap().catch((error) => console.warn("بوت‌استرپ کاتالوگ ناموفق بود", error)).then(() => __local_ensureCentralCatalogMigration().catch((error) => console.warn("مهاجرت کاتالوگ ناموفق بود", error))).then(() => db)).finally(() => { openingPromise = null; });
  return openingPromise;
}

function activeTransactions(rows) {
  // ردیف‌های آزمایشی و گردش‌های ابطال‌شده در مانده واقعی وارد نمی‌شوند.
  return rows.filter((row) => !row.voided && row.status !== "voided" && !row.demo);
}
function isOpeningStockMovement(row) {
  const identity = [row.documentNumber, row.description, row.section].filter(Boolean).join(" ");
  return row.openingStock === true || /افتتاحیه|موجودی اولیه|موجودی افتتاحیه/.test(identity);
}
function makeOpeningStockMovement(productId, amount, date) {
  return {
    productId, type: "in", amount: Number(amount), date,
    documentNumber: "افتتاحیه", section: "انبار اصلی",
    description: "موجودی افتتاحیه مبنای کارت",
    openingStock: true, createdAt: new Date(0).toISOString()
  };
}
function earliestMovementDate(rows, fallback) {
  const ordered = rows.slice().sort((a, b) => transactionDateKey(a).localeCompare(transactionDateKey(b)));
  return ordered[0]?.date || fallback;
}
function balanceOf(rows) {
  return activeTransactions(rows).reduce((balance, row) => {
    const amount = Number(row.amount) || 0;
    if (row.type === "in") return balance + amount;
    if (row.type === "out") return balance - amount;
    return balance + (Number(row.in) || 0) - (Number(row.out) || 0);
  }, 0);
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

function transactionDateKey(row) {
  const value = String(row.date || row.createdAt || row.created || "");
  const normalised = value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
  if (/^\d{4}-\d{2}-\d{2}/.test(normalised)) return normalised.slice(0, 10);
  const jalali = normalised.match(/^(\d{3,4})[\/-](\d{1,2})[\/-](\d{1,2})/);
  if (jalali) return jalaliDateToGregorianKey(jalali[1], jalali[2], jalali[3]);
  const parsed = new Date(normalised);
  return Number.isNaN(parsed.getTime()) ? normalised : parsed.toISOString().slice(0, 10);
}

function findChronologicalDeficit(rows) {
  const sorted = activeTransactions(rows).slice().sort((a, b) => {
    const byDate = transactionDateKey(a).localeCompare(transactionDateKey(b));
    if (byDate) return byDate;
    const byCreated = String(a.createdAt || a.created || "").localeCompare(String(b.createdAt || b.created || ""));
    if (byCreated) return byCreated;
    return Number(a.id || 0) - Number(b.id || 0);
  });
  let balance = 0;
  for (const row of sorted) {
    balance += row.type === "in"
      ? Number(row.amount) || 0
      : row.type === "out"
        ? -(Number(row.amount) || 0)
        : (Number(row.in) || 0) - (Number(row.out) || 0);
    if (balance < -1e-9) return { row, balance };
  }
  return null;
}
function normaliseTransaction(data, existing = {}) {
  const productId = Number(data.productId ?? data.cardId ?? existing.productId);
  const type = data.type;
  const amount = Number(data.amount);
  if (!Number.isInteger(productId) || productId <= 0) throw new Error("شناسه کالا معتبر نیست.");
  if (type !== "in" && type !== "out") throw new Error("نوع عملیات باید دریافت یا واگذاری باشد.");
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("مقدار باید عددی مثبت باشد.");
  const date = String(data.date || existing.date || new Date().toISOString().slice(0, 10));
  if (!date.trim()) throw new Error("تاریخ عملیات الزامی است.");
  return {
    ...existing, ...data, productId, type, amount, date,
    documentNumber: String(data.documentNumber ?? existing.documentNumber ?? "").trim(),
    section: String(data.section ?? existing.section ?? "انبار اصلی").trim(),
    description: String(data.description ?? data.desc ?? existing.description ?? "").trim(),
    createdAt: existing.createdAt || data.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

async function __local_getAllProducts() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["products"], "readonly");
    const req = tx.objectStore("products").getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
async function __local_getProduct(productId) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["products"], "readonly");
    const req = tx.objectStore("products").get(Number(productId));
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}
async function __local_addProduct(product, minimumId = 70) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["products"], "readwrite");
    const store = tx.objectStore("products");
    const req = store.getAll();
    let created = null;
    let failure = null;
    req.onsuccess = () => {
      try {
        const rows = req.result || [];
        const maxId = Math.max(minimumId, ...rows.map((row) => Number(row.id) || 0));
        const id = maxId + 1;
        const name = String(product.name || "").trim();
        const category = String(product.category || "سایر").trim();
        const unit = String(product.unit || "").trim();
        const initialStock = Number(product.initialStock || 0);
        if (!name) throw new Error("نام کالا الزامی است.");
        if (!unit) throw new Error("واحد کالا الزامی است.");
        // قاعدهٔ کاتالوگ مرکزی: ایجاد کارت تکراری برای کالای موجود ممنوع است؛
        // نام نرمال‌شده (حروف، اعراب، فاصله و ZWNJ) باید در کل کاتالوگ فعال یکتا باشد.
        const normalisedName = normalizePersian(name).replace(/\s+/g, " ").trim().toLocaleLowerCase("fa-IR");
        const duplicate = (rows || []).find((row) =>
          !row.archived && normalizePersian(String(row.name || "")).replace(/\s+/g, " ").trim().toLocaleLowerCase("fa-IR") === normalisedName);
        if (duplicate) {
          throw new Error(`کارت تکراری: کالای «${duplicate.name}» (کد ${duplicate.code || duplicate.id}) از قبل در کاتالوگ مرکزی وجود دارد؛ هر کالا فقط یک کارت حسابداری دارد. برای نام‌های مترادف از نگاشت مرکزی استفاده کنید.`);
        }
        if (!Number.isFinite(initialStock) || initialStock < 0) throw new Error("موجودی اولیه باید صفر یا بیشتر باشد.");
        created = {
          id, name, category, unit, initialStock, stock: initialStock,
          icon: product.icon || "box", code: `PRD-${String(id).padStart(3, "0")}`,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          isCustom: true, archived: false,
        };
        store.add(created);
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch (_) {}
      }
    };
    req.onerror = () => { failure = req.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(created);
    tx.onerror = () => reject(failure || tx.error || new Error("ذخیره کالا ناموفق بود."));
    tx.onabort = () => reject(failure || tx.error || new Error("ذخیره کالا لغو شد."));
  });
}
async function __local_updateProduct(productId, changes) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["products"], "readwrite");
    const store = tx.objectStore("products");
    const req = store.get(Number(productId));
    let updated = null;
    let failure = null;
    req.onsuccess = () => {
      if (!req.result) {
        failure = new Error("کالای موردنظر در فهرست کالاهای قابل ویرایش وجود ندارد.");
        try { tx.abort(); } catch (_) {}
        return;
      }
      updated = { ...req.result, ...changes, id: Number(productId), updatedAt: new Date().toISOString() };
      store.put(updated);
    };
    req.onerror = () => { failure = req.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(failure || tx.error || new Error("ویرایش کالا ناموفق بود."));
    tx.onabort = () => reject(failure || tx.error || new Error("ویرایش کالا لغو شد."));
  });
}
async function __local_getAllTransactions() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["transactions"], "readonly");
    const req = tx.objectStore("transactions").getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
async function __local_getTransactionsByProduct(productId) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["transactions"], "readonly");
    const store = tx.objectStore("transactions");
    const numericId = Number(productId);
    const byProduct = store.index("productId").getAll(numericId);
    const byLegacyCard = store.index("cardId").getAll(`card_${numericId}`);
    let productRows = null;
    let legacyRows = null;
    const finish = () => {
      if (productRows === null || legacyRows === null) return;
      const map = new Map();
      [...productRows, ...legacyRows].forEach((row) => map.set(String(row.id), row));
      resolve([...map.values()]);
    };
    byProduct.onsuccess = () => { productRows = byProduct.result || []; finish(); };
    byLegacyCard.onsuccess = () => { legacyRows = byLegacyCard.result || []; finish(); };
    byProduct.onerror = () => reject(byProduct.error);
    byLegacyCard.onerror = () => reject(byLegacyCard.error);
  });
}
async function __local_addTransaction(data, options = {}) {
  const documentNumber = String(data.documentNumber || '').trim().toLocaleLowerCase('fa');
  if (documentNumber) { const vouchers = await getAllVouchers(); if (vouchers.some(v => String(v.voucherNumber || '').trim().toLocaleLowerCase('fa') === documentNumber)) throw new Error('این شماره سند قبلاً به‌عنوان شماره حواله ثبت شده است.'); }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["transactions"], "readwrite");
    const store = tx.objectStore("transactions");
    const req = store.getAll();
    let newId = null;
    let failure = null;
    req.onsuccess = () => {
      try {
        const record = normaliseTransaction(data);
        if (!record.documentNumber) throw new Error('شماره مدرک الزامی است (فقط عدد).');
        if (!/^\d+$/.test(record.documentNumber)) throw new Error('شماره مدرک فقط باید عدد باشد؛ حروف و خط تیره مجاز نیست.');
        const duplicate = (req.result || []).find(row => String(row.documentNumber || '').trim().toLocaleLowerCase('fa') === record.documentNumber.toLocaleLowerCase('fa'));
        if (duplicate && !options.allowDuplicateDocument) throw new Error('شماره سند «' + record.documentNumber + '» قبلاً در سیستم ثبت شده است.');
        const legacyId = `card_${record.productId}`;
        const related = (req.result || []).filter((row) =>
          Number(row.productId) === record.productId || row.cardId === legacyId
        );
        if (!options.allowNegative) {
          const deficit = findChronologicalDeficit([...related, record]);
          if (deficit) {
            const ref = deficit.row.documentNumber ? ` (سند ${deficit.row.documentNumber})` : "";
            throw new Error(`با این تاریخ‌گذاری، موجودی در تاریخ ${deficit.row.date || "ثبت‌شده"}${ref} منفی می‌شود. تاریخ عملیات یا گردش‌های قبلی را اصلاح کنید.`);
          }
        }
        const addReq = store.add(record);
        addReq.onsuccess = () => { newId = addReq.result; };
        addReq.onerror = () => { failure = addReq.error; };
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch (_) {}
      }
    };
    req.onerror = () => { failure = req.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(newId);
    tx.onerror = () => reject(failure || tx.error || new Error("ثبت عملیات ناموفق بود."));
    tx.onabort = () => reject(failure || tx.error || new Error("ثبت عملیات لغو شد."));
  });
}
async function __local_updateTransaction(id, changes, options = {}) {
  const documentNumber = String(changes.documentNumber || '').trim().toLocaleLowerCase('fa');
  if (documentNumber) { const vouchers = await getAllVouchers(); if (vouchers.some(v => String(v.voucherNumber || '').trim().toLocaleLowerCase('fa') === documentNumber)) throw new Error('این شماره سند قبلاً به‌عنوان شماره حواله ثبت شده است.'); }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["transactions"], "readwrite");
    const store = tx.objectStore("transactions");
    const getReq = store.get(Number(id));
    let updated = null;
    let failure = null;

    getReq.onsuccess = () => {
      try {
        const existing = getReq.result;
        if (!existing) throw new Error("عملیات موردنظر پیدا نشد.");
        const merged = normaliseTransaction(changes, existing);
        // Include both modern productId rows and older cardId-only records in the balance check.
        const lookup = store.getAll();
        lookup.onsuccess = () => {
          try {
            const legacyCardId = `card_${merged.productId}`;
            const related = (lookup.result || []).filter((row) =>
              Number(row.productId) === merged.productId || row.cardId === legacyCardId
            );
            const rows = related.filter((row) => Number(row.id) !== Number(id));
            if (!merged.documentNumber) throw new Error('شماره مدرک الزامی است (فقط عدد).');
            if (String(existing.documentNumber || '') !== merged.documentNumber && !/^\d+$/.test(merged.documentNumber)) throw new Error('شماره مدرک فقط باید عدد باشد؛ حروف و خط تیره مجاز نیست.');
            const duplicate = (lookup.result || []).find(row => Number(row.id) !== Number(id) && String(row.documentNumber || '').trim().toLocaleLowerCase('fa') === merged.documentNumber.toLocaleLowerCase('fa'));
            if (duplicate) throw new Error('شماره سند «' + merged.documentNumber + '» قبلاً در سیستم ثبت شده است.');
            updated = {
              ...merged,
              id: Number(id),
              createdAt: existing.createdAt || existing.created || merged.createdAt,
            };
            if (!options.allowNegative) {
              const deficit = findChronologicalDeficit([...rows, updated]);
              if (deficit) {
                const ref = deficit.row.documentNumber ? ` (سند ${deficit.row.documentNumber})` : "";
                throw new Error(`این ویرایش باعث منفی‌شدن موجودی در تاریخ ${deficit.row.date || "ثبت‌شده"}${ref} می‌شود.`);
              }
            }
            store.put(updated);
          } catch (error) {
            failure = error;
            try { tx.abort(); } catch (_) {}
          }
        };
        lookup.onerror = () => { failure = lookup.error; try { tx.abort(); } catch (_) {} };
      } catch (error) {
        failure = error;
        try { tx.abort(); } catch (_) {}
      }
    };
    getReq.onerror = () => { failure = getReq.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(failure || tx.error || new Error("ویرایش عملیات ناموفق بود."));
    tx.onabort = () => reject(failure || tx.error || new Error("ویرایش عملیات لغو شد."));
  });
}
async function __local_voidTransaction(id, reason = "ابطال توسط کاربر") {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["transactions"], "readwrite");
    const store = tx.objectStore("transactions");
    const req = store.get(Number(id));
    let updated = null;
    let failure = null;
    req.onsuccess = () => {
      if (!req.result) {
        failure = new Error("عملیات موردنظر پیدا نشد.");
        try { tx.abort(); } catch (_) {}
        return;
      }
      updated = {
        ...req.result, voided: true, status: "voided",
        voidReason: String(reason || "ابطال توسط کاربر").trim(),
        voidedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      };
      store.put(updated);
    };
    req.onerror = () => { failure = req.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(failure || tx.error || new Error("ابطال عملیات ناموفق بود."));
    tx.onabort = () => reject(failure || tx.error || new Error("ابطال عملیات لغو شد."));
  });
}
async function __local_hardDeleteTransaction(id) { const db=await openDatabase(); return new Promise((resolve,reject)=>{ const tx=db.transaction(['transactions'],'readwrite'); tx.objectStore('transactions').delete(Number(id)); tx.oncomplete=()=>resolve(true); tx.onerror=()=>reject(tx.error||new Error('حذف ردیف ناموفق بود.')); tx.onabort=()=>reject(tx.error||new Error('حذف ردیف لغو شد.')); }); }
async function __local_reverseTransaction(id, reason='ابطال عملیات') { const db=await openDatabase(); return new Promise((resolve,reject)=>{ const tx=db.transaction(['transactions'],'readwrite'), store=tx.objectStore('transactions'), req=store.get(Number(id)); let createdId=null,failure=null; req.onsuccess=()=>{ try { const original=req.result; if(!original||original.voided||original.status==='voided'||original.reversalOf) throw new Error('عملیات معتبر برای ابطال پیدا نشد.'); const reversal=normaliseTransaction({productId:original.productId,type:original.type==='in'?'out':'in',amount:Number(original.amount),date:new Date().toISOString().slice(0,10),documentNumber:'ABT-'+String(original.id)+'-'+Date.now(),section:original.section||'انبار اصلی',description:String(reason)+': برگشت سند '+String(original.documentNumber||original.id),reversalOf:Number(original.id),reversesDocumentNumber:original.documentNumber||''}); store.add(reversal).onsuccess=e=>{createdId=e.target.result;}; } catch(e){failure=e;try{tx.abort();}catch(_){}} }; req.onerror=()=>{failure=req.error;try{tx.abort();}catch(_){}}; tx.oncomplete=()=>resolve(createdId); tx.onerror=()=>reject(failure||tx.error||new Error('ثبت سند ابطال ناموفق بود.')); tx.onabort=()=>reject(failure||tx.error||new Error('ثبت سند ابطال لغو شد.')); }); }
async function __local_deleteTransaction(id) { return hardDeleteTransaction(id); }
async function __local_getLedgerAudit(productId) {
  const rows = await getTransactionsByProduct(productId);
  const deficit = findChronologicalDeficit(rows);
  return {
    valid: !deficit,
    firstDeficit: deficit ? {
      date: deficit.row.date || deficit.row.createdAt || "",
      documentNumber: deficit.row.documentNumber || "",
      amount: deficit.balance,
    } : null,
    transactionCount: rows.length,
  };
}

async function __local_getProductBalance(productId) {
  return balanceOf(await getTransactionsByProduct(productId));
}
async function __local_getCardStatistics(productId) {
  const rows = await getTransactionsByProduct(productId);
  const active = activeTransactions(rows);
  const totalIn = active.reduce((sum, row) => sum + (row.type === "in" ? Number(row.amount) || 0 : 0), 0);
  const totalOut = active.reduce((sum, row) => sum + (row.type === "out" ? Number(row.amount) || 0 : 0), 0);
  return { totalIn, totalOut, currentStock: totalIn - totalOut, transactionCount: rows.length, activeTransactionCount: active.length };
}
async function __local_getTotalTransactionCount() {
  return (await getAllTransactions()).length;
}

function normaliseVoucher(data, existing = {}) {
  const voucherNumber = String(data.voucherNumber ?? existing.voucherNumber ?? "").trim();
  const date = String(data.date ?? existing.date ?? "").trim();
  const destination = String(data.destination ?? existing.destination ?? "").trim();
  const sourceItems = Array.isArray(data.items) ? data.items : existing.items;
  if (!voucherNumber) throw new Error("شماره حواله الزامی است.");
  if (!date) throw new Error("تاریخ حواله الزامی است.");
  if (!destination) throw new Error("مقصد یا تحویل‌گیرنده الزامی است.");
  if (!Array.isArray(sourceItems) || !sourceItems.length) throw new Error("حداقل یک قلم کالا به حواله اضافه کنید.");
  const items = sourceItems.map((item) => {
    const productId = Number(item.productId), quantity = Number(item.quantity);
    if (!Number.isInteger(productId) || productId <= 0 || !Number.isFinite(quantity) || quantity <= 0) {
      throw new Error("شناسه کالا و مقدار هر قلم باید معتبر و مثبت باشند.");
    }
    return { productId, productName: String(item.productName || "").trim(), unit: String(item.unit || "").trim(), quantity, notes: String(item.notes || "").trim() };
  });
  return { ...existing, ...data, voucherNumber, date, destination, items, notes: String(data.notes ?? existing.notes ?? "").trim(), updatedAt: new Date().toISOString() };
}

async function __local_getAllVouchers() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vouchers"], "readonly"), request = tx.objectStore("vouchers").getAll();
    request.onsuccess = () => resolve((request.result || []).sort((a,b) => String(b.date || "").localeCompare(String(a.date || "")) || Number(b.id || 0)-Number(a.id || 0)));
    request.onerror = () => reject(request.error);
  });
}
async function __local_getVoucher(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vouchers"], "readonly"), request = tx.objectStore("vouchers").get(Number(id));
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}
async function __local_createVoucher(data) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vouchers", "transactions"], "readwrite");
    const voucherStore = tx.objectStore("vouchers"), movementStore = tx.objectStore("transactions");
    const request = movementStore.getAll();
    let id = null, failure = null;
    request.onsuccess = () => {
      try {
        const voucher = normaliseVoucher(data);
        const duplicate = (request.result || []).find(row => String(row.documentNumber || "").trim().toLocaleLowerCase("fa") === voucher.voucherNumber.toLocaleLowerCase("fa"));
        if (duplicate) throw new Error("شماره حواله با شماره سند ثبت‌شده دیگری تکراری است.");
        voucher.status = "draft"; voucher.createdAt = new Date().toISOString(); voucher.transactionIds = [];
        voucherStore.add(voucher).onsuccess = event => { id = event.target.result; };
      } catch (error) { failure = error; try { tx.abort(); } catch (_) {} }
    };
    request.onerror = () => { failure = request.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(id);
    tx.onerror = () => reject(failure || tx.error || new Error("ایجاد حواله ناموفق بود."));
    tx.onabort = () => reject(failure || tx.error || new Error("ایجاد حواله لغو شد."));
  });
}
async function __local_updateVoucher(id, changes) {
  const desiredNumber = String(changes.voucherNumber || '').trim().toLocaleLowerCase('fa');
  if (desiredNumber) { const movements = await getAllTransactions(); if (movements.some(row => String(row.documentNumber || '').trim().toLocaleLowerCase('fa') === desiredNumber)) throw new Error('شماره حواله با شماره سند ثبت‌شده دیگری تکراری است.'); }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vouchers"], "readwrite"), store = tx.objectStore("vouchers");
    const request = store.get(Number(id));
    let updated = null, failure = null;
    request.onsuccess = () => {
      try {
        if (!request.result) throw new Error("حواله موردنظر پیدا نشد.");
        if (request.result.status !== "draft") throw new Error("فقط حواله پیش‌نویس قابل ویرایش است.");
        updated = normaliseVoucher(changes, request.result); updated.id = Number(id); store.put(updated);
      } catch (error) { failure = error; try { tx.abort(); } catch (_) {} }
    };
    request.onerror = () => { failure = request.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(failure || tx.error || new Error("ویرایش حواله ناموفق بود."));
    tx.onabort = () => reject(failure || tx.error || new Error("ویرایش حواله لغو شد."));
  });
}
// شناسهٔ کالاهایی که حداقل یک گردش فعال دارند — مبنای تصمیم «آیا کارت به تزریق
// موجودی افتتاحیه نیاز دارد یا افتتاحیه را داخل تاریخچهٔ خودش دارد».
async function __local_getProductIdsHavingTransactions() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["transactions"], "readonly");
    const request = tx.objectStore("transactions").getAll();
    request.onsuccess = () => {
      const ids = new Set();
      activeTransactions(request.result || []).forEach((row) => {
        const pid = Number(row.productId) > 0
          ? Number(row.productId)
          : Number(String(row.cardId || "").replace("card_", "")) || null;
        if (pid) ids.add(pid);
      });
      resolve(ids);
    };
    request.onerror = () => reject(request.error || new Error("خواندن فهرست گردش‌ها ناموفق بود."));
  });
}

async function __local_issueVoucher(id, openingStockByProduct = {}) {
  const db = await openDatabase();  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vouchers", "transactions"], "readwrite");
    const vouchers = tx.objectStore("vouchers"), movements = tx.objectStore("transactions");
    const voucherReq = vouchers.get(Number(id)), allReq = movements.getAll();
    let voucher = undefined, allRows = null, result = null, failure = null;
    const run = () => {
      if (voucher === undefined || allRows === null || failure) return;
      try {
        if (!voucher) throw new Error("حواله موردنظر پیدا نشد.");
        if (voucher.status !== "draft") throw new Error("فقط حواله پیش‌نویس قابل ثبت نهایی است.");
        const newRows = [], issuedRows = [];
        const grouped = new Map();
        voucher.items.forEach((item) => {
          const pid = Number(item.productId);
          if (!grouped.has(pid)) grouped.set(pid, []);
          grouped.get(pid).push(item);
        });
        for (const [pid, items] of grouped) {
          const related = activeTransactions(allRows.filter((row) => Number(row.productId) === pid || row.cardId === `card_${pid}`));
          const baseline = related.slice();
          // موجودی اولیه باید حتی در صورت وجود دریافت/واگذاری‌های بعدی نیز لحاظ شود؛
          // فقط وقتی سند افتتاحیه واقعی قبلاً وجود دارد، از افزودن دوباره آن جلوگیری می‌کنیم.
          const openingAmount = Number(openingStockByProduct[pid] || 0);
          if (!related.some(isOpeningStockMovement) && openingAmount > 0) {
            const openingRow = makeOpeningStockMovement(pid, openingAmount, earliestMovementDate(related, voucher.date));
            baseline.push(openingRow);
            newRows.push(openingRow);
          }
          const outgoing = items.map((item) => ({
            productId: pid, cardId: `card_${pid}`, type: "out", amount: Number(item.quantity),
            date: voucher.date, documentNumber: voucher.voucherNumber, section: voucher.destination,
            description: item.notes || voucher.notes || "واگذاری طبق حواله", createdAt: new Date().toISOString(), voucherId: Number(id),
          }));
          const deficit = findChronologicalDeficit([...baseline, ...outgoing]);
          if (deficit) {
            const productName = items.map((item) => item.productName).filter(Boolean)[0] || `کارت ${pid}`;
            // «مانده» در پیام خطا باید ماندهٔ همان تاریخ کسری باشد، نه مجموع بی‌تاریخ کارت؛
            // دریافت‌های ثبت‌شده با تاریخ بعد از تاریخ کسری، آن کسری را پوشش نمی‌دهند.
            const deficitKey = transactionDateKey(deficit.row);
            const availableAtDeficit = balanceOf(baseline.filter((row) => transactionDateKey(row) <= deficitKey));
            const availableToday = balanceOf(baseline);
            const required = outgoing.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
            const faAmount = (value) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(Number(value) || 0);
            const unit = items.find((item) => item.unit)?.unit || "";
            throw new Error(
              `موجودی کالای «${productName}» در تاریخ ${deficit.row.date} کافی نیست.` +
              `\nمانده در تاریخ کسری: ${faAmount(availableAtDeficit)} ${unit} — مانده کل کارت: ${faAmount(availableToday)} ${unit} — مقدار این حواله: ${faAmount(required)} ${unit}.` +
              `\nاگر دریافت‌هایی با تاریخ بعد از ${deficit.row.date} ثبت شده‌اند، آن دریافت‌ها کسری این تاریخ را پوشش نمی‌دهند؛ تاریخ دریافت را به قبل از تاریخ حواله اصلاح کنید یا تاریخ حواله را تغییر دهید.` +
              `\nهیچ قلمی ثبت یا کسر نشد (تراکنش اتمیک).`
            );
          }
          newRows.push(...outgoing); issuedRows.push(...outgoing);
        }
        if (!newRows.length) throw new Error("حواله فاقد گردش قابل ثبت است.");
        const ids = [], pending = newRows.length;
        let remaining = pending;
        const finish = () => {
          if (remaining !== 0 || failure) return;
          const issuedIds = newRows.map((row, index) => row.voucherId === Number(id) ? ids[index] : null).filter((value) => value != null);
          result = { ...voucher, status: "issued", issuedAt: new Date().toISOString(), transactionIds: issuedIds };
          vouchers.put(result);
        };
        newRows.forEach((row, index) => {
          const request = movements.add(row);
          request.onsuccess = () => { ids[index] = request.result; remaining--; finish(); };
          request.onerror = () => { failure = request.error; try { tx.abort(); } catch (_) {} };
        });
      } catch (error) { failure = error; try { tx.abort(); } catch (_) {} }
    };
    voucherReq.onsuccess = () => { voucher = voucherReq.result || null; run(); };
    voucherReq.onerror = () => { failure = voucherReq.error; try { tx.abort(); } catch (_) {} };
    allReq.onsuccess = () => { allRows = allReq.result || []; run(); };
    allReq.onerror = () => { failure = allReq.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(failure || tx.error || new Error("ثبت نهایی حواله ناموفق بود."));
    tx.onabort = () => reject(failure || tx.error || new Error("ثبت نهایی حواله لغو شد؛ گردش ناقص ثبت نشد."));
  });
}
async function __local_cancelVoucher(id, reason = "ابطال حواله") {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vouchers", "transactions"], "readwrite");
    const vouchers = tx.objectStore("vouchers"), movements = tx.objectStore("transactions");
    const request = vouchers.get(Number(id));
    let updated = null, failure = null;
    request.onsuccess = () => {
      try {
        const voucher = request.result;
        if (!voucher) throw new Error("حواله موردنظر پیدا نشد.");
        if (voucher.status === "cancelled") throw new Error("این حواله قبلاً باطل شده است.");
        if (voucher.status === "draft") {
          updated = { ...voucher, status: "cancelled", voidReason: String(reason).trim(), cancelledAt: new Date().toISOString() };
          vouchers.put(updated); return;
        }
        const ids = Array.isArray(voucher.transactionIds) ? voucher.transactionIds : [];
        if (!ids.length) throw new Error("گردش‌های مرتبط با حواله پیدا نشد؛ ابطال انجام نشد.");
        let remaining = ids.length;
        ids.forEach((movementId) => {
          const get = movements.get(Number(movementId));
          get.onsuccess = () => {
            if (!get.result) { failure = new Error("یکی از گردش‌های حواله پیدا نشد."); try { tx.abort(); } catch (_) {} return; }
            movements.put({ ...get.result, voided: true, status: "voided", voidReason: String(reason).trim(), voidedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
            remaining--;
            if (remaining === 0) {
              updated = { ...voucher, status: "cancelled", voidReason: String(reason).trim(), cancelledAt: new Date().toISOString() };
              vouchers.put(updated);
            }
          };
          get.onerror = () => { failure = get.error; try { tx.abort(); } catch (_) {} };
        });
      } catch (error) { failure = error; try { tx.abort(); } catch (_) {} }
    };
    request.onerror = () => { failure = request.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(failure || tx.error || new Error("ابطال حواله ناموفق بود."));
    tx.onabort = () => reject(failure || tx.error || new Error("ابطال حواله لغو شد؛ اطلاعات بدون تغییر باقی ماند."));
  });
}

// ---------- شماره مدرک (پرونده مرکزی یکتا در کل سامانه) ----------
// شماره مدرک فقط عددی است، در کل سامانه یکتاست و حتی پس از ابطال سند آزاد نمی‌شود.
function __local_normalizeDocumentNumber(value) {
  const cleaned = String(value ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).trim();
  if (!cleaned) throw new Error("شماره مدرک الزامی است.");
  if (!/^\d+$/.test(cleaned)) throw new Error("شماره مدرک فقط باید عدد باشد.");
  return String(Number(cleaned));
}

async function __local_listDocumentNumbers() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["documentNumbers"], "readonly");
    const req = tx.objectStore("documentNumbers").getAll();
    req.onsuccess = () => resolve((req.result || []).sort((a, b) => Number(b.number) - Number(a.number)));
    req.onerror = () => reject(req.error);
  });
}

async function __local_getDocumentNumberRecord(number) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["documentNumbers"], "readonly");
    const req = tx.objectStore("documentNumbers").get(String(Number(normalizeDocumentNumber(number))));
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function __local_isDocumentNumberTaken(number, excludeRefId = null) {
  const record = await getDocumentNumberRecord(number);
  if (!record) return false;
  if (excludeRefId != null && String(record.refId) === String(excludeRefId)) return false;
  return true;
}

// ثبت شماره مدرک؛ در صورت تکراری بودن خطای واضح می‌دهد و ثبت را متوقف می‌کند.
async function __local_registerDocumentNumber({ number, date, type, unit, refId, refUrl, note, status }) {
  const key = normalizeDocumentNumber(number);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["documentNumbers"], "readwrite");
    const store = tx.objectStore("documentNumbers");
    const req = store.get(key);
    let failure = null;
    req.onsuccess = () => {
      const existing = req.result;
      const excludeMatch = (rec, ref) => ref != null && String(rec.refId) === String(ref);
      if (existing && !excludeMatch(existing, refId)) { failure = new Error(`شماره مدرک «${key}» قبلاً برای ${existing.type || "سند"} در تاریخ ${existing.date || "—"} ثبت شده است و قابل استفاده مجدد نیست.`); return; }
      const record = {
        number: key,
        date: String(date || "").trim(),
        type: String(type || "سند حسابداری").trim(),
        unit: String(unit || "").trim(),
        refId: refId == null ? null : String(refId),
        refUrl: String(refUrl || "").trim(),
        note: String(note || "").trim(),
        status: String(status || "ثبت‌شده").trim(),
        createdAt: existing?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      store.put(record);
    };
    req.onerror = () => { failure = req.error; };
    tx.oncomplete = () => resolve(key);
    tx.onerror = () => reject(failure || tx.error || new Error("ثبت شماره مدرک ناموفق بود."));
    tx.onabort = () => reject(failure || new Error("ثبت شماره مدرک لغو شد."));
  });
}

async function __local_updateDocumentNumberStatus(number, status) {
  const key = normalizeDocumentNumber(number);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["documentNumbers"], "readwrite");
    const store = tx.objectStore("documentNumbers");
    const req = store.get(key);
    req.onsuccess = () => {
      if (!req.result) return;
      store.put({ ...req.result, status: String(status || "").trim(), updatedAt: new Date().toISOString() });
    };
    tx.oncomplete = () => resolve(key);
    tx.onerror = () => reject(tx.error);
  });
}

// ویرایش حواله ثبت‌شده: گردش قبلی باطل می‌شود (با علت) و گردش جدید جایگزین می‌گردد؛
// در نتیجه فقط «اختلاف» مقادیر روی موجودی اثر می‌گذارد و سابقه کامل حفظ می‌شود.
async function __local_reissueVoucherWithItems(id, newItems, openingStockByProduct = {}, reason = "ویرایش حواله") {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vouchers", "transactions"], "readwrite");
    const vouchers = tx.objectStore("vouchers"), movements = tx.objectStore("transactions");
    const voucherReq = vouchers.get(Number(id)), allReq = movements.getAll();
    let voucher = undefined, allRows = null, result = null, failure = null;
    const run = () => {
      if (voucher === undefined || allRows === null || failure) return;
      try {
        if (!voucher) throw new Error("حواله موردنظر پیدا نشد.");
        if (voucher.status !== "issued") throw new Error("فقط حواله ثبت‌شده قابل ویرایش است.");
        const items = newItems.map((item) => {
          const productId = Number(item.productId), quantity = Number(item.quantity);
          if (!Number.isInteger(productId) || productId <= 0 || !Number.isFinite(quantity) || quantity <= 0) throw new Error("شناسه کالا و مقدار هر قلم باید معتبر و مثبت باشند.");
          return { productId, productName: String(item.productName || "").trim(), unit: String(item.unit || "").trim(), quantity, notes: String(item.notes || "").trim() };
        });
        if (!items.length) throw new Error("حداقل یک قلم برای ثبت لازم است.");
        const oldIds = Array.isArray(voucher.transactionIds) ? voucher.transactionIds : [];
        const voided = new Set(oldIds.map(Number));
        allRows.forEach((row) => { if (voided.has(Number(row.id)) || Number(row.voucherId) === Number(id)) row.__voidedNow = true; });
        const grouped = new Map();
        items.forEach((item) => {
          const pid = Number(item.productId);
          if (!grouped.has(pid)) grouped.set(pid, []);
          grouped.get(pid).push(item);
        });
        const newRows = [], outgoingRows = [];
        for (const [pid, pidItems] of grouped) {
          const related = activeTransactions(allRows.filter((row) => (Number(row.productId) === pid || row.cardId === `card_${pid}`) && !row.__voidedNow));
          const baseline = related.slice();
          const openingAmount = Number(openingStockByProduct[pid] || 0);
          if (!related.some(isOpeningStockMovement) && openingAmount > 0) {
            const openingRow = makeOpeningStockMovement(pid, openingAmount, earliestMovementDate(related, voucher.date));
            baseline.push(openingRow);
            newRows.push(openingRow);
          }
          const outgoing = pidItems.map((item) => ({
            productId: pid, cardId: `card_${pid}`, type: "out", amount: Number(item.quantity),
            date: voucher.date, documentNumber: voucher.voucherNumber, section: voucher.destination,
            description: item.notes || "واگذاری طبق ویرایش حواله", createdAt: new Date().toISOString(), voucherId: Number(id),
          }));
          const deficit = findChronologicalDeficit([...baseline, ...outgoing]);
          if (deficit) throw new Error(`موجودی کالا با شناسه ${pid} برای مقادیر جدید کافی نیست؛ تاریخ ${deficit.row.date} به کسری می‌رسد.`);
          newRows.push(...outgoing); outgoingRows.push(...outgoing);
        }
        const ids = [];
        let remaining = newRows.length + oldIds.length;
        const finish = () => {
          if (remaining !== 0 || failure) return;
          const issuedIds = outgoingRows.map((row, index) => ids[newRows.indexOf(row)]).filter((v) => v != null);
          result = { ...voucher, items, status: "issued", transactionIds: issuedIds, updatedAt: new Date().toISOString(), editHistory: [...(voucher.editHistory || []), { at: new Date().toISOString(), reason }] };
          vouchers.put(result);
        };
        oldIds.forEach((movementId) => {
          const get = movements.get(Number(movementId));
          get.onsuccess = () => {
            const row = get.result;
            if (row) movements.put({ ...row, voided: true, status: "voided", voidReason: reason, voidedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
            remaining--; finish();
          };
          get.onerror = () => { failure = get.error; try { tx.abort(); } catch (_) {} };
        });
        newRows.forEach((row, index) => {
          const request = movements.add(row);
          request.onsuccess = () => { ids[index] = request.result; remaining--; finish(); };
          request.onerror = () => { failure = request.error; try { tx.abort(); } catch (_) {} };
        });
        if (!newRows.length && !oldIds.length) { failure = new Error("حواله فاقد گردش قابل ثبت است."); try { tx.abort(); } catch (_) {} }
      } catch (error) { failure = error; try { tx.abort(); } catch (_) {} }
    };
    voucherReq.onsuccess = () => { voucher = voucherReq.result || null; run(); };
    voucherReq.onerror = () => { failure = voucherReq.error; try { tx.abort(); } catch (_) {} };
    allReq.onsuccess = () => { allRows = allReq.result || []; run(); };
    allReq.onerror = () => { failure = allReq.error; try { tx.abort(); } catch (_) {} };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(failure || tx.error || new Error("ویرایش حواله ناموفق بود."));
    tx.onabort = () => reject(failure || new Error("ویرایش حواله لغو شد؛ اطلاعات بدون تغییر باقی ماند."));
  });
}

// ---------- داده آزمایشی (کاملاً جدا از اطلاعات واقعی) ----------
async function __local_countDemoTransactions() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const req = db.transaction(["transactions"], "readonly").objectStore("transactions").getAll();
    req.onsuccess = () => resolve((req.result || []).filter((row) => row.demo).length);
    req.onerror = () => reject(req.error);
  });
}

async function __local_generateDemoTransactions() {
  const db = await openDatabase();
  const { productCatalog } = await import("../data/productCatalog.js");
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["transactions", "products"], "readwrite");
    const store = tx.objectStore("transactions");
    const allReq = store.getAll();
    const prodReq = db.transaction(["products"], "readonly").objectStore("products").getAll();
    let products = null;
    prodReq.onsuccess = () => { products = prodReq.result || []; };
    allReq.onsuccess = () => {
      const existing = allReq.result || [];
      const alreadyDemo = existing.filter((row) => row.demo);
      const realProducts = (productCatalog || []).filter((p) => !(products || []).some((sp) => Number(sp.id) === Number(p.id) && sp.reserved));
      const ids = realProducts.map((p) => Number(p.id)).sort((a, b) => a - b);
      let serial = 990001;
      const rows = [];
      const dates = ["1405/04/05", "1405/05/11", "1405/06/09", "1405/07/14", "1405/08/03", "1405/09/07"];
      ids.forEach((productId, index) => {
        const count = index < 10 ? 30 : 5;
        for (let i = 0; i < count; i++) {
          const isIn = i % 2 === 0;
          rows.push({
            productId, cardId: `card_${productId}`,
            type: isIn ? "in" : "out",
            amount: isIn ? 10 + ((i * 7 + index) % 40) : 2 + ((i * 5 + index) % 20),
            date: dates[i % dates.length],
            documentNumber: String(serial++),
            section: "آزمایشی",
            description: "گردش آزمایشی — بدون اثر در موجودی واقعی",
            demo: true,
            createdAt: new Date().toISOString(),
          });
        }
      });
      // داده آزمایشی قبلی حذف و نسخه تازه جایگزین می‌شود؛ ردیف‌های واقعی دست‌نخورده می‌مانند.
      alreadyDemo.forEach((row) => store.delete(Number(row.id)));
      const putAll = (list, done) => {
        let pending = list.length;
        if (!pending) return done();
        list.forEach((row) => {
          const req = store.put(row);
          req.onsuccess = () => { pending--; if (!pending) done(); };
          req.onerror = () => { pending = -1; try { tx.abort(); } catch (_) {} };
        });
      };
      putAll(rows, () => resolve({ cards: ids.length, rows: rows.length, replaced: alreadyDemo.length }));
    };
    allReq.onerror = () => { try { tx.abort(); } catch (_) {} reject(allReq.error); };
    tx.onerror = () => reject(tx.error || new Error("ایجاد داده آزمایشی ناموفق بود."));
    tx.onabort = () => reject(new Error("ایجاد داده آزمایشی لغو شد."));
  });
}

async function __local_deleteAllDemoTransactions() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["transactions"], "readwrite");
    const store = tx.objectStore("transactions");
    const req = store.getAll();
    req.onsuccess = () => {
      const demo = (req.result || []).filter((row) => row.demo);
      let pending = demo.length;
      const done = () => { if (!pending) resolve({ deleted: demo.length }); };
      if (!pending) return done();
      demo.forEach((row) => {
        const del = store.delete(Number(row.id));
        del.onsuccess = () => { pending--; if (!pending) done(); };
        del.onerror = () => { pending = -1; try { tx.abort(); } catch (_) {} };
      });
    };
    req.onerror = () => { try { tx.abort(); } catch (_) {} reject(req.error); };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(new Error("حذف اطلاعات آزمایشی لغو شد."));
  });
}

// ---------- کارت‌های آمادهٔ خالی (ظرفیت آفلاین) ----------
export const RESERVE_SLOT_COUNT = 12;
async function __local_ensureReserveSlots(count = RESERVE_SLOT_COUNT) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["products"], "readwrite");
    const store = tx.objectStore("products");
    const req = store.getAll();
    req.onsuccess = () => {
      const existing = req.result || [];
      let created = 0;
      for (let n = 1; n <= count; n++) {
        const id = 9000 + n;
        if (!existing.some((p) => Number(p.id) === id)) {
          store.put({ id, reserved: true, name: "", unit: "", category: "آماده", stock: 0, initialStock: 0, balance: 0, status: "reserved", icon: "", createdAt: new Date().toISOString() });
          created++;
        }
      }
      resolve({ created });
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

// ساخت کارت جدید بدون اینترنت: ابتدا از ظرفیت کارت‌های آماده استفاده می‌شود.
async function __local_createProductUsingReserveSlot(data) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["products"], "readwrite");
    const store = tx.objectStore("products");
    const req = store.getAll();
    req.onsuccess = () => {
      const all = req.result || [];
      const reserved = all.filter((p) => p.reserved).sort((a, b) => Number(a.id) - Number(b.id))[0];
      const usedIds = new Set(all.filter((p) => !p.reserved).map((p) => Number(p.id)));
      let nextId = reserved ? Number(reserved.id) : 1;
      if (!reserved) { while (usedIds.has(nextId)) nextId++; }
      const product = {
        id: nextId,
        name: String(data.name || "").trim(),
        category: String(data.category || "سایر").trim(),
        unit: String(data.unit || "کیلوگرم").trim(),
        stock: Number(data.stock) || Number(data.initialStock) || 0,
        initialStock: Number(data.stock) || Number(data.initialStock) || 0,
        icon: String(data.icon || ""),
        reserved: false,
        balance: Number(data.stock) || 0,
        status: (Number(data.stock) || 0) > 0 ? "ok" : "empty",
        createdAt: reserved?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      store.put(product);
      resolve(product);
    };
    req.onerror = () => reject(req.error);
    tx.onerror = () => reject(tx.error);
  });
}

async function __local_checkDatabase() {
  try { await openDatabase(); return true; }
  catch (error) { console.error("Database check failed:", error); return false; }
}




// ---------- پیاده‌سازی محلی (وب): پشتیبان کامل، ممیزی و بازیابی/انتقال ----------
async function __local_readStore(db, store) {
  return new Promise((resolve, reject) => {
    const req = db.transaction([store], "readonly").objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
async function __local_exportBackupData() {
  const db = await openDatabase();
  const [products, transactions, cards, vouchers, documentNumbers, auditLog] = await Promise.all([
    __local_readStore(db, "products"), __local_readStore(db, "transactions"), __local_readStore(db, "cards"),
    __local_readStore(db, "vouchers"), __local_readStore(db, "documentNumbers"), __local_readStore(db, "auditLog"),
  ]);
  const forms = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("accounting-")) forms[k] = localStorage.getItem(k);
    }
  } catch (_) {}
  return { format: "accounting-backup-v1", exportedAt: new Date().toISOString(), products, transactions, cards, vouchers, documentNumbers, auditLog, forms };
}
async function __local_addAuditEntry(entries) {
  const db = await openDatabase();
  const list = Array.isArray(entries) ? entries : [entries];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["auditLog"], "readwrite");
    const store = tx.objectStore("auditLog");
    list.forEach((e) => store.add(e));
    tx.oncomplete = () => resolve(list.length);
    tx.onerror = () => reject(tx.error);
  });
}
async function __local_listAuditEntries() {
  const db = await openDatabase();
  const rows = await __local_readStore(db, "auditLog");
  return rows.sort((a, b) => String(b.ts || "").localeCompare(String(a.ts || "")));
}
async function __local_deleteAuditEntries(ids) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["auditLog"], "readwrite");
    const store = tx.objectStore("auditLog");
    (ids || []).forEach((id) => store.delete(Number(id)));
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}
async function __local_getTransactionById(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const req = db.transaction(["transactions"], "readonly").objectStore("transactions").get(Number(id));
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}
async function __local_importBackupData(payload) {
  if (!payload || payload.format !== "accounting-backup-v1") throw new Error("فایل پشتیبان معتبر نیست (قالب accounting-backup-v1).");
  const db = await openDatabase();
  const report = { errors: [], totalsAfter: {} };
  const putAll = (store, rows, keyOf) => new Promise((resolve) => {
    let added = 0, skipped = 0, failed = 0;
    const tx = db.transaction([store], "readwrite");
    const st = tx.objectStore(store);
    const existingReq = st.getAll();
    existingReq.onsuccess = () => {
      const existing = new Set((existingReq.result || []).map(keyOf));
      const list = rows || [];
      let done = 0;
      const finish = () => { done++; if (done >= list.length) resolve({ added, skipped, failed }); };
      if (!list.length) return resolve({ added, skipped, failed });
      list.forEach((row) => {
        try {
          if (existing.has(keyOf(row))) { skipped++; finish(); return; }
          const req = st.put(row);
          req.onsuccess = () => { added++; finish(); };
          req.onerror = () => { failed++; report.errors.push(store + ": " + String(req.error)); finish(); };
        } catch (e) { failed++; report.errors.push(store + ": " + String(e)); finish(); }
      });
    };
    existingReq.onerror = () => resolve({ added: 0, skipped: 0, failed: (rows || []).length });
  });
  report.products = await putAll("products", payload.products, (r) => Number(r.id));
  report.transactions = await putAll("transactions", payload.transactions, (r) => Number(r.id));
  report.cards = await putAll("cards", payload.cards, (r) => Number(r.id));
  report.vouchers = await putAll("vouchers", payload.vouchers, (r) => Number(r.id));
  report.documentNumbers = await putAll("documentNumbers", payload.documentNumbers, (r) => String(r.number));
  report.auditLog = await putAll("auditLog", payload.auditLog, (r) => Number(r.id));
  const forms = payload.forms || {};
  const formReport = {};
  Object.entries(forms).forEach(([k, v]) => {
    if (!k || !k.startsWith("accounting-")) return;
    const had = (() => { try { return localStorage.getItem(k) != null; } catch { return false; } })();
    if (!had) { try { localStorage.setItem(k, v); formReport[k] = { written: true }; } catch { formReport[k] = { written: false }; } }
    else formReport[k] = { written: false };
  });
  report.forms = formReport;
  report.totalsAfter = {
    products: (await __local_readStore(db, "products")).length,
    transactions: (await __local_readStore(db, "transactions")).length,
    vouchers: (await __local_readStore(db, "vouchers")).length,
    documentNumbers: (await __local_readStore(db, "documentNumbers")).length,
    auditLog: (await __local_readStore(db, "auditLog")).length,
  };
  return report;
}

// ==================================================================
// آداپتور داده مشترک سامانه:
// در مرورگر از IndexedDB محلی و در نسخه ویندوز (Electron) از پایگاه
// داده SQLite از طریق IPC استفاده می‌شود؛ منطق حسابداری در هر دو
// محیط یکسان باقی می‌ماند و هر تغییر در «تاریخچه تغییرات» ثبت می‌شود.
// ==================================================================
import { saveStatusStart, saveStatusDone, saveStatusError } from "../components/saveStatus.js";
import { buildAuditEntries, getOperatorName } from "./auditLog.js";
import { productCatalog } from "../data/productCatalog.js";
import { normalizePersian } from "../utils/persianText.js";

const AUDIT_EXEMPT = new Set(["addAuditEntry", "listAuditEntries", "deleteAuditEntries"]);

const DESKTOP = () => typeof window !== "undefined" && window.desktopAPI && typeof window.desktopAPI.invoke === "function";

function __localApply(name, args) {
  const fn = __localExports[name];
  if (!fn) throw new Error("تابع داده یافت نشد: " + name);
  return fn(...args);
}
function __resolve(name, args) {
  if (DESKTOP()) return window.desktopAPI.invoke(name, args);
  return __localApply(name, args);
}

async function callStorage(name, args, options = {}) {
  const track = options.silent !== true && !READ_ONLY_CALLS.has(name);
  if (track) saveStatusStart();
  try {
    const result = await __resolve(name, args);
    if (track) saveStatusDone();
    return result;
  } catch (error) {
    if (track) {
      saveStatusError(error);
      if (!AUDIT_EXEMPT.has(name)) {
        try {
          const entries = await buildAuditEntries(name, args, {}, error);
          if (entries && entries.length) await __resolve("addAuditEntry", [entries]);
        } catch (_) {}
      }
    }
    throw error;
  }
}
const READ_ONLY_CALLS = new Set(["checkDatabase", "countDemoTransactions", "deleteAuditEntries", "exportBackupData", "getAllProducts", "getAllTransactions", "getAllVouchers", "getCardStatistics", "getDocumentNumberRecord", "getLedgerAudit", "getProductIdsHavingTransactions", "getProduct", "getProductBalance", "getTotalTransactionCount", "getTransactionById", "getTransactionsByProduct", "getVoucher", "isDocumentNumberTaken", "listAuditEntries", "listDocumentNumbers", "normalizeDocumentNumber"]);
const __localExports = { addProduct: __local_addProduct,
  addTransaction: __local_addTransaction,
  cancelVoucher: __local_cancelVoucher,
  checkDatabase: __local_checkDatabase,
  countDemoTransactions: __local_countDemoTransactions,
  createProductUsingReserveSlot: __local_createProductUsingReserveSlot,
  createVoucher: __local_createVoucher,
  deleteAllDemoTransactions: __local_deleteAllDemoTransactions,
  deleteTransaction: __local_deleteTransaction,
  ensureCentralCatalogMigration: __local_ensureCentralCatalogMigration,
  ensureReserveSlots: __local_ensureReserveSlots,
  getAllProducts: __local_getAllProducts,
  getAllTransactions: __local_getAllTransactions,
  getAllVouchers: __local_getAllVouchers,
  getCardStatistics: __local_getCardStatistics,
  getDocumentNumberRecord: __local_getDocumentNumberRecord,
  getLedgerAudit: __local_getLedgerAudit,
  getProductIdsHavingTransactions: __local_getProductIdsHavingTransactions,
  getProduct: __local_getProduct,
  getProductBalance: __local_getProductBalance,
  getTotalTransactionCount: __local_getTotalTransactionCount,
  getTransactionsByProduct: __local_getTransactionsByProduct,
  getVoucher: __local_getVoucher,
  hardDeleteTransaction: __local_hardDeleteTransaction,
  isDocumentNumberTaken: __local_isDocumentNumberTaken,
  issueVoucher: __local_issueVoucher,
  listDocumentNumbers: __local_listDocumentNumbers,
  openDatabase: __local_openDatabase,
  registerDocumentNumber: __local_registerDocumentNumber,
  reissueVoucherWithItems: __local_reissueVoucherWithItems,
  reverseTransaction: __local_reverseTransaction,
  updateDocumentNumberStatus: __local_updateDocumentNumberStatus,
  updateProduct: __local_updateProduct,
  updateTransaction: __local_updateTransaction,
  updateVoucher: __local_updateVoucher,
  voidTransaction: __local_voidTransaction,
  generateDemoTransactions: async (...a) => { const r = await __local_generateDemoTransactions(...a); return r; },
  normalizeDocumentNumber: __local_normalizeDocumentNumber ,
  exportBackupData: __local_exportBackupData,
  importBackupData: __local_importBackupData,
  addAuditEntry: __local_addAuditEntry,
  listAuditEntries: __local_listAuditEntries,
  deleteAuditEntries: __local_deleteAuditEntries,
  getTransactionById: __local_getTransactionById};

async function audited(name, args) {
  let old = null;
  const oldReader = { updateProduct: ["getProduct", () => [args[0]]], updateTransaction: ["getTransactionById", () => [args[0]]], updateVoucher: ["getVoucher", () => [args[0]]], updateDocumentNumberStatus: ["getDocumentNumberRecord", () => [args[0]]] }[name];
  if (oldReader && !AUDIT_EXEMPT.has(name)) {
    try { old = await __resolve(oldReader[0], oldReader[1]()); } catch (_) {}
  }
  const result = await callStorage(name, args);
  // به‌روزرسانی واکنشی: هر نوشتن موفق، همه بخش‌های باز همین صفحه و نشانهٔ بین‌صفحه‌ای را تازه می‌کند.
  try {
    try { localStorage.setItem("accounting-data-stamp", String(Date.now())); } catch (_) {}
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("accounting:data-changed", { detail: { op: name, at: Date.now() } }));
    }
  } catch (_) {}
  if (!AUDIT_EXEMPT.has(name)) {
    try {
      let fresh = null;
      if (name === "updateProduct") fresh = await __resolve("getProduct", [args[0]]);
      if (name === "updateTransaction") fresh = await __resolve("getTransactionById", [args[0]]);
      if (name === "updateVoucher") fresh = await __resolve("getVoucher", [args[0]]);
      const entries = await buildAuditEntries(name, args, { old, fresh, result });
      if (entries && entries.length) await __resolve("addAuditEntry", [entries]);
    } catch (auditError) { console.warn("audit", auditError); }
  }
  return result;
}

export function addProduct(...args) { return audited("addProduct", args); }
export function addTransaction(...args) { return audited("addTransaction", args); }
export function cancelVoucher(...args) { return audited("cancelVoucher", args); }
export function checkDatabase(...args) { return callStorage("checkDatabase", args); }
export function countDemoTransactions(...args) { return callStorage("countDemoTransactions", args); }
export function createProductUsingReserveSlot(...args) { return audited("createProductUsingReserveSlot", args); }
export function createVoucher(...args) { return audited("createVoucher", args); }
export function deleteAllDemoTransactions(...args) { return callStorage("deleteAllDemoTransactions", args); }
export function deleteTransaction(...args) { return audited("deleteTransaction", args); }
export function ensureCentralCatalogMigration(...args) { return callStorage("ensureCentralCatalogMigration", args); }
export function ensureReserveSlots(...args) { return callStorage("ensureReserveSlots", args); }
export function generateDemoTransactions(...args) { return callStorage("generateDemoTransactions", args); }
export function getAllProducts(...args) { return callStorage("getAllProducts", args); }
export function getAllTransactions(...args) { return callStorage("getAllTransactions", args); }
export function getAllVouchers(...args) { return callStorage("getAllVouchers", args); }
export function getCardStatistics(...args) { return callStorage("getCardStatistics", args); }
export function getDocumentNumberRecord(...args) { return callStorage("getDocumentNumberRecord", args); }
export function getLedgerAudit(...args) { return callStorage("getLedgerAudit", args); }
export function getProductIdsHavingTransactions(...args) { return callStorage("getProductIdsHavingTransactions", args); }
export function getProduct(...args) { return callStorage("getProduct", args); }
export function getProductBalance(...args) { return callStorage("getProductBalance", args); }
export function getTotalTransactionCount(...args) { return callStorage("getTotalTransactionCount", args); }
export function getTransactionsByProduct(...args) { return callStorage("getTransactionsByProduct", args); }
export function getVoucher(...args) { return callStorage("getVoucher", args); }
export function hardDeleteTransaction(...args) { return audited("hardDeleteTransaction", args); }
export function isDocumentNumberTaken(...args) { return callStorage("isDocumentNumberTaken", args); }
export function issueVoucher(...args) { return audited("issueVoucher", args); }
export function listDocumentNumbers(...args) { return callStorage("listDocumentNumbers", args); }
export function openDatabase(...args) { return callStorage("openDatabase", args); }
export function registerDocumentNumber(...args) { return audited("registerDocumentNumber", args); }
export function reissueVoucherWithItems(...args) { return audited("reissueVoucherWithItems", args); }
export function reverseTransaction(...args) { return audited("reverseTransaction", args); }
export function updateDocumentNumberStatus(...args) { return audited("updateDocumentNumberStatus", args); }
export function updateProduct(...args) { return audited("updateProduct", args); }
export function updateTransaction(...args) { return audited("updateTransaction", args); }
export function updateVoucher(...args) { return audited("updateVoucher", args); }
export function voidTransaction(...args) { return audited("voidTransaction", args); }

// نرمال‌سازی شماره مدرک: تابع محض و همگام در هر دو نسخه (وب و ویندوز الگوریتم یکسان دارد)
export function normalizeDocumentNumber(...args) { return __local_normalizeDocumentNumber(...args); }

// خواندن یک ردیف گردش با شناسه (برای ممیزی ویرایش عملیات)
export async function getTransactionById(id) { return __resolve("getTransactionById", [id]); }

// ---------- تاریخچه تغییرات (گزارش حسابرسی) ----------
export async function addAuditEntry(entries) { return __resolve("addAuditEntry", [entries]); }
export async function listAuditEntries() { return __resolve("listAuditEntries", []); }
export async function deleteAuditEntries(ids) { return __resolve("deleteAuditEntries", [ids]); }

// ---------- پشتیبان کامل / انتقال اطلاعات نسخه وب به ویندوز ----------
export async function exportBackupData() { return __resolve("exportBackupData", []); }
export async function importBackupData(payload) { return audited("importBackupData", [payload]); }

// ذخیره چکیده فرم در SQLite نسخه ویندوز (منبع حقیقت فرم‌ها در ویندوز)
export async function saveFormSnapshot(key, value) { if (DESKTOP()) return __resolve("saveFormSnapshot", [key, value]); return undefined; }
export function isDesktopEdition() { return DESKTOP(); }
export { getOperatorName };
