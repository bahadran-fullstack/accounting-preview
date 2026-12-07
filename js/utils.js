// آدرس فایل: پروژه/js/utils.js
// توابع کمکی و utility functions
// نحوه استفاده: <script src="../js/utils.js"></script>

// تبدیل اعداد انگلیسی به فارسی
function toFa(number) {
  if (number === undefined || number === null) return "۰";
  return number.toString().replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
}

// تبدیل تاریخ به فارسی
function toPersianDate(dateString, format = "short") {
  if (!dateString) return "";

  const date = new Date(dateString);

  if (format === "short") {
    return date.toLocaleDateString("fa-IR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } else if (format === "long") {
    return date.toLocaleDateString("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    });
  } else if (format === "full") {
    return date.toLocaleDateString("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return date.toLocaleDateString("fa-IR");
}

// فرمت عدد با جداکننده هزارگان
function formatNumber(number, decimals = 2) {
  if (number === undefined || number === null) return "۰";

  const num = parseFloat(number);
  if (isNaN(num)) return "۰";

  const parts = num.toFixed(decimals).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  let result = parts[0];
  if (parts[1] && parts[1] !== "00") {
    result += "." + parts[1];
  }

  return toFa(result);
}

// اعتبارسنجی فرم
function validateTransactionForm(formData) {
  const errors = [];

  if (!formData.documentNumber || formData.documentNumber.trim() === "") {
    errors.push("شماره مدرک الزامی است");
  }

  if (!formData.section || formData.section.trim() === "") {
    errors.push("قسمت الزامی است");
  }

  if (
    !formData.amount ||
    isNaN(formData.amount) ||
    parseFloat(formData.amount) <= 0
  ) {
    errors.push("مقدار باید عددی مثبت باشد");
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

// ذخیره در localStorage برای fallback
function saveToLocalStorage(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error("خطا در ذخیره localStorage:", error);
    return false;
  }
}

// خواندن از localStorage
function loadFromLocalStorage(key) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error("خطا در خواندن localStorage:", error);
    return null;
  }
}

// ایجاد UUID ساده
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// نمایش پیام toast
function showToast(message, type = "info", duration = 3000) {
  // ایجاد عنصر toast
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  toast.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: ${
          type === "success"
            ? "#10b981"
            : type === "error"
            ? "#ef4444"
            : "#3b82f6"
        };
        color: white;
        padding: 12px 24px;
        border-radius: var(--border-radius);
        box-shadow: var(--shadow-medium);
        z-index: 10000;
        animation: slideIn 0.3s ease;
    `;

  document.body.appendChild(toast);

  // حذف بعد از مدت زمان
  setTimeout(() => {
    toast.style.animation = "slideOut 0.3s ease";
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }, duration);
}

// CSS برای toast animation
const toastStyles = document.createElement("style");
toastStyles.textContent = `
    @keyframes slideIn {
        from {
            opacity: 0;
            transform: translateX(-50%) translateY(-20px);
        }
        to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }
    }
    
    @keyframes slideOut {
        from {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }
        to {
            opacity: 0;
            transform: translateX(-50%) translateY(-20px);
        }
    }
`;
document.head.appendChild(toastStyles);

// بررسی پشتیبانی از ویژگی‌های مرورگر
function checkBrowserSupport() {
  const supports = {
    indexedDB: !!window.indexedDB,
    localStorage: !!window.localStorage,
    serviceWorker: "serviceWorker" in navigator,
    fetch: !!window.fetch,
    promise: !!window.Promise,
  };

  console.log("پشتیبانی مرورگر:", supports);
  return supports;
}

// تابع برای fallback
async function withFallback(mainAction, fallbackAction, fallbackKey) {
  try {
    const result = await mainAction();
    return result;
  } catch (error) {
    console.warn("خطا در عملیات اصلی، استفاده از fallback:", error);

    if (fallbackAction) {
      return await fallbackAction();
    } else if (fallbackKey) {
      return loadFromLocalStorage(fallbackKey);
    }

    throw error;
  }
}
