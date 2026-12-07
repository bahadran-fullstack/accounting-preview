// js/components/inventoryCard.js
import { PersianDate } from "./PersianDate.js";
import { formatNumber } from "../utils/formatters.js";

export async function renderInventoryCard(container, db, cardId) {
  try {
    const card = await loadCardFromDB(db, cardId);
    const transactions = card.transactions || [];
    const finalBalance = calculateFinalBalance(transactions);

    container.innerHTML = `
            <div class="card-detail-view">
                <div class="card-header">
                    <div class="card-header-main">
                        <button class="btn-back" onclick="window.history.back()">
                            <i class="fas fa-arrow-right"></i> بازگشت
                        </button>
                        <h2 class="card-title">
                            <i class="fas fa-file-invoice"></i>
                            کارت حسابداری شماره ${cardId}
                        </h2>
                        <div class="card-actions">
                            <button class="btn-action btn-print" onclick="printCard(${cardId})">
                                <i class="fas fa-print"></i> پرینت
                            </button>
                            <button class="btn-action btn-add" onclick="addTransaction(${cardId})">
                                <i class="fas fa-plus"></i> تراکنش جدید
                            </button>
                        </div>
                    </div>
                    
                    <div class="card-info">
                        <div class="info-item">
                            <span class="info-label">نام کالا:</span>
                            <span class="info-value">${
                              card.productName || "کالای " + cardId
                            }</span>
                        </div>
                        <div class="info-item">
                            <span class="info-label">واحد اندازه‌گیری:</span>
                            <span class="info-value">کیلوگرم (کیلو)</span>
                        </div>
                        <div class="info-item">
                            <span class="info-label">موجودی فعلی:</span>
                            <span class="info-value balance-final">${formatNumber(
                              finalBalance
                            )}</span>
                        </div>
                        <div class="info-item">
                            <span class="info-label">آخرین تراکنش:</span>
                            <span class="info-value">${getLastTransactionDate(
                              transactions
                            )}</span>
                        </div>
                    </div>
                </div>
                
                <div class="transactions-section">
                    <div class="section-header">
                        <h3><i class="fas fa-exchange-alt"></i> گردش حساب</h3>
                        <div class="table-controls">
                            <input type="text" class="search-transactions" placeholder="جستجو در تراکنش‌ها...">
                            <button class="btn-refresh" onclick="refreshCard(${cardId})">
                                <i class="fas fa-sync-alt"></i>
                            </button>
                        </div>
                    </div>
                    
                    <div class="table-container">
                        <table class="transactions-table">
                            <thead>
                                <tr>
                                    <th width="50">ردیف</th>
                                    <th width="120">تاریخ</th>
                                    <th>شرح عملیات</th>
                                    <th width="100">شماره مدرک</th>
                                    <th width="120">خریداری/دریافتی</th>
                                    <th width="120">واگذاری</th>
                                    <th width="120">مانده</th>
                                    <th width="80">عملیات</th>
                                </tr>
                            </thead>
                            <tbody id="transactions-body">
                                ${renderTransactionsTable(transactions)}
                            </tbody>
                            <tfoot>
                                <tr class="table-footer">
                                    <td colspan="4" class="footer-label">جمع کل / مانده نهایی</td>
                                    <td class="total-in">${formatNumber(
                                      calculateTotalIn(transactions)
                                    )}</td>
                                    <td class="total-out">${formatNumber(
                                      calculateTotalOut(transactions)
                                    )}</td>
                                    <td class="final-balance" colspan="2">${formatNumber(
                                      finalBalance
                                    )}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    
                    <div class="table-stats">
                        <div class="stat-item">
                            <i class="fas fa-arrow-down stat-icon in"></i>
                            <span class="stat-label">کل خریداری:</span>
                            <span class="stat-value">${formatNumber(
                              calculateTotalIn(transactions)
                            )} کیلو</span>
                        </div>
                        <div class="stat-item">
                            <i class="fas fa-arrow-up stat-icon out"></i>
                            <span class="stat-label">کل واگذاری:</span>
                            <span class="stat-value">${formatNumber(
                              calculateTotalOut(transactions)
                            )} کیلو</span>
                        </div>
                        <div class="stat-item">
                            <i class="fas fa-list-ol stat-icon balance"></i>
                            <span class="stat-label">تعداد تراکنش:</span>
                            <span class="stat-value">${
                              transactions.length
                            } مورد</span>
                        </div>
                    </div>
                </div>
                
                <div class="card-toolbar">
                    <button class="toolbar-btn" onclick="exportToExcel(${cardId})">
                        <i class="fas fa-file-excel"></i> خروجی Excel
                    </button>
                    <button class="toolbar-btn" onclick="showCardHistory(${cardId})">
                        <i class="fas fa-history"></i> تاریخچه
                    </button>
                    <button class="toolbar-btn" onclick="adjustStock(${cardId})">
                        <i class="fas fa-adjust"></i> تعدیل موجودی
                    </button>
                    <button class="toolbar-btn btn-danger" onclick="archiveCard(${cardId})">
                        <i class="fas fa-archive"></i> آرشیو کارت
                    </button>
                </div>
            </div>
        `;

    setupSearchTransactions();
    window.currentCardId = cardId;
  } catch (error) {
    container.innerHTML = `
            <div class="error-message">
                <i class="fas fa-exclamation-circle"></i>
                <h3>خطا در بارگذاری کارت حسابداری</h3>
                <p>${error.message}</p>
                <button class="btn btn-primary" onclick="location.reload()">
                    <i class="fas fa-redo"></i> تلاش مجدد
                </button>
            </div>
        `;
  }
}

// توابع کمکی (بدون تغییر)
async function loadCardFromDB(db, cardId) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["inventory_cards"], "readonly");
    const store = transaction.objectStore("inventory_cards");
    const request = store.get(parseInt(cardId));

    request.onsuccess = () => {
      const card = request.result;
      if (card) {
        if (!card.transactions) card.transactions = [];
        resolve(card);
      } else {
        const newCard = {
          id: parseInt(cardId),
          productName: `کالای شماره ${cardId}`,
          unit: "کیلوگرم",
          transactions: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        const tx = db.transaction(["inventory_cards"], "readwrite");
        const store = tx.objectStore("inventory_cards");
        store.put(newCard);

        tx.oncomplete = () => resolve(newCard);
        tx.onerror = (e) => reject(e);
      }
    };

    request.onerror = (e) => reject(e);
  });
}

function renderTransactionsTable(transactions) {
  if (transactions.length === 0) {
    return `
            <tr class="no-data">
                <td colspan="8">
                    <div class="empty-state">
                        <i class="fas fa-clipboard-list"></i>
                        <p>هیچ تراکنشی ثبت نشده است</p>
                        <button class="btn btn-primary" onclick="addTransaction(${window.currentCardId})">
                            افزودن اولین تراکنش
                        </button>
                    </div>
                </td>
            </tr>
        `;
  }

  let html = "";
  let runningBalance = 0;

  transactions.forEach((trans, index) => {
    runningBalance += (trans.in || 0) - (trans.out || 0);

    html += `
            <tr class="transaction-row" data-id="${trans.id || index}">
                <td class="row-number">${index + 1}</td>
                <td class="transaction-date">
                    ${
                      trans.date
                        ? new PersianDate(new Date(trans.date)).format(
                            "YYYY/MM/DD"
                          )
                        : "---"
                    }
                </td>
                <td class="transaction-desc">${trans.description || "---"}</td>
                <td class="transaction-doc">${
                  trans.documentNumber || "---"
                }</td>
                <td class="transaction-in ${trans.in ? "has-value" : ""}">
                    ${trans.in ? formatNumber(trans.in) : "---"}
                </td>
                <td class="transaction-out ${trans.out ? "has-value" : ""}">
                    ${trans.out ? formatNumber(trans.out) : "---"}
                </td>
                <td class="transaction-balance">${formatNumber(
                  runningBalance
                )}</td>
                <td class="transaction-actions">
                    <button class="btn-icon btn-edit" onclick="editTransaction(${
                      window.currentCardId
                    }, ${index})">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon btn-delete" onclick="deleteTransaction(${
                      window.currentCardId
                    }, ${index})">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
  });

  return html;
}

function calculateFinalBalance(transactions) {
  return transactions.reduce(
    (balance, trans) => balance + (trans.in || 0) - (trans.out || 0),
    0
  );
}

function calculateTotalIn(transactions) {
  return transactions.reduce((total, trans) => total + (trans.in || 0), 0);
}

function calculateTotalOut(transactions) {
  return transactions.reduce((total, trans) => total + (trans.out || 0), 0);
}

function getLastTransactionDate(transactions) {
  if (transactions.length === 0) return "---";
  const lastTrans = transactions[transactions.length - 1];
  return lastTrans.date
    ? new PersianDate(new Date(lastTrans.date)).format("YYYY/MM/DD")
    : "---";
}

function setupSearchTransactions() {
  const searchInput = document.querySelector(".search-transactions");
  if (searchInput) {
    searchInput.addEventListener("input", function () {
      const searchTerm = this.value.toLowerCase();
      document.querySelectorAll(".transaction-row").forEach((row) => {
        const desc = row
          .querySelector(".transaction-desc")
          .textContent.toLowerCase();
        const doc = row
          .querySelector(".transaction-doc")
          .textContent.toLowerCase();
        const date = row
          .querySelector(".transaction-date")
          .textContent.toLowerCase();
        row.style.display =
          desc.includes(searchTerm) ||
          doc.includes(searchTerm) ||
          date.includes(searchTerm)
            ? ""
            : "none";
      });
    });
  }
}

// توابع عمومی
window.addTransaction = function (cardId) {
  window.transactionManager?.showAddModal(cardId);
};

window.editTransaction = function (cardId, index) {
  window.transactionManager?.showEditModal(cardId, index);
};

window.deleteTransaction = function (cardId, index) {
  if (confirm(`آیا از حذف تراکنش شماره ${index + 1} اطمینان دارید؟`)) {
    window.transactionManager?.deleteTransaction(cardId, index);
  }
};

window.refreshCard = function (cardId) {
  location.reload();
};

window.printCard = function (cardId) {
  window.print();
};

window.exportToExcel = function (cardId) {
  alert(`خروجی Excel کارت ${cardId} - در نسخه بعدی`);
};

window.adjustStock = function (cardId) {
  alert(`تعدیل موجودی کارت ${cardId} - در نسخه بعدی`);
};

window.archiveCard = function (cardId) {
  if (confirm(`آیا از آرشیو کردن کارت شماره ${cardId} اطمینان دارید؟`)) {
    alert(`کارت ${cardId} آرشیو شد`);
    window.history.back();
  }
};
