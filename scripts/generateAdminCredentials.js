// scripts/generateAdminCredentials.js
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Generate random password
const generatePassword = () => {
  const length = 12;
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
  let password = '';
  for (let i = 0; i < length; i++) {
    const randomIndex = crypto.randomInt(0, charset.length);
    password += charset[randomIndex];
  }
  return password;
};

// Generate 2FA secret
const generate2FASecret = () => {
  return crypto.randomBytes(20).toString('hex').toUpperCase().match(/.{1,4}/g).join('');
};

const adminCredentials = {
  email: 'admin@hkclientmanager.com',
  password: generatePassword(),
  twoFactorSecret: generate2FASecret(),
  nom: 'Admin',
  prenom: 'System',
  role: 'admin',
  generatedAt: new Date().toISOString(),
  instructions: `
=============================================
🔐 ADMIN CREDENTIALS - HK CLIENT MANAGER CRM
=============================================
Email: admin@hkclientmanager.com
Password: ${generatePassword()}
2FA Secret: ${generate2FASecret()}

⚠️ IMPORTANT:
1. Save these credentials securely
2. Change password on first login
3. Set up Google Authenticator with the 2FA secret
4. Delete this file after saving credentials
=============================================
`
};

// Save to file
const outputPath = path.join(__dirname, '../../admin-credentials.txt');
fs.writeFileSync(outputPath, adminCredentials.instructions);

console.log('✅ Admin credentials generated!');
console.log('📁 Saved to: admin-credentials.txt');
console.log('\n🔐 CREDENTIALS:');
console.log('Email:', adminCredentials.email);
console.log('Password:', adminCredentials.password);
console.log('2FA Secret:', adminCredentials.twoFactorSecret);
console.log('\n⚠️  Save these credentials and delete the file!');