const bcrypt = require('bcrypt');
const db = require('./backend/config/database');

async function fix() {
  const hash = await bcrypt.hash('admin123', 10);
  console.log('New hash for admin123:', hash);
  await db.execute('UPDATE users SET password = $1 WHERE email = $2', [hash, 'admin@deliveryportal.com']);
  console.log('Updated db');
  process.exit(0);
}

fix();
