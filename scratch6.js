const db = require('./backend/config/database');

async function test() {
    try {
        const [tables] = await db.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
        console.log("Tables:", tables.map(t => t.table_name));

        const [docs] = await db.execute("SELECT * FROM documents LIMIT 5");
        console.log("Documents sample:", docs);

        const [partners] = await db.execute("SELECT * FROM partners LIMIT 5");
        console.log("Partners sample:", partners);
        
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

test();
