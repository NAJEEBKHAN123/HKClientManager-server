// models/index.js
const { sequelize } = require('../config/database');
const User = require('./User');
const Role = require('./Role');
const ActivityLog = require('./ActivityLog');
const Client = require('./Client');
const Company = require('./Company');
const Invoice = require('./Invoice');
const Document = require('./Document');
const Reminder = require('./Reminder');
const Payment = require('./Payment');

// ==================== CLIENT ASSOCIATIONS ====================
User.hasMany(Client, { 
  foreignKey: 'responsableInterne', 
  as: 'assignedClients' 
});

User.hasMany(Client, { 
  foreignKey: 'createdBy', 
  as: 'createdClients' 
});

User.hasMany(Client, { 
  foreignKey: 'updatedBy', 
  as: 'updatedClients' 
});

Client.belongsTo(User, { 
  foreignKey: 'responsableInterne', 
  as: 'responsable' 
});

Client.belongsTo(User, { 
  foreignKey: 'createdBy', 
  as: 'creator' 
});

Client.belongsTo(User, { 
  foreignKey: 'updatedBy', 
  as: 'updater' 
});

// ==================== COMPANY ASSOCIATIONS ====================
Client.hasMany(Company, { 
  foreignKey: 'clientId', 
  as: 'companies',  // This is fine - unique
  onDelete: 'CASCADE'
});

Company.belongsTo(Client, { 
  foreignKey: 'clientId', 
  as: 'client'  // This is fine - unique
});

User.hasMany(Company, { 
  foreignKey: 'createdBy', 
  as: 'createdCompanies' 
});

User.hasMany(Company, { 
  foreignKey: 'updatedBy', 
  as: 'updatedCompanies' 
});

Company.belongsTo(User, { 
  foreignKey: 'createdBy', 
  as: 'creator' 
});

Company.belongsTo(User, { 
  foreignKey: 'updatedBy', 
  as: 'updater' 
});

// ==================== INVOICE ASSOCIATIONS ====================
Client.hasMany(Invoice, { 
  foreignKey: 'clientId', 
  as: 'clientInvoices'  // CHANGED: was 'invoices'
});

Invoice.belongsTo(Client, { 
  foreignKey: 'clientId', 
  as: 'invoiceClient'  // CHANGED: was 'client'
});

Company.hasMany(Invoice, { 
  foreignKey: 'companyId', 
  as: 'companyInvoices'  // CHANGED: was 'invoices'
});

Invoice.belongsTo(Company, { 
  foreignKey: 'companyId', 
  as: 'invoiceCompany'  // CHANGED: was 'company'
});

User.hasMany(Invoice, { 
  foreignKey: 'createdBy', 
  as: 'createdInvoices' 
});

User.hasMany(Invoice, { 
  foreignKey: 'updatedBy', 
  as: 'updatedInvoices' 
});

Invoice.belongsTo(User, { 
  foreignKey: 'createdBy', 
  as: 'invoiceCreator'  // CHANGED: was 'creator'
});

Invoice.belongsTo(User, { 
  foreignKey: 'updatedBy', 
  as: 'invoiceUpdater'  // CHANGED: was 'updater'
});

// ==================== DOCUMENT ASSOCIATIONS ====================
Client.hasMany(Document, { 
  foreignKey: 'clientId', 
  as: 'clientDocuments'  // CHANGED: was 'documents'
});

Document.belongsTo(Client, { 
  foreignKey: 'clientId', 
  as: 'documentClient'  // CHANGED: was 'client'
});

Company.hasMany(Document, { 
  foreignKey: 'companyId', 
  as: 'companyDocuments'  // CHANGED: was 'documents' - FIXED THE DUPLICATE!
});

Document.belongsTo(Company, { 
  foreignKey: 'companyId', 
  as: 'documentCompany'  // CHANGED: was 'company'
});

User.hasMany(Document, { 
  foreignKey: 'uploadedBy', 
  as: 'uploadedDocuments' 
});

Document.belongsTo(User, { 
  foreignKey: 'uploadedBy', 
  as: 'uploader' 
});

// ==================== ACTIVITY LOG ASSOCIATIONS ====================
User.hasMany(ActivityLog, { 
  foreignKey: 'userId', 
  as: 'userActivities' 
});

ActivityLog.belongsTo(User, { 
  foreignKey: 'userId', 
  as: 'activityUser' 
});

// Add with other associations
// Client - Reminder associations
Client.hasMany(Reminder, { 
  foreignKey: 'clientId', 
  as: 'clientReminders' 
});

Reminder.belongsTo(Client, { 
  foreignKey: 'clientId', 
  as: 'reminderClient' 
});

// Company - Reminder associations
Company.hasMany(Reminder, { 
  foreignKey: 'companyId', 
  as: 'companyReminders' 
});

Reminder.belongsTo(Company, { 
  foreignKey: 'companyId', 
  as: 'reminderCompany' 
});

// Invoice - Reminder associations
Invoice.hasMany(Reminder, { 
  foreignKey: 'invoiceId', 
  as: 'invoiceReminders' 
});

Reminder.belongsTo(Invoice, { 
  foreignKey: 'invoiceId', 
  as: 'reminderInvoice' 
});

// Document - Reminder associations
Document.hasMany(Reminder, { 
  foreignKey: 'documentId', 
  as: 'documentReminders' 
});

Reminder.belongsTo(Document, { 
  foreignKey: 'documentId', 
  as: 'reminderDocument' 
});

// User - Reminder associations (acknowledged by)
User.hasMany(Reminder, { 
  foreignKey: 'acknowledgedBy', 
  as: 'acknowledgedReminders' 
});

Reminder.belongsTo(User, { 
  foreignKey: 'acknowledgedBy', 
  as: 'acknowledger' 
});

Invoice.hasMany(Payment, { 
  foreignKey: 'invoiceId', 
  as: 'payments' 
});

Payment.belongsTo(Invoice, { 
  foreignKey: 'invoiceId', 
  as: 'invoice' 
});

// User - Payment associations (receivedBy)
User.hasMany(Payment, { 
  foreignKey: 'receivedBy', 
  as: 'receivedPayments' 
});

Payment.belongsTo(User, { 
  foreignKey: 'receivedBy', 
  as: 'receiver' 
});
// ==================== EXPORT ALL ====================
module.exports = {
  sequelize,
  User,
  Role,
  ActivityLog,
  Client,
  Company,
  Invoice,
  Document,
  Reminder,
  Payment  
};