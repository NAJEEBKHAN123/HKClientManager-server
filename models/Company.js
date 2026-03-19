// models/Company.js
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Company = sequelize.define('Company', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  clientId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'clients',
      key: 'id'
    }
  },
  // Basic Company Info
  nomSociete: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  companyNumber: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  dateIncorporation: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  shareholder: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  director: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  secretary: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  registeredAddress: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  brExpiryDate: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  annualReturnDueDate: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  statut: {
    type: DataTypes.ENUM('Active', 'Pending', 'Closed'),
    defaultValue: 'Active'
  },
  // Document references
  documents: {
    type: DataTypes.JSONB,
    defaultValue: {
      nnc1: null,
      certificateOfIncorporation: null,
      brCertificate: null,
      annualReturn: null,
      other: []
    }
  },
  // KYC Data - Complete structure from docs
  kyc: {
    type: DataTypes.JSONB,
    defaultValue: {
      // CLIENT NAME section
      clientName: {
        name: null,
        surname: null,
        nationality: null,
        passportNo: null,
        emailPerso: null,
        phoneNo: null,
        adressePersonelle: null
      },
      // BUSINESS INFORMATION section
      businessInfo: {
        businessName: null,
        emailPro: null,
        businessPhone: null,
        website: null,
        director1OuPlus: null,
        ownersShare: null,
        compteBancaire: null,
        justificatifDomicile: null,
        certificatEnregistrement: null
      }
    }
  },
  // Metadata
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
  tableName: 'companies',
  indexes: [
    { fields: ['clientId'] },
    { fields: ['companyNumber'], unique: true },
    { fields: ['brExpiryDate'] },
    { fields: ['annualReturnDueDate'] },
    { fields: ['statut'] }
  ]
});

module.exports = Company;