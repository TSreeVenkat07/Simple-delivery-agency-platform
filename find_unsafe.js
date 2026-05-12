const fs = require('fs');
const file = 'c:/Users/sreev/Desktop/deliveragent/frontend/assets/js/admin.js';
const content = fs.readFileSync(file, 'utf8');

const regex = /\${(?!escapeHTML)(?!formatDate)(?!formatStatus)(?!formatCurrency)(?!formatDocumentType)(?!parseInt)(?!Math)(?!data\.)(?!partner\.)([^}]+)}/g;
let match;
while ((match = regex.exec(content)) !== null) {
    const line = content.substring(0, match.index).split('\n').length;
    console.log(`Line ${line}: Potential unsafe interpolation -> ${match[0]}`);
}
