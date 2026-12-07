export async function createInventoryCards(db) {
  const productTx = db.transaction("products", "readonly");
  const products = productTx.objectStore("products");

  const cardTx = db.transaction("inventory_cards", "readwrite");
  const cards = cardTx.objectStore("inventory_cards");

  let cardId = 1;

  const request = products.openCursor();

  request.onsuccess = (e) => {
    const cursor = e.target.result;
    if (cursor) {
      const product = cursor.value;

      cards.put({
        cardId,
        productId: product.id,
        unit: product.unit,
        rows: [
          {
            date: "موجودی اولیه",
            desc: "ثبت موجودی اولیه",
            doc: "-",
            in: null,
            out: null,
            balance: 0,
          },
        ],
        currentBalance: 0,
      });

      cardId++;
      cursor.continue();
    }
  };
}
