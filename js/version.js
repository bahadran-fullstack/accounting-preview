// مرجع نسخه سامانه — مأموریت نسخه‌بندی ۱.۵
// آخرین نسخه معتبر: ۱.۵.۰ (شاخه redesign-v1) — برای انتقال به ویندوز همین نسخه مبنا است.
export const APP_VERSION = "1.5.0";
export const APP_VERSION_FA = "۱.۵.۰";
export const APP_BUILD = {
  branch: "redesign-v1",
  date: "2026-12-07",
  base: "نسخه تحویل‌شدهٔ ۱.۴.۱ + مأموریت بازطراحی و یکپارچه‌سازی",
};
export function versionLabel() { return "نسخه " + APP_VERSION_FA + " · شاخه " + APP_BUILD.branch; }
