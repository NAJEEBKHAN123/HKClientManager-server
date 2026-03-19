// scripts/test-kanban.js
const axios = require('axios');

const testKanban = async () => {
  try {
    // First login to get token
    const loginRes = await axios.post('http://localhost:5000/api/auth/login', {
      email: 'admin@example.com',
      password: 'admin123',
      token: '123456' // You'll need a real 2FA token
    });

    const token = loginRes.data.token;

    // Get Kanban board
    const boardRes = await axios.get('http://localhost:5000/api/clients/kanban/board', {
      headers: { Authorization: `Bearer ${token}` }
    });

    console.log('📊 Kanban Board:');
    boardRes.data.data.forEach(column => {
      console.log(`\n${column.status} (${column.clients.length}):`);
      column.clients.forEach(client => {
        console.log(`   - ${client.nom}`);
      });
    });

    // Get Kanban stats
    const statsRes = await axios.get('http://localhost:5000/api/clients/kanban/stats', {
      headers: { Authorization: `Bearer ${token}` }
    });

    console.log('\n📈 Kanban Stats:');
    console.log('Distribution:', statsRes.data.data.distribution);
    console.log('Avg Time in Status:', statsRes.data.data.avgTimeInStatus);

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data || error.message);
  }
};

testKanban();