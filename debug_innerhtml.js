const fs = require('fs');
const file = 'c:/Users/sreev/Desktop/deliveragent/frontend/assets/js/admin.js';
const content = fs.readFileSync(file, 'utf8');
const lines = content.split('\n');
lines.forEach((line, idx) => {
    if (line.includes('innerHTML')) {
        console.log(`${idx + 1}: ${line.trim()}`);
    }
});
process.exit(0);
