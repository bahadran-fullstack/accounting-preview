// موتور «تاریخچه تغییرات» — هر تغییر اطلاعاتی به‌صورت خودکار و بدون نیاز به ثبت دستی
// با موارد زیر ثبت می‌شود: زمان دقیق، نام حسابدار، بخش، نوع عملیات، نام رکورد، فیلد،
// مقدار قبلی، مقدار جدید، شماره مدرک مرتبط و نتیجه (موفق/ناموفق با علت).
// سابقه ممیزی قابل ویرایش یا حذف توسط کاربر عادی نیست و حتی پس از اصلاح یا معکوس‌شدن
// یک تغییر، سابقه قبلی باقی می‌ماند.

export const ACCOUNTANT_KEY = "accounting-accountant-name";
export function getAccountantName() {
  try { return localStorage.getItem(ACCOUNTANT_KEY) || localStorage.getItem("accounting-operator-name") || "حسابدار سامانه"; } catch { return "حسابدار سامانه"; }
}
export function setAccountantName(name) {
  try { localStorage.setItem(ACCOUNTANT_KEY, String(name || "").trim() || "حسابدار سامانه"); } catch {}
}
// نام‌های فنی قدیمی فقط برای سازگاری ماژول داده نگه داشته شده‌اند؛ در رابط کاربری نمایش داده نمی‌شوند.
export const OPERATOR_KEY = ACCOUNTANT_KEY;
export const getOperatorName = getAccountantName;
export const setOperatorName = setAccountantName;

const nowFa = () => new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date());
const fa = (n) => new Intl.NumberFormat("fa-IR").format(Number(n) || 0);
const str = (v) => (v == null ? "" : String(v));

function diffEntries(base, oldRecord, newRecord, skipped = ["updatedAt", "createdAt", "id", "createdAtIso"]) {
  const out = [];
  const keys = new Set([...Object.keys(oldRecord || {}), ...Object.keys(newRecord || {})]);
  keys.forEach((key) => {
    if (skipped.includes(key)) return;
    const before = oldRecord ? oldRecord[key] : undefined;
    const after = newRecord ? newRecord[key] : undefined;
    const b = typeof before === "object" && before !== null ? JSON.stringify(before) : str(before);
    const a = typeof after === "object" && after !== null ? JSON.stringify(after) : str(after);
    if (b === a) return;
    out.push(entry({ ...base, op: base.op || "ویرایش", field: key, oldValue: b, newValue: a }));
  });
  return out;
}

const SECTION_LABELS = {
  addProduct: "فهرست کارت‌های حسابداری",
  updateProduct: "کارت حسابداری",
  addTransaction: "کارت حسابداری (گردش)",
  updateTransaction: "کارت حسابداری (گردش)",
  voidTransaction: "کارت حسابداری (گردش)",
  hardDeleteTransaction: "کارت حسابداری (گردش)",
  reverseTransaction: "کارت حسابداری (گردش)",
  deleteTransaction: "کارت حسابداری (گردش)",
  createVoucher: "حواله (پیش‌نویس)",
  updateVoucher: "حواله (پیش‌نویس)",
  issueVoucher: "حواله روزانه — ثبت نهایی",
  cancelVoucher: "حواله روزانه — ابطال",
  reissueVoucherWithItems: "حواله ثبت‌شده — ویرایش",
  registerDocumentNumber: "پرونده شماره مدرک",
  updateDocumentNumberStatus: "پرونده شماره مدرک",
  createProductUsingReserveSlot: "فهرست کارت‌های حسابداری",
  importBackupData: "بازیابی/انتقال اطلاعات",
};

function entry(base) {
  return {
    ts: new Date().toISOString(),
    tsFa: nowFa(),
    accountant: getAccountantName(),
    section: base.section || "",
    page: base.page || "",
    op: base.op || "ویرایش",
    record: base.record || "",
    field: base.field || "",
    oldValue: base.oldValue == null ? "" : str(base.oldValue),
    newValue: base.newValue == null ? "" : str(base.newValue),
    docNumber: base.docNumber || "",
    ok: base.ok === false ? 0 : 1,
    detail: str(base.detail || ""),
  };
}

async function productInfo(resolver, id) {
  try { const p = await resolver("getProduct", [id]); return p ? `${p.name} (کد ${fa(p.id)})` : `کد ${fa(id)}`; } catch { return `کد ${fa(id)}`; }
}

// ساخت ردیف‌های ممیزی برای هر تغییر؛ در شکست، علت با نتیجه «ناموفق» ثبت می‌شود.
export async function buildAuditEntries(name, args, outcome, error) {
  const resolver = (fn, fnArgs) => (typeof window !== "undefined" && window.desktopAPI?.invoke ? window.desktopAPI.invoke(fn, fnArgs) : Promise.resolve(null));
  const base = { section: SECTION_LABELS[name] || name, page: location.pathname.split("/").pop() || "index.html", docNumber: "" };
  const failed = () => [entry({ ...base, op: name, ok: false, field: "", oldValue: "", newValue: "", detail: error?.message || String(error || "خطای ناشناخته") })];
  if (error) return failed();
  const { old, fresh, result } = outcome || {};

  const mk = (op, record, fields) => fields.map((f) => entry({ ...base, op, record, ...f }));

  switch (name) {
    case "addProduct": {
      const p = fresh || result;
      return mk("ایجاد", p?.name || "کارت جدید", [{ field: "کالا", oldValue: "", newValue: `نام: ${p?.name} · واحد: ${p?.unit} · موجودی اولیه: ${fa(p?.initialStock)}` }]);
    }
    case "createProductUsingReserveSlot": {
      const p = result;
      return mk("ایجاد", p?.name || "کارت جدید", [{ field: "کالا", oldValue: "", newValue: `نام: ${p?.name} · واحد: ${p?.unit} · موجودی: ${fa(p?.stock)}` }]);
    }
    case "updateProduct": {
      const newRecord = fresh || {};
      return diffEntries(base, old, newRecord).map((e) => ({ ...e, record: newRecord?.name || old?.name || "", op: "ویرایش" }));
    }
    case "addTransaction": {
      const record = result != null ? args[0] : args[0];
      return mk("ایجاد", `گردش کالا «${record?.productName || record?.productId}»`, [{ field: "عملیات", oldValue: "", newValue: `${record?.type === "in" ? "دریافتی" : "واگذاری"} ${fa(record?.amount)} — سند ${record?.documentNumber}` , docNumber: str(record?.documentNumber) }]);
    }
    case "updateTransaction": {
      const newRecord = fresh || {};
      const entries = diffEntries(base, old, newRecord).map((e) => ({ ...e, record: `گردش شماره ${fa(args[0])}`, op: "ویرایش", docNumber: str(newRecord?.documentNumber || old?.documentNumber) }));
      return entries.length ? entries : [entry({ ...base, op: "ویرایش", record: `گردش شماره ${fa(args[0])}`, field: "—", oldValue: "", newValue: "(بدون تغییر مؤثر)", docNumber: str(newRecord?.documentNumber) })];
    }
    case "voidTransaction":
      return mk("ابطال", `گردش شماره ${fa(args[0])}`, [{ field: "وضعیت", oldValue: "معتبر", newValue: "باطل‌شده", detail: str(args[1] || "") }]);
    case "hardDeleteTransaction":
    case "deleteTransaction":
      return mk("حذف", `گردش شماره ${fa(args[0])}`, [{ field: "ردیف", oldValue: JSON.stringify(old || args[0]), newValue: "" }]);
    case "reverseTransaction":
      return mk("بازیابی (سند معکوس)", `گردش شماره ${fa(args[0])}`, [{ field: "سند معکوس", oldValue: "", newValue: `شناسه ${fa(result)}`, docNumber: str(old?.documentNumber) }]);
    case "createVoucher":
      return mk("ایجاد", `حواله شماره ${str(args[0]?.voucherNumber)}`, [{ field: "اقلام", oldValue: "", newValue: `${fa(args[0]?.items?.length)} قلم — مقصد: ${args[0]?.destination}`, docNumber: str(args[0]?.voucherNumber) }]);
    case "updateVoucher": {
      const entries = diffEntries(base, old, fresh).map((e) => ({ ...e, record: `حواله شماره ${str(fresh?.voucherNumber)}`, op: "ویرایش", docNumber: str(fresh?.voucherNumber) }));
      return entries.length ? entries : [entry({ ...base, op: "ویرایش", record: `حواله شماره ${str(fresh?.voucherNumber)}`, docNumber: str(fresh?.voucherNumber) })];
    }
    case "issueVoucher": {
      const items = (result?.items || []).map((i) => `${i.productName || i.productId}: ${fa(i.quantity)}`).join("، ");
      return mk("ثبت نهایی", `حواله شماره ${str(result?.voucherNumber)}`, [{ field: "وضعیت", oldValue: "پیش‌نویس", newValue: "ثبت‌شده (کسر از کارت‌ها)", detail: items, docNumber: str(result?.voucherNumber) }]);
    }
    case "cancelVoucher":
      return mk("ابطال", `حواله شماره ${str(old?.voucherNumber || result?.voucherNumber)}`, [{ field: "وضعیت", oldValue: old?.status === "issued" ? "ثبت‌شده" : "پیش‌نویس", newValue: "ابطال‌شده (برگشت موجودی)", detail: str(args[1] || "") }]);
    case "reissueVoucherWithItems": {
      const items = (args[1] || []).map((i) => `${i.productName || i.productId}: ${fa(i.quantity)}`).join("، ");
      const oldItems = (old?.items || []).map((i) => `${i.productName || i.productId}: ${fa(i.quantity)}`).join("، ");
      return mk("ویرایش", `حواله شماره ${str(old?.voucherNumber)}`, [{ field: "اقلام", oldValue: oldItems, newValue: items, detail: str(args[3] || "ویرایش حواله") }]);
    }
    case "registerDocumentNumber": {
      const a = args[0] || {};
      return mk("ثبت", `شماره مدرک ${fa(a.number)}`, [{ field: "پرونده", oldValue: "", newValue: `${a.type} — ${a.date} — ${a.unit || ""}`, docNumber: fa(a.number) }]);
    }
    case "updateDocumentNumberStatus":
      return mk("ویرایش", `شماره مدرک ${fa(args[0])}`, [{ field: "وضعیت", oldValue: str(old?.status || ""), newValue: str(args[1]), docNumber: fa(args[0]) }]);
    case "importBackupData": {
      const report = result || {};
      return mk("بازیابی", "انتقال اطلاعات", [{ field: "گزارش انتقال", oldValue: "", newValue: JSON.stringify(report) }]);
    }
    default:
      return [entry({ ...base, op: name })];
  }
}

// ---------- ممیزی فرم‌های ذخیره‌شده در localStorage ----------
// پیش از نوشتن نسخه جدید، تفاوت سطح فیلد با نسخه قبلی استخراج و ثبت می‌شود؛
// در نسخه ویندوز چکیده فرم هم‌زمان در SQLite نیز ذخیره می‌شود.
const FORM_LABELS = {
  "accounting-weekly-plans-by-season-v1": "برنامه غذایی هفتگی",
  "accounting-weekly-plan-fa-v2": "برنامه غذایی هفتگی (قدیم)",
  "accounting-receive-report-v1": "گزارش دریافت جنس",
  "accounting-qaete-shomari-v1": "فرم قطعه‌شماری",
  "accounting-custom-forms-v1": "فرم‌های سفارشی",
  "accounting-daily-voucher-form-v3": "حواله روزانه (فرم)",
  "accounting-daily-voucher-archive-v1": "مدیریت حواله‌ها (آرشیو محلی)",
};
export function formLabel(key) { return FORM_LABELS[key] || key; }

export async function beforePersist(key, newValue) {
  let oldValue = null;
  try { oldValue = JSON.parse(localStorage.getItem(key) || "null"); } catch {}
  const label = formLabel(key);
  const entries = [];
  const diffObj = (path, a, b) => {
    if (typeof a === "string" && typeof b === "string" && (/^\d{4}\//.test(a) || /^\d{4}\//.test(b))) {
      if (a !== b) entries.push({ path, a, b });
      return;
    }
    if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
      new Set([...Object.keys(a), ...Object.keys(b)]).forEach((k) => diffObj(path ? `${path}.${k}` : k, a[k], b[k]));
      return;
    }
    const sa = typeof a === "object" && a !== null ? JSON.stringify(a) : str(a);
    const sb = typeof b === "object" && b !== null ? JSON.stringify(b) : str(b);
    if (sa !== sb && (path.split(".").length <= 3 || key.includes("qaete") === false)) {
      entries.push({ path, a: sa.length > 200 ? sa.slice(0, 200) + "…" : sa, b: sb.length > 200 ? sb.slice(0, 200) + "…" : sb });
    }
  };
  diffObj("", oldValue, newValue);
  const limited = entries.slice(0, 12);
  if (!limited.length) return;
  const now = new Date();
  const records = limited.map((e) => entry({
    section: label,
    page: location.pathname.split("/").pop() || "index.html",
    op: "ویرایش",
    record: e.path || label,
    field: (e.path || "").split(".").pop() || "مقدار",
    oldValue: e.a,
    newValue: e.b,
  }));
  try {
    if (typeof window !== "undefined" && window.desktopAPI?.invoke) {
      const { saveStatusStart, saveStatusDone, saveStatusError } = await import("../components/saveStatus.js");
      saveStatusStart();
      try {
        await window.desktopAPI.invoke("addAuditEntry", [records]);
        await window.desktopAPI.invoke("saveFormSnapshot", [key, JSON.stringify(newValue)]);
        saveStatusDone();
      } catch (saveError) { saveStatusError(saveError); throw saveError; }
    } else {
      // در مرورگر: در IndexedDB از طریق لایه داده ذخیره می‌شود
      const { addAuditEntry } = await import("../storage/indexeddb.js");
      await addAuditEntry(records);
    }
  } catch (auditError) { console.warn("formAudit", auditError); }
}
