const fs = require('fs');
const content = fs.readFileSync('c:/Users/sreev/Desktop/deliveragent/frontend/assets/js/admin.js', 'utf8');
const lines = content.split('\n');
lines.forEach((line, idx) => {
    if (line.includes('loadPendingDocuments') || line.includes('admin/documents')) {
        console.log(`${idx + 1}: ${line.trim()}`);
    }
});
