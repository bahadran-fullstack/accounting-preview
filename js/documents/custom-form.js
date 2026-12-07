// فرم سفارشی — جدولی با ردیف/ستون ویرایش‌پذیر، عنوان ستون قابل تغییر (دوبار کلیک)،
// ذخیره خودکار و حرکت با کلیدهای چهارجهته. فرم‌های سفارشی به منطق کارت‌ها و اسناد حسابداری وصل نیستند.
import { enhanceGrid } from "../components/tableNav.js";
import { beforePersist } from "../storage/auditLog.js";
import { showFlash } from "../components/flash.js";

const KEY = "accounting-custom-forms-v1";
const params = new URLSearchParams(location.search);
const formId = params.get("id");
const $ = (s) => document.querySelector(s);

function readAll() {
  try { const x = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(x) ? x : []; } catch { return []; }
}
function writeAll(list) { localStorage.setItem(KEY, JSON.stringify(list)); }

let form = readAll().find((f) => f.id === formId);
if (!form) {
  // فرم تازه: دو ستون پیش‌فرض و ۸ ردیف خالی — کاملاً ویرایش‌پذیر
  form = {
    id: formId || ("custom-" + Date.now()),
    title: "فرم سفارشی جدید",
    columns: [{ title: "ردیف" }, { title: "شرح" }, { title: "مقدار" }, { title: "ملاحظات" }],
    rows: Array.from({ length: 8 }, () => ["", "", "", ""]),
  };
}

function persist() {
  beforePersist(KEY, form);
  const list = readAll();
  const index = list.findIndex((f) => f.id === form.id);
  if (index >= 0) list[index] = form;
  else list.push(form);
  writeAll(list);
  const status = $("#save-status");
  if (status) {
    status.textContent = "ذخیره شد ✓ " + new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(new Date());
    clearTimeout(persist._t);
    persist._t = setTimeout(() => { status.textContent = "ذخیره شد ✓"; }, 1800);
  }
}

function render() {
  $("#cf-title").value = form.title || "";
  const host = $("#cf-table-host");
  host.replaceChildren();
  const table = document.createElement("table");
  table.className = "cf-table";
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  const noTh = document.createElement("th");
  noTh.textContent = "ردیف";
  headRow.append(noTh);
  form.columns.forEach((col, c) => {
    const th = document.createElement("th");
    th.textContent = col.title;
    th.title = "دوبار کلیک: تغییر عنوان ستون";
    th.addEventListener("dblclick", () => {
      const value = window.prompt("عنوان ستون:", col.title);
      if (value && value.trim()) { col.title = value.trim(); persist(); render(); }
    });
    headRow.append(th);
  });
  const delTh = document.createElement("th");
  delTh.className = "no-print";
  delTh.style.width = "34px";
  headRow.append(delTh);
  thead.append(headRow);
  table.append(thead);
  const tbody = document.createElement("tbody");
  form.rows.forEach((row, r) => {
    const tr = document.createElement("tr");
    const no = document.createElement("td");
    no.className = "rowno";
    no.textContent = new Intl.NumberFormat("fa-IR").format(r + 1);
    tr.append(no);
    row.forEach((value, c) => {
      const td = document.createElement("td");
      const input = document.createElement("input");
      input.value = value ?? "";
      input.addEventListener("input", () => { form.rows[r][c] = input.value; persist(); });
      input.addEventListener("change", persist);
      td.append(input);
      tr.append(td);
    });
    const del = document.createElement("td");
    del.className = "no-print";
    const delBtn = document.createElement("span");
    delBtn.className = "row-del";
    delBtn.textContent = "✕";
    delBtn.title = "حذف این ردیف";
    delBtn.addEventListener("click", () => {
      if (form.rows.length <= 1) return;
      if (!window.confirm("این ردیف حذف شود؟")) return;
      form.rows.splice(r, 1);
      persist();
      render();
    });
    del.append(delBtn);
    tr.append(del);
    tbody.append(tr);
  });
  table.append(tbody);
  host.append(table);
  enhanceGrid(table);
}

$("#cf-title").addEventListener("input", () => { form.title = $("#cf-title").value; persist(); });
$("#add-row").addEventListener("click", () => { form.rows.push(form.columns.map(() => "")); persist(); render(); });
$("#add-column").addEventListener("click", () => {
  const title = window.prompt("عنوان ستون جدید:", "ستون " + (form.columns.length + 1));
  if (!title) return;
  form.columns.push({ title: title.trim() });
  form.rows.forEach((row) => row.push(""));
  persist();
  render();
});
$("#remove-column").addEventListener("click", () => {
  if (form.columns.length <= 1) { showFlash("حداقل یک ستون باید بماند.", "error"); return; }
  if (!window.confirm("ستون آخر (با محتوای آن) حذف شود؟")) return;
  form.columns.pop();
  form.rows.forEach((row) => row.pop());
  persist();
  render();
});
$("#print").addEventListener("click", () => { persist(); window.print(); });

render();
persist();
