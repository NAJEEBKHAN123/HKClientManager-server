// scripts/restore.js
const { exec } = require('child_process');
const path = require('path');
const readline = require('readline');
require('dotenv').config();

const BACKUP_DIR = path.join(__dirname, '../../backups');
const DB_NAME = process.env.DB_NAME;
const DB_USER = process.env.DB_USER;
const DB_PASSWORD = process.env.DB_PASSWORD;
const DB_HOST = process.env.DB_HOST || 'localhost';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const restoreDatabase = (backupFile) => {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, PGPASSWORD: DB_PASSWORD };
    
    // First, drop and recreate database
    const dropCmd = `psql -h ${DB_HOST} -U ${DB_USER} -c "DROP DATABASE IF EXISTS ${DB_NAME};"`;
    const createCmd = `psql -h ${DB_HOST} -U ${DB_USER} -c "CREATE DATABASE ${DB_NAME};"`;
    
    exec(dropCmd, { env }, (error) => {
      if (error) {
        console.error('❌ Error dropping database:', error);
        reject(error);
        return;
      }
      
      exec(createCmd, { env }, (error) => {
        if (error) {
          console.error('❌ Error creating database:', error);
          reject(error);
          return;
        }
        
        // Restore from backup
        const restoreCmd = `psql -h ${DB_HOST} -U ${DB_USER} -d ${DB_NAME} < "${backupFile}"`;
        exec(restoreCmd, { env, shell: true }, (error) => {
          if (error) {
            console.error('❌ Error restoring database:', error);
            reject(error);
          } else {
            console.log('✅ Database restored successfully');
            resolve();
          }
        });
      });
    });
  });
};

const listBackups = () => {
  const fs = require('fs');
  const files = fs.readdirSync(BACKUP_DIR)
    .filter(f => f.endsWith('.sql') || f.endsWith('.sql.gz'))
    .sort()
    .reverse();
  
  console.log('\n📋 Available backups:');
  files.forEach((f, i) => console.log(`   ${i + 1}. ${f}`));
  
  return files;
};

const main = async () => {
  console.log('🔄 Database Restore Utility\n');
  
  const files = listBackups();
  
  if (files.length === 0) {
    console.log('❌ No backups found');
    rl.close();
    return;
  }
  
  rl.question('\nEnter backup number to restore: ', async (answer) => {
    const index = parseInt(answer) - 1;
    
    if (index < 0 || index >= files.length) {
      console.log('❌ Invalid selection');
      rl.close();
      return;
    }
    
    const backupFile = path.join(BACKUP_DIR, files[index]);
    
    rl.question(`\n⚠️  WARNING: This will overwrite your database. Continue? (yes/no): `, async (confirm) => {
      if (confirm.toLowerCase() === 'yes') {
        console.log(`\n🔄 Restoring from: ${files[index]}`);
        
        let fileToRestore = backupFile;
        
        // Decompress if gzipped
        if (backupFile.endsWith('.gz')) {
          const decompressed = backupFile.replace('.gz', '');
          const execSync = require('child_process').execSync;
          execSync(`gzip -d -c "${backupFile}" > "${decompressed}"`);
          fileToRestore = decompressed;
        }
        
        await restoreDatabase(fileToRestore);
        
        // Clean up decompressed file
        if (fileToRestore !== backupFile) {
          fs.unlinkSync(fileToRestore);
        }
      } else {
        console.log('Restore cancelled');
      }
      
      rl.close();
    });
  });
};

main();