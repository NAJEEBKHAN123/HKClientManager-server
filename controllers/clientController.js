const { Client, User } = require('../models');
const { sequelize } = require('../config/database');
const { logCustomActivity } = require('../middleware/activityLogger');
const { Op } = require('sequelize');

// @desc    Get all clients with filtering and pagination
// @route   GET /api/clients
// @access  Private
exports.getClients = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search,
      statut,
      type,
      source,
      pays,
      responsable,
      dejaSocieteHK,
      sortBy = 'createdAt',
      sortOrder = 'DESC'
    } = req.query;

    // Build where clause
    const where = {};

    if (statut) where.statut = statut;
    if (type) where.type = type;
    if (source) where.source = source;
    if (pays) where.pays = pays;
    if (responsable) where.responsableInterne = responsable;
    if (dejaSocieteHK !== undefined) where.dejaSocieteHK = dejaSocieteHK === 'true';

    // Search
    if (search) {
      where[Op.or] = [
        { nomContact: { [Op.iLike]: `%${search}%` } },
        { prenomContact: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { nomSociete: { [Op.iLike]: `%${search}%` } },
        { telephone: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const offset = (page - 1) * limit;

    const clients = await Client.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'responsable',
          attributes: ['id', 'nom', 'prenom', 'email']
        },
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'nom', 'prenom']
        }
      ],
      order: [[sortBy, sortOrder]],
      limit: parseInt(limit),
      offset: parseInt(offset),
      distinct: true
    });

    res.json({
      success: true,
      data: clients.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: clients.count,
        pages: Math.ceil(clients.count / limit)
      }
    });
  } catch (error) {
    console.error('❌ Get clients error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des clients',
      error: error.message 
    });
  }
};

// @desc    Get single client by ID
// @route   GET /api/clients/:id
// @access  Private
exports.getClientById = async (req, res) => {
  try {
    const client = await Client.findByPk(req.params.id, {
      include: [
        {
          model: User,
          as: 'responsable',
          attributes: ['id', 'nom', 'prenom', 'email', 'role']
        },
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'nom', 'prenom']
        },
        {
          model: User,
          as: 'updater',
          attributes: ['id', 'nom', 'prenom']
        }
      ]
    });

    if (!client) {
      return res.status(404).json({ 
        message: 'Client non trouvé' 
      });
    }

    // Log view activity
    await logCustomActivity(
      req,
      'VIEW',
      'client',
      client.id,
      { clientName: `${client.prenomContact} ${client.nomContact}` }
    );

    res.json({
      success: true,
      data: client
    });
  } catch (error) {
    console.error('❌ Get client error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération du client',
      error: error.message 
    });
  }
};

// @desc    Create new client
// @route   POST /api/clients
// @access  Private (admin, manager)
exports.createClient = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const clientData = {
      ...req.body,
      createdBy: req.user.id,
      updatedBy: req.user.id,
      statutHistory: [{
        from: '',
        to: req.body.statut || 'Nouveau lead',
        changedBy: req.user.id,
        changedAt: new Date(),
        notes: 'Création du client'
      }]
    };

    const client = await Client.create(clientData, { transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'CREATE',
      'client',
      client.id,
      { clientData: req.body }
    );

    res.status(201).json({
      success: true,
      message: 'Client créé avec succès',
      data: client
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Create client error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la création du client',
      error: error.message 
    });
  }
};

// @desc    Update client
// @route   PUT /api/clients/:id
// @access  Private (admin, manager)
exports.updateClient = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const client = await Client.findByPk(req.params.id, { transaction });

    if (!client) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Client non trouvé' 
      });
    }

    const oldData = client.toJSON();
    await client.update(req.body, { transaction });
    client.updatedBy = req.user.id;
    await client.save({ transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'UPDATE',
      'client',
      client.id,
      { 
        old: oldData,
        new: req.body,
        changes: Object.keys(req.body)
      }
    );

    res.json({
      success: true,
      message: 'Client mis à jour avec succès',
      data: client
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Update client error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la mise à jour du client',
      error: error.message 
    });
  }
};

// @desc    Delete client
// @route   DELETE /api/clients/:id
// @access  Private (admin only)
exports.deleteClient = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const client = await Client.findByPk(req.params.id, { transaction });

    if (!client) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Client non trouvé' 
      });
    }

    await client.destroy({ transaction });
    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'DELETE',
      'client',
      req.params.id,
      { 
        deletedClient: `${client.prenomContact} ${client.nomContact}` 
      }
    );

    res.json({
      success: true,
      message: 'Client supprimé avec succès'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Delete client error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la suppression du client',
      error: error.message 
    });
  }
};

// @desc    Update client status (for Kanban)
// @route   PATCH /api/clients/:id/status
// @access  Private (all roles)
exports.updateClientStatus = async (req, res) => {
  try {
    const { statut, notes } = req.body;
    const client = await Client.findByPk(req.params.id);

    if (!client) {
      return res.status(404).json({ 
        message: 'Client non trouvé' 
      });
    }

    const oldStatus = client.statut;
    await client.updateStatus(statut, req.user.id, notes);

    // Log activity
    await logCustomActivity(
      req,
      'STATUS_CHANGE',
      'client',
      client.id,
      { 
        from: oldStatus,
        to: statut,
        notes
      }
    );

    res.json({
      success: true,
      message: 'Statut mis à jour avec succès',
      data: {
        id: client.id,
        statut: client.statut,
        statutHistory: client.statutHistory.slice(-5) // Last 5 changes
      }
    });
  } catch (error) {
    console.error('❌ Update status error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la mise à jour du statut',
      error: error.message 
    });
  }
};

// @desc    Add note to client
// @route   POST /api/clients/:id/notes
// @access  Private (all roles)
exports.addNote = async (req, res) => {
  try {
    const { note } = req.body;
    const client = await Client.findByPk(req.params.id);

    if (!client) {
      return res.status(404).json({ 
        message: 'Client non trouvé' 
      });
    }

    await client.addNote(note, req.user.id);

    // Log activity
    await logCustomActivity(
      req,
      'NOTE_ADD',
      'client',
      client.id,
      { note }
    );

    res.json({
      success: true,
      message: 'Note ajoutée avec succès',
      data: {
        notes: client.notesInternes
      }
    });
  } catch (error) {
    console.error('❌ Add note error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de l\'ajout de la note',
      error: error.message 
    });
  }
};

// @desc    Assign responsable to client
// @route   PATCH /api/clients/:id/assign
// @access  Private (admin, manager)
exports.assignResponsable = async (req, res) => {
  try {
    const { responsableId } = req.body;
    const client = await Client.findByPk(req.params.id);

    if (!client) {
      return res.status(404).json({ 
        message: 'Client non trouvé' 
      });
    }

    const oldResponsable = client.responsableInterne;
    client.responsableInterne = responsableId;
    client.updatedBy = req.user.id;
    await client.save();

    // Get responsable details
    const responsable = await User.findByPk(responsableId, {
      attributes: ['id', 'nom', 'prenom', 'email']
    });

    // Log activity
    await logCustomActivity(
      req,
      'ASSIGN',
      'client',
      client.id,
      { 
        from: oldResponsable,
        to: responsableId
      }
    );

    res.json({
      success: true,
      message: 'Responsable assigné avec succès',
      data: {
        id: client.id,
        responsable
      }
    });
  } catch (error) {
    console.error('❌ Assign error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de l\'assignation',
      error: error.message 
    });
  }
};

// @desc    Get client status history
// @route   GET /api/clients/:id/status-history
// @access  Private
exports.getStatusHistory = async (req, res) => {
  try {
    const client = await Client.findByPk(req.params.id, {
      attributes: ['id', 'statutHistory']
    });

    if (!client) {
      return res.status(404).json({ 
        message: 'Client non trouvé' 
      });
    }

    res.json({
      success: true,
      data: client.statutHistory.sort((a, b) => 
        new Date(b.changedAt) - new Date(a.changedAt)
      )
    });
  } catch (error) {
    console.error('❌ Get history error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération de l\'historique',
      error: error.message 
    });
  }
};

// @desc    Get clients by status (for Kanban)
// @route   GET /api/clients/by-status
// @access  Private
exports.getClientsByStatus = async (req, res) => {
  try {
    const clients = await Client.findAll({
      attributes: [
        'statut',
        [sequelize.fn('COUNT', sequelize.col('statut')), 'count']
      ],
      group: ['statut']
    });

    // Ensure all statuses are represented
    const allStatuses = [
      'Nouveau lead',
      'Contacter',
      'Intéressé',
      'En attente documents',
      'Paiement reçu',
      'Société créée',
      'Dossier clos',
      'Renouvellement à venir'
    ];

    const result = allStatuses.map(status => {
      const found = clients.find(c => c.statut === status);
      return {
        status,
        count: found ? parseInt(found.dataValues.count) : 0
      };
    });

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('❌ Get by status error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des statistiques',
      error: error.message 
    });
  }
};

// @desc    Import clients from external source (Sales Navigator, Apollo)
// @route   POST /api/clients/import
// @access  Private (admin, manager)
exports.importClients = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { source, clients } = req.body;
    const results = {
      created: 0,
      updated: 0,
      duplicates: 0,
      failed: []
    };

    for (const clientData of clients) {
      try {
        // Check for existing by email or external ID
        const existing = await Client.findOne({
          where: {
            [Op.or]: [
              { email: clientData.email },
              { 
                externalIds: {
                  [Op.contains]: { [source]: clientData.id }
                }
              }
            ]
          }
        });

        if (existing) {
          // Update existing
          const externalIds = existing.externalIds || {};
          externalIds[source] = clientData.id;
          
          await existing.update({
            ...clientData,
            externalIds,
            updatedBy: req.user.id
          }, { transaction });
          
          results.updated++;
        } else {
          // Create new
          const externalIds = {};
          externalIds[source] = clientData.id;
          
          await Client.create({
            ...clientData,
            externalIds,
            importSource: source,
            importBatchId: req.body.batchId,
            createdBy: req.user.id,
            updatedBy: req.user.id
          }, { transaction });
          
          results.created++;
        }
      } catch (error) {
        results.failed.push({
          data: clientData,
          error: error.message
        });
      }
    }

    await transaction.commit();

    // Log import activity
    await logCustomActivity(
      req,
      'IMPORT',
      'client',
      null,
      { 
        source,
        results
      }
    );

    res.json({
      success: true,
      message: `Import terminé: ${results.created} créés, ${results.updated} mis à jour, ${results.duplicates} doublons`,
      results
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Import error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de l\'import',
      error: error.message 
    });
  }
};

// controllers/clientController.js - ADD THESE METHODS

// @desc    Get clients grouped by status for Kanban
// @route   GET /api/clients/kanban/board
// @access  Private
exports.getKanbanBoard = async (req, res) => {
  try {
    const { responsable, source, search } = req.query;
    
    // Build filter
    const where = {};
    if (responsable) where.responsableInterne = responsable;
    if (source) where.source = source;
    
    // Search
    if (search) {
      where[Op.or] = [
        { nomContact: { [Op.iLike]: `%${search}%` } },
        { prenomContact: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { nomSociete: { [Op.iLike]: `%${search}%` } }
      ];
    }

    // Get all clients with minimal data for Kanban
    const clients = await Client.findAll({
      where,
      attributes: [
        'id', 'nomContact', 'prenomContact', 'email', 
        'nomSociete', 'statut', 'dejaSocieteHK', 'createdAt',
        'type', 'telephone', 'pays'
      ],
      include: [
        {
          model: User,
          as: 'responsable',
          attributes: ['id', 'nom', 'prenom']
        }
      ],
      order: [['updatedAt', 'DESC']]
    });

    // Group clients by status
    const statuses = [
      'Nouveau lead',
      'Contacter',
      'Intéressé',
      'En attente documents',
      'Paiement reçu',
      'Société créée',
      'Dossier clos',
      'Renouvellement à venir'
    ];

    const kanbanData = statuses.map(status => ({
      status,
      clients: clients.filter(c => c.statut === status).map(c => ({
        id: c.id,
        nom: `${c.prenomContact} ${c.nomContact}`,
        email: c.email,
        societe: c.nomSociete,
        telephone: c.telephone,
        pays: c.pays,
        type: c.type,
        dejaSocieteHK: c.dejaSocieteHK,
        responsable: c.responsable ? `${c.responsable.prenom} ${c.responsable.nom}` : null,
        createdAt: c.createdAt,
        avatar: `https://ui-avatars.com/api/?name=${c.prenomContact}+${c.nomContact}&background=random`
      }))
    }));

    // Get counts for each status
    const counts = await Client.findAll({
      attributes: [
        'statut',
        [sequelize.fn('COUNT', sequelize.col('statut')), 'count']
      ],
      group: ['statut']
    });

    const countMap = {};
    counts.forEach(c => {
      countMap[c.statut] = parseInt(c.dataValues.count);
    });

    res.json({
      success: true,
      data: kanbanData,
      counts: countMap
    });
  } catch (error) {
    console.error('❌ Get Kanban board error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération du tableau Kanban',
      error: error.message 
    });
  }
};

// @desc    Bulk update statuses (for drag & drop multiple)
// @route   POST /api/clients/kanban/bulk-update
// @access  Private (admin, manager)
exports.bulkUpdateStatus = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { updates } = req.body; // [{ clientId, newStatus, oldStatus }]
    
    const results = {
      success: [],
      failed: []
    };

    for (const update of updates) {
      try {
        const client = await Client.findByPk(update.clientId, { transaction });
        
        if (!client) {
          results.failed.push({
            clientId: update.clientId,
            reason: 'Client non trouvé'
          });
          continue;
        }

        // Add to history
        const history = client.statutHistory || [];
        history.push({
          from: client.statut,
          to: update.newStatus,
          changedBy: req.user.id,
          changedAt: new Date(),
          notes: update.notes || 'Déplacement via Kanban'
        });

        client.statut = update.newStatus;
        client.statutHistory = history;
        client.updatedBy = req.user.id;
        
        await client.save({ transaction });

        results.success.push({
          clientId: client.id,
          nom: `${client.prenomContact} ${client.nomContact}`,
          newStatus: client.statut
        });

        // Log activity
        await logCustomActivity(
          req,
          'STATUS_CHANGE',
          'client',
          client.id,
          { 
            from: update.oldStatus || client.statut,
            to: update.newStatus,
            bulk: true
          }
        );

      } catch (error) {
        results.failed.push({
          clientId: update.clientId,
          reason: error.message
        });
      }
    }

    await transaction.commit();

    res.json({
      success: true,
      message: `${results.success.length} clients mis à jour, ${results.failed.length} échecs`,
      results
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Bulk update error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la mise à jour multiple',
      error: error.message 
    });
  }
};

// @desc    Get status statistics
// @route   GET /api/clients/kanban/stats
// @access  Private
exports.getKanbanStats = async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const since = new Date();
    since.setDate(since.getDate() - parseInt(days));

    // Status distribution
    const distribution = await Client.findAll({
      attributes: [
        'statut',
        [sequelize.fn('COUNT', sequelize.col('statut')), 'count']
      ],
      group: ['statut']
    });

    // Status changes over time
    const changes = await Client.findAll({
      attributes: [
        [sequelize.fn('DATE', sequelize.col('updatedAt')), 'date'],
        'statut',
        [sequelize.fn('COUNT', sequelize.col('statut')), 'count']
      ],
      where: {
        updatedAt: { [Op.gte]: since }
      },
      group: [
        sequelize.fn('DATE', sequelize.col('updatedAt')),
        'statut'
      ],
      order: [[sequelize.fn('DATE', sequelize.col('updatedAt')), 'ASC']]
    });

    // Average time in each status
    const clients = await Client.findAll({
      attributes: ['id', 'statut', 'statutHistory', 'createdAt']
    });

    const avgTimeInStatus = {};
    const statuses = [
      'Nouveau lead',
      'Contacter',
      'Intéressé',
      'En attente documents',
      'Paiement reçu',
      'Société créée',
      'Dossier clos',
      'Renouvellement à venir'
    ];

    statuses.forEach(status => {
      avgTimeInStatus[status] = calculateAverageTimeInStatus(clients, status);
    });

    // Conversion rates
    const conversionRates = calculateConversionRates(clients);

    res.json({
      success: true,
      data: {
        distribution: distribution.map(d => ({
          status: d.statut,
          count: parseInt(d.dataValues.count)
        })),
        changesOverTime: changes.map(c => ({
          date: c.dataValues.date,
          status: c.statut,
          count: parseInt(c.dataValues.count)
        })),
        avgTimeInStatus,
        conversionRates,
        totalClients: clients.length
      }
    });
  } catch (error) {
    console.error('❌ Get Kanban stats error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des statistiques Kanban',
      error: error.message 
    });
  }
};

// Helper function to calculate average time in status
const calculateAverageTimeInStatus = (clients, targetStatus) => {
  let totalDays = 0;
  let count = 0;

  clients.forEach(client => {
    const history = client.statutHistory || [];
    let timeInStatus = 0;

    for (let i = 0; i < history.length; i++) {
      if (history[i].to === targetStatus) {
        const start = new Date(history[i].changedAt);
        const end = i < history.length - 1 
          ? new Date(history[i + 1].changedAt) 
          : new Date();
        
        timeInStatus = (end - start) / (1000 * 60 * 60 * 24); // days
        break;
      }
    }

    if (timeInStatus > 0) {
      totalDays += timeInStatus;
      count++;
    }
  });

  return count > 0 ? Math.round(totalDays / count * 10) / 10 : 0;
};

// Helper function to calculate conversion rates
const calculateConversionRates = (clients) => {
  const total = clients.length;
  if (total === 0) return {};

  const statusCounts = {};
  clients.forEach(c => {
    statusCounts[c.statut] = (statusCounts[c.statut] || 0) + 1;
  });

  const rates = {
    leadToContact: statusCounts['Contacter'] / total * 100,
    contactToInteresse: statusCounts['Intéressé'] / total * 100,
    interesseToPayment: statusCounts['Paiement recu'] / total * 100,
    paymentToCreation: statusCounts['Société créée'] / total * 100,
    overallConversion: statusCounts['Dossier clos'] / total * 100
  };

  return rates;
};

// @desc    Get status configuration (editable by admin)
// @route   GET /api/clients/kanban/config
// @access  Private
exports.getKanbanConfig = async (req, res) => {
  try {
    const defaultStatuses = [
      { id: 1, name: 'Nouveau lead', color: '#3b82f6', order: 1 },
      { id: 2, name: 'Contacter', color: '#f59e0b', order: 2 },
      { id: 3, name: 'Intéressé', color: '#10b981', order: 3 },
      { id: 4, name: 'En attente documents', color: '#ef4444', order: 4 },
      { id: 5, name: 'Paiement reçu', color: '#8b5cf6', order: 5 },
      { id: 6, name: 'Société créée', color: '#06b6d4', order: 6 },
      { id: 7, name: 'Dossier clos', color: '#6b7280', order: 7 },
      { id: 8, name: 'Renouvellement à venir', color: '#f97316', order: 8 }
    ];

    // In a real app, you'd store this in a settings table
    // For now, return defaults
    res.json({
      success: true,
      data: defaultStatuses
    });
  } catch (error) {
    console.error('❌ Get Kanban config error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération de la configuration Kanban',
      error: error.message 
    });
  }
};