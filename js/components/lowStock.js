export function checkLowStock(cardData) {
  if (!cardData) return;
  const tbody = document.querySelector("table tbody");
  if (!tbody) return;

  Array.from(tbody.rows).forEach((row) => {
    const balance = parseFloat(
      row.querySelector(".balance").innerText.replace(",", "")
    );
    if (balance <= 50) {
      // هشدار کمبود موجودی
      row.classList.add("low-stock");
    }
  });
}
