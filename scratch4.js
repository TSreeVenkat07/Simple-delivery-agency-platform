const bcrypt = require('bcrypt');

async function test() {
  const match = await bcrypt.compare('admin123', '$2b$10$rOlK8qyqkP3R6.yXt4Qi5.CL0C4L1j/iKshuZoaYFLFgkJnT2CfPa');
  console.log('Match?', match);
}

test();
