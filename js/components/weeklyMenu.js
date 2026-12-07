import { openDatabase } from "../storage/indexeddb.js";
import { loadCardsList } from "../inventory/loadCardsList.js";
import { addTransaction, loadCard } from "../inventory/indexeddbHelpers.js";
import { renderCard } from "./renderCard.js";

export async function renderWeeklyMenu(container, db) {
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
    <h2>ویرایش برنامه غذایی روزانه و هفتگی</h2>
    <table id="weeklyMenuTable">
      <thead>
        <tr>
          <th>روز</th>
          <th>وعده</th>
          <th>کالا</th>
          <th>مقدار</th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
    <button id="saveMenuBtn">ثبت تغییرات برنامه غذایی</button>
  `;

  const tbody = container.querySelector("tbody");

  days.forEach((day) => {
    meals.forEach((meal) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${day}</td>
        <td>${meal}</td>
        <td contenteditable="true"></td>
        <td contenteditable="true">1</td>
      `;
      tbody.appendChild(tr);
    });
  });

  document.getElementById("saveMenuBtn").addEventListener("click", async () => {
    for (const tr of tbody.children) {
      const productName = tr.children[2].innerText.trim();
      const amount = parseFloat(tr.children[3].innerText) || 0;
      if (!productName || amount <= 0) continue;

      const card = cards.find((c) => c.productName === productName);
      if (!card) continue;

      await addTransaction(db, card.cardId, {
        date: new Date().toLocaleDateString("fa-IR"),
        desc: `مصرف ${tr.children[1].innerText} روز ${tr.children[0].innerText}`,
        doc: "MENU",
        in: 0,
        out: amount,
      });

      const updatedCard = await loadCard(db, card.cardId);
      renderCard(updatedCard);
    }
    alert("برنامه غذایی ثبت شد و کارت‌ها بروزرسانی شدند");
  });
}
