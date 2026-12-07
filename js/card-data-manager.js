// js/card-data-manager.js - legacy adapter using the canonical catalogue
// Resolve names, units and opening balances from the single catalogue used by the interface.
async function getProductCatalogItem(cardNumber) {
  const { productCatalog } = await import("./data/productCatalog.js");
  return productCatalog.find((product) => Number(product.id) === Number(cardNumber)) || null;
}

class CardDataManager {
  constructor(cardId) {
    this.cardId = cardId;
    this.cardNumber = parseInt(cardId.replace("card_", ""));
    this.transactions = [];
    this.cardInfo = null;
    this.initialized = false;
    this.db = accountingDB; // دیتابیس جهانی
  }

  async initialize() {
    if (this.initialized) {
      console.log(`کارت ${this.cardId} از قبل initialize شده`);
      return this;
    }

    try {
      console.log(`در حال initialize کارت ${this.cardId}...`);

      // 1. مطمئن شو دیتابیس initialize شده
      if (!this.db || !this.db.db) {
        console.log("دیتابیس موجود نیست، در حال initialize...");
        await initializeDatabase();

        // اگر بازم دیتابیس null بود، خطا
        if (!accountingDB.db) {
          throw new Error("دیتابیس initialize نشد");
        }
        this.db = accountingDB;
      }

      console.log("دیتابیس OK:", this.db);

      // 2. بارگذاری اطلاعات کارت
      try {
        this.cardInfo = await this.db.getCard(this.cardId);
        console.log("اطلاعات کارت بارگذاری شد:", this.cardInfo);
      } catch (cardError) {
        console.log("کارت موجود نیست، ایجاد می‌کنم...", cardError);
        this.cardInfo = null;
      }

      // 3. اگر کارت وجود ندارد، ایجاد کن
      if (!this.cardInfo) {
        console.log("ایجاد کارت جدید...");
        await this.createDefaultCard();
        this.cardInfo = await this.db.getCard(this.cardId);
      }

      // 4. بارگذاری تراکنش‌ها
      try {
        this.transactions = await this.db.getTransactionsByCard(this.cardId);
        console.log(`تعداد تراکنش‌ها: ${this.transactions.length}`);
      } catch (txnError) {
        console.log("خطا در بارگذاری تراکنش‌ها:", txnError);
        this.transactions = [];
      }

      // 5. اگر تراکنشی نداریم، اولیه ایجاد کنیم
      if (this.transactions.length === 0) {
        console.log("ایجاد تراکنش اولیه...");
        await this.createInitialTransaction();
        this.transactions = await this.db.getTransactionsByCard(this.cardId);
      }

      this.initialized = true;
      console.log(`✅ کارت ${this.cardId} با موفقیت initialize شد`);
      console.log("اطلاعات کارت:", this.cardInfo);
      console.log("تعداد تراکنش‌ها:", this.transactions.length);

      return this;
    } catch (error) {
      console.error(`❌ خطا در initialize کارت ${this.cardId}:`, error);

      // حالت fallback: استفاده از localStorage
      console.log("استفاده از fallback (localStorage)...");
      await this.initializeFallback();

      this.initialized = true;
      return this;
    }
  }

  async createDefaultCard() {
    console.log(`ایجاد کارت پیش‌فرض برای ${this.cardId}`);

    // لیست محصولات از cards-list.html - اینجا باید محصول واقعی رو پیدا کنیم
    const productName = await this.getProductNameFromList(this.cardNumber);
    const productUnit = await this.getProductUnitFromList(this.cardNumber);

    const cardData = {
      id: this.cardId,
      cardNumber: this.cardNumber,
      productName: productName || `محصول شماره ${this.cardNumber}`,
      unit: productUnit || "عدد",
      productCode: `PRD-${this.cardNumber.toString().padStart(3, "0")}`,
      createdAt: new Date().toISOString(),
      lastUpdate: new Date().toISOString(),
    };

    console.log("ذخیره کارت:", cardData);
    await this.db.saveCard(cardData);
    return cardData;
  }

  async getProductNameFromList(cardNumber) {
    const product = await getProductCatalogItem(cardNumber);
    return product?.name || null;
  }

  async getProductUnitFromList(cardNumber) {
    const product = await getProductCatalogItem(cardNumber);
    return product?.unit || "عدد";
  }

  async createInitialTransaction() {
    console.log(`ایجاد تراکنش اولیه برای ${this.cardId}`);
    const product = await getProductCatalogItem(this.cardNumber);
    const openingStock = Number(product?.stock || 0);
    if (openingStock <= 0) return null;

    const initialTransaction = {
      cardId: this.cardId,
      productId: this.cardNumber,
      date: new Date().toISOString().slice(0, 10),
      documentNumber: `${this.cardId}/افتتاحیه`,
      section: "انبار اصلی",
      type: "in",
      amount: openingStock,
      description: `موجودی افتتاحیه ${product?.name || "کالا"}`,
    };

    return await this.db.saveTransaction(initialTransaction);
  }

  async saveNewTransaction(transactionData) {
    console.log("ذخیره تراکنش جدید:", transactionData);

    if (!transactionData.cardId) {
      transactionData.cardId = this.cardId;
    }

    if (!transactionData.date) {
      transactionData.date = new Date().toISOString();
    }

    const result = await this.db.saveTransaction(transactionData);
    console.log("تراکنش ذخیره شد، ID:", result);

    // به‌روزرسانی لیست
    this.transactions = await this.db.getTransactionsByCard(this.cardId);
    console.log("لیست تراکنش‌ها به‌روزرسانی شد:", this.transactions.length);

    // به‌روزرسانی تاریخ کارت
    await this.updateCardLastUpdate();

    return result;
  }

  async updateTransaction(transactionId, updatedData) {
    console.log(`آپدیت تراکنش ${transactionId}:`, updatedData);

    const result = await this.db.updateTransaction(transactionId, updatedData);

    // به‌روزرسانی لیست
    this.transactions = await this.db.getTransactionsByCard(this.cardId);
    await this.updateCardLastUpdate();

    return result;
  }

  async deleteTransaction(transactionId) {
    console.log(`حذف تراکنش ${transactionId}`);

    await this.db.deleteTransaction(transactionId);

    // به‌روزرسانی لیست
    this.transactions = await this.db.getTransactionsByCard(this.cardId);
    await this.updateCardLastUpdate();

    return true;
  }

  async updateCardLastUpdate() {
    if (this.cardInfo) {
      this.cardInfo.lastUpdate = new Date().toISOString();
      await this.db.saveCard(this.cardInfo);
    }
  }

  async getStatistics() {
    return await this.db.getCardStatistics(this.cardId);
  }

  // ============ FALLBACK SYSTEM ============
  async initializeFallback() {
    console.log("استفاده از سیستم fallback (localStorage)");

    // کلید localStorage
    const storageKey = `card_${this.cardId}`;
    const txnKey = `card_${this.cardId}_transactions`;

    // بارگذاری از localStorage
    try {
      const storedCard = localStorage.getItem(storageKey);
      const storedTxns = localStorage.getItem(txnKey);

      this.cardInfo = storedCard
        ? JSON.parse(storedCard)
        : await this.createDefaultCardForFallback();
      this.transactions = storedTxns ? JSON.parse(storedTxns) : [];

      // اگر تراکنش خالی است، اولیه ایجاد کن
      if (this.transactions.length === 0) {
        const initialTxn = await this.createInitialTransactionForFallback();
        this.transactions = initialTxn ? [initialTxn] : [];
        localStorage.setItem(txnKey, JSON.stringify(this.transactions));
      }

      console.log("Fallback initialized:", {
        cardInfo: this.cardInfo,
        transactions: this.transactions.length,
      });
    } catch (error) {
      console.error("خطا در fallback:", error);

      // آخرین چاره: مقادیر پیش‌فرض
      this.cardInfo = await this.createDefaultCardForFallback();
      const opening = await this.createInitialTransactionForFallback();
      this.transactions = opening ? [opening] : [];
    }
  }

  async createDefaultCardForFallback() {
    const product = await getProductCatalogItem(this.cardNumber);
    return {
      id: this.cardId,
      cardNumber: this.cardNumber,
      productName: product?.name || `محصول شماره ${this.cardNumber}`,
      unit: product?.unit || "عدد",
      productCode: `PRD-${this.cardNumber.toString().padStart(3, "0")}`,
      createdAt: new Date().toISOString(),
      lastUpdate: new Date().toISOString(),
    };
  }

  async createInitialTransactionForFallback() {
    const product = await getProductCatalogItem(this.cardNumber);
    const openingStock = Number(product?.stock || 0);
    if (openingStock <= 0) return null;
    return {
      id: Date.now(),
      cardId: this.cardId,
      productId: this.cardNumber,
      date: new Date().toISOString().slice(0, 10),
      documentNumber: `${this.cardId}/افتتاحیه`,
      section: "انبار اصلی",
      type: "in",
      amount: openingStock,
      description: `موجودی افتتاحیه ${product?.name || "کالا"}`,
      created: new Date().toISOString(),
    };
  }

  async saveTransactionFallback(transactionData) {
    const txnKey = `card_${this.cardId}_transactions`;
    const newTransaction = {
      id: Date.now(),
      ...transactionData,
      cardId: this.cardId,
      date: transactionData.date || new Date().toISOString(),
      created: new Date().toISOString(),
    };

    this.transactions.push(newTransaction);
    localStorage.setItem(txnKey, JSON.stringify(this.transactions));

    // به‌روزرسانی تاریخ کارت
    const storageKey = `card_${this.cardId}`;
    this.cardInfo.lastUpdate = new Date().toISOString();
    localStorage.setItem(storageKey, JSON.stringify(this.cardInfo));

    return newTransaction.id;
  }
}
