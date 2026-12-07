// منوی ناوبری سمت راست (جمع‌شونده) + دکمه شناور بالا/پایین — در همه صفحات تزریق می‌شود.
const NAV_ITEMS = [
  { href: "index.html", label: "داشبورد مدیریتی", icon: "◫" },
  { href: "cards-list.html", label: "کارت‌های حسابداری", icon: "▤" },
  { href: "weekly-plan.html", label: "برنامه غذایی هفتگی", icon: "▭" },
  { href: "daily-voucher.html?new=1", label: "حواله روزانه", icon: "⇄" },
  { href: "vouchers.html", label: "مدیریت حواله‌ها", icon: "☰" },
  { href: "daily-voucher-archive.html", label: "آرشیو حواله‌ها", icon: "🗄" },
  { href: "forms.html", label: "فرم‌ها (قطعه‌شماری و …)", icon: "▥" },
  { href: "document-numbers.html", label: "مدیریت شماره مدرک", icon: "№" },
  { href: "receive-report.html", label: "قبض دریافت جنس", icon: "↧" },
  { href: "audit-log.html", label: "تاریخچه تغییرات", icon: "◷" },
  { href: "backup.html", label: "پشتیبان‌گیری و انتقال", icon: "⛁" },
  { href: "instruction-tracker.html", label: "فهرست دستورها", icon: "✓" },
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
  brand.innerHTML = '<span class="brand-mark">▦</span><strong>سررشته‌داری</strong>';
  const nav = document.createElement("nav");
  nav.className = "sidebar-nav";
  const current = currentPageFile();
  NAV_ITEMS.forEach((item) => {
    const a = document.createElement("a");
    a.href = base + item.href;
    a.className = "sidebar-link" + (current === item.href ? " active" : "");
    a.innerHTML = `<span class="sidebar-icon">${item.icon}</span><span class="sidebar-label">${item.label}</span>`;
    nav.append(a);
  });
  aside.append(brand, nav);
  document.body.append(aside);

  const toggle = document.createElement("button");
  toggle.id = "sidebar-toggle";
  toggle.className = "sidebar-toggle no-print";
  toggle.type = "button";
  toggle.setAttribute("aria-label", "باز و بسته کردن منو");
  toggle.textContent = "☰";
  document.body.append(toggle);

  const setState = (open) => {
    aside.classList.toggle("collapsed", !open);
    document.body.classList.toggle("sidebar-open", open);
    toggle.textContent = open ? "✕" : "☰";
    try { localStorage.setItem("accounting-sidebar-open", open ? "1" : "0"); } catch {}
  };
  const saved = (() => { try { return localStorage.getItem("accounting-sidebar-open") === "1"; } catch { return false; } })();
  // منو به‌صورت پیش‌فرض بسته است؛ کاربر با کلیک بازش می‌کند (وضعیت انتخابی کاربر حفظ می‌شود).
  setState(saved);
  toggle.addEventListener("click", () => setState(aside.classList.contains("collapsed")));
  if (window.innerWidth <= 700) {
    nav.addEventListener("click", () => setState(false));
  }
}


const NAV_HISTORY_KEY = "serreshtedari-navigation-history-v1";
function readNavigationHistory() {
  try { const value = JSON.parse(sessionStorage.getItem(NAV_HISTORY_KEY) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function rememberInternalNavigation() {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target.closest?.("a[href]");
    if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
    let target;
    try { target = new URL(anchor.href, location.href); } catch { return; }
    if (target.origin !== location.origin || target.href === location.href) return;
    const stack = readNavigationHistory();
    if (stack.at(-1) !== location.href) stack.push(location.href);
    try { sessionStorage.setItem(NAV_HISTORY_KEY, JSON.stringify(stack.slice(-40))); } catch {}
  }, true);
}
function buildBackButton() {
  if (document.querySelector("#page-back-btn")) return;
  const back = document.createElement("button");
  back.id = "page-back-btn";
  back.type = "button";
  back.className = "float-scroll no-print";
  back.title = "بازگشت به مرحله قبل";
  back.setAttribute("aria-label", "بازگشت به مرحله قبل");
  back.style.bottom = "124px";
  back.innerHTML = "←";
  back.addEventListener("click", () => {
    const stack = readNavigationHistory();
    while (stack.length && stack.at(-1) === location.href) stack.pop();
    const previous = stack.pop();
    try { sessionStorage.setItem(NAV_HISTORY_KEY, JSON.stringify(stack)); } catch {}
    if (previous) { location.href = previous; return; }
    const file = location.pathname.split("/").pop() || "index.html";
    const fallback = file === "card.html" ? (location.pathname.includes("/pages/") ? "cards-list.html" : "./pages/cards-list.html")
      : file === "voucher-detail.html" ? "vouchers.html"
      : file === "daily-voucher-archive.html" ? "vouchers.html"
      : file === "daily-voucher.html" ? "vouchers.html"
      : location.pathname.includes("/pages/") ? "index.html" : "./index.html";
    location.href = new URL(fallback, location.href).href;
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
rememberInternalNavigation();
buildBackButton();
buildScrollButtons();
