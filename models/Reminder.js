// models/Reminder.js
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Reminder = sequelize.define('Reminder', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  type: {
    type: DataTypes.ENUM(
      'annual_return',
      'br_renewal',
      'service_renewal',
      'payment_due',
      'document_expiry',
      'task',
      'follow_up'
    ),
    allowNull: false
  },
  // Related entities
  clientId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'clients',
      key: 'id'
    }
  },
  companyId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'companies',
      key: 'id'
    }
  },
  invoiceId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'invoices',
      key: 'id'
    }
  },
  documentId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'documents',
      key: 'id'
    }
  },
  // Reminder details
  title: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  dueDate: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  reminderDate: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  // Configuration (Section 4.6 - configurable days)
  daysBeforeExpiry: {
    type: DataTypes.INTEGER,
    defaultValue: 30
  },
  // Status
  status: {
    type: DataTypes.ENUM('pending', 'sent', 'acknowledged', 'completed', 'cancelled'),
    defaultValue: 'pending'
  },
  // Notifications
  emailSent: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  dashboardNotified: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  emailSentAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  dashboardNotifiedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  // Priority
  priority: {
    type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'),
    defaultValue: 'medium'
  },
  // For recurring reminders
  isRecurring: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  recurringInterval: {
    type: DataTypes.ENUM('daily', 'weekly', 'monthly', 'yearly'),
    allowNull: true
  },
  // Tracking
  acknowledgedBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  acknowledgedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  acknowledgedNotes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  // Metadata
  createdBy: {
    type: DataTypes.INTEGER,
    references: {
      model: 'users',
      key: 'id'
    }
  }
}, {
  timestamps: true,
  tableName: 'reminders',
  indexes: [
    { fields: ['dueDate'] },
    { fields: ['reminderDate'] },
    { fields: ['status'] },
    { fields: ['type'] },
    { fields: ['clientId'] },
    { fields: ['companyId'] }
  ]
});

// Virtual for days until due
Reminder.prototype.daysUntilDue = function() {
  const today = new Date();
  const due = new Date(this.dueDate);
  const diffTime = due - today;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

// Virtual for overdue status
Reminder.prototype.isOverdue = function() {
  return new Date(this.dueDate) < new Date() && this.status === 'pending';
};

// Virtual for status color (for UI)
Reminder.prototype.statusColor = function() {
  if (this.status === 'completed') return 'green';
  if (this.status === 'cancelled') return 'gray';
  if (this.isOverdue()) return 'red';
  if (this.status === 'sent') return 'orange';
  if (this.daysUntilDue() <= 7) return 'orange';
  if (this.daysUntilDue() <= 14) return 'yellow';
  return 'blue';
};

module.exports = Reminder;