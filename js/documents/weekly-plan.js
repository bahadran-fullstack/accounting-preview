import { MEAL_PLAN_NAMES as NAMES } from "../data/mealPlanNames.js";
import { beforePersist as beforePersistWeekly } from "../storage/auditLog.js";
import { enhanceGrid } from "../components/tableNav.js";
import { PLAN_STATUSES } from "../services/planSource.js";
import { readAndMigratePlans } from "../services/planSchema.js";
import { listFoods, getFood, foodComposition, onFoodsChanged } from "../services/foods.js";
import { normalizePersian } from "../utils/persianText.js";
import { getAllProducts } from "../storage/indexeddb.js";
const DAYS=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"],MEALS=["صبحانه","ناهار","شام"],SEASONS=["بهار","تابستان","پاییز","زمستان"],STORE_KEY="accounting-weekly-plans-by-season-v1",LEGACY_KEY="accounting-weekly-plan-fa-v2",$=s=>document.querySelector(s),digits=s=>String(s??"").replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٫]/g,"."),fa=v=>new Intl.NumberFormat("fa-IR",{maximumFractionDigits:2}).format(Number(v)||0);
// Autumn 1405 seed (پاییز) transcribed from the two paper photos (upload/pasted_image_1796407873284.png + pasted_image_1796407887381.png).
// Paper layout per day: [نام منو (دست‌نویس) | تعداد مأخذ | جمع روز] + three week-total columns.
// The paper does not split each day's value between meals, so a readable day value is
// stored in the ناهار cell only as a documented convention; every unresolved or
// ambiguous cell keeps "*" exactly like the form. Full reading log:
// docs/meal-plan-summer-1405-source.md
const AUTUMN_DAY_MENUS=["چای کمی رقیق با کربوهیدرات","چای کمی رقیق با کربوهیدرات","حلیم بادمجان","عدسی","کره عسلی با کشمش (ناواضح)","چای کمی زرد با کربوهیدرات","چای کمی زرد با کربوهیدرات و خوراک (ناواضح)"];
const AUTUMN_SEED={
  1:{days:["۱۷۰","*","*","*","*","*","۱۴۰"],totals:"صبحانه ۱۴۰ / ناهار ۱٬۱۶۰ / شام ۰"},
  2:{days:["۲۵","*","*","*","*","*","*"],totals:"صبحانه ۱۵۵ / ناهار ۱۸۵ / شام ۰"},
  3:{days:["","","","","","",""],totals:"۰ / ۰ / ۰"},
  4:{days:["*","*","*","*","*","*","*"],totals:"۸۵ / ۲۵ / ۱۰"},
  5:{days:["۳۰","*","*","*","*","*","*"],totals:"۴۰ / ۶۰ / ۰"},
  6:{days:["*","*","*","*","*","*","*"],totals:"۴۰ / ۳۰ / ۰"},
  7:{days:["۷","۶","*","*","*","*","*"],totals:"۱۵ / ۴۸ / ۰"},
  8:{days:["","","","","","",""],totals:"۰ / ۰ / ۰"},
  9:{days:["۵","*","*","*","*","*","*"],totals:"۱۰ / ۵۵ / ۵"},
  10:{days:["*","*","*","*","*","*","*"],totals:"۲ / ۲۲ / ۱۳"},
  11:{days:["","","","","","",""],totals:"۰ / ۰ / ۰"},
  12:{days:["*","*","*","*","*","*","*"],totals:"۳۵ / ۱۱۰ / ۰"},
  13:{days:["*","*","*","*","*","*","*"],totals:"۳۰۰ / ۲۰۰ / ۱۵۰"},
  14:{days:["*","*","*","*","*","*","*"],totals:"۳۰۰ / ۲۰۰ / ۱۵۰"},
  15:{days:["*","*","*","*","*","*","*"],totals:"۰٫۰۱ / ۰٫۰۲ / ۰٫۰۲ (اعشاری)"},
  16:{days:["*","*","*","*","*","*","*"],totals:"۵ / ۰ / ۰"},
  17:{days:["*","*","*","*","*","*","*"],totals:"۱۵ / ۵ / ۰"},
  18:{days:["*","*","*","*","*","*","*"],totals:"۱۰۵ / ۳۲۵ / ۳۵"},
  19:{days:["*","*","*","*","*","*","*"],totals:"۶۶۰ / ۲۲۰ / ۰"},
  20:{days:["*","*","*","*","*","*","*"],totals:"۱۳۰ / ۸۰ / ۵۰"},
  21:{days:["*","*","*","*","*","*","*"],totals:"۱۰ / ۱۰ / ۱۰"},
  22:{days:["*","*","*","*","*","*","*"],totals:"۲۵۰ / ۸۰ / ۲۰۰"},
  23:{days:["","","","","","",""],totals:"۰ / ۰ / ۰"},
  24:{days:["*","*","*","*","*","*","*"],totals:"۲۰ / ۲۰ / ۲۰"},
  25:{days:["*","*","*","*","*","*","*"],totals:"۲۰ / ۳۰ / ۰"},
  26:{days:["*","*","*","*","*","*","*"],totals:"۱ / ۱ / ۰"},
  27:{days:["","","","","","",""],totals:"۰ / ۰ / ۰"},
  28:{days:["","","","","","",""],totals:"۰ / ۰ / ۰"},
  29:{days:["","","","","","",""],totals:"۰ / ۰ / ۰"},
  30:{days:["*","*","*","*","*","*","*"],totals:"۱۶۰ / ۱۶۰ / ۸۰"},
  31:{days:["*","*","*","*","*","*","*"],totals:"۱۴۵ / ۱۶۰ / ۸۰"},
  32:{days:["*","*","*","*","*","*","*"],totals:"۳۴۰ / ۳۴۰ / ۱۰۱"},
  33:{days:["*","*","*","*","*","*","*"],totals:"۰٫۵ / ۰٫۵ / ۰٫۵ (اعشاری)"},
  34:{days:["*","*","*","*","*","*","*"],totals:"۱۰۰ / ۴۰۰ / ۰"},
  35:{days:["*","*","*","*","*","*","*"],totals:"۴۰ / ۰ / ۰"},
  36:{days:["*","*","*","*","*","*","*"],totals:"۳۰ / ۲۰۰ / ۰"},
  37:{days:["*","*","*","*","*","*","*"],totals:"۵۰ / ۶۰ / ۶۰"},
  38:{days:["*","*","*","*","*","*","*"],totals:"۲۰ / ۲۰ / ۲۰"},
  39:{days:["*","*","*","*","*","*","*"],totals:"۴۰ / ۲۰ / ۰"},
  40:{days:["*","*","*","*","*","*","*"],totals:"۵۰ / ۵۰ / ۲۰۰"},
  41:{days:["*","*","*","*","*","*","*"],totals:"۵۰ / ۰ / ۰"},
  42:{days:["*","*","*","*","*","*","*"],totals:"۱۰۰ / ۰ / ۰"},
  43:{days:["*","*","*","*","*","*","*"],totals:"۲۰ / ۲۰ / ۲۰"},
  44:{days:["*","*","*","*","*","*","*"],totals:"۲۵۰ / ۲۵۰ / ۷۵"},
  45:{days:["*","*","*","*","*","*","*"],totals:"۲۰ / ۲۰ / ۲۰"},
  46:{days:["*","*","*","*","*","*","*"],totals:"۵۰ / ۰ / ۰"},
  47:{days:["*","*","*","*","*","*","*"],totals:"۲۰ / ۲۵۰ / ۲۰۰"},
  48:{days:["*","*","*","*","*","*","*"],totals:"۲۰ / ۲۰ / ۰"},
  49:{days:["*","*","*","*","*","*","*"],totals:"۲۰ / ۰ / ۰"},
  50:{days:["*","*","*","*","*","*","*"],totals:"۹ / ۰ / ۰"},
  51:{days:["*","*","*","*","*","*","*"],totals:"۵۰ / ۰ / ۰"},
  52:{days:["*","*","*","*","*","*","*"],totals:"۵۰ / ۰ / ۰"},
  53:{days:["*","*","*","*","*","*","*"],totals:"۵۰ / ۵۰ / ۵۰"},
  54:{days:["*","*","*","*","*","*","*"],totals:"۵۰ / ۱۰۰ / ۰"},
  55:{days:["","","","","","",""],totals:"—"},
  56:{days:["","","","","","",""],totals:"—"},
  57:{days:["","","","","","",""],totals:"—"},
  58:{days:["*","*","*","*","*","*","*"],totals:"۵۰ / ۰ / ۱۰۰"}
};
function makePlan(season,year="۱۴۰۵",placeholder=false){const items=NAMES.map((name,i)=>{let values=Array(21).fill(placeholder?"*":"");const seedKey=i===43?0:i+1; // جایگاه ۴۳ = پرتقال لیمویی (خوانش روزها ناخوانا؛ جمع مستند ۲۵۰/۲۵۰/۷۵)
if(season==="پاییز"&&AUTUMN_SEED[seedKey]){const seed=AUTUMN_SEED[seedKey];for(let d=0;d<7;d++){values[d*3+1]=seed.days[d];}}return{id:i+1,name,values}});return{title:"برنامه غذایی عملیاتی فصل "+season+" سال "+year,season,year,status:season==="پاییز"?"تأییدشده":"پیش‌نویس",unit:"گرم برای هر نفر",menus:season==="پاییز"?[...AUTUMN_DAY_MENUS]:["","","","","","",""],menus2:["","","","","","",""],items}}
function planIsPlaceholder(plan){if(!plan||!Array.isArray(plan.items))return true;return plan.items.every(item=>!item.values||(Array.isArray(item.values)&&item.values.every(v=>{const s=String(v??"").trim();return s===""||s==="*"})))}
function readPlans(){let p=readAndMigratePlans();try{const old=JSON.parse(localStorage.getItem(LEGACY_KEY)||"null");if(old&&Array.isArray(old.items)&&!Object.keys(p).length){const s=SEASONS.includes(old.season)?old.season:"پاییز";p[s]=old}}catch{}SEASONS.forEach(s=>{if(!p[s])p[s]=makePlan(s,"۱۴۰۵",false)});const hasReal=(plan)=>!planIsPlaceholder(plan);if(hasReal(p["تابستان"])&&planIsPlaceholder(p["پاییز"])){const moved=p["تابستان"];moved.season="پاییز";moved.title="برنامه غذایی عملیاتی فصل پاییز سال ۱۴۰۵";p["پاییز"]=moved;p["تابستان"]=makePlan("تابستان","۱۴۰۵",false);}if(planIsPlaceholder(p["پاییز"]))p["پاییز"]=makePlan("پاییز","۱۴۰۵",false);localStorage.setItem(STORE_KEY,JSON.stringify(p));return p}
window.__saveStatus=document.querySelector("#save-status");
const statusSelect=document.querySelector("#plan-status");
if(statusSelect)statusSelect.addEventListener("change",()=>{state.status=statusSelect.value;persist();render();});
let plans=readPlans(),activeSeason="پاییز",state=plans[activeSeason]||makePlan(activeSeason);
if(!state.dishes||typeof state.dishes!=="object")state.dishes={};
if(!state.dishAmounts||typeof state.dishAmounts!=="object")state.dishAmounts={};
window.__dishProducts=[];getAllProducts().then(r=>{window.__dishProducts=(r||[]).filter(p=>!p.reserved&&!p.archived&&p.name);renderDishEditor();}).catch(()=>{});const seasonSelect=$("#season-select");seasonSelect.value=activeSeason;
function total(item,m){let n=0;for(let d=0;d<7;d++){const v=digits(item.values?.[d*3+m]??"");n+=Number(v)||0}return n}
let saveTimer=null;
function persist(){state.season=activeSeason;plans[activeSeason]=state;beforePersistWeekly(STORE_KEY, plans);const el=window.__saveStatus;if(el)el.textContent="در حال ذخیره…",el.dataset.state="saving";try{localStorage.setItem(STORE_KEY,JSON.stringify(plans));if(el){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{el.textContent="ذخیره شد ✓";el.dataset.state="saved";},350);}}catch(e){if(el){el.textContent="خطا در ذخیره‌سازی!";el.dataset.state="error";}}}
function makePage(page,from,to){const sheet=document.createElement("section");sheet.className="sheet";sheet.id="page-"+page;const title=document.createElement("h2");title.className="sheet-title";title.textContent=state.title;sheet.append(title);const meta=document.createElement("div");meta.className="meta";meta.innerHTML='<label>عنوان برنامه <input data-meta="title"></label><label>فصل / دوره <input data-meta="season" readonly></label><label>سال <input data-meta="year"></label><label>واحد مأخذ <input data-meta="unit"></label>';sheet.append(meta);const table=document.createElement("table");table.className="weekly";const thead=document.createElement("thead");let row=document.createElement("tr");row.innerHTML='<th class="row-no" rowspan="2">ردیف</th><th class="item-name" rowspan="2">شرح اقلام</th>'+DAYS.map(d=>'<th colspan="3">'+d+'</th>').join("")+'<th class="sum-col" colspan="3">جمع کل</th>';thead.append(row);row=document.createElement("tr");row.innerHTML=DAYS.map(()=>MEALS.map(m=>'<th>'+m+'</th>').join("")).join("")+'<th>صبحانه</th><th>ناهار</th><th>شام</th>';thead.append(row);table.append(thead);const tbody=document.createElement("tbody");state.items.forEach((item,index)=>{if(index<from||index>=to)return;const tr=document.createElement("tr"),num=document.createElement("td");num.textContent=fa(item.id);tr.append(num);const name=document.createElement("td");name.className="item-name";const inp=document.createElement("input");inp.className="item-edit";inp.value=item.name;inp.addEventListener("input",()=>{item.name=inp.value;persist()});name.append(inp);tr.append(name);item.values.forEach((v,i)=>{const td=document.createElement("td"),q=document.createElement("input");q.className="qty";q.type="text";q.inputMode="decimal";q.value=String(v??"").replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[Number(d)]);q.setAttribute("aria-label",DAYS[Math.floor(i/3)]+" "+MEALS[i%3]+" "+item.name);q.addEventListener("input",()=>{q.value=q.value.replace(/[^0-9۰-۹٠-٩*٫.]/g,"").replace(/[0-9]/g,d=>"۰۱۲۳۴۵۶۷۸۹"[Number(d)]);item.values[i]=q.value;for(let m=0;m<3;m++)tr.querySelector('[data-sum="'+m+'"]').textContent=fa(total(item,m));persist()});td.append(q);tr.append(td)});for(let m=0;m<3;m++){const td=document.createElement("td");td.className="sum-col";td.dataset.sum=String(m);td.textContent=fa(total(item,m));tr.append(td)}tbody.append(tr)});table.append(tbody);sheet.append(table);const foot=document.createElement("div");foot.className="sheet-foot";foot.innerHTML='<span>برنامه غذایی عملیاتی سررشته‌داری · فصل '+activeSeason+'</span><span>برگه '+fa(page)+' از ۲</span>';sheet.append(foot);meta.querySelectorAll("[data-meta]").forEach(input=>{const k=input.dataset.meta;input.value=state[k]||"";input.addEventListener("input",()=>{state[k]=input.value;if(k==="title")title.textContent=input.value;persist()})});return sheet}

// ---------- ترکیب وعده‌ها: اتصال روز × وعده به غذاهای «لیست غذاها» ----------
const cleanKey=(name)=>normalizePersian(String(name||"").replace(/\(ناواضح\)|\?|؟/g,"")).replace(/\s+/g," ").trim();
function dishState(d,m){if(!state.dishes[d])state.dishes[d]={};if(!state.dishAmounts[d])state.dishAmounts[d]={};if(!state.dishAmounts[d][m])state.dishAmounts[d][m]={};return{dishId:state.dishes[d][m]||null,amounts:state.dishAmounts[d][m]}}
function planItemIndexByName(name){const key=cleanKey(name);return state.items.findIndex(item=>cleanKey(item.name)===key)}
function productNameById(pid){const p=(window.__dishProducts||[]).find(x=>Number(x.id)===Number(pid));return p?p.name+" ("+(p.unit||"")+")":(pid?"کارت "+pid:"—")}
// انتقال مقدار هر نفر به مأخذ همان وعده در جدول کلاسیک (قلم‌هایی که ردیف دارند)
function applyDishToGrid(d,m,composition,amounts){composition.forEach((ing,ix)=>{const per=amounts[ix]??ing.amountPerPerson;if(ing.unit!=="گرم")return;const idx=planItemIndexByName(ing.name);if(idx>=0){state.items[idx].values[d*3+m]=String(per);}})}
function renderDishEditor(){const host=document.querySelector("#dish-editor");if(!host)return;host.replaceChildren();const wrap=document.createElement("div");wrap.className="dish-days";DAYS.forEach((day,d)=>{const dayEl=document.createElement("div");dayEl.className="dish-day";const h=document.createElement("h3");h.textContent=day;dayEl.append(h);MEALS.forEach((meal,m)=>{const block=document.createElement("div");block.className="dish-meal";const head=document.createElement("div");head.className="dish-meal-head";const lbl=document.createElement("label");lbl.textContent=meal+" — عنوان غذا:";head.append(lbl);const sel=document.createElement("select");const st=dishState(d,m);const blank=document.createElement("option");blank.value="";blank.textContent="— بدون غذا (مأخذ دستی جدول بالا) —";sel.append(blank);const foods=listFoods({group:meal});foods.forEach(food=>{const op=document.createElement("option");op.value=String(food.id);op.textContent=food.name;op.selected=Number(st.dishId)===Number(food.id);sel.append(op)});head.append(sel);block.append(head);const table=document.createElement("table");table.className="dish-ing-table";const tbody=document.createElement("tbody");if(st.dishId){const food=getFood(st.dishId);if(food){const composition=foodComposition(food);composition.forEach((ing,ix)=>{const tr=document.createElement("tr");const tdName=document.createElement("td");tdName.className="ing-item";tdName.textContent=ing.name;const tdAmount=document.createElement("td");const inp=document.createElement("input");inp.value=String(st.amounts[ix]??ing.amountPerPerson);inp.setAttribute("aria-label",day+" "+meal+" "+ing.name);inp.addEventListener("change",()=>{const v=Number(String(inp.value).replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,٫]/g,"."))||ing.amountPerPerson;if(!state.dishAmounts[d][m])state.dishAmounts[d][m]={};state.dishAmounts[d][m][ix]=v;applyDishToGrid(d,m,composition,state.dishAmounts[d][m]);persist();setTimeout(render,0)});tdAmount.append(inp);const tdUnit=document.createElement("td");tdUnit.textContent=ing.unit==="واحد"?"۱ واحد":"گرم";const tdCard=document.createElement("td");tdCard.className="ing-card";tdCard.textContent=productNameById(ing.productId);tr.append(tdName,tdAmount,tdUnit,tdCard);tbody.append(tr)});table.append(tbody);block.append(table);const hint=document.createElement("p");hint.style.cssText="margin:6px 0 0;font-size:10.5px;color:#6d6a62";hint.textContent="تغییر مقدار، مأخذ همان وعده در جدول بالا را نیز به‌روز می‌کند (قلم‌های دارای ردیف).";block.append(hint)}}else{const empty=document.createElement("p");empty.style.cssText="margin:4px 0 0;font-size:11px;color:#9b978d";empty.textContent="غذایی انتخاب نشده است.";block.append(empty)}sel.addEventListener("change",()=>{if(!state.dishes[d])state.dishes[d]={};state.dishes[d][m]=sel.value?Number(sel.value):null;const food=sel.value?getFood(Number(sel.value)):null;const composition=food?foodComposition(food):[];if(!state.dishAmounts[d])state.dishAmounts[d]={};state.dishAmounts[d][m]={};if(food)applyDishToGrid(d,m,composition,state.dishAmounts[d][m]);persist();setTimeout(()=>{renderDishEditor();render()},0)});dayEl.append(block)});wrap.append(dayEl)});host.append(wrap)}
onFoodsChanged(()=>{renderDishEditor()});

function render(){const st=document.querySelector("#plan-status");if(st)st.value=state.status||"پیش‌نویس";const host=$("#weekly-pages");host.replaceChildren(makePage(1,0,29),makePage(2,29,58));host.querySelectorAll("table.weekly").forEach((table)=>enhanceGrid(table));seasonSelect.value=activeSeason;$("#season-note").textContent="";renderDishEditor()}
function save(silent=false){persist();if(!silent)alert("برنامه غذایی فصل "+activeSeason+" ذخیره شد.")}
seasonSelect.addEventListener("change",()=>{persist();activeSeason=seasonSelect.value;state=plans[activeSeason]||makePlan(activeSeason);if(!state.dishes||typeof state.dishes!=="object")state.dishes={};if(!state.dishAmounts||typeof state.dishAmounts!=="object")state.dishAmounts={};plans[activeSeason]=state;render()});
$("#save").onclick=()=>save();$("#print").onclick=()=>{save(true);window.print()};$("#reset").onclick=()=>{if(!confirm("فقط نام اقلام به فهرست ۵۸ قلم برگردد؟ مقادیر مأخذ حفظ می‌شوند."))return;state.items.forEach((item,i)=>item.name=NAMES[i]);persist();render();save(true)};render();