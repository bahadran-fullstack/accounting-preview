// Compatibility adapter for legacy screens.
// It deliberately opens IndexedDB WITHOUT pinning an old version.
// The current shared storage module owns the schema migrations.
(function (global) {
  "use strict";

  const DB_NAME = "AccountingSystemDB";

  function asProductId(value) {
    if (Number.isFinite(Number(value)) && Number(value) > 0) return Number(value);
    const match = String(value || "").match(/(\d+)$/);
    return match ? Number(match[1]) : null;
  }

  function isVoided(row) {
    return Boolean(row.voided || row.status === "voided");
  }

  function activeBalance(rows) {
    return (rows || []).filter((row) => !isVoided(row)).reduce((sum, row) => {
      const amount = Number(row.amount) || 0;
      if (row.type === "in") return sum + amount;
      if (row.type === "out") return sum - amount;
      return sum + (Number(row.in) || 0) - (Number(row.out) || 0);
    }, 0);
  }

  class AccountingDatabase {
    constructor() {
      this.dbName = DB_NAME;
      this.db = null;
      this.opening = null;
    }

    async init() {
      if (this.db) return this.db;
      if (this.opening) return this.opening;

      const installSchema = (db, upgradeTransaction) => {
        if (!db.objectStoreNames.contains("products")) db.createObjectStore("products", { keyPath: "id" });
        if (!db.objectStoreNames.contains("cards")) db.createObjectStore("cards", { keyPath: "id" });
        if (!db.objectStoreNames.contains("vouchers")) {
          const vouchers = db.createObjectStore("vouchers", { keyPath: "id", autoIncrement: true });
          vouchers.createIndex("voucherNumber", "voucherNumber", { unique: true });
          vouchers.createIndex("date", "date", { unique: false });
          vouchers.createIndex("status", "status", { unique: false });
        }
        if (!db.objectStoreNames.contains("transactions")) db.createObjectStore("transactions", { keyPath: "id", autoIncrement: true });
        const products = upgradeTransaction.objectStore("products");
        if (!products.indexNames.contains("code")) products.createIndex("code", "code", { unique: false });
        const transactions = upgradeTransaction.objectStore("transactions");
        if (!transactions.indexNames.contains("productId")) transactions.createIndex("productId", "productId", { unique: false });
        if (!transactions.indexNames.contains("cardId")) transactions.createIndex("cardId", "cardId", { unique: false });
        if (!transactions.indexNames.contains("date")) transactions.createIndex("date", "date", { unique: false });
      };

      const hasSchema = (db) => {
        if (!db.objectStoreNames.contains("products") || !db.objectStoreNames.contains("cards") || !db.objectStoreNames.contains("transactions") || !db.objectStoreNames.contains("vouchers")) return false;
        const tx = db.transaction(["products", "transactions"], "readonly");
        return tx.objectStore("products").indexNames.contains("code") &&
          tx.objectStore("transactions").indexNames.contains("productId") &&
          tx.objectStore("transactions").indexNames.contains("cardId") &&
          tx.objectStore("transactions").indexNames.contains("date");
      };

      this.opening = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME);
        request.onupgradeneeded = (event) => installSchema(event.target.result, event.target.transaction);
        request.onerror = () => reject(request.error || new Error("بازکردن پایگاه داده ناموفق بود."));
        request.onblocked = () => reject(new Error("پایگاه داده در پنجره دیگری باز است."));
        request.onsuccess = () => {
          const existing = request.result;
          if (hasSchema(existing)) {
            this.db = existing;
            this.db.onversionchange = () => { this.db.close(); this.db = null; };
            resolve(this.db);
            return;
          }

          const nextVersion = existing.version + 1;
          existing.close();
          const upgrade = indexedDB.open(DB_NAME, nextVersion);
          upgrade.onupgradeneeded = (event) => installSchema(event.target.result, event.target.transaction);
          upgrade.onerror = () => reject(upgrade.error || new Error("ارتقای ساختار ذخیره‌سازی ناموفق بود."));
          upgrade.onblocked = () => reject(new Error("برای ارتقای پایگاه داده، صفحه‌های دیگر برنامه را ببندید."));
          upgrade.onsuccess = () => {
            this.db = upgrade.result;
            this.db.onversionchange = () => { this.db.close(); this.db = null; };
            resolve(this.db);
          };
        };
      }).finally(() => { this.opening = null; });

      return this.opening;
    }
    async ready() {
      return this.db || this.init();
    }

    async saveCard(cardData) {
      const db = await this.ready();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["cards"], "readwrite");
        const store = tx.objectStore("cards");
        const data = {
          ...cardData,
          id: cardData.id,
          lastUpdate: new Date().toISOString(),
          createdAt: cardData.createdAt || new Date().toISOString(),
        };
        store.put(data);
        tx.oncomplete = () => resolve(data.id);
        tx.onerror = () => reject(tx.error || new Error("ذخیره کارت ناموفق بود."));
        tx.onabort = () => reject(tx.error || new Error("ذخیره کارت لغو شد."));
      });
    }

    async getCard(cardId) {
      const db = await this.ready();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["cards"], "readonly");
        const request = tx.objectStore("cards").get(cardId);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
    }

    async getAllCards() {
      const db = await this.ready();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["cards"], "readonly");
        const request = tx.objectStore("cards").getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    }

    async saveTransaction(transactionData) {
      const storage = await import("./storage/indexeddb.js");
      const productId = asProductId(transactionData.productId ?? transactionData.cardId);
      let type = transactionData.type;
      let amount = Number(transactionData.amount);
      if (type !== "in" && type !== "out") {
        if ((Number(transactionData.in) || 0) > 0) { type = "in"; amount = Number(transactionData.in); }
        else if ((Number(transactionData.out) || 0) > 0) { type = "out"; amount = Number(transactionData.out); }
      }
      return storage.addTransaction({
        ...transactionData,
        productId,
        cardId: transactionData.cardId || `card_${productId}`,
        type,
        amount,
        date: transactionData.date || new Date().toISOString().slice(0, 10),
      });
    }

    async updateTransaction(transactionId, updatedData) {
      const storage = await import("./storage/indexeddb.js");
      const productId = asProductId(updatedData.productId ?? updatedData.cardId);
      return storage.updateTransaction(transactionId, { ...updatedData, productId });
    }

    async getTransactionsByCard(cardId, limit = 1000) {
      const storage = await import("./storage/indexeddb.js");
      const productId = asProductId(cardId);
      const rows = await storage.getTransactionsByProduct(productId);
      return rows
        .sort((a, b) => String(b.date || b.createdAt || "").localeCompare(String(a.date || a.createdAt || "")))
        .slice(0, limit);
    }

    // Legacy call retained, but records are voided instead of physically erased.
    async deleteTransaction(transactionId) {
      const storage = await import("./storage/indexeddb.js");
      return storage.deleteTransaction(transactionId);
    }

    async getCardStatistics(cardId) {
      const storage = await import("./storage/indexeddb.js");
      return storage.getCardStatistics(asProductId(cardId));
    }

    // Upsert only supplied rows. Never clear the whole product store from a legacy screen.
    async saveProducts(products) {
      const db = await this.ready();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["products"], "readwrite");
        const store = tx.objectStore("products");
        (products || []).forEach((product) => {
          store.put({ ...product, id: Number(product.id), updatedAt: new Date().toISOString() });
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error || new Error("ذخیره فهرست کالاها ناموفق بود."));
        tx.onabort = () => reject(tx.error || new Error("ذخیره فهرست لغو شد."));
      });
    }

    async getAllProducts() {
      const storage = await import("./storage/indexeddb.js");
      return storage.getAllProducts();
    }

    async getTotalTransactionCount() {
      const db = await this.ready();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["transactions"], "readonly");
        const request = tx.objectStore("transactions").count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }

    async getDatabaseSize() {
      if (!navigator.storage?.estimate) return { usage: "نامشخص", quota: "نامشخص" };
      try {
        const estimate = await navigator.storage.estimate();
        return {
          usage: `${(estimate.usage / 1048576).toFixed(2)} MB`,
          quota: `${(estimate.quota / 1048576).toFixed(2)} MB`,
          percentage: estimate.quota ? `${((estimate.usage / estimate.quota) * 100).toFixed(1)}%` : "نامشخص",
        };
      } catch (error) { return { usage: "نامشخص", quota: "نامشخص", error: error.message }; }
    }

    async clearDatabase() {
      throw new Error("پاک‌کردن کامل پایگاه داده از این نسخه غیرفعال شده است تا سوابق حسابداری ناخواسته حذف نشوند.");
    }

    async exportAllData() {
      const [cards, products, transactions, vouchers] = await Promise.all([
        this.getAllCards(), this.getAllProducts(), this.getAllTransactions(), this.getAllVouchers(),
      ]);
      return {
        version: "2.0",
        exportDate: new Date().toISOString(),
        stats: { totalCards: cards.length, totalProducts: products.length, totalTransactions: transactions.length, totalVouchers: vouchers.length },
        cards, products, transactions, vouchers,
      };
    }

    async getAllVouchers() {
      const db = await this.ready();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["vouchers"], "readonly");
        const request = tx.objectStore("vouchers").getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    }

    // Merge a validated backup atomically. Matching primary keys are updated; unrelated records remain.
    async restoreBackup(backupData) {
      if (!backupData || typeof backupData !== "object" || !backupData.version && !backupData.formatVersion ||
          !Array.isArray(backupData.cards) || !Array.isArray(backupData.products) || !Array.isArray(backupData.transactions)) {
        throw new Error("ساختار یا نسخه فایل پشتیبان معتبر نیست.");
      }
      const voucherRows = Array.isArray(backupData.vouchers) ? backupData.vouchers : [];
      const validCardId = (value) => (typeof value === "string" && value.trim() !== "") ||
        (Number.isSafeInteger(Number(value)) && Number(value) > 0);
      for (const product of backupData.products) {
        if (!product || !Number.isSafeInteger(Number(product.id)) || Number(product.id) <= 0 || !String(product.name || "").trim()) {
          throw new Error("فایل پشتیبان شامل کالای ناقص یا شناسه نامعتبر است.");
        }
      }
      for (const card of backupData.cards) {
        if (!card || !validCardId(card.id)) throw new Error("فایل پشتیبان شامل کارت با شناسه نامعتبر است.");
      }
      for (const row of backupData.transactions) {
        const legacyProductId = String(row?.cardId || "").match(/([0-9]+)$/)?.[1];
        const productId = Number(row?.productId ?? legacyProductId);
        if (!row || !Number.isSafeInteger(productId) || productId <= 0 ||
            !["in", "out"].includes(row.type) ||
            !Number.isFinite(Number(row.amount)) || Number(row.amount) <= 0) {
          throw new Error("فایل پشتیبان شامل گردش ناقص یا نامعتبر است؛ هیچ داده‌ای بازیابی نشد.");
        }
        if (row.id != null && (!Number.isSafeInteger(Number(row.id)) || Number(row.id) <= 0)) {
          throw new Error("شناسه یکی از گردش‌های فایل پشتیبان معتبر نیست.");
        }
      }
      for (const voucher of voucherRows) {
        if (!voucher || !Number.isSafeInteger(Number(voucher.id)) || Number(voucher.id) <= 0 ||
            !String(voucher.voucherNumber || "").trim() ||
            !["draft", "issued", "cancelled"].includes(voucher.status) || !Array.isArray(voucher.items)) {
          throw new Error("فایل پشتیبان شامل حواله ناقص یا نامعتبر است.");
        }
      }
      const db = await this.ready();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["products", "cards", "transactions", "vouchers"], "readwrite");
        const products = tx.objectStore("products"), cards = tx.objectStore("cards"), transactions = tx.objectStore("transactions"), vouchers = tx.objectStore("vouchers");
        let failure = null;
        try {
          backupData.products.forEach((row) => products.put({ ...row, id: Number(row.id) }));
          backupData.cards.forEach((row) => cards.put(row));
          backupData.transactions.forEach((row) => {
            const parsedCardId = String(row.cardId || "").match(/([0-9]+)$/)?.[1];
            const restored = { ...row, productId: Number(row.productId ?? parsedCardId) };
            if (row.id == null) transactions.add(restored);
            else transactions.put({ ...restored, id: Number(row.id) });
          });
          voucherRows.forEach((row) => vouchers.put({ ...row, id: Number(row.id) }));
        } catch (error) { failure = error; try { tx.abort(); } catch (_) {} }
        tx.oncomplete = () => resolve({ products: backupData.products.length, cards: backupData.cards.length, transactions: backupData.transactions.length, vouchers: voucherRows.length });
        tx.onerror = () => reject(failure || tx.error || new Error("بازیابی پشتیبان ناموفق بود."));
        tx.onabort = () => reject(failure || tx.error || new Error("بازیابی لغو شد؛ تغییرات نیمه‌کاره ثبت نشدند."));
      });
    }

    async getAllTransactions() {
      const db = await this.ready();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(["transactions"], "readonly");
        const request = tx.objectStore("transactions").getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    }
  }

  const accountingDB = new AccountingDatabase();
  global.AccountingDatabase = AccountingDatabase;
  global.accountingDB = accountingDB;
  global.initializeDatabase = async function initializeDatabase() {
    await accountingDB.init();
    return accountingDB;
  };
})(window);
