const db = require('./backend/config/database');
const bcrypt = require('bcrypt');

async function createAdmin() {
    try {
        console.log("Creating custom admin user...");
        const password = 'testadminpassword';
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const [res] = await db.execute(
            "INSERT INTO users (email, password, role, is_active) VALUES ($1, $2, $3, TRUE) RETURNING id",
            ['testadmin@example.com', hashedPassword, 'admin']
        );
        
        console.log("✅ Admin created!");
        console.log("Email: testadmin@example.com");
        console.log("Password:", password);
        console.log("ID:", res[0].id);
        
        process.exit(0);
    } catch (e) {
        console.error("❌ Failed:", e.message);
        process.exit(1);
    }
}

createAdmin();
