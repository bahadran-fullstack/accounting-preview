// بنر پیام‌های سامانه — همه پیام‌های مهم (خطا/موفقیت) در بالاترین نقطه قابل مشاهده صفحه نمایش داده می‌شوند،
// نه پشت جدول و نه فقط در Console. پیام خطا و موفقیت با رنگ متمایز نشان داده می‌شوند و با کلیک یا پس از مدتی پاک می‌شوند.
export function showFlash(message, type = "error", timeout = 8000) {
  let host = document.getElementById("flash-region");
  if (!host) {
    host = document.createElement("div");
    host.id = "flash-region";
    document.body.append(host);
  }
  host.replaceChildren();
  const node = document.createElement("div");
  node.className = `flash-banner ${type === "error" ? "is-error" : "is-success"}`;
  node.setAttribute("role", type === "error" ? "alert" : "status");
  String(message).split("\n").forEach((line, i) => {
    const p = document.createElement(i === 0 ? "strong" : "span");
    p.textContent = line;
    node.append(p);
    if (i === 0 && String(message).includes("\n")) node.append(document.createElement("br"));
  });
  node.addEventListener("click", () => node.remove());
  host.append(node);
  clearTimeout(showFlash._timer);
  if (timeout) showFlash._timer = setTimeout(() => node.remove(), timeout);
  window.scrollTo({ top: 0, behavior: "smooth" });
  return node;
}
export function clearFlash() {
  const host = document.getElementById("flash-region");
  if (host) host.replaceChildren();
}
