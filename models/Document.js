// models/Document.js
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Document = sequelize.define('Document', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  // Relationships
  clientId: {
    type: DataTypes.INTEGER,
    allowNull: true,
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
  userId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  // Document metadata
  documentType: {
    type: DataTypes.ENUM(
      'passeport',
      'nnc1',
      'certificate_incorporation',
      'br_certificate',
      'annual_return',
      'justificatif_domicile',
      'certificat_enregistrement',
      'kyc',
      'invoice',
      'contract',
      'other'
    ),
    allowNull: false
  },
  originalFilename: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  storedFilename: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  filePath: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  fileSize: {
    type: DataTypes.INTEGER, // in bytes
    allowNull: false
  },
  mimeType: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  // Access log (Section 4.5 requirement)
  accessLog: {
    type: DataTypes.JSONB,
    defaultValue: []
  },
  // Expiry date (for documents like passports, BR certificates)
  expiryDate: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  // Metadata
  uploadedBy: {
    type: DataTypes.INTEGER,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  isPublic: {
    type: DataTypes.BOOLEAN,
    defaultValue: false // MUST be false as per docs
  }
}, {
  timestamps: true,
  tableName: 'documents',
  indexes: [
    { fields: ['clientId'] },
    { fields: ['companyId'] },
    { fields: ['userId'] },
    { fields: ['documentType'] },
    { fields: ['expiryDate'] },
    { fields: ['createdAt'] }
  ]
});

// Method to log access (Section 4.5 requirement)
Document.prototype.logAccess = async function(userId, ipAddress) {
  const accessLog = this.accessLog || [];
  accessLog.push({
    accessedBy: userId,
    accessedAt: new Date(),
    ipAddress
  });
  
  // Keep only last 50 access records
  if (accessLog.length > 50) {
    accessLog.shift();
  }
  
  this.accessLog = accessLog;
  return this.save();
};

module.exports = Document;