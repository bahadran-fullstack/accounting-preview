// سربرگ اختصاصی هر صفحه (Hero فشرده) + دکمه بازگشت مرحله‌ای — مأموریت بازطراحی ۱.۵
// جای هدر قدیمی و تکراری: یک نوار روشن و کوتاه با عنوان، توضیح کوتاه و اطلاعات ضروری صفحه.
// دکمه بازگشت دقیقاً زیر Hero و سمت چپ قرار می‌گیرد و با تاریخچه واقعی ناوبری کار می‌کند.
const TRAIL_KEY = "accounting-nav-trail-v2";
const MAX_TRAIL = 12;

function currentPageFile() {
  const file = location.pathname.split("/").pop() || "index.html";
  return file + location.search;
}

export function recordNavigation() {
  let trail = [];
  try { trail = JSON.parse(sessionStorage.getItem(TRAIL_KEY) || "[]") || []; } catch { trail = []; }
  const current = currentPageFile();
  const base = current.split("?")[0];
  // اگر همین صفحه آخر مسیر است، تاریخچه تکراری ثبت نمی‌شود.
  const last = trail[trail.length - 1];
  if (!last || last.split("?")[0] !== base) {
    trail.push(current);
    while (trail.length > MAX_TRAIL) trail.shift();
    try { sessionStorage.setItem(TRAIL_KEY, JSON.stringify(trail)); } catch {}
  }
}

export function goBack(fallbackHref) {
  let trail = [];
  try { trail = JSON.parse(sessionStorage.getItem(TRAIL_KEY) || "[]") || []; } catch { trail = []; }
  const base = currentPageFile().split("?")[0];
  // حذف صفحه فعلی از انتهای مسیر
  while (trail.length && trail[trail.length - 1].split("?")[0] === base) trail.pop();
  let target = null;
  while (trail.length && !target) {
    const candidate = trail.pop();
    if (candidate && candidate.split("?")[0] !== base) target = candidate;
  }
  try { sessionStorage.setItem(TRAIL_KEY, JSON.stringify(trail)); } catch {}
  if (target) { location.href = target; return; }
  location.href = fallbackHref || (location.pathname.includes("/pages/") ? "../index.html" : "index.html");
}

// سلسله‌مراتب بازگشت استاندارد صفحات (اگر مسیر واقعی خالی بود)
function fallbackForPage(file) {
  if (file.startsWith("card.html")) return "pages/cards-list.html";
  if (["cards-list.html", "weekly-plan.html", "foods-list.html", "daily-voucher.html", "vouchers.html",
       "daily-voucher-archive.html", "forms.html", "document-numbers.html", "receive-report.html",
       "audit-log.html", "backup.html", "instruction-tracker.html", "poetry.html", "custom-form.html",
       "voucher-detail.html", "qaete-shomari.html", "form-editor.html"].includes(file)) return "../index.html";
  return "index.html";
}

export function buildPageHero() {
  const mount = document.getElementById("page-hero");
  if (!mount) return null;
  const title = mount.dataset.title || document.title || "";
  const subtitle = mount.dataset.subtitle || "";
  const icon = mount.dataset.icon || "▦";

  const hero = document.createElement("section");
  hero.className = "page-hero no-print";
  const iconEl = document.createElement("span");
  iconEl.className = "page-hero-icon";
  iconEl.textContent = icon;
  const textEl = document.createElement("div");
  textEl.className = "page-hero-text";
  const h2 = document.createElement("h2");
  h2.textContent = title;
  textEl.append(h2);
  if (subtitle) {
    const p = document.createElement("p");
    p.textContent = subtitle;
    textEl.append(p);
  }
  hero.append(iconEl, textEl);
  // اطلاعات ضروری صفحه: تاریخ روز (شمسی) + دکمه‌های عملیاتی منتقل‌شده از هدر قدیمی
  const meta = document.createElement("div");
  meta.className = "page-hero-meta";
  let dateText = "";
  try { dateText = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "full" }).format(new Date()); } catch { dateText = ""; }
  const dateChip = document.createElement("span");
  dateChip.className = "page-hero-date";
  dateChip.id = "page-hero-date";
  dateChip.textContent = dateText || "—";
  meta.append(dateChip);
  if (mount.dataset.actions) {
    const slot = document.createElement("div");
    slot.className = "hero-actions-slot";
    slot.innerHTML = mount.dataset.actions;
    meta.append(slot);
  }
  hero.append(meta);

  // دکمه بازگشت: زیر Hero، سمت چپ، مرحله‌ای
  const bar = document.createElement("div");
  bar.className = "back-bar no-print";
  const back = document.createElement("button");
  back.id = "page-back-btn";
  back.type = "button";
  back.className = "back-btn";
  back.innerHTML = '<span aria-hidden="true">→</span> بازگشت';
  back.title = "بازگشت به مرحله قبل (با تاریخچه واقعی ناوبری)";
  back.addEventListener("click", () => goBack(fallbackForPage(location.pathname.split("/").pop() || "")));
  bar.append(back);
  const hint = document.createElement("span");
  hint.className = "back-hint";
  hint.textContent = "مسیر بازگشت با تاریخچه واقعی ناوبری شما هماهنگ است.";
  bar.append(hint);

  mount.replaceChildren(hero, bar);
  return mount;
}

// ثبت مسیر + ساخت خودکار Hero در صفحاتی که mount دارند
if (typeof document !== "undefined") {
  const start = () => {
    recordNavigation();
    buildPageHero();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
}
