// پیکر شمسی سبک سامانه: با کلیک روی فیلد تاریخ، تقویم شمسی باز می‌شود.
// ذخیره‌سازی به شکل «۱۴۰۵/۰۹/۲۰» است (قابل مرتب‌سازی با تبدیل digits در ماژول‌های موجود).
function div(a, b) { return ~~(a / b); }
function mod(a, b) { return a - ~~(a / b) * b; }
function jalCal(jy) {
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1114, 1147, 1250, 1349, 1501, 1504, 1572, 1594, 1652, 1712, 1754, 1777, 1780, 1797, 1832, 1848, 1866, 1886, 1908, 1932, 1954, 1976, 2002, 2030, 2068, 2100, 2140, 2166, 2196, 2224, 2248, 2268, 2290, 2324, 2350, 2378, 2406, 2428, 2454, 2470, 2494, 2510, 2528, 2554, 2564, 2580, 2604, 2616, 2640, 2656, 2684, 2708, 2726, 2744, 2776, 2788, 2804, 2826, 2842, 2858, 2878, 2890, 2908, 2914, 2932, 2950, 2976, 2990, 3006, 3022, 3048, 3068, 3084, 3100, 3122, 3140, 3160, 3180, 3200, 3228, 3240, 3260, 3284];
  let bl = breaks.length, gy = jy + 621, leapJ = -14, jp = breaks[0], jm, jump = 0, leap = 0, n, i;
  if (jy < jp || jy >= breaks[bl - 1]) throw new Error("سال شمسی خارج از محدوده تقویم است.");
  for (i = 1; i < bl; i += 1) { jm = breaks[i]; jump = jm - jp; if (jy < jm) break; leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4); jp = jm; }
  n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}
function g2d(gy, gm, gd) {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}
function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}
export function j2d(jy, jm, jd) { const r = jalCal(jy); return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1; }
export function d2j(jdn) {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f, jm, jd;
  if (k >= 0) {
    if (k <= 185) { jm = 1 + div(k, 31); jd = mod(k, 31) + 1; return { jy, jm, jd }; }
    k -= 186;
  } else { jy -= 1; k += 179; if (r.leap === 1) k += 1; }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}
export function jalaliMonthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return jalCal(jy).leap === 1 ? 30 : 29;
}
export function todayJalali() {
  return d2j(new Date().getFullYear() * 0 + g2d(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()));
}
const FA = (s) => String(s).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const WEEK_HEAD = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
const WEEK_NAMES = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
let openPanel = null;
function closePanels(except) {
  document.querySelectorAll(".jdate-panel").forEach((p) => { if (p !== except) p.remove(); });
  openPanel = null;
}
function parseCurrent(input) {
  const m = String(input.value || "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).match(/(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (m) return { jy: Number(m[1]), jm: Number(m[2]), jd: Number(m[3]) };
  return todayJalali();
}
export function attachDatePicker(input) {
  if (!input || input.dataset.jdate === "1") return;
  input.dataset.jdate = "1";
  input.style.cursor = "pointer";
  const open = () => {
    closePanels();
    const cur = parseCurrent(input);
    const panel = document.createElement("div");
    panel.className = "jdate-panel no-print";
    const head = document.createElement("div");
    head.className = "jdate-head";
    const prev = document.createElement("button"); prev.type = "button"; prev.textContent = "‹"; prev.title = "ماه قبل";
    const next = document.createElement("button"); next.type = "button"; next.textContent = "›"; next.title = "ماه بعد";
    const title = document.createElement("span");
    head.append(prev, title, next);
    const grid = document.createElement("div");
    grid.className = "jdate-grid";
    panel.append(head, grid);
    let view = { jy: cur.jy, jm: cur.jm };
    const draw = () => {
      title.textContent = `${JALALI_MONTHS[view.jm - 1]} ${FA(view.jy)}`;
      grid.replaceChildren();
      WEEK_HEAD.forEach((w) => { const el = document.createElement("span"); el.className = "jdate-w"; el.textContent = w; grid.append(el); });
      const firstDow = (j2d(view.jy, view.jm, 1) + 2) % 7; // شنبه = ۰ (JDN ۲۴۵۱۵۴۵ = ۲۰۰۰/۰۱/۰۱ شنبه، مرجع کنترل‌شده)
      for (let i = 0; i < firstDow; i++) grid.append(document.createElement("span"));
      const len = jalaliMonthLength(view.jy, view.jm);
      for (let d = 1; d <= len; d++) {
        const day = document.createElement("button");
        day.type = "button";
        day.className = "jdate-day";
        day.textContent = FA(d);
        const weekday = WEEK_NAMES[(firstDow + d - 1) % 7];
        day.title = weekday + "، " + FA(d) + " " + JALALI_MONTHS[view.jm - 1] + " " + FA(view.jy);
        day.setAttribute("aria-label", day.title);
        const today = todayJalali();
        const isFuture = view.jy > today.jy || (view.jy === today.jy && (view.jm > today.jm || (view.jm === today.jm && d > today.jd)));
        if (isFuture) { day.disabled = true; day.title += " — تاریخ آینده مجاز نیست"; }
        if (cur.jy === view.jy && cur.jm === view.jm && cur.jd === d) day.classList.add("selected");
        day.addEventListener("click", () => {
          input.value = FA(`${view.jy}/${String(view.jm).padStart(2, "0")}/${String(d).padStart(2, "0")}`);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
          closePanels();
        });
        grid.append(day);
      }
    };
    prev.addEventListener("click", () => { view.jm -= 1; if (view.jm < 1) { view.jm = 12; view.jy -= 1; } draw(); });
    next.addEventListener("click", () => { view.jm += 1; if (view.jm > 12) { view.jm = 1; view.jy += 1; } draw(); });
    document.body.append(panel);
    const rect = input.getBoundingClientRect();
    panel.style.top = Math.min(window.innerHeight - 240, rect.bottom + 6) + "px";
    panel.style.right = Math.max(6, window.innerWidth - rect.right) + "px";
    openPanel = panel;
    draw();
  };
  input.addEventListener("click", open);
  input.addEventListener("focus", open);
  document.addEventListener("click", (e) => { if (openPanel && !openPanel.contains(e.target) && e.target !== input) closePanels(); }, true);
}
export function attachDatePickers(root = document) {
  root.querySelectorAll("[data-meta='date'], input[data-jdate]").forEach(attachDatePicker);
}
