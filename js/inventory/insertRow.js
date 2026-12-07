export async function insertRow(db, cardId, transaction, index) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("inventory_cards", "readwrite");
    const store = tx.objectStore("inventory_cards");

    const request = store.get(cardId);
    request.onsuccess = () => {
      const card = request.result;
      if (!card.rows) card.rows = [];

      // درج ردیف در محل مشخص
      card.rows.splice(index, 0, {
        date: transaction.date,
        desc: transaction.desc,
        doc: transaction.doc,
        in: transaction.in || 0,
        out: transaction.out || 0,
      });

      const updateReq = store.put(card);
      updateReq.onsuccess = () => resolve(card);
      updateReq.onerror = (e) => reject(e);
    };
    request.onerror = (e) => reject(e);
  });
}
