// مدیریت حواله‌های روزانه — فهرست اصلی فقط ماه جاری و یک ماه اخیر؛ ماه‌های قدیمی‌تر
// در «آرشیو ماهانه» (سایدبار سمت چپ) قابل بازکردن‌اند. این صفحه فقط می‌خواند؛
// انتقال به آرشیو هیچ تغییری در داده، شماره مدرک یا گردش کارت‌ها نمی‌دهد.
const KEY = "accounting-daily-voucher-archive-v1";
const $ = (s) => document.querySelector(s);
const digits = (s) => String(s ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const fa = (n) => new Intl.NumberFormat("fa-IR").format(Number(n) || 0);
const MONTH_NAMES = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const showDate = (s) => {
  const v = String(s || "");
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(v) && Number(v.slice(0, 4)) > 1700) {
    const d = new Date(v.replace(/-/g, "/"));
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  }
  return v;
};
function jalaliTodayParts() {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const v = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return { year: String(v.year).replace(/[^0-9]/g, ""), month: String(Number(v.month)) };
}
function monthKeyOf(record) {
  const d = digits(record.date || record.meta?.date || "");
  const m = d.match(/(\d{4})[\/-](\d{1,2})/);
  return m ? `${m[1]}/${String(Number(m[2])).padStart(2, "0")}` : "نامشخص";
}
function read() {
  try { const x = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(x) ? x : []; } catch { return []; }
}
function sortRecords(list) {
  return [...list].sort((a, b) => {
    const da = digits(a.date || a.meta?.date || ""), db = digits(b.date || b.meta?.date || "");
    if (da !== db) return db.localeCompare(da); // ترتیب تاریخ
    return (Number(a.number) || 0) - (Number(b.number) || 0); // ترتیب شماره مدرک
  });
}
function monthLabel(key) {
  const [y, m] = key.split("/");
  return `${MONTH_NAMES[Number(m) - 1] || m} ${fa(y)}`;
}

let records = read();
let activeMonth = null; // null = ماه جاری و یک ماه اخیر

function recentKeys() {
  const today = jalaliTodayParts();
  const currentKey = `${today.year}/${String(Number(today.month)).padStart(2, "0")}`;
  const prevNum = Number(today.month) - 1;
  const prevKey = prevNum >= 1 ? `${today.year}/${String(prevNum).padStart(2, "0")}` : `${Number(today.year) - 1}/12`;
  return [currentKey, prevKey];
}

function renderSidebar() {
  const host = $("#month-sidebar");
  if (!host) return;
  host.replaceChildren();
  const title = document.createElement("h3");
  title.textContent = "آرشیو ماهانه";
  host.append(title);
  const groups = new Map();
  records.forEach((r) => {
    const key = monthKeyOf(r);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  });
  const keys = [...groups.keys()].filter((k) => k !== "نامشخص").sort((a, b) => b.localeCompare(a));
  keys.forEach((key) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "month-chip" + (activeMonth === key ? " active" : "");
    chip.innerHTML = `<span>${monthLabel(key)}</span><b>${fa(groups.get(key).length)}</b>`;
    chip.addEventListener("click", () => { activeMonth = activeMonth === key ? null : key; render(); });
    host.append(chip);
    if (!activeMonth && recentKeys().includes(key)) {
      const note = document.createElement("div");
      note.className = "month-note";
      note.textContent = "در فهرست اصلی";
      host.append(note);
    }
  });
  if (!keys.length) {
    const empty = document.createElement("p");
    empty.className = "month-note";
    empty.textContent = "هنوز حواله‌ای ثبت نشده است.";
    host.append(empty);
  }
}

function statusLabel(record) {
  if (record.status === "cancelled") return { text: "ابطال‌شده", cls: "st-cancelled" };
  if (record.status === "issued") return { text: "ثبت‌شده", cls: "st-issued" };
  return { text: "پیش‌نویس", cls: "st-draft" };
}

function render() {
  renderSidebar();
  const body = $("#daily-archive-list");
  const counter = $("#voucher-count");
  const heading = $("#list-heading");
  if (!body) return;
  const list = activeMonth
    ? sortRecords(records.filter((r) => monthKeyOf(r) === activeMonth))
    : sortRecords(records.filter((r) => recentKeys().includes(monthKeyOf(r))));
  if (heading) heading.textContent = activeMonth ? `حواله‌های ${monthLabel(activeMonth)}` : "حواله‌های ماه جاری و یک ماه اخیر";
  body.replaceChildren();
  list.forEach((r) => {
    const href = "./daily-voucher.html?archive=" + encodeURIComponent(r.id);
    const tr = document.createElement("tr");
    [fa(r.number), showDate(r.date), r.season || r.meta?.season || "—", r.day, fa(r.items?.length || 0)].forEach((v) => {
      const td = document.createElement("td");
      const a = document.createElement("a");
      a.className = "vlink";
      a.href = href;
      a.textContent = v || "—";
      td.append(a);
      tr.append(td);
    });
    const st = statusLabel(r);
    const status = document.createElement("td");
    status.innerHTML = `<span class="status-pill ${st.cls}">${st.text}</span>`;
    tr.append(status);
    const action = document.createElement("td");
    const a = document.createElement("a");
    a.className = "vlink";
    a.href = href;
    a.textContent = "مشاهده / ویرایش";
    action.append(a);
    if (r.planSource?.reason) {
      const src = document.createElement("div");
      src.className = "plan-src";
      src.textContent = r.planSource.reason;
      action.append(src);
    }
    tr.append(action);
    body.append(tr);
  });
  if (!list.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 7;
    td.textContent = activeMonth ? "حواله‌ای برای این ماه ثبت نشده است." : "در ماه جاری و ماه گذشته حواله‌ای ثبت نشده است؛ ماه‌های قدیمی‌تر را از «آرشیو ماهانه» در سمت چپ باز کنید.";
    td.style.cssText = "text-align:center;padding:28px";
    tr.append(td);
    body.append(tr);
  }
  if (counter) counter.textContent = fa(list.length) + " حواله";
}

window.addEventListener("storage", render);
render();
