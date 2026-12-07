// js/card.js — نسخه پایدار، آفلاین، حسابداری‌محور
import { foodProducts } from "./data/foodProducts.js";
import {
  getTransactionsByProduct,
  addTransaction,
  updateTransaction,
  deleteTransaction,
} from "./storage/indexeddb.js";

// ================= ابزارهای عمومی =================
const toFa = (str) => str.toString().replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);

const formatNumber = (num) => {
  if (!num) return "-";
  let n = Math.floor(Number(num)); // حذف اعشار
  return toFa(n.toLocaleString("fa-IR")); // جداکننده سه‌رقمی فارسی
};

const todayFa = () =>
  new Date().toLocaleDateString("fa-IR", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });

// ================= متغیرها =================
let currentCardId = null;
let productData = null;
let transactions = [];
let editingId = null;

let currentPage = 1;
const rowsPerPage = 10;

// ================= راه‌اندازی =================
const getCardId = () =>
  parseInt(location.pathname.split("/").pop().replace(".html", "")) || 1;

document.addEventListener("DOMContentLoaded", async () => {
  currentCardId = getCardId();

  productData = foodProducts.find((p) => p.id === currentCardId) || {
    id: currentCardId,
    name: `محصول ${currentCardId}`,
    category: "نامشخص",
    unit: "کیلوگرم",
    initialStock: 0,
  };

  await loadTransactions();

  if (!transactions.length) {
    await createInitialTransaction();
    await loadTransactions();
  }

  renderPage();
  setupEvents();
});

// ================= داده =================
const loadTransactions = async () => {
  transactions = (await getTransactionsByProduct(currentCardId)) || [];
  transactions.sort(
    (a, b) => new Date(a.date || a.createdAt) - new Date(b.date || b.createdAt)
  );
};

const createInitialTransaction = async () => {
  const init = {
    id: Date.now(),
    productId: currentCardId,
    type: "in",
    amount: productData.initialStock || 0,
    date: todayFa(),
    documentNumber: "اولیه",
    section: "انبار اصلی",
    description: "موجودی اولیه",
    confirmed: true,
    createdAt: new Date().toISOString(),
  };
  await addTransaction(init);
};

// ================= محاسبات =================
const getBalance = () =>
  transactions.reduce(
    (sum, t) => sum + (t.type === "in" ? t.amount : -t.amount),
    0
  );

// ================= رندر =================
const renderPage = () => {
  updateHeader();
  updateStats();
  renderTable();
  updatePagination();
};

const updateHeader = () => {
  document.getElementById("productCategory").textContent = productData.category;
  document.getElementById("productUnit").textContent = productData.unit;
  document.getElementById("productCode").textContent =
    "PRD-" + toFa(String(currentCardId).padStart(3, "0"));
  document.getElementById("lastUpdateDate").textContent = todayFa();
  const dateEl = document.getElementById("page-hero-date") || document.getElementById("date-display");
  if (dateEl) dateEl.textContent = todayFa();
};

const updateStats = () => {
  let totalIn = 0,
    totalOut = 0;
  transactions.forEach((t) =>
    t.type === "in" ? (totalIn += t.amount) : (totalOut += t.amount)
  );

  document.getElementById("currentStockDisplay").textContent = formatNumber(
    totalIn - totalOut
  );
  document.getElementById("totalReceivedDisplay").textContent =
    formatNumber(totalIn);
  document.getElementById("totalIssuedDisplay").textContent =
    formatNumber(totalOut);
  document.getElementById("transactionsCountDisplay").textContent = toFa(
    transactions.length
  );
};

const renderTable = () => {
  const tbody = document.getElementById("transactionsTableBody");
  tbody.innerHTML = "";

  const start = (currentPage - 1) * rowsPerPage;
  const pageItems = transactions.slice(start, start + rowsPerPage);

  let balance = 0;

  pageItems.forEach((t, i) => {
    balance += t.type === "in" ? t.amount : -t.amount;

    const tr = document.createElement("tr");
    tr.className = t.type === "in" ? "row-in" : "row-out";

    tr.innerHTML = `
      <td>${toFa(start + i + 1)}</td>
      <td>${t.date || todayFa()}</td>
      <td>${t.documentNumber}</td>
      <td>${t.section}</td>
      <td>${t.type === "in" ? formatNumber(t.amount) : "-"}</td>
      <td>${t.type === "out" ? formatNumber(t.amount) : "-"}</td>
      <td><strong>${formatNumber(balance)}</strong></td>
      <td>${t.description || "-"}</td>
      <td>
        ${
          t.confirmed
            ? `<span class="confirmed-badge">✔ تایید شد</span>`
            : `
          <button onclick="editTransaction(${t.id})" class="edit-btn">ویرایش</button>
          <button onclick="deleteTransactionConfirm(${t.id})" class="delete-btn">حذف</button>
          <button onclick="confirmTransaction(${t.id})" class="confirm-btn">تایید</button>`
        }
      </td>
    `;
    tbody.appendChild(tr);
  });
};

// ================= صفحه‌بندی =================
const updatePagination = () => {
  const totalPages = Math.ceil(transactions.length / rowsPerPage);
  document.getElementById("pageInfo")?.remove();

  const div = document.createElement("div");
  div.id = "pageInfo";
  div.style.textAlign = "center";
  div.style.marginTop = "10px";
  div.textContent = `صفحه ${toFa(currentPage)} از ${toFa(totalPages)}`;

  document.querySelector(".table-container").appendChild(div);
};

window.nextPage = () => {
  if (currentPage * rowsPerPage < transactions.length) {
    currentPage++;
    renderPage();
  }
};
window.prevPage = () => {
  if (currentPage > 1) {
    currentPage--;
    renderPage();
  }
};

// ================= فرم =================
window.showTransactionForm = (t = null) => {
  editingId = t?.id || null;
  document.getElementById("transactionForm").style.display = "block";
  document.getElementById("formTitle").textContent = t
    ? "ویرایش تراکنش"
    : "ثبت تراکنش جدید";

  document.getElementById("transactionDoc").value = t?.documentNumber || "";
  document.getElementById("transactionSection").value =
    t?.section || "انبار اصلی";
  document.getElementById("transactionType").value =
    t?.type === "out" ? "واگذاری" : "دریافتی";
  document.getElementById("transactionAmount").value = t?.amount || "";
  document.getElementById("transactionDesc").value = t?.description || "";
};

window.hideTransactionForm = () => {
  document.getElementById("transactionForm").style.display = "none";
  editingId = null;
};

window.saveTransaction = async () => {
  const type =
    document.getElementById("transactionType").value === "دریافتی"
      ? "in"
      : "out";
  const amount = Number(document.getElementById("transactionAmount").value);

  if (type === "out" && amount > getBalance()) {
    alert("موجودی کافی نیست");
    return;
  }

  const data = {
    id: editingId || Date.now(),
    productId: currentCardId,
    type,
    amount,
    date: todayFa(),
    documentNumber: document.getElementById("transactionDoc").value,
    section: document.getElementById("transactionSection").value,
    description: document.getElementById("transactionDesc").value,
    confirmed: false,
    createdAt: new Date().toISOString(),
  };

  editingId ? await updateTransaction(data) : await addTransaction(data);

  await loadTransactions();
  hideTransactionForm();
  renderPage();
};

window.editTransaction = (id) =>
  showTransactionForm(transactions.find((t) => t.id === id));

window.deleteTransactionConfirm = async (id) => {
  if (confirm("حذف شود؟")) {
    await deleteTransaction(id);
    await loadTransactions();
    renderPage();
  }
};

window.confirmTransaction = async (id) => {
  if (!confirm("تراکنش تایید شود؟")) return;
  const t = transactions.find((x) => x.id === id);
  t.confirmed = true;
  await updateTransaction(t);
  renderPage();
};

// ================= رویدادها =================
const setupEvents = () => {
  document
    .getElementById("newTransactionBtn")
    .addEventListener("click", () => showTransactionForm());
  document
    .getElementById("saveTransactionBtn")
    .addEventListener("click", saveTransaction);
  document
    .getElementById("cancelFormBtn")
    .addEventListener("click", hideTransactionForm);
  document
    .getElementById("closeFormBtn")
    .addEventListener("click", hideTransactionForm);
};

// ================= گزارش ماهانه =================
const getMonthlyReport = () => {
  const now = new Date();
  const m = now.getMonth();
  const y = now.getFullYear();

  let inSum = 0,
    outSum = 0;

  transactions.forEach((t) => {
    const d = new Date(t.createdAt);
    if (d.getMonth() === m && d.getFullYear() === y) {
      t.type === "in" ? (inSum += t.amount) : (outSum += t.amount);
    }
  });

  return {
    received: inSum,
    issued: outSum,
    balance: inSum - outSum,
  };
};

// ================= فیلتر تاریخ =================
window.applyDateFilter = () => {
  const from = document.getElementById("fromDate").value;
  const to = document.getElementById("toDate").value;

  if (!from || !to) return alert("بازه تاریخ را کامل انتخاب کنید");

  const f = new Date(from);
  const t = new Date(to);

  const filtered = transactions.filter((tx) => {
    const d = new Date(tx.createdAt);
    return d >= f && d <= t;
  });

  transactions = filtered;
  currentPage = 1;
  renderPage();
};

// ================= سطح دسترسی =================
import { getRole } from "./access.js";
const role = getRole();

if (role !== "admin") {
  document.querySelectorAll(".delete-btn").forEach((b) => b.remove());
}
