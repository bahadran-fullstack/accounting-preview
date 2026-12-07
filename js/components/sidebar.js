import { showFlash } from "./flash.js";
// منوی ناوبری سمت راست (جمع‌شونده) + دکمه شناور بالا/پایین — در همه صفحات تزریق می‌شود.
const ICONS = {"dashboard":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"8\" height=\"8\" rx=\"2\"/><rect x=\"13\" y=\"3\" width=\"8\" height=\"5\" rx=\"2\"/><rect x=\"13\" y=\"10\" width=\"8\" height=\"11\" rx=\"2\"/><rect x=\"3\" y=\"13\" width=\"8\" height=\"8\" rx=\"2\"/></svg>","cards":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M8 8h8M8 12h8M8 16h5\"/></svg>","plan":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"17\" rx=\"2\"/><path d=\"M7 2v4m10-4v4M3 9h18M7 13h3m-3 4h3m4-4h3m-3 4h3\"/></svg>","voucher":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6 3h9l4 4v14H6z\"/><path d=\"M14 3v5h5M9 12h7M9 16h7\"/></svg>","archive":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M3 5h18v4H3zM5 9v11h14V9M9 13h6\"/></svg>","forms":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M7 3h10l4 4v14H7zM17 3v5h4M3 7v14h4M10 12h7M10 16h7\"/></svg>","numbers":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9 3 7 21M17 3l-2 18M4 9h16M3 15h16\"/></svg>","receive":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 3v12m-5-5 5 5 5-5M4 19h16\"/></svg>","history":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M3 12a9 9 0 1 0 3-6.7L3 8\"/><path d=\"M3 3v5h5m4-1v5l4 2\"/></svg>","backup":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 3v12m-5-5 5 5 5-5M4 19v2h16v-2\"/></svg>","tasks":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m4 12 5 5L20 6\"/><path d=\"M20 12v8H4V4h12\"/></svg>"};

const NAV_ITEMS = [
  { href: "index.html", label: "داشبورد مدیریتی", icon: "dashboard" },
  { href: "cards-list.html", label: "کارت‌های حسابداری", icon: "cards" },
  { href: "weekly-plan.html", label: "برنامه غذایی هفتگی", icon: "plan" },
  { href: "daily-voucher.html?new=1", label: "حواله روزانه", icon: "voucher" },
  { href: "vouchers.html", label: "مدیریت حواله‌ها", icon: "voucher" },
  { href: "daily-voucher-archive.html", label: "آرشیو حواله‌ها", icon: "history" },
  { href: "forms.html", label: "فرم‌ها", icon: "forms" },
  { href: "document-numbers.html", label: "مدیریت شماره مدرک", icon: "numbers" },
  { href: "receive-report.html", label: "قبض دریافت جنس", icon: "receive" },
  { href: "audit-log.html", label: "تاریخچه تغییرات", icon: "history" },
  { href: "backup.html", label: "پشتیبان‌گیری و انتقال", icon: "backup" },
  { href: "instruction-tracker.html", label: "فهرست دستورها", icon: "tasks" },
  { href: "poetry.html", label: "شعر و ادبیات", icon: "archive" },
];

const base = location.pathname.includes("/pages/") ? "" : "pages/";

function currentPageFile() {
  const file = location.pathname.split("/").pop() || "index.html";
  return file;
}

function buildSidebar() {
  if (document.querySelector("#app-sidebar")) return;
  const aside = document.createElement("aside");
  aside.id = "app-sidebar";
  aside.className = "app-sidebar collapsed";
  const brand = document.createElement("div");
  brand.className = "sidebar-brand";
  brand.innerHTML = '<span class="brand-mark">✦</span><strong>سررشته‌داری</strong>';
  const nav = document.createElement("nav");
  nav.className = "sidebar-nav";
  const current = currentPageFile();
  NAV_ITEMS.forEach((item) => {
    const a = document.createElement("a");
    a.href = base + item.href;
    a.className = "sidebar-link" + (current === item.href.split("?")[0] ? " active" : "");
    a.innerHTML = `<span class="sidebar-icon">${ICONS[item.icon] || ""}</span><span class="sidebar-label">${item.label}</span>`;
    nav.append(a);
  });
  aside.append(brand, nav);
  document.body.append(aside);

  const toggle = document.createElement("button");
  toggle.id = "sidebar-toggle";
  toggle.className = "sidebar-toggle no-print";
  toggle.type = "button";
  toggle.setAttribute("aria-label", "باز و بسته کردن منو");
  toggle.innerHTML = '<span class="menu-toggle-mark">✦</span><span class="menu-toggle-label">منو</span>';
  document.body.append(toggle);

  const setState = (open) => {
    aside.classList.toggle("collapsed", !open);
    document.body.classList.toggle("sidebar-open", open);
    toggle.innerHTML = open ? '<span class="menu-toggle-mark">×</span><span class="menu-toggle-label">بستن</span>' : '<span class="menu-toggle-mark">✦</span><span class="menu-toggle-label">منو</span>';
    
  };
  const saved = false;
  // منو در هر صفحه به‌صورت پیش‌فرض بسته است؛ پس از انتخاب مسیر نیز بسته می‌ماند.
  setState(saved);
  toggle.addEventListener("click", () => setState(aside.classList.contains("collapsed")));
  nav.addEventListener("click", () => setState(false));
}

function buildBackButton() {
  if (document.querySelector("#page-back-btn")) return;
  const back = document.createElement("button");
  back.id = "page-back-btn";
  back.type = "button";
  back.className = "float-scroll no-print";
  back.title = "بازگشت به صفحه قبل";
  back.setAttribute("aria-label", "بازگشت به صفحه قبل");
  back.style.bottom = "124px";
  back.style.width = "38px";
  back.style.height = "38px";
  back.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h9a7 7 0 0 1 7 7v3"/></svg>';
  back.addEventListener("click", () => {
    let internalReferrer = false;
    try { internalReferrer = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch {}
    if (history.length > 1 && internalReferrer) history.back();
    else location.href = location.pathname.includes("/pages/") ? "../index.html" : "index.html";
  });
  document.body.append(back);
}

function buildScrollButtons() {
  if (document.querySelector("#scroll-top-btn")) return;
  const up = document.createElement("button");
  up.id = "scroll-top-btn"; up.type = "button"; up.className = "float-scroll no-print";
  up.textContent = "↑"; up.title = "بازگشت به بالا"; up.hidden = true;
  const down = document.createElement("button");
  down.id = "scroll-bottom-btn"; down.type = "button"; down.className = "float-scroll no-print";
  down.textContent = "↓"; down.title = "رفتن به پایین"; down.hidden = true;
  document.body.append(up, down);
  const update = () => {
    const scrollY = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    up.hidden = scrollY < 60;
    down.hidden = max < 120 || scrollY > max - 60;
  };
  up.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  down.addEventListener("click", () => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" }));
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();
}

buildSidebar();
buildBackButton();
buildScrollButtons();


// تبدیل یکپارچه ارقام ورودی به فارسی در همه صفحات، حتی فیلدهای پویا.
import("../utils/persianInput.js").then(({ attachPersianNumberInputs, faDigits }) => {
  // Capture-phase conversion runs before page-specific save handlers, so persisted values are Persian too.
  document.addEventListener("input", (event) => {
    const input = event.target;
    if (!input || input.tagName !== "INPUT" || input.type === "number") return;
    if (!["numeric", "decimal", "tel"].includes(input.inputMode) && !input.hasAttribute("data-fa-numeric")) return;
    const value = faDigits(input.value);
    if (value !== input.value) {
      const caret = input.selectionStart;
      input.value = value;
      try { input.setSelectionRange(caret, caret); } catch {}
    }
  }, true);
  attachPersianNumberInputs(document);
  const observer = new MutationObserver((records) => {
    records.forEach((record) => record.addedNodes.forEach((node) => {
      if (node.nodeType === 1) attachPersianNumberInputs(node);
    }));
  });
  observer.observe(document.body, { childList: true, subtree: true });
}).catch((error) => console.warn("persianInput", error));


// پایش خطاهای سراسری: خطاهای JavaScript و Promiseهای رهاشده در بالاترین لایه دیده می‌شوند.
if (!window.__accountingGlobalErrorMonitor) {
  window.__accountingGlobalErrorMonitor = true;
  window.addEventListener("error", (event) => {
    if (event.target && event.target !== window) return; // خطای بارگذاری تصویر/فونت را به‌عنوان خطای عملیاتی نمایش نده.
    const message = event.message || event.error?.message || "خطای پیش‌بینی‌نشده در اجرای برنامه";
    const locationInfo = event.filename ? "\\nمحل: " + event.filename.split("/").pop() + (event.lineno ? ":" + event.lineno : "") : "";
    console.error("[Accounting global error]", event.error || event.message, event);
    showFlash("خطای سامانه: " + message + locationInfo + "\\nبرای جلوگیری از ثبت ناقص، وضعیت عملیات را بررسی کنید.", "error", 0);
  }, true);
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const message = reason?.message || String(reason || "خطای ناشناخته در عملیات ناهمگام");
    console.error("[Accounting unhandled rejection]", reason);
    showFlash("خطا در اجرای عملیات: " + message + "\\nپیام تا زمان بستن توسط شما باقی می‌ماند.", "error", 0);
  });
}
