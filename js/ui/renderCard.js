import { formatNumber } from "../utils/numberFormat.js";
import { recalcBalances } from "../inventory/calcBalance.js";
import { editRow } from "../inventory/editRow.js";
import { openDatabase } from "../storage/indexeddb.js";

export async function renderCard(card) {
  recalcBalances(card);

  const app = document.getElementById("app");

  let html = `<h2>کارت ${card.cardId}: ${card.productName}</h2>
    <table>
      <thead>
        <tr>
          <th>ردیف</th>
          <th>تاریخ</th>
          <th>شرح</th>
          <th>سند</th>
          <th>ورود</th>
          <th>خروج</th>
          <th>مانده</th>
        </tr>
      </thead>
      <tbody>`;

  card.rows.forEach((r, index) => {
    html += `<tr>
      <td>${index + 1}</td>
      <td contenteditable="true" data-field="date" data-index="${index}">${
      r.date
    }</td>
      <td contenteditable="true" data-field="desc" data-index="${index}">${
      r.desc
    }</td>
      <td contenteditable="true" data-field="doc" data-index="${index}">${
      r.doc
    }</td>
      <td contenteditable="true" data-field="in" data-index="${index}" class="in">${formatNumber(
      r.in
    )}</td>
      <td contenteditable="true" data-field="out" data-index="${index}" class="out">${formatNumber(
      r.out
    )}</td>
      <td class="balance">${formatNumber(r.balance)}</td>
    </tr>`;
  });

  html += `</tbody></table>`;
  app.innerHTML = html;

  // رویداد ذخیره تغییرات ردیف‌ها
  const db = await openDatabase();
  const editableCells = app.querySelectorAll('[contenteditable="true"]');
  editableCells.forEach((cell) => {
    cell.addEventListener("blur", async () => {
      const rowIndex = parseInt(cell.dataset.index);
      let value = cell.innerText;
      if (cell.dataset.field === "in" || cell.dataset.field === "out") {
        value = parseFloat(value.replace(/,/g, "")) || 0;
      }
      const updatedRow = { [cell.dataset.field]: value };
      await editRow(db, card.cardId, rowIndex, updatedRow);

      // بارگذاری و رندر مجدد کارت
      const updatedCard = await loadCard(db, card.cardId);
      renderCard(updatedCard);
    });
  });
}
