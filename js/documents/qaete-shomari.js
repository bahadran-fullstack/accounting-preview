// فرم قطعه‌شماری انبار سررشته‌داری — دو صفحه‌ای، مطابق فرم کاغذی صفحه ۱ (اردیبهشت؟ نه — تاریخ ۱۴۰۴/۱۰/۲۶).
// صفحه ۱ = خوانش عکس ارسالی؛ صفحه ۲ = ادامه فهرست محصولات (تا رسیدن عکس صفحه ۲، خانه‌ها خالی/* است).
// داده آزمایشی یا حدسی وارد نمی‌شود؛ همه خانه‌ها قابل ویرایش‌اند و ذخیره خودکار دارند.
import { enhanceGrid } from "../components/tableNav.js";
import { beforePersist } from "../storage/auditLog.js";
const KEY = "accounting-qaete-shomari-v1";
// مهاجرت یک‌باره نام‌های ناواضح به نام‌های دقیق (سایر نام‌ها و داده‌ها حفظ می‌شوند)
function migrateSignatureNames(store) {
  Object.values(store.records || {}).forEach((rec) => {
    (rec.signatures || []).forEach((sig) => {
      if (sig.role === "قطعه شمار" && /ناواضح/.test(sig.name)) sig.name = "ستوان‌دوم محمد مینایی";
      if (sig.role === "مسئول‌دار" && /ناواضح/.test(sig.name)) sig.name = "سرهنگ‌دوم اصغر حسینی";
    });
  });
  return store;
}
const $ = (s) => document.querySelector(s);
const digits = (s) => String(s ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const fa = (n) => new Intl.NumberFormat("fa-IR").format(Number(n) || 0);

// خوانش عکس صفحه ۱ (ردیف ۱-۳۷) — نام/واحد/مقادیر دو ستون موجودی؛ نام‌های ناواضح با (ناواضح) علامت خورده‌اند.
const PAGE1_ROWS = [
  ["آب‌میوه (ناواضح)", "عدد", "۰", "۰"],
  ["ادویه", "کیلوگرم", "۷۰٫۱۶۶۷", "۷۰٫۱۶۶۷"],
  ["آبلیمو", "کیلوگرم", "۰", "۰"],
  ["آرد نان", "کیلوگرم", "۲٫۹۵۲٫۴۴۰", "۲٫۹۵۲٫۴۴۰"],
  ["آجیل", "عدد", "۰", "۰"],
  ["ارده شیره", "کیلوگرم", "۰", "۰"],
  ["آب‌عدس (ناواضح)", "عدد", "۰", "۰"],
  ["برنج", "کیلوگرم", "۱۷٫۷۷۴٫۰۴۸", "۱۷٫۷۷۴٫۰۴۸"],
  ["بسکویت", "عدد", "۰", "۰"],
  ["پنیر", "کیلوگرم", "۰", "۰"],
  ["پودر سیر", "کیلوگرم", "۸۸۰٫۲۳۹", "۸۸۰٫۲۳۹"],
  ["پیاز", "کیلوگرم", "۰", "۰"],
  ["تخم مرغ", "کیلوگرم", "۰", "۰"],
  ["تن ماهی", "کیلوگرم", "۲۲۲٫۷۱۰", "۲۲۲٫۷۱۰"],
  ["ترشی", "کیلوگرم", "۰", "۰"],
  ["جو پرک", "کیلوگرم", "۴۲٫۸۲۰", "۴۲٫۸۲۰"],
  ["چای", "کیلوگرم", "۱۹۸٫۷۰۰", "۱۹۸٫۷۰۰"],
  ["حلوا شکری", "کیلوگرم", "۲۲۵٫۰۰۰", "۲۲۵٫۰۰۰"],
  ["خامه عسل", "کیلوگرم", "۰", "۰"],
  ["خرما", "کیلوگرم", "۳۲۷٫۰۰۰", "۳۲۷٫۰۰۰"],
  ["خشکبار (ناواضح)", "کیلوگرم", "۰", "۰"],
  ["خیارشور", "کیلوگرم", "۳۲۱٫۷۹۲", "۳۲۱٫۷۹۲"],
  ["خیار سبز", "کیلوگرم", "۰", "۰"],
  ["دلستر", "عدد", "۳۲٫۲۲۴", "۳۲٫۲۲۴"],
  ["دوغ", "کیلوگرم", "۳۷۹٫۱۵۰", "۳۷۹٫۱۵۰"],
  ["رب گوجه", "کیلوگرم", "۴۰٫۱۷۴٫۰۴۶", "۴۰٫۱۷۴٫۰۴۶"],
  ["رشته آش", "کیلوگرم", "۰", "۰"],
  ["روغن", "کیلوگرم", "۱۴٫۷۳۵٫۷۲۵", "۱۴٫۷۳۵٫۷۲۵"],
  ["زرشک (ناواضح: زردشک؟)", "کیلوگرم", "۱۳٫۷۵۴", "۱۳٫۷۵۴"],
  ["زعفران", "گرم", "۱۸۶٫۱۲۳", "۱۸۶٫۱۲۳"],
  ["زیتون", "کیلوگرم", "۲۶۳٫۱۷۰", "۲۶۳٫۱۷۰"],
  ["سالاد الویه", "کیلوگرم", "۱۸۴٫۶۰۰", "۱۸۴٫۶۰۰"],
  ["ساندویج (ناواضح)", "عدد", "۰", "۰"],
  ["سبزی", "کیلوگرم", "۳۸۷٫۸۶۰", "۳۸۷٫۸۶۰"],
  ["سس", "کیلوگرم", "۰", "۰"],
  ["سویا", "کیلوگرم", "۴۸۰٫۷۱۰", "۴۸۰٫۷۱۰"],
  ["سیب زمینی", "کیلوگرم", "۸۰۴۰٫۰۰۹", "۸۰۴۰٫۰۰۹"],
];
// صفحه دوم: ادامه فهرست محصولات — دقیقاً از فهرست کامل اقلام دو صفحه برنامه غذایی هفتگی (ردیف ۲۹ تا ۵۸)؛ بدون نام‌سازی.
import { MEAL_PLAN_PAGE2_NAMES as PAGE2_NAMES } from "../data/mealPlanNames.js";

const CORE_COLUMNS = [
  { id: "row", title: "ردیف", protected: true, fixed: true, width: 34 },
  { id: "name", title: "نام جنس", protected: false, width: 170 },
  { id: "unit", title: "مقیاس", protected: false, width: 90 },
  { id: "opening", title: "موجودی ابتدای دوره", protected: false, width: 110 },
  { id: "counted", title: "موجودی مسترد دوره", protected: false, width: 110 },
  { id: "shortage", title: "کمبود", computed: true, width: 70 },
  { id: "surplus", title: "اضافاتی", computed: true, width: 70 },
  { id: "note", title: "ملاحظات", protected: false, width: 120 },
];

function num(value) {
  const cleaned = digits(String(value ?? "")).replace(/[^\d.\-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
function makeRow([name, unit, opening, counted], index) {
  return { id: "r" + (index + 1), name, unit, opening, counted, note: "", extra: {} };
}
function page2Rows() {
  return PAGE2_NAMES.map((name, i) => ({ id: "p2r" + (i + 1), name, unit: "کیلوگرم", opening: "", counted: "", note: "", extra: {} }));
}
function defaultRecord(period, year) {
  const rows = [...PAGE1_ROWS.map(makeRow), ...page2Rows()];
  return {
    id: `${year}-${period}`,
    period, year,
    title: "فرم قطعه‌شماری انبار سررشته‌داری",
    date: "",
    rows,
    columns: CORE_COLUMNS.map((c) => ({ ...c })),
    rowHeight: 22,
    signatures: [
      { role: "قطعه شمار", name: "ستوان‌دوم محمد مینایی" },
      { role: "انباردار", name: "ستوان‌دوم پرویز قنبرزاده" },
      { role: "مسئول‌دار", name: "سرهنگ‌دوم اصغر حسینی" },
      { role: "رئیس سررشته‌داری", name: "ستوان‌یکم موسی محمدی" },
      { role: "فرمانده گردان آماد", name: "سرهنگ دوم (ناواضح)" },
    ],
    history: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
function loadStore() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && s.records) return s; } catch {}
  return { records: {}, activeId: null };
}
let store = migrateSignatureNames(loadStore());
let record = null;

let saveTimer = null;
// تغییر عرض ستون با گرفتن لبه سرستون: در جدول RTL لبه فیزیکی چپ سرستون نقطه درگ است.
function attachColResize(th, col, colEl) {
  th.style.position = "relative";
  const grip = document.createElement("span");
  grip.className = "col-grip";
  grip.title = "گرفتن و کشیدن لبه سرستون برای تغییر عرض";
  grip.setAttribute("aria-hidden", "true");
  th.append(grip);
  const startResize = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = Math.round(th.getBoundingClientRect().width);
    const onMove = (ev) => {
      const w = Math.max(40, Math.round(startW - (ev.clientX - startX)));
      colEl.style.width = w + "px";
      col.width = w;
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      persist();
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };
  grip.addEventListener("mousedown", startResize);
  // اگر مرورگر نقطه درگ را به سرستون رساند (نه به دستگیره)، نزدیکی به لبه چپ را بررسی کن.
  th.addEventListener("mousedown", (e) => {
    if (e.target === th) {
      const rect = th.getBoundingClientRect();
      if (e.clientX - rect.left <= 9) startResize(e);
    }
  });
}
function setStatus(text, state) {
  const el = $("#save-status");
  if (!el) return;
  el.textContent = text;
  el.dataset.state = state;
}
function persist() {
  setStatus("در حال ذخیره…", "saving");
  try {
    record.updatedAt = new Date().toISOString();
    store.records[record.id] = record;
    store.activeId = record.id;
    beforePersist(KEY, store);
    localStorage.setItem(KEY, JSON.stringify(store));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => setStatus("ذخیره شد ✓", "saved"), 350);
  } catch (error) {
    setStatus("خطا در ذخیره‌سازی!", "error");
  }
}
function ensureRecord(period, year) {
  const id = `${year}-${period}`;
  if (!store.records[id]) store.records[id] = defaultRecord(period, year);
  return store.records[id];
}

// ---------- رندر ----------
function computeCells(row) {
  const a = num(row.opening), b = num(row.counted);
  const shortage = a != null && b != null && a - b > 0 ? a - b : 0;
  const surplus = a != null && b != null && b - a > 0 ? b - a : 0;
  return { shortage, surplus };
}
function render() {
  const host = $("#sheets");
  host.replaceChildren();
  $("#period-select").value = record.period;
  $("#year-input").value = record.year;
  const rowsPage1 = record.rows.slice(0, Math.ceil(record.rows.length / 2));
  const rowsPage2 = record.rows.slice(Math.ceil(record.rows.length / 2));
  host.append(makeSheet(1, rowsPage1), makeSheet(2, rowsPage2));
  host.querySelectorAll("table.qs").forEach((t) => enhanceGrid(t));
  renderArchive();
  renderRecordSelect();
  setStatus("ذخیره شد ✓", "saved");
}
function makeSheet(pageNo, rows) {
  const sheet = document.createElement("section");
  sheet.className = "sheet";
  const title = document.createElement("h2");
  title.className = "sheet-title";
  title.textContent = record.title + " — صفحه " + fa(pageNo);
  sheet.append(title);
  const meta = document.createElement("div");
  meta.className = "meta";
  meta.innerHTML = `<label>تاریخ <input data-meta="date" value="${record.date || ""}" placeholder="۱۴۰۵/۰۶/۳۱"></label><label>دوره: ${record.period === "H1" ? "پایان شش‌ماهه اول" : "پایان شش‌ماهه دوم"} سال ${record.year}</label><label>تعداد ردیف: ${fa(rows.length)}</label>`;
  sheet.append(meta);
  const table = document.createElement("table");
  table.className = "qs";
  const colgroup = document.createElement("colgroup");
  const colEls = new Map();
  record.columns.forEach((col) => { const colEl = document.createElement("col"); colEl.style.width = (col.width || 90) + "px"; colgroup.append(colEl); colEls.set(col.id, colEl); });
  table.append(colgroup);
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  record.columns.forEach((col) => {
    const th = document.createElement("th");
    th.textContent = col.title;
    th.dataset.col = col.id;
    attachColResize(th, col, colEls.get(col.id));
    if (!col.fixed && !col.computed) {
      th.title = "دوبار کلیک: تغییر عنوان · کشیدن: جابه‌جایی";
      th.draggable = true;
      th.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", col.id); });
      th.addEventListener("dragover", (e) => e.preventDefault());
      th.addEventListener("drop", (e) => {
        e.preventDefault();
        const dragged = e.dataTransfer.getData("text/plain");
        reorderColumns(dragged, col.id);
      });
      th.addEventListener("dblclick", () => {
        const next = window.prompt("عنوان جدید ستون:", col.title);
        if (next == null) return;
        col.title = next.trim() || col.title;
        persist(); render();
      });
    } else {
      th.title = "این ستون محاسباتی است و محافظت می‌شود.";
    }
    headRow.append(th);
  });
  thead.append(headRow);
  table.append(thead);
  const tbody = document.createElement("tbody");
  rows.forEach((row, i) => {
    const tr = document.createElement("tr");
    tr.draggable = true;
    tr.dataset.row = row.id;
    tr.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", row.id); });
    tr.addEventListener("dragover", (e) => { e.preventDefault(); tr.classList.add("drag-over"); });
    tr.addEventListener("dragleave", () => tr.classList.remove("drag-over"));
    tr.addEventListener("drop", (e) => {
      e.preventDefault();
      tr.classList.remove("drag-over");
      reorderRow(e.dataTransfer.getData("text/plain"), row.id);
    });
    const comp = computeCells(row);
    record.columns.forEach((col) => {
      const td = document.createElement("td");
      if (col.computed) {
        td.className = "comp";
        td.textContent = fa(col.id === "shortage" ? comp.shortage : comp.surplus);
        tr.append(td);
        return;
      }
      if (col.fixed) {
        td.textContent = fa(record.rows.indexOf(row) + 1);
        tr.append(td);
        return;
      }
      const input = document.createElement("input");
      if (col.id === "unit") {
        const select = document.createElement("select");
        ["عدد", "کیلوگرم", "گرم", "لیتر", "بطری", "بسته"].forEach((u) => {
          const opt = document.createElement("option");
          opt.value = u; opt.textContent = u;
          if ((row.unit || "کیلوگرم") === u) opt.selected = true;
          select.append(opt);
        });
        select.addEventListener("change", () => { row.unit = select.value; persist(); });
        td.append(select);
        tr.append(td);
        return;
      }
      input.value = row[col.id] ?? "";
      input.addEventListener("change", () => { row[col.id] = input.value; persist(); });
      input.addEventListener("input", () => { row[col.id] = input.value; });
      td.append(input);
      tr.append(td);
    });
    const actionTd = document.createElement("td");
    actionTd.style.width = "34px";
    const del = document.createElement("button");
    del.type = "button"; del.textContent = "⌫"; del.title = "حذف ردیف";
    del.style.cssText = "border:0;background:transparent;cursor:pointer;color:#b02a2a";
    del.addEventListener("click", () => removeRow(row.id));
    actionTd.append(del);
    tr.append(actionTd);
    tbody.append(tr);
  });
  table.append(tbody);
  sheet.append(table);
  const foot = document.createElement("div");
  foot.className = "sheet-foot";
  record.signatures.forEach((sig) => {
    const box = document.createElement("div");
    box.className = "sig-box";
    box.innerHTML = `<span class="role">${sig.role}</span>`;
    const input = document.createElement("input");
    input.value = sig.name;
    input.addEventListener("change", () => { sig.name = input.value; persist(); });
    box.append(input);
    foot.append(box);
  });
  sheet.append(foot);
  // ذخیره تاریخ و ارتفاع ردیف
  meta.querySelectorAll('[data-meta="date"]').forEach((el) => el.addEventListener("change", () => { record.date = el.value; persist(); }));
  return sheet;
}
function renderArchive() {
  const body = $("#archive-body");
  body.replaceChildren();
  const records = Object.values(store.records).sort((a, b) => String(b.id).localeCompare(String(a.id)));
  records.forEach((rec) => {
    const tr = document.createElement("tr");
    [rec.period === "H1" ? "پایان شش‌ماهه اول" : "پایان شش‌ماهه دوم", rec.year, rec.date || "—", fa(rec.rows.length)].forEach((v) => {
      const td = document.createElement("td"); td.textContent = v; tr.append(td);
    });
    const td = document.createElement("td");
    const open = document.createElement("a");
    open.href = "#"; open.textContent = "بازکردن";
    open.style.cssText = "color:#155d59;font-weight:700;margin-left:6px";
    open.addEventListener("click", (e) => { e.preventDefault(); record = rec; persist(); render(); });
    td.append(open);
    const edit = document.createElement("a");
    edit.href = "#"; edit.textContent = "ویرایش";
    edit.style.cssText = "color:#a76b18;font-weight:700;margin-left:6px";
    edit.addEventListener("click", (e) => { e.preventDefault(); record = rec; persist(); render(); renderRecordSelect(); window.scrollTo({ top: 0, behavior: "smooth" }); });
    td.append(edit);
    const del = document.createElement("a");
    del.href = "#"; del.textContent = "حذف";
    del.style.cssText = "color:#b02a2a;font-weight:700";
    del.addEventListener("click", (e) => {
      e.preventDefault();
      const label = (rec.period === "H1" ? "شش‌ماهه اول" : "شش‌ماهه دوم") + " سال " + (rec.year || "");
      if (!window.confirm("آرشیو «" + label + "» برای همیشه حذف شود؟ داده‌های دوره‌های دیگر حفظ می‌شود.")) return;
      delete store.records[rec.id];
      if (record && record.id === rec.id) record = Object.values(store.records)[0] || defaultRecord("H1", "۱۴۰۵");
      persist();
      render();
    });
    td.append(del);
    tr.append(td);
    body.append(tr);
  });
  if (!records.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 5; td.textContent = "هنوز دوره‌ای ثبت نشده است.";
    tr.append(td); body.append(tr);
  }
}
function renderRecordSelect() {
  const select = $("#record-select");
  select.replaceChildren();
  Object.values(store.records).sort((a, b) => String(b.id).localeCompare(String(a.id))).forEach((rec) => {
    const opt = document.createElement("option");
    opt.value = rec.id;
    opt.textContent = (rec.period === "H1" ? "شش‌ماهه اول " : "شش‌ماهه دوم ") + rec.year;
    if (rec.id === record.id) opt.selected = true;
    select.append(opt);
  });
}

// ---------- عملیات ----------
function reorderColumns(fromId, toId) {
  if (fromId === toId || !fromId) return;
  const from = record.columns.findIndex((c) => c.id === fromId);
  const to = record.columns.findIndex((c) => c.id === toId);
  if (from < 0 || to < 0) return;
  if (record.columns[from].fixed) return;
  const [moved] = record.columns.splice(from, 1);
  record.columns.splice(to, 0, moved);
  record.history.push({ at: new Date().toISOString(), note: `جابه‌جایی ستون ${fromId}` });
  persist(); render();
}
function reorderRow(fromId, toId) {
  if (fromId === toId || !fromId) return;
  const from = record.rows.findIndex((r) => r.id === fromId);
  const to = record.rows.findIndex((r) => r.id === toId);
  if (from < 0 || to < 0) return;
  const [moved] = record.rows.splice(from, 1);
  record.rows.splice(to, 0, moved);
  record.history.push({ at: new Date().toISOString(), note: `جابه‌جایی ردیف ${fromId}` });
  persist(); render();
}
function removeRow(rowId) {
  const row = record.rows.find((r) => r.id === rowId);
  if (!row) return;
  const confirmed = window.confirm(`حذف ردیف «${row.name || "بدون نام"}»؟\nسابقه حذف در تاریخچه فرم حفظ می‌شود و داده واقعی دیگری تغییر نمی‌کند.`);
  if (!confirmed) return;
  record.rows = record.rows.filter((r) => r.id !== rowId);
  record.history.push({ at: new Date().toISOString(), note: `حذف ردیف «${row.name}»` });
  persist(); render();
}
$("#add-row").addEventListener("click", () => {
  const row = { id: "r" + Date.now(), name: "", unit: "کیلوگرم", opening: "", counted: "", note: "", extra: {} };
  record.rows.push(row);
  record.history.push({ at: new Date().toISOString(), note: "افزودن ردیف جدید" });
  persist(); render();
});
$("#add-column").addEventListener("click", () => {
  const title = window.prompt("عنوان ستون جدید:", "ستون جدید");
  if (!title) return;
  record.columns.push({ id: "c" + Date.now(), title: title.trim(), width: 100, custom: true });
  record.rows.forEach((row) => { row.extra = row.extra || {}; });
  record.history.push({ at: new Date().toISOString(), note: `افزودن ستون «${title}»` });
  persist(); render();
});
$("#new-record").addEventListener("click", () => {
  const period = $("#period-select").value;
  const year = digits($("#year-input").value).trim();
  if (!/^\d{3,4}$/.test(year)) { alert("سال را به‌صورت عددی شمسی وارد کنید (مثلاً ۱۴۰۵)."); return; }
  const existing = store.records[`${year}-${period}`];
  const message = existing ? `دوره «${period === "H1" ? "شش‌ماهه اول" : "شش‌ماهه دوم"} ${year}» قبلاً ثبت شده؛ همان باز می‌شود. ادامه؟` : `دوره جدید «${period === "H1" ? "شش‌ماهه اول" : "شش‌ماهه دوم"} ${year}» ساخته می‌شود. ادامه؟`;
  if (!window.confirm(message)) return;
  record = ensureRecord(period, year);
  persist(); render();
});
$("#record-select").addEventListener("change", (e) => {
  const rec = store.records[e.target.value];
  if (rec) { record = rec; persist(); render(); }
});
$("#period-select").addEventListener("change", (e) => {
  const year = digits($("#year-input").value).trim();
  const id = `${year}-${e.target.value}`;
  if (store.records[id]) { record = store.records[id]; }
  else { record = ensureRecord(e.target.value, year); }
  persist(); render();
});
$("#print-btn").addEventListener("click", () => { persist(); window.print(); });

record = ensureRecord(store.activeId?.split("-")[1] || "H1", store.activeId?.split("-")[0] || "۱۴۰۵");
if (store.activeId && store.records[store.activeId]) record = store.records[store.activeId];
render();
