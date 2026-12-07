// معماری «فرم واگذاری» — سند واگذاری مستقل از حواله روزانه (فاز بعدی).
// این ماژول فقط API داده‌ای است و فعلاً به هیچ فرم UI متصل نیست؛
// افزودن فرم در فاز بعد بدون بازنویسی هسته حسابداری ممکن است.
// قواعد پیاده‌سازی‌شده:
//  • چند قلم زیر یک شماره مدرک واحد
//  • کسر جداگانه هر قلم از کارت همان جنس
//  • اگر موجودی هر یک از اقلام کافی نباشد، هیچ قلمی ثبت نمی‌شود (اتمیک)
//  • سند واگذاری و حواله روزانه دو نوع سند مستقل می‌مانند (type سند در پرونده شماره مدرک)
import { addTransaction, getTransactionsByProduct, hardDeleteTransaction, isDocumentNumberTaken, registerDocumentNumber } from "../storage/indexeddb.js";

function realBalance(rows) {
  const real = rows.filter((row) => !row.voided && row.status !== "voided" && !row.demo);
  const balance = real.reduce((sum, row) => {
    const amount = Number(row.amount) || 0;
    return sum + (row.type === "in" ? amount : -amount);
  }, 0);
  return balance;
}
// مطابق هسته: کالای بدون گردش، موجودی افتتاحیه فهرست اولیه را دارد.
async function effectiveBalance(productId) {
  const rows = await getTransactionsByProduct(productId);
  const balance = realBalance(rows);
  if (rows.filter((row) => !row.voided && row.status !== "voided" && !row.demo).length) return balance;
  try {
    const { productCatalog } = await import("../data/productCatalog.js");
    return balance + (Number(productCatalog.find((p) => Number(p.id) === Number(productId))?.stock) || 0);
  } catch { return balance; }
}

export async function postTransferDocument({ number, date, unit, description, items }) {
  if (!number || !date || !Array.isArray(items) || !items.length) {
    throw new Error("شماره مدرک، تاریخ و حداقل یک قلم برای فرم واگذاری لازم است.");
  }
  const docNumber = String(number).trim();
  const taken = await isDocumentNumberTaken(docNumber, null);
  if (taken) throw new Error(`شماره مدرک «${docNumber}» قبلاً در سامانه مصرف شده است.`);

  // بررسی موجودی همه اقلام پیش از هر کسر — بدون ثبت ناقص
  const balances = new Map();
  for (const item of items) {
    const amount = Number(item.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`مقدار نامعتبر برای قلم «${item.productName || item.productId}».`);
    }
    if (!balances.has(Number(item.productId))) {
      balances.set(Number(item.productId), await effectiveBalance(item.productId));
    }
    const balance = balances.get(Number(item.productId));
    if (balance < amount) {
      throw new Error(`موجودی «${item.productName || item.productId}» کافی نیست (موجودی ${balance}، درخواست ${amount}). هیچ قلمی ثبت نشد.`);
    }
  }

  const refId = "transfer-" + docNumber + "-" + Date.now();
  const created = [];
  try {
    for (const item of items) {
      // چند قلم زیر یک شماره مدرک واحد مجاز است (مانند حواله روزانه).
      const tx = await addTransaction({
        productId: Number(item.productId),
        date,
        documentNumber: docNumber,
        section: unit || "واگذاری مستقل",
        type: "out",
        amount: Number(item.amount),
        description: description || "واگذاری با فرم مستقل — شماره مدرک " + docNumber,
        refId,
      }, { allowDuplicateDocument: true });
      created.push(typeof tx === "object" && tx ? tx : { id: tx });
    }
    await registerDocumentNumber({
      number: docNumber,
      date,
      type: "فرم واگذاری",
      unit: unit || "—",
      refId,
      note: "واگذاری " + items.length + " قلم زیر یک شماره مدرک",
    });
    return { ok: true, documentNumber: docNumber, refId, count: created.length, refIds: created.map((tx) => tx.id) };
  } catch (error) {
    // بازگردانی اتمیک: همه اقلام ثبت‌شده حذف می‌شوند تا ثبت ناقص نماند
    for (const tx of created) {
      const id = tx && (tx.id ?? tx);
      if (Number.isFinite(Number(id))) {
        try { await hardDeleteTransaction(Number(id)); } catch {}
      }
    }
    throw error;
  }
}
