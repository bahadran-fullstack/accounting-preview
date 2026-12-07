// js/modules/TransactionManager.js
import { PersianDate } from "../components/PersianDate.js";
import { formatNumber } from "../utils/formatters.js";

export class TransactionManager {
  constructor(db) {
    this.db = db;
    this.currentCardId = null;
    this.currentTransactionIndex = null;
  }

  // نمایش مودال افزودن تراکنش
  showAddModal(cardId) {
    this.currentCardId = cardId;
    this.currentTransactionIndex = null;

    const modalHTML = `
            <div class="modal-overlay" id="transaction-modal">
                <div class="modal-content">
                    <div class="modal-header">
                        <h3 class="modal-title">
                            <i class="fas fa-plus-circle"></i>
                            افزودن تراکنش جدید
                        </h3>
                        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">
                            &times;
                        </button>
                    </div>
                    
                    <div class="modal-body">
                        <form id="transaction-form">
                            <div class="form-row">
                                <div class="form-group">
                                    <label class="form-label required">تاریخ تراکنش</label>
                                    <input type="date" id="trans-date" class="form-input" required 
                                           value="${
                                             new Date()
                                               .toISOString()
                                               .split("T")[0]
                                           }">
                                </div>
                                
                                <div class="form-group">
                                    <label class="form-label required">شماره مدرک (فقط عدد)</label>
                                    <input type="text" id="trans-doc" class="form-input" required inputmode="numeric"
                                           placeholder="مثال: F001 یا S002">
                                </div>
                            </div>
                            
                            <div class="form-group">
                                <label class="form-label required">شرح عملیات</label>
                                <textarea id="trans-desc" class="form-textarea" required rows="3"
                                          placeholder="توضیح مختصر درباره تراکنش"></textarea>
                            </div>
                            
                            <div class="form-group">
                                <label class="form-label">مقادیر (کیلوگرم)</label>
                                <div class="amount-inputs">
                                    <div class="amount-group in">
                                        <label>خریداری / دریافتی</label>
                                        <div class="input-with-unit">
                                            <input type="number" id="trans-in" class="form-input" 
                                                   step="0.001" min="0" placeholder="0.000">
                                            <span class="unit-badge">کیلو</span>
                                        </div>
                                    </div>
                                    
                                    <div class="amount-group out">
                                        <label>واگذاری / مصرف</label>
                                        <div class="input-with-unit">
                                            <input type="number" id="trans-out" class="form-input"
                                                   step="0.001" min="0" placeholder="0.000">
                                            <span class="unit-badge">کیلو</span>
                                        </div>
                                    </div>
                                </div>
                                <small class="form-hint">حداقل یکی از مقادیر باید وارد شود</small>
                            </div>
                            
                            <div class="form-group">
                                <label class="form-label">توضیحات اضافی</label>
                                <textarea id="trans-notes" class="form-textarea" rows="2"
                                          placeholder="توضیحات اختیاری"></textarea>
                            </div>
                        </form>
                    </div>
                    
                    <div class="modal-footer">
                        <button type="button" class="btn btn-outline" 
                                onclick="this.closest('.modal-overlay').remove()">
                            انصراف
                        </button>
                        <button type="button" class="btn btn-primary" id="save-transaction">
                            ذخیره تراکنش
                        </button>
                    </div>
                </div>
            </div>
        `;

    document.body.insertAdjacentHTML("beforeend", modalHTML);
    this.setupFormEvents();
  }

  // نمایش مودال ویرایش تراکنش
  async showEditModal(cardId, index) {
    this.currentCardId = cardId;
    this.currentTransactionIndex = index;

    try {
      const transaction = await this.getTransaction(cardId, index);

      const modalHTML = `
                <div class="modal-overlay" id="transaction-modal">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h3 class="modal-title">
                                <i class="fas fa-edit"></i>
                                ویرایش تراکنش
                            </h3>
                            <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">
                                &times;
                            </button>
                        </div>
                        
                        <div class="modal-body">
                            <form id="transaction-form">
                                <div class="form-row">
                                    <div class="form-group">
                                        <label class="form-label required">تاریخ تراکنش</label>
                                        <input type="date" id="trans-date" class="form-input" required 
                                               value="${
                                                 transaction.date
                                                   ? transaction.date.split(
                                                       "T"
                                                     )[0]
                                                   : new Date()
                                                       .toISOString()
                                                       .split("T")[0]
                                               }">
                                    </div>
                                    
                                    <div class="form-group">
                                        <label class="form-label required">شماره مدرک (فقط عدد)</label>
                                        <input type="text" id="trans-doc" class="form-input" required inputmode="numeric"
                                               value="${
                                                 transaction.documentNumber ||
                                                 ""
                                               }">
                                    </div>
                                </div>
                                
                                <div class="form-group">
                                    <label class="form-label required">شرح عملیات</label>
                                    <textarea id="trans-desc" class="form-textarea" required rows="3">${
                                      transaction.description || ""
                                    }</textarea>
                                </div>
                                
                                <div class="form-group">
                                    <label class="form-label">مقادیر (کیلوگرم)</label>
                                    <div class="amount-inputs">
                                        <div class="amount-group in">
                                            <label>خریداری / دریافتی</label>
                                            <div class="input-with-unit">
                                                <input type="number" id="trans-in" class="form-input" 
                                                       step="0.001" min="0" value="${
                                                         transaction.in || 0
                                                       }">
                                                <span class="unit-badge">کیلو</span>
                                            </div>
                                        </div>
                                        
                                        <div class="amount-group out">
                                            <label>واگذاری / مصرف</label>
                                            <div class="input-with-unit">
                                                <input type="number" id="trans-out" class="form-input"
                                                       step="0.001" min="0" value="${
                                                         transaction.out || 0
                                                       }">
                                                <span class="unit-badge">کیلو</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                
                                <div class="form-group">
                                    <label class="form-label">توضیحات اضافی</label>
                                    <textarea id="trans-notes" class="form-textarea" rows="2">${
                                      transaction.notes || ""
                                    }</textarea>
                                </div>
                            </form>
                        </div>
                        
                        <div class="modal-footer">
                            <button type="button" class="btn btn-danger" id="delete-transaction">
                                <i class="fas fa-trash"></i>
                                حذف
                            </button>
                            <button type="button" class="btn btn-outline" 
                                    onclick="this.closest('.modal-overlay').remove()">
                                انصراف
                            </button>
                            <button type="button" class="btn btn-primary" id="save-transaction">
                                به‌روزرسانی
                            </button>
                        </div>
                    </div>
                </div>
            `;

      document.body.insertAdjacentHTML("beforeend", modalHTML);
      this.setupFormEvents();
    } catch (error) {
      alert(`خطا در بارگذاری تراکنش: ${error.message}`);
    }
  }

  // تنظیم رویدادهای فرم
  setupFormEvents() {
    const saveBtn = document.getElementById("save-transaction");
    if (saveBtn) {
      saveBtn.addEventListener("click", () => this.saveTransaction());
    }

    const deleteBtn = document.getElementById("delete-transaction");
    if (deleteBtn) {
      deleteBtn.addEventListener("click", () => {
        if (confirm("آیا از حذف این تراکنش اطمینان دارید؟")) {
          this.deleteTransaction(
            this.currentCardId,
            this.currentTransactionIndex
          );
        }
      });
    }

    // استایل برای input با واحد
    const style = document.createElement("style");
    style.textContent = `
            .input-with-unit { position: relative; }
            .input-with-unit input { padding-left: 60px; }
            .unit-badge { position: absolute; left: 15px; top: 50%; transform: translateY(-50%); background: #f8f9fa; padding: 5px 10px; border-radius: 6px; color: #7f8c8d; font-size: 0.9rem; border: 1px solid #ddd; }
            .form-hint { display: block; margin-top: 8px; color: #95a5a6; font-size: 0.85rem; }
        `;
    document.head.appendChild(style);
  }

  // ذخیره تراکنش
  async saveTransaction() {
    try {
      const form = document.getElementById("transaction-form");
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const transaction = {
        date: document.getElementById("trans-date").value,
        documentNumber: document.getElementById("trans-doc").value.trim(),
        description: document.getElementById("trans-desc").value.trim(),
        in: parseFloat(document.getElementById("trans-in").value) || 0,
        out: parseFloat(document.getElementById("trans-out").value) || 0,
        notes: document.getElementById("trans-notes").value.trim(),
        createdAt: new Date().toISOString(),
      };

      // اعتبارسنجی
      if (transaction.in === 0 && transaction.out === 0) {
        alert("لطفاً حداقل یکی از مقادیر خریداری یا مصرف را وارد کنید");
        return;
      }

      if (this.currentTransactionIndex === null) {
        // افزودن تراکنش جدید
        await this.addTransaction(this.currentCardId, transaction);
        alert("تراکنش با موفقیت افزوده شد");
      } else {
        // ویرایش تراکنش موجود
        await this.updateTransaction(
          this.currentCardId,
          this.currentTransactionIndex,
          transaction
        );
        alert("تراکنش با موفقیت ویرایش شد");
      }

      // بستن مودال و رفرش
      document.getElementById("transaction-modal")?.remove();
      setTimeout(() => location.reload(), 300);
    } catch (error) {
      alert(`خطا در ذخیره تراکنش: ${error.message}`);
    }
  }

  // افزودن تراکنش به دیتابیس
  async addTransaction(cardId, transaction) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(["inventory_cards"], "readwrite");
      const store = tx.objectStore("inventory_cards");

      const request = store.get(parseInt(cardId));

      request.onsuccess = () => {
        const card = request.result;
        if (!card.transactions) card.transactions = [];

        // اضافه کردن ID منحصربه‌فرد
        transaction.id = Date.now();
        card.transactions.push(transaction);
        card.updatedAt = new Date().toISOString();

        const updateRequest = store.put(card);

        updateRequest.onsuccess = () => resolve();
        updateRequest.onerror = (e) => reject(e);
      };

      request.onerror = (e) => reject(e);
    });
  }

  // به‌روزرسانی تراکنش
  async updateTransaction(cardId, index, updatedTransaction) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(["inventory_cards"], "readwrite");
      const store = tx.objectStore("inventory_cards");

      const request = store.get(parseInt(cardId));

      request.onsuccess = () => {
        const card = request.result;
        if (card.transactions && card.transactions[index]) {
          // حفظ ID اصلی
          updatedTransaction.id = card.transactions[index].id;
          card.transactions[index] = updatedTransaction;
          card.updatedAt = new Date().toISOString();

          const updateRequest = store.put(card);

          updateRequest.onsuccess = () => resolve();
          updateRequest.onerror = (e) => reject(e);
        } else {
          reject(new Error("تراکنش یافت نشد"));
        }
      };

      request.onerror = (e) => reject(e);
    });
  }

  // حذف تراکنش
  async deleteTransaction(cardId, index) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(["inventory_cards"], "readwrite");
      const store = tx.objectStore("inventory_cards");

      const request = store.get(parseInt(cardId));

      request.onsuccess = () => {
        const card = request.result;
        if (card.transactions && card.transactions[index]) {
          card.transactions.splice(index, 1);
          card.updatedAt = new Date().toISOString();

          const updateRequest = store.put(card);

          updateRequest.onsuccess = () => {
            alert("تراکنش حذف شد");
            document.getElementById("transaction-modal")?.remove();
            setTimeout(() => location.reload(), 300);
            resolve();
          };

          updateRequest.onerror = (e) => reject(e);
        } else {
          reject(new Error("تراکنش یافت نشد"));
        }
      };

      request.onerror = (e) => reject(e);
    });
  }

  // دریافت تراکنش
  async getTransaction(cardId, index) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(["inventory_cards"], "readonly");
      const store = tx.objectStore("inventory_cards");

      const request = store.get(parseInt(cardId));

      request.onsuccess = () => {
        const card = request.result;
        if (card.transactions && card.transactions[index]) {
          resolve(card.transactions[index]);
        } else {
          reject(new Error("تراکنش یافت نشد"));
        }
      };

      request.onerror = (e) => reject(e);
    });
  }
}

// ایجاد instance جهانی
let transactionManager = null;

export function initTransactionManager(db) {
  transactionManager = new TransactionManager(db);
  window.transactionManager = transactionManager;
  return transactionManager;
}
