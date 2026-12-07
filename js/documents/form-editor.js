// ویرایشگر سبک فرم‌ها — ویرایش سریع فرم‌های جدولی چاپی (نه صفحه‌گسترده سنگین)
// قابلیت‌ها: ردیف/ستون، عرض/ارتفاع، ادغام و تقسیم سلول، خطوط، بخش امضا،
// ذخیره و بارگذاری قالب (localStorage)، خروجی/ورودی JSON و چاپ با حفظ ساختار.
// تغییر قالب هرگز اطلاعات حسابداری را تغییر نمی‌دهد — فقط ساختار فرم چاپی است.
const $ = (s) => document.querySelector(s);
const TEMPLATES_KEY = "accounting-form-templates-v1";
let selected = null; // سلول انتخاب‌شده

const DEFAULT_TABLE = `<table class="fe-table"><tbody>
<tr><td style="width:20%">ردیف</td><td style="width:40%">شرح</td><td style="width:20%">مقدار</td><td style="width:20%">ملاحظات</td></tr>
<tr><td>۱</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>
<tr><td>۲</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>
<tr><td>۳</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>
</tbody></table>`;

const SIGNATURE_ROW = `<tr class="fe-sign">
<td style="height:64px;text-align:center">امضا و مشخصات<br>تحویل‌دهنده</td>
<td style="text-align:center">امضا و مشخصات<br>تحویل‌گیرنده</td>
<td style="text-align:center">امضا و مشخصات<br>حسابدار</td>
</tr>`;

function host() { return $("#fe-table-host"); }
function table() { return host().querySelector("table"); }
function cells() { return [...table().querySelectorAll("td")]; }

function select(cell) {
  cells().forEach((c) => c.classList.remove("selected"));
  if (cell) { cell.classList.add("selected"); selected = cell; }
}

function bindCells() {
  cells().forEach((cell) => {
    cell.setAttribute("contenteditable", "true");
    cell.addEventListener("click", () => select(cell));
  });
}

function initTable(html) {
  host().innerHTML = html || DEFAULT_TABLE;
  bindCells();
  select(cells()[0] || null);
}

// شمارش ستونِ منطقی یک سلول (با احتساب colSpan سلول‌های قبل از آن)
function colIndex(cell) {
  let index = 0;
  for (const c of [...cell.parentElement.children]) {
    if (c === cell) return index;
    index += Number(c.colSpan) || 1;
  }
  return index;
}
function rowOf(cell) { return [...table().querySelectorAll("tr")].indexOf(cell.parentElement); }
function visibleCellAt(row, colIndexWanted) {
  const tr = table().querySelectorAll("tr")[row];
  if (!tr) return null;
  let cursor = 0;
  for (const c of [...tr.children]) {
    if (cursor === colIndexWanted) return c;
    cursor += Number(c.colSpan) || 1;
  }
  return [...tr.children].pop() || null;
}

function addColumn() {
  const width = selected ? (parseInt(selected.style.width) || 100) : 100;
  table().querySelectorAll("tr").forEach((tr) => {
    const td = document.createElement("td");
    td.style.width = width + "px";
    td.innerHTML = "&nbsp;";
    tr.append(td);
  });
  bindCells();
}
function deleteColumn() {
  if (!selected) { flash(); return; }
  const index = colIndex(selected);
  table().querySelectorAll("tr").forEach((tr) => {
    const target = visibleCellAt(rowOf(tr.children[0] || tr), index);
    if (target && (Number(target.colSpan) || 1) === 1 && tr.children.length > 1) target.remove();
  });
  bindCells();
  select(null);
}
function addRow() {
  const cols = table().querySelectorAll("tr")[0]?.children.length || 4;
  const tr = document.createElement("tr");
  for (let i = 0; i < cols; i++) { const td = document.createElement("td"); td.innerHTML = "&nbsp;"; tr.append(td); }
  table().querySelector("tbody")?.append(tr) || table().append(tr);
  bindCells();
}
function deleteRow() {
  if (!selected) { flash(); return; }
  const tr = selected.parentElement;
  if (table().querySelectorAll("tr").length <= 1) return;
  tr.remove();
  select(null);
}
function insertRowBelow() {
  if (!selected) { addRow(); return; }
  const cols = selected.parentElement.children.length;
  const tr = document.createElement("tr");
  for (let i = 0; i < cols; i++) { const td = document.createElement("td"); td.innerHTML = "&nbsp;"; tr.append(td); }
  selected.parentElement.after(tr);
  bindCells();
}
function mergeRight() {
  if (!selected) { flash(); return; }
  const next = selected.nextElementSibling;
  if (!next) return;
  selected.colSpan = (Number(selected.colSpan) || 1) + (Number(next.colSpan) || 1);
  next.remove();
  select(selected);
}
function mergeDown() {
  if (!selected) { flash(); return; }
  const nextRow = selected.parentElement.nextElementSibling;
  if (!nextRow) return;
  const index = colIndex(selected);
  const target = visibleCellAt(rowOf(nextRow.children[0] || nextRow), index);
  if (!target) return;
  selected.rowSpan = (Number(selected.rowSpan) || 1) + (Number(target.rowSpan) || 1);
  target.remove();
  select(selected);
}
function splitCell() {
  if (!selected) { flash(); return; }
  const span = Number(selected.colSpan) || 1;
  if (span > 1) {
    selected.colSpan = span - 1;
    const td = document.createElement("td");
    td.innerHTML = "&nbsp;";
    selected.after(td);
  } else {
    const rowSpan = Number(selected.rowSpan) || 1;
    if (rowSpan > 1) {
      selected.rowSpan = rowSpan - 1;
      const nextRow = selected.parentElement.nextElementSibling;
      if (nextRow) {
        const td = document.createElement("td");
        td.innerHTML = "&nbsp;";
        nextRow.prepend(td);
      }
    }
  }
  bindCells();
  select(selected);
}
function adjustWidth(delta) {
  if (!selected) { flash(); return; }
  const current = parseInt(selected.style.width) || Math.max(60, Math.round(1000 / Math.max(1, selected.parentElement.children.length)));
  selected.style.width = Math.max(40, current + delta) + "px";
  // اعمال عرض روی همه سلول‌های همان ستون منطقی
  const index = colIndex(selected);
  table().querySelectorAll("tr").forEach((tr) => {
    const cell = visibleCellAt(rowOf(tr.children[0] || tr), index);
    if (cell && cell !== selected && (Number(cell.colSpan) || 1) === 1) cell.style.width = Math.max(40, current + delta) + "px";
  });
}
function adjustHeight(delta) {
  if (!selected) { flash(); return; }
  const current = parseInt(selected.style.height) || 34;
  selected.style.height = Math.max(26, current + delta) + "px";
}
function toggleBorders() {
  if (!selected) { flash(); return; }
  selected.classList.toggle("no-border");
}
function insertSignature() {
  const tbody = table().querySelector("tbody") || table();
  tbody.insertAdjacentHTML("beforeend", SIGNATURE_ROW);
  bindCells();
}

// ---------- قالب‌ها ----------
function readTemplates() {
  try { const raw = JSON.parse(localStorage.getItem(TEMPLATES_KEY) || "{}"); return raw && typeof raw === "object" ? raw : {}; } catch { return {}; }
}
function writeTemplates(list) { localStorage.setItem(TEMPLATES_KEY, JSON.stringify(list)); }
function renderTemplateList() {
  const select = $("#fe-template-list");
  const list = readTemplates();
  select.replaceChildren(new Option("قالب‌های ذخیره‌شده…", ""));
  Object.keys(list).sort().forEach((name) => select.add(new Option(name, name)));
}
function saveTemplate() {
  const name = $("#fe-template-name").value.trim();
  if (!name) { alert("نام قالب را وارد کنید."); return; }
  const list = readTemplates();
  list[name] = { title: $("#fe-title").value, table: table().outerHTML, savedAt: new Date().toISOString() };
  writeTemplates(list);
  renderTemplateList();
  $("#fe-template-list").value = name;
}
function loadTemplate() {
  const name = $("#fe-template-list").value;
  const list = readTemplates();
  if (!name || !list[name]) { alert("قالبی برای بارگذاری انتخاب نشده است."); return; }
  $("#fe-title").value = list[name].title || "عنوان فرم";
  initTable(list[name].table);
}
function deleteTemplate() {
  const name = $("#fe-template-list").value;
  if (!name) return;
  if (!window.confirm(`حذف قالب «${name}»؟`)) return;
  const list = readTemplates();
  delete list[name];
  writeTemplates(list);
  renderTemplateList();
}
function exportJson() {
  const data = { format: "accounting-form-template-v1", title: $("#fe-title").value, table: table().outerHTML };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "form-template.json";
  a.click();
}
function importJson() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      const data = JSON.parse(text);
      if (data.format !== "accounting-form-template-v1" || !data.table) throw new Error("قالب نامعتبر است");
      $("#fe-title").value = data.title || "عنوان فرم";
      initTable(data.table);
    }).catch((error) => alert("ورودی نامعتبر: " + error.message));
  });
  input.click();
}

function flash() { alert("ابتدا یک خانه از جدول را انتخاب کنید."); }

// ---------- راه‌اندازی ----------
initTable(DEFAULT_TABLE);
$("#fe-add-row").addEventListener("click", addRow);
$("#fe-del-row").addEventListener("click", deleteRow);
$("#fe-add-col").addEventListener("click", addColumn);
$("#fe-del-col").addEventListener("click", deleteColumn);
$("#fe-merge-r").addEventListener("click", mergeRight);
$("#fe-merge-d").addEventListener("click", mergeDown);
$("#fe-split").addEventListener("click", splitCell);
$("#fe-wider").addEventListener("click", () => adjustWidth(40));
$("#fe-narrower").addEventListener("click", () => adjustWidth(-40));
$("#fe-taller").addEventListener("click", () => adjustHeight(18));
$("#fe-borders").addEventListener("click", toggleBorders);
$("#fe-sign").addEventListener("click", insertSignature);
$("#fe-reset").addEventListener("click", () => { if (window.confirm("فرم خالی جدید ساخته شود؟ (قالب فعلی ذخیره نشده از بین می‌رود)")) initTable(DEFAULT_TABLE); });
$("#fe-save-template").addEventListener("click", saveTemplate);
$("#fe-load-template").addEventListener("click", loadTemplate);
$("#fe-delete-template").addEventListener("click", deleteTemplate);
$("#fe-export").addEventListener("click", exportJson);
$("#fe-import").addEventListener("click", importJson);
$("#fe-print").addEventListener("click", () => window.print());
renderTemplateList();
