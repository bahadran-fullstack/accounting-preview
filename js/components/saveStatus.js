// نشانگر وضعیت ذخیره‌سازی مشترک همه صفحات: «در حال ذخیره…» / «ذخیره شد ✓ ساعت» / «خطا در ذخیره».
// روی نسخه ویندوز هر نوشتن پیش از بازگشت در SQLite ثبت می‌شود، بنابراین «ذخیره شد» یعنی ماندگاری واقعی.
let pending = 0;
let chip = null;
let doneTimer = null;

function ensureChip() {
  if (chip && document.body.contains(chip)) return chip;
  const host = document.querySelector(".topbar .top-actions") || document.querySelector(".topbar");
  if (host) {
    chip = document.createElement("span");
    chip.id = "save-status-chip";
    chip.className = "save-status-chip";
    chip.textContent = "ذخیره شد ✓";
    host.prepend(chip);
  } else {
    chip = document.createElement("div");
    chip.id = "save-status-chip";
    chip.className = "save-status-chip save-status-float";
    chip.textContent = "ذخیره شد ✓";
    if (document.body) document.body.append(chip);
  }
  return chip;
}
function render(text, cls) {
  const el = ensureChip();
  if (!el) return;
  el.textContent = text;
  el.className = `save-status-chip ${cls || ""}`.trim() + (el.classList.contains("save-status-float") ? " save-status-float" : "");
}
export function saveStatusStart() {
  pending++;
  clearTimeout(doneTimer);
  render("در حال ذخیره…", "is-saving");
}
export function saveStatusDone() {
  pending = Math.max(0, pending - 1);
  if (pending > 0) return;
  clearTimeout(doneTimer);
  doneTimer = setTimeout(() => {
    const t = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date());
    render(`ذخیره شد ✓ ${t}`, "is-saved");
  }, 250);
}
export function saveStatusError(error) {
  pending = 0;
  clearTimeout(doneTimer);
  render("خطا در ذخیره!", "is-error");
  try { showFlash?.("ذخیره‌سازی با خطا مواجه شد؛ اطلاعات از دست نرفته است: " + (error?.message || error), "error"); } catch (_) {}
}
// پیش از خروج از صفحه/برنامه: همه ذخیره‌ها در لایه داده بلافاصله انجام می‌شوند؛ این فقط نشانگر را نهایی می‌کند.
export function flushSaveStatus() {
  if (pending > 0) render("در حال ذخیره…", "is-saving");
}
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", flushSaveStatus);
  window.addEventListener("DOMContentLoaded", ensureChip);
}
