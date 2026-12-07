// js/components/PersianDate.js
export class PersianDate {
  constructor(date = new Date()) {
    this.gregorianDate = date instanceof Date ? date : new Date(date);
    this.jalaliDate = this.toJalali(this.gregorianDate);
  }
  toJalali(gDate) {
    const gYear = gDate.getFullYear();
    const gMonth = gDate.getMonth() + 1;
    const gDay = gDate.getDate();
    const gDays = this.gregorianToJulian(gYear, gMonth, gDay);
    return this.julianToJalali(gDays);
  }
  gregorianToJulian(year, month, day) {
    const a = Math.floor((14 - month) / 12);
    const y = year + 4800 - a;
    const m = month + 12 * a - 3;
    return (
      day +
      Math.floor((153 * m + 2) / 5) +
      365 * y +
      Math.floor(y / 4) -
      Math.floor(y / 100) +
      Math.floor(y / 400) -
      32045
    );
  }
  julianToJalali(jd) {
    const depoch = jd - this.jalaliToJulian(475, 1, 1);
    const cycle = Math.floor(depoch / 1029983);
    const cyear = depoch % 1029983;
    let ycycle;
    if (cyear === 1029982) {
      ycycle = 2820;
    } else {
      const aux1 = Math.floor(cyear / 366);
      const aux2 = cyear % 366;
      ycycle =
        Math.floor((2134 * aux1 + 2816 * aux2 + 2815) / 1028522) + aux1 + 1;
    }
    const year = ycycle + 2820 * cycle + 474;
    if (year <= 0) {
      return { year: year - 1, month: 0, day: 0 };
    }
    const yday = jd - this.jalaliToJulian(year, 1, 1) + 1;
    let month, day;
    if (yday <= 186) {
      month = Math.ceil(yday / 31);
      day = yday - (month - 1) * 31;
    } else {
      const yday2 = yday - 186;
      month = Math.ceil(yday2 / 30) + 6;
      day = yday2 - (month - 7) * 30;
    }
    return {
      year: year,
      month: month,
      day: day,
      hour: this.gregorianDate.getHours(),
      minute: this.gregorianDate.getMinutes(),
      second: this.gregorianDate.getSeconds(),
    };
  }
  jalaliToJulian(year, month, day) {
    const base = year - (year >= 0 ? 474 : 473);
    const epbase = 474 + (base % 2820);
    return (
      day +
      (month <= 7 ? (month - 1) * 31 : (month - 1) * 30 + 6) +
      Math.floor((epbase * 682 - 110) / 2816) +
      (epbase - 1) * 365 +
      Math.floor(base / 2820) * 1029983 +
      1948320.5
    );
  }
  static getCurrentJalali() {
    const pd = new PersianDate();
    return pd.jalaliDate;
  }
  format(format = "YYYY/MM/DD") {
    const j = this.jalaliDate;
    const monthNames = [
      "فروردین",
      "اردیبهشت",
      "خرداد",
      "تیر",
      "مرداد",
      "شهریور",
      "مهر",
      "آبان",
      "آذر",
      "دی",
      "بهمن",
      "اسفند",
    ];
    return format
      .replace("YYYY", j.year.toString())
      .replace("YY", (j.year % 100).toString().padStart(2, "0"))
      .replace("MM", j.month.toString().padStart(2, "0"))
      .replace("M", j.month.toString())
      .replace("MMMM", monthNames[j.month - 1])
      .replace("DD", j.day.toString().padStart(2, "0"))
      .replace("D", j.day.toString());
  }
  toPersianString() {
    const j = this.jalaliDate;
    const monthNames = [
      "فروردین",
      "اردیبهشت",
      "خرداد",
      "تیر",
      "مرداد",
      "شهریور",
      "مهر",
      "آبان",
      "آذر",
      "دی",
      "بهمن",
      "اسفند",
    ];
    return `${j.day} ${monthNames[j.month - 1]} ${j.year}`;
  }
}
export function getCurrentJalali() {
  return new PersianDate().jalaliDate;
}
export function formatJalali(date, format = "YYYY/MM/DD") {
  return new PersianDate(date).format(format);
}
