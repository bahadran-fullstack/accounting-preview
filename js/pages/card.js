import {
  getInventoryOverview,
  importLegacyLocalStorage,
  formatAmount,
  formatOperationDate,
  operationDateForInput,
  isoToJalaliInput,
  jalaliInputToISO,
  operationDateKey,
  todayISO,
  normaliseProductId,
  DEVELOPER_NAME,
} from "../services/inventory.js";
import {
  addTransaction,
  getTransactionsByProduct,
  updateTransaction,
  voidTransaction,
  hardDeleteTransaction,
  reverseTransaction,
  getLedgerAudit,
} from "../storage/indexeddb.js";

const $ = (selector) => document.querySelector(selector);
const digits = (s) => String(s ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const params = new URLSearchParams(window.location.search);
const productId = Number(params.get("id"));
let product = null;
let cardNumber = productId;
let transactions = [];
let editingTransaction = null;
let editingOriginalDate = "";
let currentPage = 1;
const PAGE_SIZE = 15;

function toast(message, type = "success") {
  const region = $("#toast-region");
  const node = document.createElement("div");
  node.className = `toast ${type}`;
  node.textContent = message;
  region.append(node);
  window.setTimeout(() => node.remove(), 3800);
}
function isVoided(row) {
  return Boolean(row.voided || row.status === "voided");
}
function localDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  }).format(date);
}
function operationSortValue(row) {
  return operationDateKey(row.date || row.createdAt || row.created);
}
function registrationSortValue(row) {
  return String(row.createdAt || row.created || row.updatedAt || "");
}
function appendCell(row, value, className = "") {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = value == null || value === "" ? "—" : String(value);
  row.append(cell);
  return cell;
}
function calculateBalances(rows) {
  const chronological = [...rows].sort((a, b) => {
    const byDate = operationSortValue(a).localeCompare(operationSortValue(b));
    if (byDate) return byDate;
    const byCreated = registrationSortValue(a).localeCompare(registrationSortValue(b));
    if (byCreated) return byCreated;
    return Number(a.id || 0) - Number(b.id || 0);
  });
  let balance = 0;
  const mapped = chronological.map((row) => {
    if (!isVoided(row)) {
      const amount = Number(row.amount) || 0;
      if (row.type === "in") balance += amount;
      if (row.type === "out") balance -= amount;
    }
    return { ...row, balanceAfter: balance };
  });
  return mapped.reverse();
}
function visibleTransactions() {
  const query = $("#transaction-search").value.trim().toLocaleLowerCase("fa");
  const type = $("#transaction-type-filter").value;
  return calculateBalances(transactions).filter((row) => {
    const values = [
      row.documentNumber, row.section, row.description, row.doc, row.desc,
      formatOperationDate(row.date), String(row.amount || ""),
    ];
    const matchesQuery = !query || values.some((value) => String(value || "").toLocaleLowerCase("fa").includes(query));
    const matchesType = !type || (type === "voided" ? isVoided(row) : type === "reversal" ? !isVoided(row) && Boolean(row.reversalOf) : !isVoided(row) && row.type === type && !row.reversalOf);
    return matchesQuery && matchesType;
  });
}
function renderStats() {
  const active = transactions.filter((row) => !isVoided(row));
  const totalIn = active.reduce((sum, row) => sum + (row.type === "in" ? Number(row.amount) || 0 : 0), 0);
  const totalOut = active.reduce((sum, row) => sum + (row.type === "out" ? Number(row.amount) || 0 : 0), 0);
  const balance = totalIn - totalOut;
  $("#balance-current").textContent = formatAmount(balance);
  $("#balance-in").textContent = formatAmount(totalIn);
  $("#balance-out").textContent = formatAmount(totalOut);
  $("#transaction-count").textContent = formatAmount(transactions.length, 0);
  $("#card-stock-chip").textContent = `موجودی: ${formatAmount(balance)} ${product.unit}`;
  $("#visible-rows").textContent = `نمایش ${formatAmount(visibleTransactions().length, 0)} از ${formatAmount(transactions.length, 0)} عملیات`;
}
function renderHeader() {
  document.title = `کارت ${product.name} | سامانه حسابداری`;
  $("#card-name").textContent = product.name;
  $("#card-category").textContent = product.category || "بدون دسته‌بندی";
  $("#card-code").textContent = `${formatAmount(cardNumber, 0)} · واحد: ${product.unit}`;
  $("#operation-unit").textContent = product.unit;
  $("#card-symbol").textContent = product.symbol || "📦";
  $("#card-today").textContent = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "full" }).format(new Date());
  document.querySelectorAll("[data-developer]").forEach((node) => { node.textContent = DEVELOPER_NAME; });
}
function renderTable() {
  const body = $("#transactions-body");
  const rows = visibleTransactions();
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageRows = rows.slice(start, start + PAGE_SIZE);
  body.replaceChildren();

  if (!rows.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 10;
    td.className = "table-empty";
    td.textContent = transactions.length ? "عملیاتی با این فیلتر پیدا نشد." : "برای این کالا هنوز گردش حسابی ثبت نشده است.";
    tr.append(td);
    body.append(tr);
  } else {
    pageRows.forEach((row, pageIndex) => {
      const index = start + pageIndex;
      const tr = document.createElement("tr");
      if (isVoided(row)) tr.className = "voided-row";
      appendCell(tr, formatAmount(index + 1, 0));
      appendCell(tr, formatOperationDate(row.date));
      appendCell(tr, row.documentNumber || row.doc || "—");
      appendCell(tr, row.section || "انبار اصلی");
      appendCell(tr, !isVoided(row) && row.type === "in" ? formatAmount(row.amount) : "—", "amount-in");
      appendCell(tr, !isVoided(row) && row.type === "out" ? formatAmount(row.amount) : "—", "amount-out");
      appendCell(tr, formatAmount(row.balanceAfter), "balance-cell");
      const descText = row.reversalOf
        ? "ابطال " + (row.type === "out" ? "دریافتی" : "واگذاری") + " سند " + (row.reversesDocumentNumber || String(row.reversalOf)) + " — " + (row.description || row.desc || "")
        : (row.description || row.desc || "—");
      appendCell(tr, descText);
      appendCell(tr, localDateTime(row.createdAt || row.created), "reg-col");
      const actions = document.createElement("td");
      if (row.demo) {
        const demoBadge = document.createElement("span");
        demoBadge.className = "status-pill";
        demoBadge.style.background = "#eef3f8";
        demoBadge.style.color = "#4a6076";
        demoBadge.textContent = "آزمایشی";
        demoBadge.title = "این ردیف آزمایشی است و در موجودی و گزارش واقعی محاسبه نمی‌شود.";
        actions.append(demoBadge);
      }
      if (isVoided(row)) {
        const badge = document.createElement("span");
        badge.className = "status-pill voided";
        badge.textContent = "باطل‌شده";
        badge.title = row.voidReason || "این ردیف در موجودی محاسبه نمی‌شود.";
        actions.append(badge);
      } else {
        const wrap = document.createElement("div");
        wrap.className = "row-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "mini-action";
        edit.textContent = "✎"; edit.title = "ویرایش"; edit.classList.add("icon-action");
        edit.addEventListener("click", () => openTransactionDialog(row));
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "mini-action danger";
        cancel.textContent = "⌫"; cancel.title = "حذف"; cancel.classList.add("icon-action");
        cancel.addEventListener("click", () => deleteTransactionRow(row));
        wrap.append(edit, cancel);
        actions.append(wrap);
      }
      tr.append(actions);
      body.append(tr);
    });
  }
  const oldPager = document.querySelector(".ledger-pagination"); if (oldPager) oldPager.remove();
  const host = $("#pagination-controls") || body.closest(".transactions-panel");
  const pager = document.createElement("div"); pager.className = "ledger-pagination no-print";
  pager.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:10px 0";
  const faNum = (n) => formatAmount(n, 0);
  const info = document.createElement("span");
  info.textContent = `صفحه ${faNum(currentPage)} از ${faNum(totalPages)} — مجموع ${faNum(rows.length)} ردیف`;
  pager.append(info);
  const make = (label, target, disabled, isCurrent) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mini-action" + (isCurrent ? " primary" : "");
    btn.textContent = label;
    btn.disabled = disabled;
    btn.addEventListener("click", () => { currentPage = target; renderTable(); });
    return btn;
  };
  pager.append(make("اولین", 1, currentPage === 1), make("صفحه قبل", currentPage - 1, currentPage === 1));
  for (let p = 1; p <= totalPages; p++) pager.append(make(faNum(p), p, false, p === currentPage));
  pager.append(make("صفحه بعد", currentPage + 1, currentPage === totalPages), make("آخرین", totalPages, currentPage === totalPages));
  if (rows.length > PAGE_SIZE || true) host.append(pager);
  renderStats();
}
async function refresh() {
  const overview = await getInventoryOverview();
  const alphabetic = [...overview.products].sort((a,b) => String(a.name).localeCompare(String(b.name), "fa"));
  product = alphabetic.find((item) => Number(item.id) === productId);
  cardNumber = alphabetic.findIndex((item) => Number(item.id) === productId) + 1;
  if (!product) throw new Error("این کالا پیدا نشد یا در فهرست فعال نیست.");
  transactions = await getTransactionsByProduct(productId);
  const audit = await getLedgerAudit(productId);
  const warning = $("#ledger-warning");
  warning.hidden = audit.valid;
  if (!audit.valid) {
    const first = audit.firstDeficit;
    $("#ledger-warning-text").textContent =
      `در سابقه موجود، موجودی در تاریخ ${formatOperationDate(first?.date)} منفی شده است${first?.documentNumber ? ` (سند ${first.documentNumber})` : ""}. پیش از ثبت عملیات جدید، ترتیب یا مقدار گردش‌های قدیمی را بررسی کنید.`;
  }
  renderHeader();
  renderStats();
  renderTable();
}
function openTransactionDialog(row = null) {
  editingTransaction = row;
  const form = $("#transaction-form");
  form.reset();
  $("#transaction-dialog-title").textContent = row ? "ویرایش عملیات ثبت‌شده" : "ثبت عملیات جدید";
  editingOriginalDate = row ? row.date : "";
  $("#operation-date").value = row ? operationDateForInput(row.date) : isoToJalaliInput(todayISO());
  $("#operation-doc").value = row?.documentNumber || row?.doc || "";
  $("#operation-type").value = row?.type === "out" ? "out" : "in";
  $("#operation-amount").value = row?.amount ?? "";
  $("#operation-section").value = row?.section || "انبار اصلی";
  $("#operation-description").value = row?.description || row?.desc || "";
  $("#operation-date").required = !row || Boolean(operationDateForInput(row.date));
  $("#legacy-date-hint").textContent = row && !operationDateForInput(row.date)
    ? "تاریخ این سابقه در قالب قدیمی ذخیره شده است؛ برای حفظ دقیق سابقه، در صورت عدم انتخاب تاریخ جدید، تاریخ قبلی تغییر نمی‌کند."
    : "تاریخ عملیات با زمان ثبت در سامانه متفاوت است؛ زمان ثبت به‌صورت خودکار نگهداری می‌شود.";
  $("#transaction-dialog").showModal();
  $("#operation-doc").focus();
}
function closeTransactionDialog() {
  $("#transaction-dialog").close();
  editingTransaction = null;
}
async function saveTransaction(event) {
  event.preventDefault();
  const button = $("#save-transaction");
  const formData = new FormData(event.currentTarget);
  const amount = Number(digits(formData.get("amount")).replace(/[^0-9.]/g, ""));
  const type = String(formData.get("type"));
  const documentNumber = digits(String(formData.get("documentNumber") || "")).trim();
  const section = String(formData.get("section") || "").trim();
  const date = String(formData.get("date") || "").trim();
  const description = String(formData.get("description") || "").trim();

  if (!documentNumber || !section || !Number.isFinite(amount) || amount <= 0 || (!editingTransaction && !date)) {
    toast("شماره مدرک، قسمت، تاریخ و مقدار مثبت را وارد کنید.", "error");
    return;
  }
  if (type !== "in" && type !== "out") {
    toast("نوع عملیات معتبر نیست.", "error");
    return;
  }
  const payload = { productId, documentNumber, section, type, amount, description };
  // تاریخ همیشه شمسی وارد و نمایش داده می‌شود؛ ذخیره‌سازی داخلی ISO می‌ماند تا مرتب‌سازی دقیق باشد.
  if (date) {
    const untouchedOnEdit = Boolean(editingTransaction) && date === operationDateForInput(editingOriginalDate);
    if (!untouchedOnEdit) {
      const parsed = jalaliInputToISO(date);
      if (!parsed) {
        toast("تاریخ را به‌صورت شمسی وارد کنید (مثال: ۱۴۰۵/۰۹/۱۳).", "error");
        button.disabled = false;
        button.textContent = "ذخیره";
        return;
      }
      payload.date = parsed;
    }
  }
  button.disabled = true;
  button.textContent = "در حال ذخیره…";
  try {
    if (editingTransaction) {
      await updateTransaction(editingTransaction.id, payload);
      toast("عملیات با موفقیت ویرایش شد.");
    } else {
      await addTransaction(payload);
      toast("عملیات با موفقیت ثبت شد.");
    }
    closeTransactionDialog();
    await refresh();
  } catch (error) {
    console.error(error);
    toast(error.message || "ذخیره عملیات انجام نشد.", "error");
  } finally {
    button.disabled = false;
    button.textContent = "ذخیره عملیات";
  }
}
async function deleteTransactionRow(row) { if(row.voucherId){toast('این گردش به حواله ثبت‌شده متصل است؛ برای اصلاح، خود حواله را بررسی کنید.','error');return;} if(!confirm('این ردیف حذف شود؟')) return; try { await hardDeleteTransaction(row.id); await refresh(); toast('ردیف حذف شد.'); } catch(error) { toast(error.message || 'حذف ناموفق بود.','error'); } }
async function cancelTransaction(row) {
  const reason = window.prompt("علت ابطال این عملیات را بنویسید:", "اصلاح سند");
  if (reason === null) return;
  if (!reason.trim()) {
    toast("برای ابطال، ثبت علت الزامی است.", "error");
    return;
  }
  if (!window.confirm("این عملیات از محاسبه موجودی خارج و سابقه آن حفظ می‌شود. ادامه می‌دهید؟")) return;
  try {
    await voidTransaction(row.id, reason.trim());
    await refresh();
    toast("عملیات با حفظ سابقه، باطل شد.");
  } catch (error) {
    console.error(error);
    toast(error.message || "ابطال عملیات انجام نشد.", "error");
  }
}
function showError(error) {
  console.error(error);
  $("#card-name").textContent = "خطا در بارگذاری کارت";
  $("#transactions-body").innerHTML = '<tr><td colspan="10" class="table-empty">کارت بارگذاری نشد. از فهرست کالاها به صفحه قبل برگردید.</td></tr>';
  toast(error.message || "خطا در راه‌اندازی کارت.", "error");
}

async function init() {
  if (!Number.isInteger(productId) || productId <= 0) throw new Error("شناسه کالا در نشانی صفحه معتبر نیست.");
  const overview = await getInventoryOverview();
  product = overview.products.find((item) => Number(item.id) === productId);
  if (!product) throw new Error("کالای درخواستی در فهرست وجود ندارد.");

  // One-time, repeat-safe migration from older localStorage-only card pages.
  await importLegacyLocalStorage(productId);
  transactions = await getTransactionsByProduct(productId);

  // Opening stock is entered only when the item genuinely has no movement history.
  // Never recreate it for a card that has a prior or voided opening record.
  if (transactions.length === 0 && Number(product.initialStock || 0) > 0) {
    await addTransaction({
      productId, type: "in", amount: Number(product.initialStock),
      date: todayISO(), documentNumber: "9" + String(productId).padStart(3, "0"), section: "انبار اصلی",
      description: "موجودی افتتاحیه منتقل‌شده از فهرست اولیه کالاها",
    });
  }
  await refresh();
}

$("#new-transaction-btn").addEventListener("click", () => openTransactionDialog());

$("#reverse-operation-btn").addEventListener("click", () => {
 const active=transactions.filter(row=>!isVoided(row)&&!row.reversalOf&&!row.voucherId);
 if(!active.length){toast("عملیات فعالی برای ابطال وجود ندارد.","error");return;}
 const labels=active.map(row=>String(row.id)+" — "+(row.documentNumber||"بدون شماره")+" — "+formatAmount(row.amount)).join("\n");
 const chosen=prompt("شناسه ردیف موردنظر برای ابطال را وارد کنید:\n"+labels);
 if(chosen===null)return;
 const target=active.find(row=>Number(row.id)===Number(chosen));
 if(!target){toast("شناسه معتبر نیست.","error");return;}
 reverseTransaction(target.id,"ابطال توسط کاربر").then(()=>refresh()).then(()=>toast("سند ابطال به‌صورت ردیف مستقل ثبت شد.")).catch(error=>toast(error.message||"ثبت ابطال ناموفق بود.","error"));
});

$("#close-transaction-dialog").addEventListener("click", closeTransactionDialog);
$("#cancel-transaction").addEventListener("click", closeTransactionDialog);
$("#transaction-form").addEventListener("submit", saveTransaction);
$("#transaction-search").addEventListener("input", renderTable);
$("#transaction-type-filter").addEventListener("change", renderTable);
$("#refresh-card-btn").addEventListener("click", () => refresh().then(() => toast("اطلاعات تازه شد.")).catch(showError));

// نمایش/مخفی‌کردن تاریخ ثبت سیستمی — در چاپ هم فقط وقتی فعال باشد نمایش داده می‌شود.
$("#show-registration").addEventListener("change", (event) => {
  document.body.classList.toggle("show-registration", event.target.checked);
});

// ---------- تنظیمات چاپ درون‌صفحه‌ای با پیش‌نمایش زنده ----------
const PAPER_MM = { A4: 210, A3: 297, A5: 148, Letter: 216, Legal: 216 };
function printSettings() {
  return {
    orientation: $("#print-orientation").value,
    paper: $("#print-paper").value,
    margin: Number($("#print-margin").value) || 9,
    fontSize: Number($("#print-font-size").value) || 13,
    title: $("#print-title").checked,
    footer: $("#print-footer").checked,
  };
}
function applyPrintStyle() {
  const cfg = printSettings();
  let style = document.getElementById("dynamic-print-style");
  if (!style) { style = document.createElement("style"); style.id = "dynamic-print-style"; document.head.append(style); }
  style.textContent = "@media print{@page{size:" + cfg.paper + " " + cfg.orientation + ";margin:" + cfg.margin + "mm}" +
    ".ledger-table{font-size:" + cfg.fontSize + "px!important}" +
    ".ledger-table th,.ledger-table td{border:1px solid #d9e2e9!important}}" +
    "body.print-title-enabled .topbar{display:flex}";
}
function updatePrintPreview() {
  const cfg = printSettings();
  const paperEl = $("#print-preview-paper");
  const wrap = paperEl?.parentElement;
  if (!paperEl || !wrap) return;
  paperEl.className = "print-paper " + cfg.orientation;
  const shortSide = PAPER_MM[cfg.paper] || 210;
  const longSide = shortSide * 1.414;
  const w = cfg.orientation === "landscape" ? longSide : shortSide;
  const h = cfg.orientation === "landscape" ? shortSide : longSide;
  paperEl.style.width = w + "mm";
  paperEl.style.minHeight = h + "mm";
  paperEl.style.padding = cfg.margin + "mm";
  paperEl.style.fontSize = cfg.fontSize + "px";
  const source = document.querySelector(".ledger-table");
  if (source) {
    const clone = source.cloneNode(true);
    clone.removeAttribute("id");
    clone.querySelectorAll(".no-print").forEach((el) => el.remove());
    paperEl.replaceChildren(clone);
  }
  // مقیاس پیش‌نمایش برای دیدن کل کاغذ در همان صفحه
  requestAnimationFrame(() => {
    const available = wrap.clientWidth - 20;
    const paperPx = paperEl.offsetWidth;
    const scale = Math.min(1, available / paperPx);
    paperEl.style.transform = "scale(" + scale + ")";
    paperEl.style.transformOrigin = "top right";
    paperEl.style.marginBottom = (h * 3.78 * (scale - 1)) + "px";
  });
}
$("#print-card-btn").addEventListener("click", () => {
  const panel = $("#print-panel");
  panel.hidden = false;
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
  document.body.classList.toggle("print-title-enabled", $("#print-title").checked);
  document.body.classList.toggle("print-footer-enabled", $("#print-footer").checked);
  applyPrintStyle();
  updatePrintPreview();
});
$("#close-print-panel").addEventListener("click", () => { $("#print-panel").hidden = true; });
["print-orientation", "print-paper", "print-margin", "print-font-size"].forEach((id) => {
  document.getElementById(id).addEventListener("change", () => { applyPrintStyle(); updatePrintPreview(); });
});
["print-title", "print-footer"].forEach((id) => {
  document.getElementById(id).addEventListener("change", () => {
    document.body.classList.toggle("print-title-enabled", $("#print-title").checked);
    document.body.classList.toggle("print-footer-enabled", $("#print-footer").checked);
    applyPrintStyle();
  });
});
$("#confirm-print").addEventListener("click", () => { applyPrintStyle(); window.print(); });
window.addEventListener("resize", () => { if (!$("#print-panel").hidden) updatePrintPreview(); });

// ورود عدد با نمایش ارقام فارسی در فرم ویرایش عملیات
["operation-amount", "operation-doc"].forEach((id) => {
  import("../utils/persianInput.js").then((m) => m.attachPersianNumberInput(document.getElementById(id))).catch(() => {});
});
// پیکر شمسی روی تاریخ عملیات
import("../utils/persianDatePicker.js").then((m) => m.attachDatePicker(document.getElementById("operation-date"))).catch(() => {});

window.addEventListener("afterprint",()=>document.body.classList.remove("print-title-enabled","print-footer-enabled"));


init().catch(showError);
