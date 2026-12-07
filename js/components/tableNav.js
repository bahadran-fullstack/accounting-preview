// حرکت بین خانه‌های جدول‌های ویرایش‌پذیر با کلیدهای چهارجهته (رفتار صفحه‌گسترده).
// راست/چپ = ستون مجاور (جدول RTL: راست یعنی ستون قبلی DOM)، بالا/پایین = همان ستون در ردیف مجاور.
// در میانه متن، کلید جهت طبیعی نشانگر را جابه‌جا می‌کند و سلول عوض نمی‌شود؛
// تغییر خانه فعلی پیش از جابه‌جایی با رویداد change ذخیره می‌شود.
export function enhanceGrid(root) {
  const table = root && root.matches && root.matches("table") ? root : root && root.querySelector ? root.querySelector("table") : null;
  if (!table || table.dataset.navReady === "1") return;
  table.dataset.navReady = "1";
  table.addEventListener("keydown", (event) => {
    const key = event.key;
    if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(key)) return;
    const target = event.target;
    if (!target || target.tagName === "SELECT" || target.tagName === "TEXTAREA") return;
    if (target.isContentEditable) return;
    if (target.tagName === "INPUT" && target.type !== "text" && target.type !== "tel" && target.type !== "search" && target.type !== "") return;
    // اگر نشانگر در مرز متن نیست، رفتار پیش‌فرض (حرکت نشانگر) حفظ می‌شود.
    if (target.tagName === "INPUT" && target.value) {
      const pos = target.selectionStart == null ? 0 : target.selectionStart;
      const len = target.value.length;
      if (key === "ArrowUp" && pos > 0) return;
      if (key === "ArrowDown" && pos < len) return;
      if ((key === "ArrowRight" || key === "ArrowLeft") && pos > 0 && pos < len) return;
    }
    const cell = target.closest("td,th");
    const row = target.closest("tr");
    if (!cell || !row || !table.contains(cell)) return;
    const cellIndex = Array.prototype.indexOf.call(row.children, cell);
    let next = null;
    if (key === "ArrowUp" || key === "ArrowDown") {
      const rows = Array.from(table.querySelectorAll("tbody tr"));
      const rowIndex = rows.indexOf(row);
      const adjacent = rows[rowIndex + (key === "ArrowDown" ? 1 : -1)];
      if (adjacent) {
        const siblingCell = adjacent.children[cellIndex];
        next = siblingCell && siblingCell.querySelector("input:not([type=hidden]), select");
      }
    } else {
      const delta = key === "ArrowRight" ? -1 : 1;
      const siblingCell = row.children[cellIndex + delta];
      next = siblingCell && siblingCell.querySelector("input:not([type=hidden]), select");
    }
    if (next) {
      event.preventDefault();
      // ذخیره تغییر خانه فعلی قبل از جابه‌جایی
      if (target.tagName === "INPUT") target.dispatchEvent(new Event("change", { bubbles: true }));
      next.focus();
      if (next.tagName === "INPUT" && next.value && next.select) next.select();
    }
  });
}
