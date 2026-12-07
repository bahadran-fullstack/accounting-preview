// ورود عدد با نمایش ارقام فارسی: حتی اگر صفحه‌کلید کاربر انگلیسی باشد، رقم تایپ‌شده
// به شکل فارسی نمایش داده می‌شود؛ مقدار منطقی با digits() در همه فرم‌ها قابل خواندن می‌ماند.
export function faDigits(value) {
  return String(value ?? "").replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]).replace(/[٠-٩]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]);
}
export function attachPersianNumberInput(el) {
  if (!el || el.dataset.faNum === "1") return;
  el.dataset.faNum = "1";
  const convert = () => {
    const after = faDigits(el.value);
    if (after !== el.value) {
      const caret = el.selectionStart;
      const diff = after.length - el.value.length;
      el.value = after;
      try { el.setSelectionRange(Math.max(0, caret + diff), Math.max(0, caret + diff)); } catch {}
    }
  };
  el.addEventListener("input", convert);
  if (el.value) convert();
}
export function attachPersianNumberInputs(root = document) {
  const selector = "input[data-fa-numeric], input[inputmode='numeric'], input[inputmode='decimal'], input[inputmode='tel']";
  if (root.matches?.(selector)) attachPersianNumberInput(root);
  root.querySelectorAll?.(selector).forEach(attachPersianNumberInput);
}
