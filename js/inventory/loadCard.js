// بارگذاری کارت دلخواه (مثلاً کارت شماره 1)
export function loadCard(db, cardId = 1) {
  return new Promise((resolve) => {
    const tx = db.transaction("inventory_cards", "readonly");
    const store = tx.objectStore("inventory_cards");
    const request = store.get(cardId);

    request.onsuccess = () => resolve(request.result);
  });
}
