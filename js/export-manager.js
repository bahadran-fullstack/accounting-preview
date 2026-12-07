// js/export-manager.js
class ExportManager {
    constructor() {
        this.version = '1.0';
    }

    async exportToExcel(cardManager) {
        try {
            if (!cardManager || !cardManager.cardInfo) {
                throw new Error('کارت بارگذاری نشده است');
            }
            
            const cardInfo = cardManager.cardInfo;
            const transactions = cardManager.transactions || [];
            
            let csvContent = "sep=,\n";
            csvContent += "سیستم حسابداری سررشته داری\n";
            csvContent += "==================================================\n";
            csvContent += `گزارش کارت شماره ${cardInfo.cardNumber}\n`;
            csvContent += `نام کالا: ${cardInfo.productName}\n`;
            csvContent += `واحد: ${cardInfo.unit}\n`;
            csvContent += `کد کالا: ${cardInfo.productCode}\n`;
            csvContent += `تاریخ استخراج: ${this.getCurrentDate()}\n`;
            csvContent += "==================================================\n\n";
            
            csvContent += "ردیف,تاریخ,شماره مدرک,قسمت,نوع,مقدار,شرح,موجودی انباشته\n";
            
            let runningBalance = 0;
            transactions.forEach((t, index) => {
                runningBalance += t.type === 'in' ? t.amount : -t.amount;
                
                csvContent += [
                    index + 1,
                    this.formatDate(t.date),
                    `"${t.documentNumber}"`,
                    `"${t.section}"`,
                    t.type === 'in' ? 'دریافتی' : 'واگذاری',
                    t.amount.toFixed(2),
                    `"${t.description || '-'}"`,
                    runningBalance.toFixed(2)
                ].join(',') + '\n';
            });
            
            const filename = `کارت_${cardInfo.cardNumber}_${this.getCurrentDate().replace(/[/:]/g, '-')}.csv`;
            this.downloadFile(csvContent, filename, 'text/csv;charset=utf-8;');
            
            return true;
        } catch (error) {
            console.error('خطا در خروجی اکسل:', error);
            throw error;
        }
    }

    exportToPDF(cardManager) {
        const printWindow = window.open('', '_blank');
        printWindow.document.write(`
            <!DOCTYPE html>
            <html dir="rtl">
            <head>
                <title>چاپ کارت حسابداری</title>
                <style>
                    body { font-family: Tahoma; padding: 20px; }
                    h1 { color: #1e3c72; }
                    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
                    th, td { border: 1px solid #000; padding: 8px; text-align: center; }
                    th { background: #1e3c72; color: white; }
                </style>
            </head>
            <body>
                <h1>کارت حسابداری شماره ${cardManager.cardInfo.cardNumber}</h1>
                <p>نام کالا: ${cardManager.cardInfo.productName}</p>
                <p>تاریخ چاپ: ${this.getCurrentDate()}</p>
                <button onclick="window.print()">چاپ</button>
                <button onclick="window.close()">بستن</button>
            </body>
            </html>
        `);
        printWindow.document.close();
        return true;
    }

    getCurrentDate() {
        return new Date().toLocaleDateString('fa-IR');
    }

    formatDate(dateString) {
        if (!dateString) return '';
        return new Date(dateString).toLocaleDateString('fa-IR');
    }

    downloadFile(content, filename, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }
}

const exportManager = new ExportManager();
