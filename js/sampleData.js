// js/sampleData.js - تولید خودکار داده‌های نمونه
import { foodProducts } from "./data/foodProducts.js";
import { openDatabase } from "./storage/indexeddb.js";

// تولید تاریخ تصادفی (۶ ماه اخیر)
function getRandomDate() {
  const now = new Date();
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(now.getMonth() - 6);

  const randomTime =
    sixMonthsAgo.getTime() +
    Math.random() * (now.getTime() - sixMonthsAgo.getTime());

  return new Date(randomTime).toISOString().split("T")[0];
}

// تولید شماره مدرک تصادفی
function getRandomDocNumber() {
  const year = 1402 + Math.floor(Math.random() * 2);
  const month = (Math.floor(Math.random() * 12) + 1)
    .toString()
    .padStart(2, "0");
  const day = (Math.floor(Math.random() * 28) + 1).toString().padStart(2, "0");
  const serial = Math.floor(Math.random() * 999) + 1;
  return `${year}/${month}/${day}/${serial}`;
}

// تولید مقدار تصادفی
function getRandomAmount(productId, type) {
  const baseAmounts = {
    // برنج و غلات (مقادیر بزرگ)
    1: { in: [100, 500], out: [50, 200] }, // برنج ایرانی
    2: { in: [80, 400], out: [40, 150] }, // برنج هندی
    3: { in: [200, 1000], out: [100, 500] }, // روغن مایع
    // حبوبات
    10: { in: [50, 200], out: [20, 100] }, // عدس
    11: { in: [30, 150], out: [10, 80] }, // لوبیا
    // لبنیات
    20: { in: [100, 500], out: [50, 250] }, // شیر
    21: { in: [50, 200], out: [20, 100] }, // پنیر
    // تنقلات (مقادیر کوچک)
    50: { in: [10, 50], out: [5, 20] }, // چای
    60: { in: [5, 20], out: [1, 10] }, // قند
  };

  const defaults = { in: [10, 100], out: [5, 50] };
  const ranges = baseAmounts[productId] || defaults;
  const range = ranges[type];

  return parseFloat(
    (Math.random() * (range[1] - range[0]) + range[0]).toFixed(3)
  );
}

// تولید تراکنش‌های نمونه برای یک کالا
function generateSampleTransactions(productId, count = 15) {
  const transactions = [];
  let runningBalance = 0;

  for (let i = 0; i < count; i++) {
    // تصمیم‌گیری نوع تراکنش (70% ورودی، 30% خروجی)
    const type = Math.random() < 0.7 ? "in" : "out";
    const amount = getRandomAmount(productId, type);

    // محاسبه موجودی تجمعی
    if (type === "in") {
      runningBalance += amount;
    } else {
      // اگر موجودی کافی نیست، تراکنش ورودی بساز
      if (runningBalance - amount < 0) {
        runningBalance += amount;
        type = "in";
      } else {
        runningBalance -= amount;
      }
    }

    transactions.push({
      id: Date.now() + i,
      productId: productId,
      type: type,
      amount: amount,
      date: getRandomDate(),
      documentNumber: getRandomDocNumber(),
      description: getTransactionDescription(productId, type),
      balance: parseFloat(runningBalance.toFixed(3)),
      createdAt: new Date().toISOString(),
    });
  }

  return transactions;
}

// تولید شرح تراکنش
function getTransactionDescription(productId, type) {
  const product = foodProducts.find((p) => p.id === productId);
  const productName = product?.name || "کالا";

  const inDescriptions = [
    `خریداری ${productName} از تامین کننده`,
    `دریافت ${productName} از مرکز توزیع`,
    `موجودی اضافه ${productName}`,
    `اصلاح موجودی ${productName}`,
    `انتقال از سایر انبارها`,
  ];

  const outDescriptions = [
    `واگذاری ${productName} به یگان تابعه`,
    `مصرف ${productName} در آشپزخانه`,
    `صدور حواله برای ${productName}`,
    `تحویل ${productName} به بخش`,
    `مصرف روزانه ${productName}`,
  ];

  const descriptions = type === "in" ? inDescriptions : outDescriptions;
  return descriptions[Math.floor(Math.random() * descriptions.length)];
}

// تولید داده‌های نمونه برای تمام کالاها
// حفاظت دادهٔ واقعی: این تابع کل فروشگاه transactions را پاک می‌کند و ردیف‌های
// تصادفی با «شناسه‌های foodProducts» (که با کاتالوگ مرکزی هم‌معنا نیستند) می‌نویسد؛
// بنابراین فقط با پرچم صریح کنسول اجرا می‌شود و در استفاده روزمره غیرفعال است.
export async function generateAllSampleData() {
  if (typeof window !== "undefined" && window.__ALLOW_DESTRUCTIVE_SAMPLE_DATA !== true) {
    console.warn("تولید داده نمونهٔ تخریب‌کننده غیرفعال است (حفاظت از داده واقعی). برای اجازهٔ صریح: window.__ALLOW_DESTRUCTIVE_SAMPLE_DATA = true");
    return false;
  }
  try {
    const db = await openDatabase();

    // پاک کردن تراکنش‌های قبلی (اختیاری)
    const clearTx = db.transaction("transactions", "readwrite");
    const clearStore = clearTx.objectStore("transactions");
    await clearStore.clear();

    // تولید تراکنش‌های نمونه برای هر کالا
    for (const product of foodProducts) {
      const transactions = generateSampleTransactions(
        product.id,
        10 + Math.floor(Math.random() * 10)
      );

      for (const transaction of transactions) {
        const tx = db.transaction("transactions", "readwrite");
        const store = tx.objectStore("transactions");
        await store.add(transaction);
      }

      console.log(
        `✅ ${transactions.length} تراکنش نمونه برای ${product.name} ایجاد شد`
      );
    }

    // ذخیره در localStorage هم (برای پشتیبان)
    const allTransactions = [];
    for (const product of foodProducts) {
      const productTransactions = generateSampleTransactions(product.id, 5);
      allTransactions.push(...productTransactions);
    }
    localStorage.setItem(
      "sample_transactions",
      JSON.stringify(allTransactions)
    );

    console.log("🎉 داده‌های نمونه با موفقیت ایجاد شدند!");
    console.log(`📊 تعداد کل تراکنش‌ها: ${allTransactions.length}`);

    alert("داده‌های نمونه با موفقیت ایجاد شدند. صفحه را رفرش کنید.");
    return true;
  } catch (error) {
    console.error("خطا در تولید داده‌های نمونه:", error);
    return false;
  }
}

// بررسی و پر کردن خودکار داده‌های خالی — غیرفعال شده (حفاظت از داده واقعی)؛
// هیچ صفحه‌ای نباید به‌طور خودکار دادهٔ نمونه بنویسد.
export async function checkAndFillSampleData() {
  if (typeof window !== "undefined" && window.__ALLOW_DESTRUCTIVE_SAMPLE_DATA !== true) {
    console.warn("پر کردن خودکار دادهٔ نمونه غیرفعال است (حفاظت از داده واقعی).");
    return false;
  }
  try {
    const db = await openDatabase();
    const tx = db.transaction("transactions", "readonly");
    const store = tx.objectStore("transactions");
    const count = await store.count();

    // اگر کمتر از 100 تراکنش داریم، داده نمونه ایجاد کن
    if (count < 100) {
      console.log("داده‌های کافی وجود ندارد. در حال ایجاد داده‌های نمونه...");
      const result = await generateAllSampleData();
      return result;
    }

    console.log(`✅ ${count} تراکنش در دیتابیس موجود است`);
    return true;
  } catch (error) {
    console.error("خطا در بررسی داده‌ها:", error);
    return false;
  }
}
