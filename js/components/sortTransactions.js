export function sortTransactions(cardData, key = "date", order = "asc") {
  if (!cardData?.transactions) return [];
  return cardData.transactions.sort((a, b) => {
    let valA = a[key],
      valB = b[key];
    if (key === "date") {
      valA = new Date(a.date);
      valB = new Date(b.date);
    }
    if (order === "asc") return valA - valB;
    else return valB - valA;
  });
}
