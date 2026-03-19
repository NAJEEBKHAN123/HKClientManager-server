// models/Client.js
const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Client = sequelize.define('Client', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  // Identity Information (Section 4.1)
  type: {
    type: DataTypes.ENUM('particulier', 'societe', 'ecommerce'),
    allowNull: false,
    defaultValue: 'particulier'
  },
  nomSociete: {
    type: DataTypes.STRING(200),
    allowNull: true
  },
  nomContact: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  prenomContact: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: {
      isEmail: true
    }
  },
  telephone: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  pays: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  source: {
    type: DataTypes.ENUM('SEO', 'Ads', 'Referral', 'Direct', 'Other'),
    allowNull: false
  },
  responsableInterne: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  notesInternes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  // HK Specific
  dejaSocieteHK: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  passeport: {
    type: DataTypes.JSONB,
    defaultValue: {
      filename: null,
      path: null,
      uploadedAt: null,
      uploadedBy: null
    }
  },
  // Pipeline Status (Section 4.2)
  statut: {
    type: DataTypes.ENUM(
      'Nouveau lead',
      'Contacter',
      'Intéressé',
      'En attente documents',
      'Paiement reçu',
      'Société créée',
      'Dossier clos',
      'Renouvellement à venir'
    ),
    defaultValue: 'Nouveau lead'
  },
  // Status history for Kanban
  statutHistory: {
    type: DataTypes.JSONB,
    defaultValue: []
  },
  // External Integrations (Sales Navigator, Apollo, n8n)
  externalIds: {
    type: DataTypes.JSONB,
    defaultValue: {
      salesNavigator: null,
      apollo: null,
      n8n: null
    }
  },
  importSource: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  importBatchId: {
    type: DataTypes.STRING(100),
    allowNull: true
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
  tableName: 'clients',
  indexes: [
    { fields: ['email'] },
    { fields: ['statut'] },
    { fields: ['responsableInterne'] },
    { fields: ['source'] },
    { fields: ['type'] },
    { fields: ['pays'] },
    { fields: ['createdAt'] },
    { fields: ['dejaSocieteHK'] },
    {
      name: 'clients_search_idx',
      fields: ['nomContact', 'prenomContact', 'email', 'nomSociete']
    }
  ]
});

// Instance methods
Client.prototype.updateStatus = function(newStatus, userId, notes = '') {
  const history = this.statutHistory || [];
  
  history.push({
    from: this.statut,
    to: newStatus,
    changedBy: userId,
    changedAt: new Date(),
    notes
  });
  
  this.statut = newStatus;
  this.statutHistory = history;
  this.updatedBy = userId;
  
  return this.save();
};

Client.prototype.addNote = function(note, userId) {
  const notes = this.notesInternes || '';
  const timestamp = new Date().toLocaleString('fr-FR');
  const newNote = `[${timestamp}] User ${userId}: ${note}`;
  
  this.notesInternes = notes ? `${notes}\n\n${newNote}` : newNote;
  this.updatedBy = userId;
  
  return this.save();
};

Client.prototype.addExternalId = function(source, externalId) {
  const externalIds = this.externalIds || {};
  externalIds[source] = externalId;
  this.externalIds = externalIds;
  return this.save();
};

module.exports = Client;