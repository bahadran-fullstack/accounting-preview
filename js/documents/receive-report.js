import { addTransaction, getTransactionsByProduct, registerDocumentNumber, isDocumentNumberTaken } from "../storage/indexeddb.js";
import { beforePersist } from "../storage/auditLog.js";
import { normalizePersian } from "../utils/persianText.js";
import { enhanceGrid } from "../components/tableNav.js";
import { attachPersianNumberInput } from "../utils/persianInput.js";
import { attachDatePicker } from "../utils/persianDatePicker.js";
import { showFlash } from "../components/flash.js";
const KEY="accounting-receive-report-v2",$=s=>document.querySelector(s),FIELDS=["box","store","description","measure","kind","notice"];let state;try{state=JSON.parse(localStorage.getItem(KEY)||localStorage.getItem("accounting-receive-report-v1")||"null")}catch{}if(!state)state={meta:{},editable:[],items:Array.from({length:15},()=>({box:"",store:"",description:"",measure:"",kind:"",notice:""}))};if(!Array.isArray(state.items))state.items=[];while(state.items.length<15)state.items.push({box:"",store:"",description:"",measure:"",kind:"",notice:""});Object.entries(state.meta||{}).forEach(([k,v])=>{const el=document.querySelector('[data-meta="'+k+'"]');if(el)el.value=v});if(Array.isArray(state.editable))document.querySelectorAll("[contenteditable=true]").forEach((el,i)=>{if(state.editable[i]!==undefined)el.textContent=state.editable[i]});const rows=$("#rows");function persist(){state.meta={};document.querySelectorAll("[data-meta]").forEach(el=>state.meta[el.dataset.meta]=el.value);state.editable=[...document.querySelectorAll("[contenteditable=true]")].map(el=>el.textContent);beforePersist(KEY,state);localStorage.setItem(KEY,JSON.stringify(state))}function fillCatalogList(){const list=document.querySelector("#catalog-names");if(!list)return;import("../data/productCatalog.js").then((m)=>{list.replaceChildren();(m.productCatalog||[]).forEach((p)=>{const o=document.createElement("option");o.value=p.name;list.append(o)})}).catch(()=>{})}
function render(){rows.replaceChildren();state.items.forEach((item,i)=>{const tr=document.createElement("tr"),no=document.createElement("td");no.textContent=new Intl.NumberFormat("fa-IR").format(i+1);tr.append(no);FIELDS.forEach(key=>{const td=document.createElement("td"),input=document.createElement("input");input.type="text";input.value=item[key]||"";if(key==="description"){input.setAttribute("list","catalog-names");input.addEventListener("input",()=>{item[key]=input.value;persist();updateUnitHint(item,input)})}if(key==="measure"){attachPersianNumberInput(input);updateUnitHint(item,input)}input.addEventListener("input",()=>{item[key]=input.value;persist()});td.append(input);tr.append(td)});rows.append(tr)});fillCatalogList();const table=rows.closest("table");if(table)enhanceGrid(table)}
// واحد اندازه‌گیری مرکزی: واحد هر کالا فقط از کارت حسابداری همان کالا خوانده می‌شود.
let __unitProducts = null;
async function __loadUnitProducts(){if(__unitProducts)return __unitProducts;try{const mod=await import("../storage/indexeddb.js");const {productCatalog}=await import("../data/productCatalog.js");const cat=await import("../data/catalog-aliases.js");const stored=(await mod.getAllProducts()).filter((p)=>!p.reserved&&!p.archived);const byName=new Map();stored.forEach((p)=>byName.set(normalizePersian(p.name),p));(cat.SEED_ALIASES&&Object.keys(cat.SEED_ALIASES)||[]).forEach(()=>{});__unitProducts={stored,byName,resolveAlias:cat.resolveAlias,loadAliasMap:cat.loadAliasMap,byId:new Map(stored.map((p)=>[Number(p.id),p])),catalogNames:new Map((productCatalog||[]).map((p)=>[Number(p.id),p]))};}catch{__unitProducts={stored:[],byName:new Map(),resolveAlias:()=>null,loadAliasMap:()=>({}),byId:new Map(),catalogNames:new Map()}}return __unitProducts}
async function resolveCardForName(desc){const ctx=await __loadUnitProducts();const key=normalizePersian(String(desc||"").trim());if(!key)return null;const hit=ctx.byName.get(key);if(hit)return hit;const aliasId=ctx.resolveAlias(String(desc||"").trim(),ctx.loadAliasMap());if(aliasId&&ctx.byId.has(aliasId))return ctx.byId.get(aliasId);const catHit=ctx.catalogNames.get(aliasId);return catHit?{...catHit,fromCatalog:true}:null}
function updateUnitHint(item,input){const row=input.closest("tr");const measureInput=row?row.querySelectorAll("input")[3]:null;resolveCardForName(item.description).then((card)=>{const unit=card?(card.unit||(card.fromCatalog?"":"")):"";if(measureInput)measureInput.placeholder=unit?("مقدار ("+unit+")"):"مقدار";if(measureInput)measureInput.title=unit?("واحد این کالا از کارت حسابداری: "+unit):"";}).catch(()=>{})}document.addEventListener("input",e=>{if(e.target.matches("[contenteditable=true]"))persist()});document.querySelectorAll("[data-meta]").forEach(el=>el.addEventListener("input",persist));const dateMeta=document.querySelector('[data-meta="date"]');if(dateMeta)attachDatePicker(dateMeta);$("#save").onclick=()=>{persist();alert("گزارش دریافت ذخیره شد.")};$("#print").onclick=()=>{persist();window.print()};$("#add").onclick=()=>{state.items.push({box:"",store:"",description:"",measure:"",kind:"",notice:""});render();persist()};render();
// ---------- ثبت دریافت در کارت‌های حسابداری (گزارش دریافت / صرفه‌جویی / برگشت به انبار) ----------
// هر فرم با شماره مدرک خودش یک‌بار ثبت می‌شود؛ ردیفی که شرح آن با نام یک کارت تطبیق کند
// به‌صورت «دریافتی» در همان کارت ثبت می‌شود و موجودی کارت增加 نمی‌شود مگر با این ثبت.
function parseAmount(text) {
  const cleaned = String(text ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/g, ".").replace(/[^0-9.]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}
document.querySelector("#post-to-cards").onclick = async () => {
  persist();
  const number = String(state.meta.number || "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).trim();
  const date = String(state.meta.date || "").trim();
  if (!number || !date) { showFlash("شماره مدرک و تاریخ را در بالای فرم وارد کنید تا دریافت در کارت‌ها ثبت شود.", "error"); return; }
  const posted = state.posted || null;
  if (posted && posted.number === number) {
    showFlash("این فرم قبلاً با شماره مدرک «" + number + "» در کارت‌های حسابداری ثبت شده است (" + posted.count + " قلم). برای جلوگیری از دوبار‌شماری، ثبت تکرار نمی‌شود.", "error");
    return;
  }
  if (await isDocumentNumberTaken(number, null)) {
    showFlash("شماره مدرک «" + number + "» قبلاً در سامانه ثبت شده است. شماره دیگری وارد کنید.", "error"); return;
  }
  // تطبیق با اتحاد کاتالوگ ۷۰ قلم + کارت‌های ساخته‌شده توسط مدیر
  let products = [];
  try {
    const mod = await import("../storage/indexeddb.js");
    const cat = await import("../data/productCatalog.js");
    const stored = (await mod.getAllProducts()).filter((p) => !p.reserved);
    const byId = new Map();
    (cat.productCatalog || []).forEach((p) => byId.set(Number(p.id), p));
    stored.forEach((p) => byId.set(Number(p.id), p));
    products = [...byId.values()];
  } catch { products = []; }
  const matched = [];
  const unmatched = [];
  const { resolveAlias, loadAliasMap } = await import("../data/catalog-aliases.js");
  const aliasMap = loadAliasMap();
  state.items.forEach((item) => {
    const desc = String(item.description || "").trim();
    const amount = parseAmount(item.measure);
    if (!desc || amount == null) return;
    // اتصال فقط با نام دقیق یا نگاشت تأییدشدهٔ مرکزی؛ تطبیق زیررشته‌ای حذف شد چون
    // می‌توانست دریافت را به کارت اشتباه پست کند (مثلاً «روغن» به نخستین کارت روغن).
    const aliasId = resolveAlias(desc, aliasMap);
    const hit = products.find((p) => normalizePersian(p.name) === normalizePersian(desc))
      || (aliasId ? products.find((p) => Number(p.id) === aliasId) : null);
    if (hit) matched.push({ productId: hit.id, productName: hit.name, amount });
    else unmatched.push(desc);
  });
  if (!matched.length) {
    showFlash("هیچ ردیفی با کارت‌های حسابداری تطبیق نکرد و هیچ دریافتی ثبت نشد.\nدر ستون «نام کالا» نام دقیق کالا را از پیشنهادهای کاتالوگ انتخاب کنید و در ستون «اندازه دریافتی» مقدار عددی وارد کنید." + (unmatched.length ? "\nردیف‌های بدون تطبیق: " + unmatched.slice(0, 8).join("، ") : "") + "\nاین پیام تا زمان بستن باقی می‌ماند.", "error", 0);
    return;
  }
  const confirmed = window.confirm("ثبت دریافت در کارت‌ها:\n" + matched.map((m) => "• " + m.productName + ": " + m.amount).join("\n") + "\n\nشماره مدرک: " + number + " — تاریخ: " + date + "\nادامه؟");
  if (!confirmed) return;
  const refId = "receive-report-" + number;
  try {
    for (const m of matched) {
      await addTransaction({
        productId: m.productId, date, documentNumber: String(number),
        section: String(state.meta.class || state.meta.from || "انبار"),
        type: "in", amount: m.amount,
        description: "دریافت طبق گزارش دریافت/صرفه‌جویی/برگشت به انبار — مدرک " + number,
        refId,
      });
    }
    await registerDocumentNumber({ number: String(number), date, type: "گزارش دریافت", unit: String(state.meta.class || ""), refId, note: "دریافت " + matched.length + " قلم" });
    state.posted = { number, count: matched.length, at: new Date().toISOString() };
    persist();
    showFlash("دریافت " + matched.length + " قلم در کارت‌های حسابداری ثبت شد." + (unmatched.length ? "\nردیف‌های بدون تطبیق (ثبت نشدند): " + unmatched.slice(0, 8).join("، ") : ""), "success");
  } catch (error) {
    showFlash("ثبت دریافت انجام نشد: " + (error.message || "خطای ناشناخته") + "\nهیچ ردیفی از این فرم در کارت‌ها ثبت نشده است؛ پس از رفع علت، دوباره «ثبت در کارت‌ها» را بزنید.\nاین پیام تا زمان بستن باقی می‌ماند.", "error", 0);
  }
};
