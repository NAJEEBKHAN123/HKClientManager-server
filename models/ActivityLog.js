// models/ActivityLog.js
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ActivityLog = sequelize.define('ActivityLog', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'SET NULL'
  },
  userEmail: {
    type: DataTypes.STRING(100)
  },
  userRole: {
    type: DataTypes.STRING(20)
  },
  action: {
    type: DataTypes.ENUM(
      'CREATE', 'UPDATE', 'DELETE', 'VIEW', 'LOGIN', 'LOGOUT',
      '2FA_VERIFY', 'DOWNLOAD', 'UPLOAD', 'STATUS_CHANGE', 'EXPORT',
      'IMPORT', 'ASSIGN', 'NOTE_ADD'
    ),
    allowNull: false
  },
  entityType: {
    type: DataTypes.ENUM(
      'client', 'company', 'invoice', 'document', 'user', 
      'reminder', 'setting', 'role', 'activity'
    ),
    allowNull: false
  },
  entityId: {
    type: DataTypes.INTEGER
  },
  changes: {
    type: DataTypes.JSONB,
    defaultValue: {}
  },
  ipAddress: {
    type: DataTypes.STRING(45)
  },
  userAgent: {
    type: DataTypes.TEXT
  },
  requestMethod: {
    type: DataTypes.STRING(10)
  },
  requestUrl: {
    type: DataTypes.TEXT
  },
  status: {
    type: DataTypes.ENUM('success', 'failure', 'pending'),
    defaultValue: 'success'
  },
  errorMessage: {
    type: DataTypes.TEXT
  },
  duration: {
    type: DataTypes.INTEGER, // milliseconds
    defaultValue: 0
  },
  metadata: {
    type: DataTypes.JSONB,
    defaultValue: {}
  }
}, {
  timestamps: true,
  tableName: 'activity_logs',
  indexes: [
    { fields: ['userId'] },
    { fields: ['action'] },
    { fields: ['entityType', 'entityId'] },
    { fields: ['createdAt'] },
    { fields: ['status'] }
  ]
});

module.exports = ActivityLog;