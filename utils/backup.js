// utils/backup.js
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const cron = require('node-cron');
require('dotenv').config();

const BACKUP_DIR = path.join(__dirname, '../../backups');
const DB_NAME = process.env.DB_NAME;
const DB_USER = process.env.DB_USER;
const DB_PASSWORD = process.env.DB_PASSWORD;
const DB_HOST = process.env.DB_HOST || 'localhost';
const UPLOAD_DIR = process.env.FILE_STORAGE_PATH || path.join(__dirname, '../../storage/uploads');

// Ensure backup directory exists
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

// Database backup function
const backupDatabase = () => {
  return new Promise((resolve, reject) => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUP_DIR, `db-backup-${timestamp}.sql`);
    
    // Set password for pg_dump
    const env = { ...process.env, PGPASSWORD: DB_PASSWORD };
    
    const command = `pg_dump -h ${DB_HOST} -U ${DB_USER} -d ${DB_NAME} > "${backupFile}"`;
    
    exec(command, { env, shell: true }, (error, stdout, stderr) => {
      if (error) {
        console.error('❌ Database backup error:', error);
        reject(error);
      } else {
        console.log(`✅ Database backup created: ${backupFile}`);
        
        // Compress backup
        const gzipCommand = `gzip "${backupFile}"`;
        exec(gzipCommand, (gzipError) => {
          if (gzipError) {
            console.error('❌ Compression error:', gzipError);
            resolve(backupFile);
          } else {
            console.log(`✅ Backup compressed: ${backupFile}.gz`);
            resolve(`${backupFile}.gz`);
          }
        });
      }
    });
  });
};

// File uploads backup
const backupUploads = () => {
  return new Promise((resolve, reject) => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUP_DIR, `uploads-backup-${timestamp}.tar.gz`);
    
    const command = `tar -czf "${backupFile}" -C "${path.dirname(UPLOAD_DIR)}" "${path.basename(UPLOAD_DIR)}"`;
    
    exec(command, (error, stdout, stderr) => {
      if (error) {
        console.error('❌ Uploads backup error:', error);
        reject(error);
      } else {
        console.log(`✅ Uploads backup created: ${backupFile}`);
        resolve(backupFile);
      }
    });
  });
};

// Full backup (database + uploads)
const fullBackup = async () => {
  console.log('🔄 Starting full backup...', new Date().toISOString());
  
  try {
    const dbBackup = await backupDatabase();
    const uploadsBackup = await backupUploads();
    
    console.log('✅ Full backup completed successfully');
    return { dbBackup, uploadsBackup };
  } catch (error) {
    console.error('❌ Full backup failed:', error);
    throw error;
  }
};

// Clean old backups (keep last 30 days)
const cleanupOldBackups = () => {
  const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
  
  fs.readdir(BACKUP_DIR, (err, files) => {
    if (err) {
      console.error('❌ Error reading backup directory:', err);
      return;
    }
    
    files.forEach(file => {
      const filePath = path.join(BACKUP_DIR, file);
      fs.stat(filePath, (err, stats) => {
        if (err) return;
        
        if (stats.mtimeMs < thirtyDaysAgo) {
          fs.unlink(filePath, err => {
            if (!err) {
              console.log(`🧹 Deleted old backup: ${file}`);
            }
          });
        }
      });
    });
  });
};

// Schedule backups (daily at 2 AM)
const scheduleBackups = () => {
  cron.schedule('0 2 * * *', async () => {
    console.log('⏰ Running scheduled backup...');
    try {
      await fullBackup();
      cleanupOldBackups();
    } catch (error) {
      console.error('❌ Scheduled backup failed:', error);
    }
  }, {
    timezone: "Europe/Paris"
  });
  
  console.log('✅ Daily backups scheduled for 2 AM');
};

// Manual backup trigger
const manualBackup = async () => {
  console.log('🚀 Manual backup triggered');
  return await fullBackup();
};

module.exports = {
  backupDatabase,
  backupUploads,
  fullBackup,
  scheduleBackups,
  manualBackup,
  cleanupOldBackups
};