const fs = require('fs');
const file = 'c:/Users/sreev/Desktop/deliveragent/frontend/pages/admin-dashboard.html';
const content = fs.readFileSync(file, 'utf8');
const startIndex = content.indexOf('verificationStatusFilter');
if (startIndex === -1) {
    console.log('CRITICAL: The string was NOT found in the file buffer!');
} else {
    console.log('FOUND: Context:');
    console.log(content.substring(startIndex - 100, startIndex + 100));
}
process.exit(0);
