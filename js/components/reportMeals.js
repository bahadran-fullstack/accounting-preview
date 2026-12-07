import { openDatabase } from "../storage/indexeddb.js";
import { loadCardsList } from "../inventory/loadCardsList.js";
import { loadCard } from "../inventory/indexeddbHelpers.js";

export async function renderMealsReport(container, db) {
  const cards = await loadCardsList(db);
  const days = [
    "شنبه",
    "یکشنبه",
    "دوشنبه",
    "سه‌شنبه",
    "چهارشنبه",
    "پنج‌شنبه",
    "جمعه",
  ];
  const meals = ["صبحانه", "ناهار", "شام"];

  container.innerHTML = `
    <h2>گزارش تفکیکی وعده‌ها</h2>
    <table id="mealsReportTable">
      <thead>
        <tr>
          <th>روز</th>
          <th>وعده</th>
          <th>کالا</th>
          <th>مقدار مصرف</th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
  `;

  const tbody = container.querySelector("tbody");

  days.forEach((day) => {
    meals.forEach((meal) => {
      cards.forEach((card) => {
        // فرضیه: مقدار مصرف از تراکنش با سند MENU و توضیح شامل وعده و روز
        let consumed = 0;
        card.rows.forEach((t) => {
          if (
            t.doc === "MENU" &&
            t.desc.includes(meal) &&
            t.desc.includes(day)
          ) {
            consumed += t.out || 0;
          }
        });

        if (consumed > 0) {
          const tr = document.createElement("tr");
          tr.innerHTML = `
            <td>${day}</td>
            <td>${meal}</td>
            <td>${card.productName}</td>
            <td>${consumed.toFixed(3)}</td>
          `;
          tbody.appendChild(tr);
        }
      });
    });
  });
}
