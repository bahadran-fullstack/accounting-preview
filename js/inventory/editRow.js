export async function editRow(db, cardId, rowIndex, updatedRow) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("inventory_cards", "readwrite");
    const store = tx.objectStore("inventory_cards");

    const request = store.get(cardId);
    request.onsuccess = () => {
      const card = request.result;
      if (!card.rows || !card.rows[rowIndex]) return reject("ردیف موجود نیست");

      // ویرایش ردیف مشخص
      card.rows[rowIndex] = {
        ...card.rows[rowIndex],
        ...updatedRow,
      };

      // ذخیره کارت
      const updateReq = store.put(card);
      updateReq.onsuccess = () => resolve(card);
      updateReq.onerror = (e) => reject(e);
    };
    request.onerror = (e) => reject(e);
  });
}
