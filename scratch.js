const db = require('./backend/config/database');

async function checkDocs() {
  const [partners] = await db.execute('SELECT * FROM partners LIMIT 5');
  console.log('Partners in DB:');
  console.log(JSON.stringify(partners, null, 2));
  process.exit(0);
}

checkDocs();
