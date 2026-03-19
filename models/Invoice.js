// models/Invoice.js
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Invoice = sequelize.define('Invoice', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  invoiceNumber: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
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
  montantFacture: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    validate: {
      min: 0
    }
  },
  devise: {
    type: DataTypes.ENUM('EUR', 'USD', 'HKD', 'GBP', 'CNY', 'SGD'),
    defaultValue: 'EUR'
  },
  statutPaiement: {
    type: DataTypes.ENUM('Payé', 'En attente', 'Partiel'),
    defaultValue: 'En attente'
  },
  dateFacture: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  datePaiement: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  abonnementAnnuel: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  prochaineEcheance: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  createdBy: {
    type: DataTypes.INTEGER,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  updatedBy: {
    type: DataTypes.INTEGER,
    references: {
      model: 'users',
      key: 'id'
    }
  }
}, {
  timestamps: true,
  tableName: 'invoices',
  hooks: {
    beforeValidate: async (invoice) => {
      // Generate invoice number if not provided
      if (!invoice.invoiceNumber) {
        const year = new Date().getFullYear();
        const count = await Invoice.count() + 1;
        invoice.invoiceNumber = `INV-${year}-${String(count).padStart(4, '0')}`;
      }
    }
  },
  indexes: [
    { fields: ['invoiceNumber'], unique: true },
    { fields: ['clientId'] },
    { fields: ['companyId'] },
    { fields: ['statutPaiement'] },
    { fields: ['dateFacture'] },
    { fields: ['prochaineEcheance'] }
  ]
});

// Virtual field for remaining amount
Invoice.prototype.remainingAmount = function() {
  const totalPaid = this.payments.reduce((sum, p) => sum + p.amount, 0);
  return parseFloat(this.montantFacture) - totalPaid;
};

// Virtual field for payment status
Invoice.prototype.paymentStatus = function() {
  const remaining = this.remainingAmount();
  if (remaining <= 0) return 'Payé';
  if (remaining < this.montantFacture) return 'Partiel';
  return 'En attente';
};

module.exports = Invoice;