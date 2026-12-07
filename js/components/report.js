import { openDatabase } from "../storage/indexeddb.js";
import { loadCardsList } from "../inventory/loadCardsList.js";

export async function renderReport(container) {
  const db = await openDatabase();
  const cards = await loadCardsList(db);

  container.innerHTML = `
    <h2>گزارش مصرف هفتگی و ماهانه</h2>
    <label>از تاریخ:</label><input type="date" id="fromDate" />
    <label>تا تاریخ:</label><input type="date" id="toDate" />
    <button id="generateReportBtn">ایجاد گزارش</button>
    <button id="exportExcelBtn">خروجی Excel</button>
    <button id="exportPdfBtn">خروجی PDF</button>
    <canvas id="reportChart" style="margin-top:20px; max-height:300px;"></canvas>
    <table id="reportTable">
      <thead>
        <tr>
          <th>نام کالا</th>
          <th>واحد</th>
          <th>موجودی اول</th>
          <th>ورودی ماه</th>
          <th>کل موجودی</th>
          <th>خروج ماه</th>
          <th>موجودی آخر</th>
          <th>قیمت واحد</th>
          <th>ارزش مصرف</th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
  `;

  const tbody = container.querySelector("tbody");
  let reportData = [];

  document.getElementById("generateReportBtn").addEventListener("click", () => {
    const from = new Date(document.getElementById("fromDate").value);
    const to = new Date(document.getElementById("toDate").value);

    tbody.innerHTML = "";
    reportData = [];

    cards.forEach((card) => {
      let initialStock = card.stock || 0;
      let totalIn = 0;
      let totalOut = 0;

      card.rows.forEach((t) => {
        const tDate = new Date(t.date);
        if (tDate >= from && tDate <= to) {
          totalIn += t.in || 0;
          totalOut += t.out || 0;
        }
      });

      const finalStock = initialStock + totalIn - totalOut;
      const price = card.unitPrice || 1;
      const value = finalStock * price;

      tbody.innerHTML += `
        <tr>
          <td>${card.productName}</td>
          <td>${card.unit}</td>
          <td>${initialStock.toFixed(3)}</td>
          <td>${totalIn.toFixed(3)}</td>
          <td>${(initialStock + totalIn).toFixed(3)}</td>
          <td>${totalOut.toFixed(3)}</td>
          <td>${finalStock.toFixed(3)}</td>
          <td>${price}</td>
          <td>${value.toFixed(3)}</td>
        </tr>
      `;

      reportData.push({
        name: card.productName,
        value: totalOut,
      });
    });

    // نمودار مصرف کالا
    const ctx = document.getElementById("reportChart").getContext("2d");
    if (window.reportChart) window.reportChart.destroy();
    window.reportChart = new Chart(ctx, {
      type: "bar",
      data: {
        labels: reportData.map((d) => d.name),
        datasets: [
          {
            label: "مصرف",
            data: reportData.map((d) => d.value),
            backgroundColor: "rgba(54, 162, 235, 0.6)",
          },
        ],
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false },
          tooltip: { mode: "index", intersect: false },
        },
        scales: {
          y: { beginAtZero: true },
        },
      },
    });
  });

  // خروجی Excel
  document.getElementById("exportExcelBtn").addEventListener("click", () => {
    const wb = XLSX.utils.table_to_book(document.getElementById("reportTable"));
    XLSX.writeFile(wb, "report.xlsx");
  });

  // خروجی PDF
  document.getElementById("exportPdfBtn").addEventListener("click", () => {
    import(
      "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"
    ).then((jsPDFModule) => {
      const { jsPDF } = jsPDFModule;
      const doc = new jsPDF();
      doc.text("گزارش مصرف کالا", 14, 20);
      doc.autoTable({ html: "#reportTable", startY: 30 });
      doc.save("report.pdf");
    });
  });
}
