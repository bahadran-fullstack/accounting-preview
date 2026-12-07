// js/components/DashboardManager.js
import { PersianDate } from "./PersianDate.js";
import { foodProducts, categoryIcons } from "../data/foodProducts.js";

export class DashboardManager {
  constructor(db) {
    this.db = db;
    this.products = foodProducts;
  }

  // رندر 70 کارت حسابداری با نام واقعی
  async renderInventoryCards(containerId) {
    const container = document.getElementById(containerId);
    if (!container) {
      console.error(`کانتینر ${containerId} یافت نشد`);
      return;
    }

    try {
      let html = "";

      this.products.forEach((product) => {
        const icon = categoryIcons[product.category] || "fas fa-box";
        const stock = product.initialStock || 0;
        const stockText =
          stock > 0 ? `${stock.toFixed(3)} ${product.unit}` : "موجودی ندارد";

        html += `
                    <div class="inventory-card" data-card-id="${product.id}">
                        <div class="card-icon">
                            <i class="${icon}"></i>
                        </div>
                        <div class="card-content">
                            <h3 class="card-title">${product.name}</h3>
                            <div class="card-subtitle">${product.category}</div>
                            <div class="card-id">کد: ${product.id
                              .toString()
                              .padStart(3, "0")}</div>
                            <div class="card-stock">${stockText}</div>
                        </div>
                    </div>
                `;
      });

      container.innerHTML = html;
      this.setupCardEvents();

      console.log(`✅ ${this.products.length} کارت حسابداری رندر شدند`);
    } catch (error) {
      console.error("❌ خطا در رندر کارت‌ها:", error);
      container.innerHTML = `
                <div class="error-message">
                    <i class="fas fa-exclamation-triangle"></i>
                    <p>خطا در بارگذاری کارت‌ها: ${error.message}</p>
                </div>
            `;
    }
  }

  // رندر ماژول‌های سیستم
  async renderSystemModules(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const modules = [
      {
        id: "weeklyMenu",
        title: "برنامه غذایی هفتگی",
        icon: "fas fa-calendar-alt",
        description: "تنظیم منوی روزانه و هفتگی",
      },
      {
        id: "issueVoucher",
        title: "صدور حواله انبار",
        icon: "fas fa-file-invoice-dollar",
        description: "ثبت حواله و کسر از موجودی",
      },
      {
        id: "report",
        title: "گزارش‌های ماهیانه",
        icon: "fas fa-chart-pie",
        description: "آمار مصرف و موجودی",
      },
      {
        id: "inventoryCheck",
        title: "قطعه‌شماری",
        icon: "fas fa-clipboard-check",
        description: "انبارگردانی و تطبیق",
      },
    ];

    let html = "";
    modules.forEach((module) => {
      html += `
                <div class="module-card" data-module="${module.id}">
                    <i class="${module.icon}"></i>
                    <h3>${module.title}</h3>
                    <p>${module.description}</p>
                </div>
            `;
    });

    container.innerHTML = html;
    this.setupModuleEvents();
  }

  // تنظیم رویداد کلیک روی کارت‌ها
  setupCardEvents() {
    document.querySelectorAll(".inventory-card").forEach((card) => {
      card.addEventListener("click", (e) => {
        e.stopPropagation();
        const cardId = card.dataset.cardId;
        console.log(`🔄 کلیک روی کارت ${cardId}`);
        this.loadInventoryCard(cardId);
      });
    });
  }

  // تنظیم رویداد کلیک روی ماژول‌ها
  setupModuleEvents() {
    document.querySelectorAll(".module-card").forEach((card) => {
      card.addEventListener("click", (e) => {
        e.stopPropagation();
        const moduleId = card.dataset.module;
        console.log(`🔄 کلیک روی ماژول ${moduleId}`);
        this.loadSystemModule(moduleId);
      });
    });
  }

  // لود کارت حسابداری
  loadInventoryCard(cardId) {
    console.log(`📥 بارگذاری کارت حسابداری ${cardId}`);

    // ارسال رویداد به app.js
    const event = new CustomEvent("load-component", {
      detail: {
        type: "inventoryCard",
        id: parseInt(cardId),
        product: this.products.find((p) => p.id === parseInt(cardId)),
      },
    });

    document.dispatchEvent(event);

    // اسکرول به بخش کامپوننت
    setTimeout(() => {
      const componentSection = document.getElementById("component-section");
      if (componentSection) {
        componentSection.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 100);
  }

  // لود ماژول سیستم
  loadSystemModule(moduleId) {
    console.log(`📥 بارگذاری ماژول ${moduleId}`);

    const event = new CustomEvent("load-component", {
      detail: { type: moduleId },
    });

    document.dispatchEvent(event);

    // اسکرول به بخش کامپوننت
    setTimeout(() => {
      const componentSection = document.getElementById("component-section");
      if (componentSection) {
        componentSection.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 100);
  }
}
