// js/components/Footer.js
export function renderFooter() {
  const footerHTML = `
        <footer class="system-footer">
            <div class="footer-content">
                <div class="footer-info">
                    <div class="footer-title">سیستم حسابداری سررشته داری</div>
                    <p class="footer-text"> مدیریت ۷۰ قلم کالای مواد غذایی</p>
                </div>
                
                <div class="footer-links">
                    <a href="#" class="footer-link"><i class="fas fa-question-circle"></i> راهنما</a>
                    <a href="#" class="footer-link"><i class="fas fa-info-circle"></i> درباره</a>
                    <a href="#" class="footer-link"><i class="fas fa-envelope"></i> تماس</a>
                </div>
                
                <div class="footer-meta">
                    <div class="footer-version">نسخه ۱.۰.۰</div>
                    <div class="footer-copyright">© ۱۴۰۴ - تمام حقوق محفوظ است</div>
                </div>
            </div>
        </footer>
    `;

  const container = document.getElementById("footer-container");
  if (container) {
    container.innerHTML = footerHTML;
  }
}
