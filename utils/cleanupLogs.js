// utils/cleanupLogs.js
const { Op } = require('sequelize');
const ActivityLog = require('../models/ActivityLog');
const logger = require('./logger');

// Keep logs for 90 days (as per Section 6)
const CLEANUP_DAYS = 90;

const cleanupOldLogs = async () => {
  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - CLEANUP_DAYS);
    
    const deletedCount = await ActivityLog.destroy({
      where: {
        createdAt: {
          [Op.lt]: cutoffDate
        }
      }
    });
    
    if (deletedCount > 0) {
      logger.info(`🧹 Cleaned up ${deletedCount} old activity logs`);
    }
    
    return deletedCount;
  } catch (error) {
    logger.error('❌ Error cleaning up logs:', error);
    return 0;
  }
};

// Schedule cleanup daily
const scheduleLogCleanup = () => {
  const cron = require('node-cron');
  // Run at 3 AM every day
  cron.schedule('0 3 * * *', async () => {
    logger.info('🧹 Starting scheduled log cleanup...');
    await cleanupOldLogs();
  });
  logger.info('✅ Log cleanup scheduled for 3 AM daily');
};

module.exports = { cleanupOldLogs, scheduleLogCleanup };