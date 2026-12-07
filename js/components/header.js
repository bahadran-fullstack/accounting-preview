// js/components/Header.js
export function renderHeader() {
  const role = sessionStorage.getItem("role") || "guest";
  const roleNames = {
    admin: "مدیر سیستم",
    user: "کاربر عادی",
    guest: "میهمان",
  };
  const roleText = roleNames[role] || role;

  const headerHTML = `
        <header class="system-header">
            <div class="header-logo">
                <i class="fas fa-calculator"></i>
                <div>
                    <h1>سیستم حسابداری انبار</h1>
                    <p class="logo-subtitle">نسخه آفلاین - مدیریت مواد غذایی</p>
                </div>
            </div>
            
            <nav class="header-nav">
                <button class="nav-btn active" data-page="dashboard"><i class="fas fa-home"></i><span>داشبورد</span></button>
                <button class="nav-btn" data-page="inventory"><i class="fas fa-boxes"></i><span>انبار</span></button>
                <button class="nav-btn" data-page="reports"><i class="fas fa-chart-bar"></i><span>گزارش‌ها</span></button>
                <button class="nav-btn" data-page="settings"><i class="fas fa-cog"></i><span>تنظیمات</span></button>
            </nav>
            
            <div class="header-user">
                <div class="user-info">
                    <i class="fas fa-user-circle user-icon"></i>
                    <div class="user-details">
                        <span class="user-name">${roleText}</span>
                        <span class="user-status">${
                          role === "guest" ? "غیرفعال" : "فعال"
                        }</span>
                    </div>
                </div>
                <button class="btn-login" id="header-login-btn">
                    <i class="fas fa-sign-in-alt"></i>
                    <span>${role === "guest" ? "ورود" : "خروج"}</span>
                </button>
            </div>
        </header>
    `;

  const container = document.getElementById("header-container");
  if (container) {
    container.innerHTML = headerHTML;
    setupHeaderEvents();
  }
}

function setupHeaderEvents() {
  // ناوبری
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", function () {
      document
        .querySelectorAll(".nav-btn")
        .forEach((b) => b.classList.remove("active"));
      this.classList.add("active");
      const page = this.dataset.page;
      handleNavigation(page);
    });
  });

  // دکمه ورود/خروج
  document.getElementById("header-login-btn")?.addEventListener("click", () => {
    const role = sessionStorage.getItem("role");
    if (role) {
      sessionStorage.removeItem("role");
      alert("با موفقیت خارج شدید");
      location.reload();
    } else {
      showLoginModal();
    }
  });
}

function handleNavigation(page) {
  console.log("انتقال به:", page);
  if (page === "dashboard") {
    document.getElementById("component-section").innerHTML = `
            <div class="component-placeholder">
                <i class="fas fa-mouse-pointer"></i>
                <h3>برای شروع روی کارت کلیک کنید</h3>
                <p>کارت انبار یا ماژول مورد نظر را انتخاب کنید</p>
            </div>
        `;
  }
}

function showLoginModal() {
  const modalHTML = `
        <div class="modal-overlay" id="login-modal">
            <div class="modal-content">
                <div class="modal-header">
                    <h3 class="modal-title">ورود به سیستم</h3>
                    <button class="modal-close">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="form-group">
                        <label class="form-label">نام کاربری</label>
                        <input type="text" id="login-username" class="form-input" placeholder="admin یا user">
                    </div>
                    <div class="form-group">
                        <label class="form-label">رمز عبور</label>
                        <input type="password" id="login-password" class="form-input" placeholder="1234">
                    </div>
                    <button class="btn btn-primary w-100" id="modal-login-btn">ورود</button>
                </div>
            </div>
        </div>
    `;

  document.body.insertAdjacentHTML("beforeend", modalHTML);

  // رویدادهای مودال
  document.querySelector(".modal-close")?.addEventListener("click", () => {
    document.getElementById("login-modal")?.remove();
  });

  document.getElementById("modal-login-btn")?.addEventListener("click", () => {
    const username = document.getElementById("login-username").value;
    const password = document.getElementById("login-password").value;

    if (username === "admin" && password === "1234") {
      sessionStorage.setItem("role", "admin");
      alert("ورود موفق به عنوان ادمین!");
      document.getElementById("login-modal")?.remove();
      location.reload();
    } else if (username === "user" && password === "1234") {
      sessionStorage.setItem("role", "user");
      alert("ورود موفق به عنوان کاربر!");
      document.getElementById("login-modal")?.remove();
      location.reload();
    } else {
      alert("نام کاربری یا رمز اشتباه است!");
    }
  });
}
