import { getInventoryOverview, formatAmount, formatOperationDate, DEVELOPER_NAME } from "../services/inventory.js";
import { generateDemoTransactions, deleteAllDemoTransactions, countDemoTransactions, updateProduct, getAllProducts, getCardStatistics, ensureReserveSlots, createProductUsingReserveSlot } from "../storage/indexeddb.js";
import { showFlash } from "../components/flash.js";
const $toast = (message, type = "success") => {
  let region = document.querySelector("#toast-region");
  if (!region) { region = document.createElement("div"); region.id = "toast-region"; region.style.cssText = "position:fixed;top:14px;left:14px;z-index:200;display:flex;flex-direction:column;gap:6px"; document.body.append(region); }
  const item = document.createElement("div");
  item.className = `toast ${type}`;
  item.style.cssText = "background:#155d59;color:#fff;padding:9px 14px;border-radius:9px;font-size:12px;box-shadow:0 4px 14px #10263830" + (type === "error" ? ";background:#b02a2a" : "");
  item.textContent = message;
  region.append(item);
  window.setTimeout(() => item.remove(), 4200);
};
import { normalizePersian, comparePersian, searchPersian } from "../utils/persianText.js";
const $ = (selector) => document.querySelector(selector);
const state = { products: [], archivedProducts: [], reservedCount: 0, archivedFilter: "active", query: "", category: "", sort: "name", view: "grid" };
function fa(value) { return String(value ?? "").replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]); }
function linkFor(product) { return `../card.html?id=${encodeURIComponent(product.id)}`; }
function productIcon(product) { const n=String(product.name||''); const rules=[[/انگور/,'🍇'],[/گوجه/,'🍅'],[/سیب زمینی/,'🥔'],[/پیاز/,'🧅'],[/برنج/,'🍚'],[/مرغ/,'🍗'],[/گوشت/,'🥩'],[/شیر/,'🥛'],[/روغن/,'🫗'],[/نمک/,'🧂'],[/موز/,'🍌'],[/پرتقال/,'🍊'],[/خیار/,'🥒'],[/هویج/,'🥕'],[/نان|آرد/,'🍞'],[/چای/,'🍵'],[/قهوه/,'☕'],[/دوغ/,'🥛'],[/زعفران/,'🌺'],[/آب معدنی/,'🧴']]; return rules.find(([r])=>r.test(n))?.[1]||product.symbol||'📦'; }
function cardElement(product, index) {
  const item = document.createElement("article");
  item.className = "product-card";
  item.style.animationDelay = `${Math.min(index * 14, 220)}ms`;
  const top = document.createElement("div"); top.className = "product-card-top";
  const symbol = document.createElement("span"); symbol.className = "product-symbol"; symbol.textContent = productIcon(product);
  const code = document.createElement("span"); code.className = "product-no"; code.textContent = fa(String(state.products.findIndex(item => Number(item.id) === Number(product.id)) + 1));
  top.append(symbol, code);
  const name = document.createElement("h3"); name.className = "product-name"; name.textContent = product.name;
  const category = document.createElement("span"); category.className = "product-category"; category.textContent = product.category || "سایر";
  const bottom = document.createElement("div"); bottom.className = "product-bottom";
  const amountWrap = document.createElement("div");
  const amount = document.createElement("strong"); amount.className = "product-stock"; amount.textContent = formatAmount(product.balance);
  const unit = document.createElement("small"); unit.className = "product-unit"; unit.textContent = product.unit;
  amountWrap.append(amount, unit);
  const badge = document.createElement("span"); badge.className = `stock-state ${product.status}`;
  badge.textContent = product.status === "empty" ? "بدون موجودی" : product.status === "low" ? "موجودی کم" : "موجود";
  bottom.append(amountWrap, badge);
  const link = document.createElement("a"); link.className = "product-open"; link.href = linkFor(product); link.setAttribute("aria-label", `مشاهده کارت ${product.name}`);
  if (!product.reserved) {
    const edit = document.createElement("button"); edit.className = "mini-action product-edit-btn"; edit.type = "button"; edit.textContent = "✎ ویرایش اطلاعات کارت";
    edit.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openProductEditor(product); });
    item.append(edit);
  }
  item.append(top, name, category, bottom, link); item.tabIndex=0; item.addEventListener('click',e=>{if(!e.target.closest('a,button')) location.href=link.href;}); return item;
}
function tableRow(product) {
  const tr = document.createElement("tr");
  [fa(state.products.findIndex(item => Number(item.id) === Number(product.id)) + 1), product.name, product.category || "سایر", product.unit, formatAmount(product.balance), fa(product.transactionCount), formatOperationDate(product.lastActivity)].forEach((value, index) => {
    const td = document.createElement("td"); td.textContent = value || "—"; if (index === 4) td.className = "balance-cell"; tr.append(td);
  });
  const actions = document.createElement("td");
  const link = document.createElement("a"); link.className = "mini-action"; link.href = linkFor(product); link.textContent = "مشاهده کارت";
  actions.append(link);
  if (!product.reserved) {
    const edit = document.createElement("button"); edit.className = "mini-action"; edit.type = "button"; edit.textContent = "ویرایش";
    edit.addEventListener("click", () => openProductEditor(product));
    actions.append(edit);
    if (product.archived) {
      const restore = document.createElement("button"); restore.className = "mini-action"; restore.type = "button"; restore.textContent = "بازگردانی";
      restore.addEventListener("click", () => unarchiveProduct(product));
      actions.append(restore);
    }
  }
  tr.append(actions); return tr;
}
function filteredProducts() {
  const query = normalizePersian(state.query);
  const source = state.archivedFilter === "archived" ? state.archivedProducts
    : state.archivedFilter === "all" ? [...state.products, ...state.archivedProducts]
    : state.products;
  let rows = source.filter((item) => {
    const search = [item.name, item.category, item.unit, item.id].some((value) => searchPersian(value, query));
    return search && (!state.category || item.category === state.category);
  });
  if (state.sort === "balance-desc") rows.sort((a,b)=>b.balance-a.balance);
  else if (state.sort === "balance-asc") rows.sort((a,b)=>a.balance-b.balance);
  else if (state.sort === "id") rows.sort((a,b)=>a.id-b.id);
  else rows.sort((a,b)=>comparePersian(a.name,b.name)||Number(a.id)-Number(b.id));
  return rows;
}
function render() {
  const rows = filteredProducts(), grid = $("#cards-list-container"), table = $("#cards-table-body");
  grid.replaceChildren(); table.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement("div"); empty.className = "no-results"; empty.textContent = "کالایی با این مشخصات پیدا نشد."; grid.append(empty);
    const tr = document.createElement("tr"), td = document.createElement("td"); td.colSpan = 8; td.className = "table-empty"; td.textContent = "کالایی با این مشخصات پیدا نشد."; tr.append(td); table.append(tr);
  } else rows.forEach((product,index)=>{grid.append(cardElement(product,index));table.append(tableRow(product));});
  grid.hidden = state.view !== "grid"; $("#cards-table-container").hidden = state.view !== "table";
  $("#toggle-view").classList.toggle("active",state.view==="grid"); $("#table-view").classList.toggle("active",state.view==="table");
  $("#visible-cards-count").textContent = `نمایش ${fa(rows.length)} از ${fa(state.products.length)} کالا`;
  $("#list-result-count").textContent = `نتیجه جستجو: ${fa(rows.length)} قلم`;
}
async function loadArchiveAndReserve() {
  try {
    await ensureReserveSlots().catch(() => {});
    const all = await getAllProducts();
    const archived = all.filter((item) => item.archived && !item.reserved);
    const withStats = [];
    for (const item of archived) {
      try {
        const stats = await getCardStatistics(item.id);
        withStats.push({ ...item, balance: stats.currentStock, transactionCount: stats.transactionCount, lastActivity: "", status: stats.currentStock > 0 ? "ok" : "empty" });
      } catch { withStats.push({ ...item, balance: 0, transactionCount: 0, lastActivity: "", status: "empty" }); }
    }
    state.archivedProducts = withStats;
    state.reservedCount = all.filter((item) => item.reserved).length;
    renderReserveSection();
  } catch (error) { console.warn("بایگانی/ظرفیت ذخیره", error); }
}

// ---------- کارت‌های ذخیره: ظرفیت آمادهٔ کارت‌های جدید (بخش مینیمال انتهای فهرست) ----------
function renderReserveSection() {
  let host = document.querySelector("#reserve-section");
  if (!host) {
    host = document.createElement("section");
    host.id = "reserve-section";
    host.style.cssText = "max-width:1440px;margin:6px auto 26px;padding:10px 16px;border:1px dashed #e2d7bd;border-radius:14px;background:#fbfaf7;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap";
    const main = document.querySelector("main.page-wrap") || document.body;
    main.append(host);
  }
  const label = document.createElement("span");
  label.style.cssText = "font-size:12px;color:#6d6a62";
  label.textContent = `کارت‌های ذخیره — ${fa(state.reservedCount)} ظرفیت آماده (در فهرست اصلی نمایش داده نمی‌شوند و برای ایجاد کارت جدید استفاده می‌شوند)`;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-outline";
  btn.id = "add-card-reserve-btn";
  btn.textContent = "＋ افزودن کارت جدید";
  btn.addEventListener("click", openNewCardDialog);
  host.replaceChildren(label, btn);
  // دکمه افزودن بالای صفحه (Hero) هم به همین گفت‌وگو وصل می‌شود
  const heroSlot = document.querySelector("#page-hero .hero-actions-slot a");
  if (heroSlot) {
    const heroBtn = document.createElement("button");
    heroBtn.type = "button";
    heroBtn.className = "btn btn-white";
    heroBtn.textContent = "＋ افزودن کارت جدید";
    heroBtn.addEventListener("click", openNewCardDialog);
    heroSlot.replaceWith(heroBtn);
  }
}

function openNewCardDialog() {
  let dialog = document.querySelector("#new-card-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "new-card-dialog";
    dialog.innerHTML = `<div class="dialog-head"><h3>افزودن کارت جدید (از ظرفیت کارت‌های ذخیره)</h3><button type="button" class="dialog-close" aria-label="بستن">×</button></div>
      <form method="dialog" class="dialog-body"><div class="form-grid">
        <div class="field full"><label>نام کارت *</label><input name="name" required placeholder="نام دقیق قلم"></div>
        <div class="field"><label>دسته‌بندی</label><input name="category" value="سایر"></div>
        <div class="field"><label>واحد *</label><select name="unit"><option>کیلوگرم</option><option>گرم</option><option>عدد</option><option>لیتر</option><option>بطری</option><option>قوطی</option><option>بسته</option><option>شیشه</option><option>کیسه</option></select></div>
        <div class="field full"><label>موجودی افتتاحیه (اختیاری)</label><input name="initialStock" inputmode="decimal" value="۰"><span class="field-hint">شماره کارت از ظرفیت کارت‌های ذخیره اختصاص می‌یابد و در کل سامانه یکتا می‌ماند.</span></div>
      </div><div class="dialog-actions"><button class="btn btn-outline" type="button" value="cancel">انصراف</button><button class="btn btn-teal" type="submit" value="ok">ایجاد کارت</button></div></form>`;
    document.body.append(dialog);
    dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close("cancel"));
  }
  dialog.showModal();
  dialog.addEventListener("close", async () => {
    if (dialog.returnValue !== "ok") return;
    const digitsOf = (v) => String(v ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/g, ".");
    const name = dialog.querySelector('[name="name"]').value.trim();
    const category = dialog.querySelector('[name="category"]').value.trim() || "سایر";
    const unit = dialog.querySelector('[name="unit"]').value;
    const stock = Number(digitsOf(dialog.querySelector('[name="initialStock"]').value)) || 0;
    if (!name) { showFlash("نام کارت الزامی است.", "error"); return; }
    try {
      const created = await createProductUsingReserveSlot({ name, category, unit, stock, initialStock: stock });
      showFlash(`کارت «${created.name}» با شماره ${fa(created.id)} از ظرفیت کارت‌های ذخیره ساخته شد.`, "success");
      await load(); await loadArchiveAndReserve();
    } catch (error) {
      showFlash("ایجاد کارت ناموفق بود: " + (error?.message || error), "error", 0);
    }
  }, { once: true });
}

// ---------- بازگردانی کارت بایگانی‌شده (بدون حذف سوابق) ----------
async function unarchiveProduct(product) {
  try {
    await updateProduct(product.id, { archived: false, status: "فعال" });
    showFlash(`کارت «${product.name}» از بایگانی بازگشت و در فهرست فعال دیده می‌شود.`, "success");
    await load(); await loadArchiveAndReserve();
  } catch (error) {
    showFlash("بازگردانی ناموفق بود: " + (error?.message || error), "error", 0);
  }
}

async function load() {
  const overview = await getInventoryOverview(); state.products = [...overview.products].sort((a,b)=>String(a.name).localeCompare(String(b.name),"fa"));
  $("#total-products").textContent = formatAmount(overview.stats.products,0);
  $("#total-categories").textContent = formatAmount(overview.stats.categories,0);
  $("#zero-stock").textContent = formatAmount(overview.products.filter(p=>p.balance<=0).length,0);
  $("#total-movements").textContent = formatAmount(overview.stats.totalTransactions,0);
  const dateEl = $("#page-hero-date") || $("#date-display");
  if (dateEl) dateEl.textContent = new Intl.DateTimeFormat("fa-IR-u-ca-persian",{dateStyle:"full"}).format(new Date());
  const categorySelect = $("#category-select");
  categorySelect.replaceChildren(new Option("همه دسته‌ها",""));
  [...new Set(state.products.map(p=>p.category).filter(Boolean))].sort(comparePersian).forEach(name=>categorySelect.add(new Option(name,name)));
  await loadArchiveAndReserve();
  render();
}

async function init() {
  document.querySelectorAll("[data-developer]").forEach(node=>node.textContent=DEVELOPER_NAME);
  const filter = document.createElement("select");
  filter.id = "archive-filter"; filter.className = "tool-select"; filter.setAttribute("aria-label","نمایش کارت‌های بایگانی");
  [["active","کارت‌های فعال"],["archived","فقط بایگانی‌شده"],["all","همه (فعال + بایگانی)"]].forEach(([value,label])=>filter.add(new Option(label,value)));
  filter.value = state.archivedFilter;
  filter.addEventListener("change",()=>{state.archivedFilter=filter.value;render();});
  $("#list-sort").after(filter);
  await load();
}
$("#search-cards").addEventListener("input",event=>{state.query=event.target.value;render();});
$("#category-select").addEventListener("change",event=>{state.category=event.target.value;render();});
$("#list-sort").addEventListener("change",event=>{state.sort=event.target.value;render();});
$("#toggle-view").addEventListener("click",()=>{state.view="grid";render();});
$("#table-view").addEventListener("click",()=>{state.view="table";render();});
// به‌روزرسانی واکنشی بین بخش‌ها و صفحات (بدون نیاز به Restart)
let reloadTimer = null;
const scheduleReload = () => { clearTimeout(reloadTimer); reloadTimer = setTimeout(async () => { try { await load(); } catch {} }, 250); };
window.addEventListener("accounting:data-changed", (event) => { if (event.detail?.op !== "foods") scheduleReload(); });
try {
  let lastStamp = localStorage.getItem("accounting-data-stamp") || "";
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    const stamp = localStorage.getItem("accounting-data-stamp") || "";
    if (stamp !== lastStamp) { lastStamp = stamp; scheduleReload(); }
  });
} catch {}
init().catch(error=>{console.error(error);$("#visible-cards-count").textContent=error.message||"خطا";const empty=document.createElement("div");empty.className="no-results";empty.textContent=error.message||"امکان بارگذاری فهرست وجود ندارد.";$("#cards-list-container").replaceChildren(empty);});

// ---------- داده آزمایشی: ایجاد و حذف کامل، بدون دست‌زدن به اطلاعات واقعی ----------
$("#demo-generate").addEventListener("click", async () => {
  const existing = await countDemoTransactions();
  const confirmed = window.confirm(`ایجاد داده آزمایشی:\n• برای همه کارت‌ها ۵ ردیف و برای ۱۰ کارت اول ۳۰ ردیف گردش آزمایشی ساخته می‌شود.\n• همه ردیف‌ها برچسب «آزمایشی» دارند و در موجودی، گردش و گزارش واقعی محاسبه نمی‌شوند.\n• داده آزمایشی قبلی (${existing} ردیف) جایگزین می‌شود.\n\nادامه می‌دهید؟`);
  if (!confirmed) return;
  try {
    const result = await generateDemoTransactions();
    $toast(`${result.rows} ردیف آزمایشی برای ${result.cards} کارت ساخته شد (بدون اثر در موجودی واقعی).`);
    await load();
  } catch (error) {
    $toast(error.message || "ایجاد داده آزمایشی انجام نشد.", "error");
  }
});
$("#demo-delete").addEventListener("click", async () => {
  const existing = await countDemoTransactions();
  if (!existing) { $toast("هیچ اطلاعات آزمایشی برای حذف وجود ندارد."); return; }
  const confirmed = window.confirm(`حذف تمام اطلاعات آزمایشی:\n• ${existing} ردیف آزمایشی حذف می‌شود.\n• هیچ اطلاعات واقعی، حواله، کارت یا شماره مدرک واقعی حذف یا تغییر نمی‌کند.\n\nتأیید نهایی؟`);
  if (!confirmed) return;
  try {
    const result = await deleteAllDemoTransactions();
    $toast(`${result.deleted} ردیف آزمایشی حذف شد؛ اطلاعات واقعی دست‌نخورده ماند.`);
    await load();
  } catch (error) {
    $toast(error.message || "حذف اطلاعات آزمایشی انجام نشد.", "error");
  }
});


// ---------- ویرایش اطلاعات کارت: نام، طبقه، واحد و موجودی افتتاحیه ----------
// تغییرات از طریق لایه داده ثبت و در «تاریخچه تغییرات» به‌صورت خودکار ثبت می‌شود.
function openProductEditor(product) {
  let dialog = document.querySelector("#product-edit-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "product-edit-dialog";
    dialog.innerHTML = `<form method="dialog" class="dialog-body" style="min-width:min(430px,92vw)">
      <h3 style="margin:0 0 12px;font-size:16px;color:#155d59">ویرایش اطلاعات کارت</h3>
      <div style="display:grid;gap:10px;font-size:13px">
        <label>نام کالا <input name="name" style="font:inherit;padding:8px;border:1px solid #b9c5cf;border-radius:8px;width:100%"></label>
        <label>طبقه <input name="category" style="font:inherit;padding:8px;border:1px solid #b9c5cf;border-radius:8px;width:100%"></label>
        <label>واحد <input name="unit" style="font:inherit;padding:8px;border:1px solid #b9c5cf;border-radius:8px;width:100%"></label>
        <label>موجودی افتتاحیه (در صورت ویرایش، فقط عدد) <input name="initialStock" inputmode="numeric" style="font:inherit;padding:8px;border:1px solid #b9c5cf;border-radius:8px;width:100%"></label>
        <p style="margin:0;font-size:11.5px;color:#64788c">توجه: موجودی واقعی کارت از گردش‌ها محاسبه می‌شود؛ «موجودی افتتاحیه» مبنای ثبت اولیه است و با ثبت حواله/دریافت جدید، موجودی نهایی خودکار به‌روز می‌شود.</p>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
        <button value="cancel" style="font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #b9c5cf;background:#fff;cursor:pointer">انصراف</button>
        <button id="product-edit-save" value="ok" style="font:inherit;padding:8px 14px;border-radius:8px;border:0;background:#166c5c;color:#fff;cursor:pointer">ذخیره تغییرات</button>
      </div></form>`;
    document.body.append(dialog);
  }
  const form = dialog.querySelector("form");
  const fieldName = form.querySelector('input[name="name"]');
  const fieldCategory = form.querySelector('input[name="category"]');
  const fieldUnit = form.querySelector('input[name="unit"]');
  const fieldStock = form.querySelector('input[name="initialStock"]');
  fieldName.value = product.name || "";
  fieldCategory.value = product.category || "سایر";
  fieldUnit.value = product.unit || "";
  fieldStock.value = String(product.initialStock ?? "").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  dialog.showModal();
  dialog.addEventListener("close", async () => {
    if (dialog.returnValue !== "ok") return;
    const digitsOf = (v) => String(v ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    const changes = {
      name: fieldName.value.trim(),
      category: fieldCategory.value.trim() || "سایر",
      unit: fieldUnit.value.trim(),
    };
    const stockRaw = digitsOf(fieldStock.value).trim();
    if (stockRaw !== "") {
      const stock = Number(stockRaw);
      if (!Number.isFinite(stock) || stock < 0) { showFlash("موجودی افتتاحیه باید عددی صفر یا بیشتر باشد.", "error"); return; }
      changes.initialStock = stock; changes.stock = stock;
    }
    if (!changes.name) { showFlash("نام کالا الزامی است.", "error"); return; }
    try {
      await updateProduct(product.id, changes);
      showFlash("اطلاعات کارت ذخیره شد و در تاریخچه تغییرات ثبت گردید.", "success");
      setTimeout(() => location.reload(), 700);
    } catch (error) {
      showFlash("ویرایش کارت ناموفق بود: " + (error?.message || error), "error");
    }
  }, { once: true });
}
