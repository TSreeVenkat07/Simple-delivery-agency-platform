const db = require('./backend/config/database');

async function cleanUp() {
  await db.execute('DELETE FROM partners');
  console.log('Cleaned up partners table');
  process.exit(0);
}

cleanUp();
