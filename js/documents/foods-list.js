// صفحه «لیست غذاها» — تعریف غذاها و مواد تشکیل‌دهنده (مأموریت یکپارچه‌سازی ۱.۵)
import { FOOD_GROUPS, listFoods, getFood, addFood, updateFood, archiveFood, restoreFood, deleteFood, onFoodsChanged, INGREDIENT_UNITS } from "../services/foods.js";
import { getAllProducts } from "../storage/indexeddb.js";
import { showFlash } from "../components/flash.js";
import { faDigits, attachPersianNumberInput } from "../utils/persianInput.js";

const $ = (s) => document.querySelector(s);
const state = { group: "صبحانه", showArchived: false, products: [] };

function faNum(v) { return faDigits(String(v ?? "")); }
function digitsOf(v) { return String(v ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/g, "."); }

async function loadProducts() {
  try {
    state.products = (await getAllProducts()).filter((p) => !p.reserved && !p.archived && p.name);
  } catch (error) {
    state.products = [];
    showFlash("خواندن کارت‌های حسابداری ناموفق بود: " + (error.message || error), "error");
  }
}

function productOptions(selectedId) {
  const select = document.createElement("select");
  const none = document.createElement("option");
  none.value = "";
  none.textContent = "— بدون اتصال (نگاشت در حواله با تأیید حسابدار) —";
  select.append(none);
  [...state.products].sort((a, b) => String(a.name).localeCompare(String(b.name), "fa")).forEach((product) => {
    const option = document.createElement("option");
    option.value = String(product.id);
    option.textContent = `${product.name} (${product.unit || "—"})`;
    option.selected = selectedId != null && Number(selectedId) === Number(product.id);
    select.append(option);
  });
  return select;
}

function ingredientRow(ing, food, index) {
  const tr = document.createElement("tr");
  const nameTd = document.createElement("td");
  nameTd.className = "ing-name";
  const nameInput = document.createElement("input");
  nameInput.value = ing.name;
  nameInput.setAttribute("aria-label", "نام ماده");
  nameInput.addEventListener("change", () => { ing.name = nameInput.value.trim(); saveIngredient(food, index, ing); });
  nameTd.append(nameInput);
  const amountTd = document.createElement("td");
  amountTd.className = "amount-cell";
  const amountInput = document.createElement("input");
  amountInput.value = faNum(ing.amountPerPerson);
  amountInput.inputMode = "decimal";
  amountInput.setAttribute("aria-label", "مقدار برای هر نفر");
  attachPersianNumberInput(amountInput);
  amountInput.addEventListener("change", () => { ing.amountPerPerson = Number(digitsOf(amountInput.value)) || ing.amountPerPerson; saveIngredient(food, index, ing); });
  amountTd.append(amountInput);
  const unitTd = document.createElement("td");
  const unitSelect = document.createElement("select");
  INGREDIENT_UNITS.forEach((unit) => {
    const option = document.createElement("option");
    option.value = unit;
    option.textContent = unit;
    unitSelect.append(option);
  });
  unitSelect.value = ing.unit || "گرم";
  unitSelect.addEventListener("change", () => { ing.unit = unitSelect.value; saveIngredient(food, index, ing); });
  unitTd.append(unitSelect);
  const cardTd = document.createElement("td");
  const cardSelect = productOptions(ing.productId);
  cardSelect.addEventListener("change", () => { ing.productId = cardSelect.value ? Number(cardSelect.value) : null; saveIngredient(food, index, ing); });
  cardTd.append(cardSelect);
  const delTd = document.createElement("td");
  const del = document.createElement("button");
  del.type = "button";
  del.className = "btn-mini danger";
  del.textContent = "حذف ماده";
  del.addEventListener("click", async () => {
    food.ingredients.splice(index, 1);
    await saveFood(food, "ماده از ترکیب غذا حذف شد.");
  });
  delTd.append(del);
  tr.append(nameTd, amountTd, unitTd, cardTd, delTd);
  return tr;
}

function foodCard(food) {
  const card = document.createElement("article");
  card.className = "food-card";
  const head = document.createElement("div");
  head.className = "food-head";
  const nameEl = document.createElement("h3");
  nameEl.className = "food-name";
  nameEl.textContent = food.name;
  const groupEl = document.createElement("span");
  groupEl.className = "food-group";
  groupEl.textContent = food.group + (food.archived ? " — بایگانی" : "");
  head.append(nameEl, groupEl);
  card.append(head);

  const table = document.createElement("table");
  table.className = "food-table";
  const thead = document.createElement("thead");
  thead.innerHTML = "<tr><th>قلم</th><th>مقدار هر نفر</th><th>واحد</th><th>کارت حسابداری</th><th></th></tr>";
  const tbody = document.createElement("tbody");
  food.ingredients.forEach((ing, index) => tbody.append(ingredientRow(ing, food, index)));
  table.append(thead, tbody);
  card.append(table);

  const actions = document.createElement("div");
  actions.className = "food-actions";
  const addIng = document.createElement("button");
  addIng.type = "button";
  addIng.className = "btn-mini";
  addIng.textContent = "＋ افزودن ماده";
  addIng.addEventListener("click", async () => {
    food.ingredients.push({ name: "", amountPerPerson: 100, unit: "گرم", productId: null });
    await saveFood(food, "ماده جدید اضافه شد (نام و مقدار را تکمیل کنید).");
  });
  const rename = document.createElement("button");
  rename.type = "button";
  rename.className = "btn-mini";
  rename.textContent = "✎ ویرایش نام / گروه";
  rename.addEventListener("click", () => openFoodDialog(food));
  const archiveBtn = document.createElement("button");
  archiveBtn.type = "button";
  archiveBtn.className = "btn-mini" + (food.archived ? "" : " danger");
  archiveBtn.textContent = food.archived ? "بازگردانی از بایگانی" : "بایگانی غذا";
  archiveBtn.addEventListener("click", async () => {
    try {
      if (food.archived) { await restoreFood(food.id); showFlash(`غذای «${food.name}» از بایگانی بازگشت.`, "success"); }
      else { await archiveFood(food.id); showFlash(`غذای «${food.name}» بایگانی شد؛ سوابق برنامه و حواله‌ها دست‌نخورده ماند.`, "success"); }
      render();
    } catch (error) { showFlash(error.message, "error"); }
  });
  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "btn-mini danger";
  delBtn.textContent = "حذف دائمی";
  delBtn.title = "فقط برای غذای بدون ارجاع در برنامه هفتگی مجاز است";
  delBtn.addEventListener("click", async () => {
    if (!window.confirm(`حذف دائمی غذای «${food.name}»؟\nاگر این غذا در برنامه هفتگی استفاده شده باشد، حذف انجام نمی‌شود.`)) return;
    try {
      await deleteFood(food.id, (target) => planReferencesFood(target.id));
      showFlash(`غذای «${food.name}» حذف شد.`, "success");
      render();
    } catch (error) { showFlash(error.message, "error"); }
  });
  actions.append(addIng, rename, archiveBtn, delBtn);
  card.append(actions);
  return card;
}

function planReferencesFood(foodId) {
  try {
    const plans = JSON.parse(localStorage.getItem("accounting-weekly-plans-by-season-v1") || "{}");
    return Object.values(plans || {}).some((plan) => {
      const dishes = plan?.dishes || {};
      return Object.values(dishes).some((day) => Object.values(day || {}).some((id) => Number(id) === Number(foodId)));
    });
  } catch { return false; }
}

async function saveIngredient(food, index, ing) {
  if (!ing.name.trim()) { showFlash("نام ماده را وارد کنید.", "error"); return; }
  await saveFood(food, `ماده «${ing.name}» در غذای «${food.name}» ذخیره شد.`);
}

async function saveFood(food, message) {
  try {
    await updateFood(food.id, { name: food.name, group: food.group, ingredients: food.ingredients });
    showFlash(message, "success");
    setTimeout(render, 0); // رندر معوق: جایگزینی DOM در همان چرخهٔ change/blur باعث خطای نود می‌شد
  } catch (error) {
    showFlash(error.message, "error");
    setTimeout(render, 0);
  }
}

function openFoodDialog(existing = null) {
  const dialog = document.createElement("dialog");
  dialog.innerHTML = `
    <div class="dialog-head"><h3>${existing ? "ویرایش غذا" : "افزودن غذا"}</h3><button type="button" class="dialog-close" aria-label="بستن">×</button></div>
    <form method="dialog" class="dialog-body">
      <div class="form-grid">
        <div class="field full"><label>نام غذا *</label><input name="name" required placeholder="مثلاً: قورمه‌سبزی" value="${existing ? existing.name : ""}"></div>
        <div class="field full"><label>گروه مجاز (غذا فقط در همین وعده قابل انتخاب است) *</label>
          <select name="group">
            ${FOOD_GROUPS.map((group) => `<option ${existing && existing.group === group ? "selected" : ""}>${group}</option>`).join("")}
          </select>
        </div>
      </div>
      <p class="field-hint">مواد تشکیل‌دهنده پس از ایجاد غذا در همان کارت غذا ویرایش می‌شوند.</p>
      <div class="dialog-actions">
        <button class="btn btn-outline" type="button" value="cancel">انصراف</button>
        <button class="btn btn-teal" type="submit" value="ok">${existing ? "ذخیره تغییرات" : "ایجاد غذا"}</button>
      </div>
    </form>`;
  document.body.append(dialog);
  dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close("cancel"));
  dialog.addEventListener("close", async () => {
    if (dialog.returnValue !== "ok") return;
    const name = dialog.querySelector('[name="name"]').value.trim();
    const group = dialog.querySelector('[name="group"]').value;
    if (!name) { showFlash("نام غذا الزامی است.", "error"); return; }
    try {
      if (existing) { await updateFood(existing.id, { name, group, ingredients: existing.ingredients }); showFlash(`غذای «${name}» ذخیره شد.`, "success"); }
      else { const created = await addFood({ name, group, ingredients: [] }); showFlash(`غذای «${created.name}» ایجاد شد؛ مواد تشکیل‌دهنده را اضافه کنید.`, "success"); }
      render();
    } catch (error) { showFlash(error.message, "error"); }
  }, { once: true });
  dialog.showModal();
}

function renderTabs() {
  const host = $("#group-tabs");
  host.replaceChildren();
  FOOD_GROUPS.forEach((group) => {
    const count = listFoods({ group, includeArchived: state.showArchived }).length;
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "group-tab" + (state.group === group ? " active" : "");
    tab.textContent = `${group} — ${faNum(count)} غذا`;
    tab.addEventListener("click", () => { state.group = group; render(); });
    host.append(tab);
  });
}

function render() {
  renderTabs();
  const grid = $("#food-grid");
  grid.replaceChildren();
  const foods = listFoods({ group: state.group, includeArchived: state.showArchived });
  if (!foods.length) {
    const empty = document.createElement("div");
    empty.className = "no-results";
    empty.textContent = "در گروه «" + state.group + "» غذایی ثبت نشده است؛ با «افزودن غذا» شروع کنید.";
    grid.append(empty);
    return;
  }
  foods.forEach((food, index) => {
    const card = foodCard(food);
    card.style.animationDelay = Math.min(index * 30, 240) + "ms";
    grid.append(card);
  });
}

async function init() {
  await loadProducts();
  $("#add-food-btn").addEventListener("click", () => openFoodDialog(null));
  $("#toggle-archived").addEventListener("click", () => {
    state.showArchived = !state.showArchived;
    $("#toggle-archived").textContent = state.showArchived ? "پنهان‌کردن بایگانی‌شده‌ها" : "مشاهده بایگانی‌شده‌ها";
    render();
  });
  // به‌روزرسانی واکنشی: تغییر کارت‌ها/غذاها بلافاصله در صفحه اعمال می‌شود (بدون Restart)
  window.addEventListener("accounting:data-changed", (event) => {
    if (event.detail?.op === "foods") return;
    loadProducts().then(render).catch(() => {});
  });
  onFoodsChanged(() => render());
  render();
}

init().catch((error) => {
  console.error(error);
  showFlash("بارگذاری لیست غذاها ناموفق بود: " + (error.message || error), "error", 0);
});
