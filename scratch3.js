const db = require('./backend/config/database');

async function checkUsers() {
  const [users] = await db.execute('SELECT email, role, is_active FROM users');
  console.log('Users in DB:');
  console.log(JSON.stringify(users, null, 2));
  process.exit(0);
}

checkUsers();
