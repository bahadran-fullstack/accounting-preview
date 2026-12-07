// بنر پیام‌های سامانه — همه پیام‌های مهم (خطا/موفقیت) در بالاترین نقطهٔ قابل مشاهده صفحه
// نمایش داده می‌شوند، نه پشت جدول و نه فقط در Console.
// قاعدهٔ مأموریت: پیام خطا به‌صورت پیش‌فرض «تا زمان بستن توسط کاربر» باقی می‌ماند و
// پیام جدید پیام خطای قبلی را پاک نمی‌کند (پیام‌ها روی هم چیده می‌شوند).
const FLASH_HOST_ID = "flash-region";
const FLASH_LIMIT = 5;

function ensureFlashHost() {
  let host = document.getElementById(FLASH_HOST_ID);
  if (!host) {
    host = document.createElement("div");
    host.id = FLASH_HOST_ID;
    host.style.cssText = "position:fixed;top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:2147483647;width:min(760px,94vw);pointer-events:none;display:flex;flex-direction:column;gap:8px;";
    document.body.append(host);
  }
  return host;
}

export function showFlash(message, type = "error", timeout) {
  const isError = type === "error";
  // خطا: ماندگار تا بستن (timeout=0)؛ موفقیت: پاک‌سازی خودکار پس از ۶ ثانیه.
  // مقدار timeout صریحِ کد فراخوان همچنان احترام گذاشته می‌شود.
  const ttl = timeout === undefined ? (isError ? 0 : 6000) : Number(timeout);
  const host = ensureFlashHost();
  const node = document.createElement("div");
  node.className = `flash-banner ${isError ? "is-error" : "is-success"}`;
  node.style.cssText = "position:relative;z-index:2147483647;max-height:min(45vh,360px);overflow-y:auto;font-size:14px;pointer-events:auto;display:flex;align-items:flex-start;gap:10px;user-select:text;";
  node.setAttribute("role", isError ? "alert" : "status");

  const textWrap = document.createElement("div");
  textWrap.style.cssText = "flex:1;min-width:0;";
  String(message).split("\n").forEach((line, i) => {
    const el = document.createElement(i === 0 ? "strong" : "span");
    el.textContent = line;
    el.style.display = "block";
    textWrap.append(el);
  });
  node.append(textWrap);

  if (isError) {
    // متن خطا قابل انتخاب و کپی است؛ کپی کردن باعث بسته‌شدن پیام نمی‌شود.
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "کپی متن";
    copy.setAttribute("aria-label", "کپی متن خطا");
    copy.style.cssText = "flex-shrink:0;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.14);color:#fff;border-radius:9px;padding:6px 10px;font-size:11px;cursor:pointer;white-space:nowrap;";
    copy.addEventListener("click", async (event) => {
      event.stopPropagation();
      try { await navigator.clipboard.writeText(textWrap.innerText); copy.textContent = "کپی شد ✓"; }
      catch { copy.textContent = "کپی نشد"; }
      setTimeout(() => { copy.textContent = "کپی متن"; }, 2000);
    });
    node.append(copy);
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "بستن پیام خطا");
    close.style.cssText = "flex-shrink:0;width:28px;height:28px;border-radius:9px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.14);color:#fff;font-size:16px;line-height:1;cursor:pointer;";
    close.addEventListener("click", () => node.remove());
    node.append(close);
    node.addEventListener("click", (event) => {
      if (event.target === node) node.remove();
    });
  } else {
    node.addEventListener("click", () => node.remove());
  }

  host.append(node);
  // سقف تعداد پیام: قدیمی‌ترین پیام‌ها حذف می‌شوند تا صفحه شلوغ نشود.
  while (host.children.length > FLASH_LIMIT) host.firstElementChild.remove();
  if (ttl) setTimeout(() => node.remove(), ttl);
  if (isError) window.scrollTo({ top: 0, behavior: "smooth" });
  return node;
}

export function clearFlash() {
  const host = document.getElementById(FLASH_HOST_ID);
  if (host) host.replaceChildren();
}
