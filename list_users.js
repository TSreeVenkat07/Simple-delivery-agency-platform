const db = require('./backend/config/database');

async function listUsers() {
    try {
        const [rows] = await db.execute("SELECT id, email, role FROM users");
        console.log("Users in DB:");
        console.log(JSON.stringify(rows, null, 2));
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

listUsers();
