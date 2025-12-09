document.addEventListener('DOMContentLoaded', () => {
    const receiptInput = document.getElementById('receiptInput');
    const imagePreview = document.getElementById('imagePreview');
    const previewContainer = document.getElementById('previewContainer');
    const ocrStatus = document.getElementById('ocrStatus');

    const dateInput = document.getElementById('date');
    const amountInput = document.getElementById('amount');
    const payeeInput = document.getElementById('payee');
    const categoryInput = document.getElementById('category');
    const expenseForm = document.getElementById('expenseForm');
    const clearBtn = document.getElementById('clearBtn');

    const expenseTableBody = document.querySelector('#expenseTable tbody');
    const exportBtn = document.getElementById('exportBtn');

    let expenseList = [];

    // File Upload & OCR Trigger
    receiptInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Show Preview
        const reader = new FileReader();
        reader.onload = (event) => {
            imagePreview.src = event.target.result;
            previewContainer.classList.remove('hidden');
        };
        reader.readAsDataURL(file);

        // Start OCR
        ocrStatus.textContent = '読み取り中... (少々お待ちください)';
        try {
            const result = await Tesseract.recognize(
                file,
                'jpn', // Japanese language
                {
                    logger: m => {
                        if (m.status === 'recognizing text') {
                            ocrStatus.textContent = `読み取り中... ${(m.progress * 100).toFixed(0)}%`;
                        }
                    }
                }
            );

            const text = result.data.text;
            console.log('OCR Result:', text);
            ocrStatus.textContent = '読み取り完了！内容を確認・修正してください。';

            parseReceiptText(text);

        } catch (error) {
            console.error(error);
            ocrStatus.textContent = 'エラーが発生しました。もう一度試してください。';
        }
    });

    // Parse OCR Text
    function parseReceiptText(text) {
        // 1. Date Extraction (YYYY/MM/DD, YYYY-MM-DD, YYYY年MM月DD日)
        // Try to find common date formats
        const dateRegex = /(\d{4})[\/\-\.年]\s?(\d{1,2})[\/\-\.月]\s?(\d{1,2})/;
        const dateMatch = text.match(dateRegex);

        if (dateMatch) {
            const year = dateMatch[1];
            const month = dateMatch[2].padStart(2, '0');
            const day = dateMatch[3].padStart(2, '0');
            dateInput.value = `${year}-${month}-${day}`;
        }

        // 2. Amount Extraction
        // Look for numbers with "円" or "¥" or ","
        // Often the largest number or the one near "合計" is the total.
        // Simple strategy: Find lines with "合計" or "Total", then look for numbers.
        // Fallback: Find the largest number in the text.

        const lines = text.split('\n');
        let foundAmount = null;

        // Strategy A: Look for "合計" line
        for (let line of lines) {
            if (line.includes('合計') || line.includes('小計') || line.includes('お買上')) {
                const numMatch = line.match(/[\d,]+/);
                if (numMatch) {
                    // Remove commas
                    const val = parseInt(numMatch[0].replace(/,/g, ''));
                    if (!isNaN(val)) {
                        foundAmount = val;
                        break; // Assume first "total" is correct
                    }
                }
            }
        }

        // Strategy B: If no "Total" keyword, look for largest number (risky but often works for simple receipts)
        if (!foundAmount) {
            const allNumbers = text.match(/[\d,]+/g);
            if (allNumbers) {
                const numbers = allNumbers.map(n => parseInt(n.replace(/,/g, ''))).filter(n => !isNaN(n));
                if (numbers.length > 0) {
                    foundAmount = Math.max(...numbers);
                }
            }
        }

        if (foundAmount) {
            amountInput.value = foundAmount;
        }

        // 3. Payee Extraction (Hardest part)
        // Heuristic: Usually the first non-empty line, or contains "店" or "株式会社"
        // We will just take the first non-empty line that is not a date/time as a guess.
        const cleanLines = lines.map(l => l.trim()).filter(l => l.length > 0);
        if (cleanLines.length > 0) {
            // Skip lines that look like dates or times
            for (let line of cleanLines) {
                if (!line.match(dateRegex) && line.length > 2) {
                    payeeInput.value = line;
                    break;
                }
            }
        }
    }

    // Add to List
    expenseForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const expense = {
            id: Date.now(),
            date: dateInput.value,
            amount: amountInput.value,
            payee: payeeInput.value,
            category: categoryInput.value
        };

        expenseList.push(expense);
        renderTable();
        expenseForm.reset();
        previewContainer.classList.add('hidden');
        ocrStatus.textContent = '';
        receiptInput.value = ''; // Reset file input
    });

    // Clear Form
    clearBtn.addEventListener('click', () => {
        expenseForm.reset();
        previewContainer.classList.add('hidden');
        ocrStatus.textContent = '';
        receiptInput.value = '';
    });

    // Render Table
    function renderTable() {
        expenseTableBody.innerHTML = '';
        expenseList.forEach(item => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${item.date}</td>
                <td>${item.category}</td>
                <td>${item.payee}</td>
                <td>¥${parseInt(item.amount).toLocaleString()}</td>
                <td>
                    <button class="btn delete-btn" onclick="deleteItem(${item.id})">削除</button>
                </td>
            `;
            expenseTableBody.appendChild(row);
        });
    }

    // Delete Item (Global scope for onclick)
    window.deleteItem = (id) => {
        expenseList = expenseList.filter(item => item.id !== id);
        renderTable();
    };

    // Export CSV (Simple)
    exportBtn.addEventListener('click', () => {
        if (expenseList.length === 0) {
            alert('リストが空です');
            return;
        }
        downloadCSV(generateSimpleCSV(), `expenses_${new Date().toISOString().slice(0, 10)}.csv`);
    });

    // Yayoi Export Button (Create dynamically if not exists, or just add a second button in HTML)
    // For now, let's add a second button to the HTML in the next step, or just replace the function?
    // User asked for "CSV output for THAT software", so maybe just one button is enough?
    // But keeping both is safer. Let's add a button in JS for now to avoid rewriting HTML if possible, 
    // but rewriting HTML is cleaner. I will rewrite HTML in next step.
    // Here I will define the function.

    function generateSimpleCSV() {
        let csvContent = "日付,勘定科目,支払先,金額\n";
        expenseList.forEach(item => {
            csvContent += `${item.date},${item.category},${item.payee},${item.amount}\n`;
        });
        return csvContent;
    }

    function generateYayoiCSV() {
        // Yayoi Import Format (Standard)
        // 識別フラグ,伝票No,決算,取引日付,借方勘定科目,借方補助科目,借方部門,借方税区分,借方金額,借方税額,貸方勘定科目,貸方補助科目,貸方部門,貸方税区分,貸方金額,貸方税額,摘要,仕訳メモ,フセン,調整
        // Defaulting Credit to "現金" (Cash) and Tax to "課税仕入10%"

        let csvContent = '"識別フラグ","伝票No","決算","取引日付","借方勘定科目","借方補助科目","借方部門","借方税区分","借方金額","借方税額","貸方勘定科目","貸方補助科目","貸方部門","貸方税区分","貸方金額","貸方税額","摘要","仕訳メモ","フセン","調整"\n';

        expenseList.forEach(item => {
            // Date format: YYYY/MM/DD
            const dateStr = item.date.replace(/-/g, '/');

            const row = [
                '2000',             // Flag
                '',                 // No
                'no',               // Settlement
                dateStr,            // Date
                item.category,      // Debit Category (Selected)
                '',                 // Debit Sub
                '',                 // Debit Dept
                '課税仕入10%',       // Debit Tax (Assumption)
                item.amount,        // Debit Amount
                '',                 // Debit Tax Amount (Auto)
                '現金',             // Credit Category (Cash)
                '',                 // Credit Sub
                '',                 // Credit Dept
                '対象外',            // Credit Tax (Cash is usually out of scope or just empty)
                item.amount,        // Credit Amount
                '',                 // Credit Tax Amount
                item.payee,         // Description (Payee)
                '',                 // Note
                '0',                // Tag
                'no'                // Adjust
            ];

            // Join with quotes to handle commas in data
            const rowStr = row.map(field => `"${field}"`).join(',');
            csvContent += rowStr + '\n';
        });
        return csvContent;
    }

    function downloadCSV(content, filename) {
        const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
        const blob = new Blob([bom, content], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        window.URL.revokeObjectURL(url);
    }

    // Add Yayoi Button Listener (Will be added to DOM in next step)
    document.getElementById('exportYayoiBtn')?.addEventListener('click', () => {
        if (expenseList.length === 0) {
            alert('リストが空です');
            return;
        }
        downloadCSV(generateYayoiCSV(), `yayoi_import_${new Date().toISOString().slice(0, 10)}.csv`);
    });
});
