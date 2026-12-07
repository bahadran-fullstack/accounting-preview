export async function cleanOldTransactions(db, cardId, cutoffDate) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("inventory_cards", "readwrite");
    const store = tx.objectStore("inventory_cards");

    const request = store.get(cardId);
    request.onsuccess = () => {
      const card = request.result;
      if (!card.rows) return resolve();

      // حذف تراکنش‌های قدیمی‌تر از cutoffDate
      card.rows = card.rows.filter(
        (row) => new Date(row.date) >= new Date(cutoffDate)
      );

      const updateReq = store.put(card);
      updateReq.onsuccess = () => resolve();
      updateReq.onerror = (e) => reject(e);
    };
    request.onerror = (e) => reject(e);
  });
}
