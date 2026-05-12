const http = require('http');

http.get('http://localhost:3000/admin-dashboard.html', (res) => {
    let data = '';
    res.on('data', (chunk) => { data += chunk; });
    res.on('end', () => {
        if (data.includes('verificationStatusFilter')) {
            console.log("SUCCESS: Server emitted the updated code!");
        } else {
            console.log("FAILURE: Server emitted stale code without the filter.");
        }
        process.exit(0);
    });
}).on("error", (err) => {
    console.log("Error: " + err.message);
    process.exit(1);
});
