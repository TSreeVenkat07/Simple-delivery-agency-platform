const db = require('./backend/config/database');
const bcrypt = require('bcrypt');

async function seed() {
    try {
        console.log("Starting seed...");

        // Create user
        const hashedPassword = await bcrypt.hash('password123', 10);
        const [userRes] = await db.execute(
            "INSERT INTO users (email, password, role, is_active) VALUES ($1, $2, $3, TRUE) RETURNING id",
            ['testpartner@example.com', hashedPassword, 'partner']
        );
        const userId = userRes[0].id;
        console.log("User created:", userId);

        // Create partner
        const [partnerRes] = await db.execute(`
            INSERT INTO partners (user_id, full_name, phone, email, vehicle_type, status)
            VALUES ($1, 'Test Partner', '9876543210', 'testpartner@example.com', 'bike', 'pending')
            RETURNING id
        `, [userId]);
        const partnerId = partnerRes[0].id;
        console.log("Partner created:", partnerId);

        // Create document
        const [docRes] = await db.execute(`
            INSERT INTO documents (partner_id, document_type, file_path, file_name, original_name, file_size, mime_type, verification_status)
            VALUES ($1, 'aadhar_front', 'backend\\uploads\\documents\\test.jpg', 'test.jpg', 'original.jpg', 1024, 'image/jpeg', 'pending')
            RETURNING id
        `, [partnerId]);
        console.log("Document created:", docRes[0].id);

        console.log("Seed complete successfully!");
        process.exit(0);
    } catch (e) {
        console.error("Seed failed:", e);
        process.exit(1);
    }
}

seed();
