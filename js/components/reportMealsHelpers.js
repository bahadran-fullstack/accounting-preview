import { saveMealTransaction } from "../inventory/indexeddbHelpers.js";

export function enableMealTableEditing(db) {
  const table = document.getElementById("mealsReportTable");
  if (!table) return;

  table.querySelectorAll("tbody td").forEach((td) => {
    td.setAttribute("contenteditable", "true");
    td.addEventListener("blur", async () => {
      const tr = td.parentElement;
      const day = tr.children[0].innerText;
      const meal = tr.children[1].innerText;
      const product = tr.children[2].innerText;
      const value = parseFloat(td.innerText.replace(",", "")) || 0;
      await saveMealTransaction(db, { day, meal, product, value });
    });
  });
}

export function setupPrintExcelPDF(tableId) {
  const table = document.getElementById(tableId);
  if (!table) return;

  const btn = document.createElement("button");
  btn.innerText = "پرینت / PDF / Excel";
  btn.classList.add("mb-3");
  table.parentElement.insertBefore(btn, table);

  btn.addEventListener("click", () => {
    // پرینت
    window.print();

    // Excel
    const wb = XLSX.utils.table_to_book(table, { sheet: "گزارش وعده‌ها" });
    XLSX.writeFile(wb, "MealsReport.xlsx");

    // PDF با قالب‌بندی ساده و راست‌چین
    const pdfContent = table.outerHTML;
    const w = window.open("", "_blank");
    w.document.write(`
      <html dir="rtl">
      <head><meta charset="UTF-8"><title>PDF گزارش</title></head>
      <body style="font-family: 'Vazir', sans-serif;">${pdfContent}</body>
      </html>
    `);
    w.print();
  });
}
