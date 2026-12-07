// تعیین منبع برنامه غذایی برای حواله روزانه — بر اساس وضعیت تأیید حسابدار، نه صرفاً تقویم فصل.
// وضعیت‌ها: پیش‌نویس / فعال / استفاده موقت از فصل قبل / تأییدشده / آرشیو
export const PLAN_STATUSES = ["پیش‌نویس", "فعال", "استفاده موقت از فصل قبل", "تأییدشده", "آرشیو"];
const KEY = "accounting-weekly-plans-by-season-v1";
const SEASONS = ["بهار", "تابستان", "پاییز", "زمستان"];

import { readAndMigratePlans } from "./planSchema.js";
function readPlans() {
  const x = readAndMigratePlans();
  return x && typeof x === "object" ? x : {};
}
function usable(plan) {
  return Boolean(plan && Array.isArray(plan.items) && plan.items.length && (plan.status === "تأییدشده" || plan.status === "فعال"));
}
// قانون: اگر برنامه فصل جاری تأییدشده/فعال باشد همان استفاده می‌شود؛
// در غیر این صورت (حتی اگر فصل جاری «استفاده موقت از فصل قبل» یا «پیش‌نویس» باشد)
// جدیدترین فصل قبلیِ دارای برنامه تأییدشده/فعال به‌صورت استفاده موقت منبع می‌شود.
export function resolvePlanSource(requestedSeason) {
  const plans = readPlans();
  const current = plans[requestedSeason] || null;
  if (usable(current)) {
    return { season: requestedSeason, plan: current, source: "همان فصل", reason: `مأخذ: برنامه ${requestedSeason} (${current.status === "تأییدشده" ? "تأییدشده" : "فعال"})` };
  }
  const index = SEASONS.indexOf(requestedSeason);
  for (let i = index - 1; i >= 0; i--) {
    const previous = plans[SEASONS[i]];
    if (usable(previous)) {
      return { season: SEASONS[i], plan: previous, source: "استفاده موقت از فصل قبل", reason: `مأخذ: استفاده موقت از برنامه فصل ${SEASONS[i]} — برنامه فصل ${requestedSeason} هنوز تأیید نشده` };
    }
  }
  return { season: requestedSeason, plan: current, source: "همان فصل", reason: `مأخذ: برنامه ${requestedSeason} — ${current && current.status ? `وضعیت «${current.status}» (بدون منبع تأییدشده جایگزین)` : "بدون برنامه ثبت‌شده"}` };
}
