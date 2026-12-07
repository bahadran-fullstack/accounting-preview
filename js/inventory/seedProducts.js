import { initialProducts } from "./products.seed.js";

export async function seedProducts(db) {
  const tx = db.transaction("products", "readwrite");
  const store = tx.objectStore("products");

  let id = 1;

  for (const product of initialProducts) {
    await store.put({
      id,
      code: product.code,
      name: product.name,
      unit: product.unit,
      active: true,
    });
    id++;
  }

  return tx.complete;
}
