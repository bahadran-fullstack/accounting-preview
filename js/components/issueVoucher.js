import { openDatabase } from "../storage/indexeddb.js";
import { loadCardsList } from "../inventory/loadCardsList.js";
import { addTransaction, loadCard } from "../inventory/indexeddbHelpers.js";
import { renderCard } from "./renderCard.js";

// خروجی تابع ایجاد کامپوننت حواله
export async function renderIssueVoucher(container) {
  const db = await openDatabase();
  const cards = await loadCardsList(db);

  container.innerHTML = `
    <h2>حواله بر اساس برنامه غذایی</h2>
    <table id="voucherTable">
      <thead>
        <tr>
          <th>روز هفته</th>
          <th>وعده</th>
          <th>کالا</th>
          <th>مقدار</th>
          <th>یگان دریافت‌کننده</th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
    <button id="saveVoucherBtn">ثبت حواله</button>
  `;

  const tbody = container.querySelector("tbody");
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

  days.forEach((day) => {
    meals.forEach((meal) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${day}</td>
        <td>${meal}</td>
        <td contenteditable="true"></td>
        <td contenteditable="true">1</td>
        <td contenteditable="true"></td>
      `;
      tbody.appendChild(tr);
    });
  });

  // ثبت حواله‌ها
  document
    .getElementById("saveVoucherBtn")
    .addEventListener("click", async () => {
      for (const tr of tbody.children) {
        const productName = tr.children[2].innerText.trim();
        const amount = parseFloat(tr.children[3].innerText) || 0;
        if (!productName || amount <= 0) continue;

        const card = cards.find((c) => c.productName === productName);
        if (!card) continue;

        // افزودن تراکنش خروج
        await addTransaction(db, card.cardId, {
          date: new Date().toLocaleDateString("fa-IR"),
          desc: `حواله ${tr.children[1].innerText} روز ${tr.children[0].innerText}`,
          doc: `VCHR`,
          in: 0,
          out: amount,
        });

        // بروزرسانی کارت
        const updatedCard = await loadCard(db, card.cardId);
        renderCard(updatedCard);
      }
      alert("حواله‌ها ثبت و کارت‌ها بروزرسانی شدند");
    });
}
