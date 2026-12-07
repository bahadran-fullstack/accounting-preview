import { foodProducts } from "./data/foodProducts.js";
import { getTransactionsByProduct } from "./storage/indexeddb.js";

/* ابزارها */
const toFa = (n) => n.toString().replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);

const formatNumber = (n) =>
  toFa(
    Math.round(n)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  );

const todayFa = () => new Date().toLocaleDateString("fa-IR");

/* راه‌اندازی */
document.addEventListener("DOMContentLoaded", async () => {
  document.getElementById("dashboardDate").textContent = todayFa();

  let totalIn = 0,
    totalOut = 0;
  let allTransactions = [];

  for (const p of foodProducts) {
    const tx = (await getTransactionsByProduct(p.id)) || [];
    allTransactions.push(...tx.map((t) => ({ ...t, productName: p.name })));
  }

  allTransactions.forEach((t) =>
    t.type === "in" ? (totalIn += t.amount) : (totalOut += t.amount)
  );

  document.getElementById("kpiProducts").textContent = toFa(
    foodProducts.length
  );
  document.getElementById("kpiTransactions").textContent = toFa(
    allTransactions.length
  );
  document.getElementById("kpiIn").textContent = formatNumber(totalIn);
  document.getElementById("kpiOut").textContent = formatNumber(totalOut);
  document.getElementById("kpiStock").textContent = formatNumber(
    totalIn - totalOut
  );

  renderLastTransactions(allTransactions);
});

/* آخرین تراکنش‌ها */
const renderLastTransactions = (data) => {
  const tbody = document.getElementById("lastTransactions");
  tbody.innerHTML = "";

  data
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 10)
    .forEach((t) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${t.productName}</td>
        <td>${t.type === "in" ? "دریافتی" : "واگذاری"}</td>
        <td>${formatNumber(t.amount)}</td>
        <td>${todayFa()}</td>
      `;
      tbody.appendChild(tr);
    });
};
const drawMonthlyChart = (data) => {
  const canvas = document.getElementById("monthlyChart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const months = Array(12).fill(0);
  data.forEach((t) => {
    const m = new Date(t.createdAt).getMonth();
    months[m] += t.type === "in" ? t.amount : -t.amount;
  });

  const max = Math.max(...months.map(Math.abs)) || 1;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#2563eb";

  months.forEach((val, i) => {
    const barH = (Math.abs(val) / max) * (h - 30);
    ctx.fillRect(i * (w / 12) + 10, h - barH, 18, barH);
  });
};
drawMonthlyChart(allTransactions);
