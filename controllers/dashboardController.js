// controllers/dashboardController.js
const { Client, Company, Invoice, Document, Reminder, ActivityLog, User } = require('../models');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');

// @desc    Get main dashboard overview (Section 7)
// @route   GET /api/dashboard/overview
// @access  Private
exports.getOverview = async (req, res) => {
  try {
    const now = new Date();
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
    
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    // Run all queries in parallel
    const [
      totalLeads,
      activeClients,
      totalCompanies,
      upcomingRenewals,
      pendingPayments,
      recentActivity,
      monthlyNewClients,
      monthlyRevenue,
      expiringDocuments,
      overdueReminders,
      userStats
    ] = await Promise.all([
      // Total leads (Section 7)
      Client.count({ 
        where: {
          statut: { [Op.in]: ['Nouveau lead', 'Contacter', 'Intéressé'] }
        }
      }),

      // Active clients (Section 7)
      Client.count({ 
        where: {
          statut: { [Op.notIn]: ['Dossier clos'] }
        }
      }),

      // Companies active (Section 7)
      Company.count({ where: { statut: 'Active' } }),

      // Upcoming renewals in 30 days (Section 7)
      Company.count({
        where: {
          [Op.or]: [
            { brExpiryDate: { [Op.between]: [now, thirtyDaysFromNow] } },
            { annualReturnDueDate: { [Op.between]: [now, thirtyDaysFromNow] } }
          ],
          statut: 'Active'
        }
      }),

      // Payments pending (Section 7)
      Invoice.findAll({
        where: {
          statutPaiement: { [Op.in]: ['En attente', 'Partiel'] }
        },
        attributes: [
          [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
          [sequelize.fn('SUM', sequelize.col('montantFacture')), 'totalAmount']
        ],
        raw: true
      }),

      // Recent activity log (Section 7)
      ActivityLog.findAll({
        limit: 10,
        order: [['createdAt', 'DESC']],
        include: [
          {
            model: User,
            as: 'activityUser',
            attributes: ['id', 'nom', 'prenom', 'email']
          }
        ]
      }),

      // New clients this month
      Client.count({
        where: {
          createdAt: { [Op.gte]: startOfMonth }
        }
      }),

      // Revenue this month
      Invoice.sum('montantFacture', {
        where: {
          datePaiement: { [Op.gte]: startOfMonth },
          statutPaiement: 'Payé'
        }
      }),

      // Expiring documents
      Document.count({
        where: {
          expiryDate: { [Op.between]: [now, thirtyDaysFromNow] }
        }
      }),

      // Overdue reminders
      Reminder.count({
        where: {
          dueDate: { [Op.lt]: now },
          status: { [Op.in]: ['pending', 'sent'] }
        }
      }),

      // User statistics
      User.findAll({
        attributes: [
          'role',
          [sequelize.fn('COUNT', sequelize.col('role')), 'count']
        ],
        group: ['role']
      })
    ]);

    // Get status distribution for chart
    const statusDistribution = await Client.findAll({
      attributes: [
        'statut',
        [sequelize.fn('COUNT', sequelize.col('statut')), 'count']
      ],
      group: ['statut']
    });

    // Get recent companies
    const recentCompanies = await Company.findAll({
      limit: 5,
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact']
        }
      ]
    });

    // Get recent invoices
    const recentInvoices = await Invoice.findAll({
      where: {
        statutPaiement: { [Op.in]: ['En attente', 'Partiel'] }
      },
      limit: 5,
      order: [['dateFacture', 'DESC']],
      include: [
        {
          model: Client,
          as: 'invoiceClient',
          attributes: ['id', 'nomContact', 'prenomContact']
        }
      ]
    });

    res.json({
      success: true,
      data: {
        // Section 7 required metrics
        metrics: {
          totalLeads,
          activeClients,
          companiesActive: totalCompanies,
          upcomingRenewals: {
            count: upcomingRenewals,
            inNext30Days: upcomingRenewals
          },
          paymentsPending: {
            count: pendingPayments[0]?.count || 0,
            amount: parseFloat(pendingPayments[0]?.totalAmount) || 0,
            currency: 'EUR'
          }
        },
        // Additional useful metrics
        additionalMetrics: {
          newClientsThisMonth: monthlyNewClients,
          revenueThisMonth: monthlyRevenue || 0,
          expiringDocuments,
          overdueReminders
        },
        // Charts data
        charts: {
          statusDistribution: statusDistribution.map(item => ({
            status: item.statut,
            count: parseInt(item.dataValues.count)
          })),
          userDistribution: userStats.map(item => ({
            role: item.role,
            count: parseInt(item.dataValues.count)
          }))
        },
        // Recent activity (Section 7)
        recentActivity: recentActivity.map(activity => ({
          id: activity.id,
          user: activity.activityUser ? 
            `${activity.activityUser.prenom} ${activity.activityUser.nom}` : 
            'Système',
          action: activity.action,
          entityType: activity.entityType,
          details: activity.changes || activity.metadata,
          timestamp: activity.createdAt,
          ipAddress: activity.ipAddress
        })),
        // Recent items
        recentCompanies: recentCompanies.map(company => ({
          id: company.id,
          nomSociete: company.nomSociete,
          client: company.owner ? 
            `${company.owner.prenomContact} ${company.owner.nomContact}` : 
            'N/A',
          statut: company.statut
        })),
        recentInvoices: recentInvoices.map(invoice => ({
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          client: invoice.invoiceClient ? 
            `${invoice.invoiceClient.prenomContact} ${invoice.invoiceClient.nomContact}` : 
            'N/A',
          montant: invoice.montantFacture,
          devise: invoice.devise,
          statut: invoice.statutPaiement
        })),
        // Timestamp
        generatedAt: new Date()
      }
    });
  } catch (error) {
    console.error('❌ Dashboard overview error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des données du tableau de bord',
      error: error.message 
    });
  }
};

// @desc    Get client statistics
// @route   GET /api/dashboard/clients/stats
// @access  Private
exports.getClientStats = async (req, res) => {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    const [total, byStatus, byType, bySource, byCountry, newThisMonth, newThisYear, withCompanies, withPassport] = await Promise.all([
      Client.count(),
      
      Client.findAll({
        attributes: [
          'statut',
          [sequelize.fn('COUNT', sequelize.col('statut')), 'count']
        ],
        group: ['statut']
      }),
      
      Client.findAll({
        attributes: [
          'type',
          [sequelize.fn('COUNT', sequelize.col('type')), 'count']
        ],
        group: ['type']
      }),
      
      Client.findAll({
        attributes: [
          'source',
          [sequelize.fn('COUNT', sequelize.col('source')), 'count']
        ],
        group: ['source']
      }),
      
      Client.findAll({
        attributes: [
          'pays',
          [sequelize.fn('COUNT', sequelize.col('pays')), 'count']
        ],
        group: ['pays'],
        limit: 10,
        order: [[sequelize.fn('COUNT', sequelize.col('pays')), 'DESC']]
      }),
      
      Client.count({ where: { createdAt: { [Op.gte]: startOfMonth } } }),
      Client.count({ where: { createdAt: { [Op.gte]: startOfYear } } }),
      
      Client.count({
        include: [{
          model: Company,
          as: 'companies',
          required: true
        }]
      }),
      
      Client.count({
        where: {
          passeport: { [Op.ne]: null }
        }
      })
    ]);

    res.json({
      success: true,
      data: {
        total,
        byStatus: byStatus.map(s => ({ status: s.statut, count: parseInt(s.dataValues.count) })),
        byType: byType.map(t => ({ type: t.type, count: parseInt(t.dataValues.count) })),
        bySource: bySource.map(s => ({ source: s.source, count: parseInt(s.dataValues.count) })),
        byCountry: byCountry.map(c => ({ country: c.pays, count: parseInt(c.dataValues.count) })),
        newThisMonth,
        newThisYear,
        withCompanies,
        withPassport
      }
    });
  } catch (error) {
    console.error('❌ Client stats error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des statistiques clients',
      error: error.message 
    });
  }
};

// @desc    Get client timeline
// @route   GET /api/dashboard/clients/timeline
// @access  Private
exports.getClientTimeline = async (req, res) => {
  try {
    const { months = 12 } = req.query;
    const endDate = new Date();
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - parseInt(months));

    const timeline = await Client.findAll({
      attributes: [
        [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt')), 'month'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: {
        createdAt: { [Op.between]: [startDate, endDate] }
      },
      group: [sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt'))],
      order: [[sequelize.fn('DATE_TRUNC', 'month', sequelize.col('createdAt')), 'ASC']]
    });

    const monthNames = [
      'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
      'Juil', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'
    ];

    const formattedTimeline = timeline.map(item => {
      const date = new Date(item.dataValues.month);
      return {
        period: `${monthNames[date.getMonth()]} ${date.getFullYear()}`,
        count: parseInt(item.dataValues.count)
      };
    });

    res.json({
      success: true,
      data: formattedTimeline
    });
  } catch (error) {
    console.error('❌ Client timeline error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération de la timeline',
      error: error.message 
    });
  }
};

// @desc    Get company statistics
// @route   GET /api/dashboard/companies/stats
// @access  Private
exports.getCompanyStats = async (req, res) => {
  try {
    const now = new Date();
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    const [total, byStatus, active, brExpiringSoon, annualReturnDue] = await Promise.all([
      Company.count(),
      
      Company.findAll({
        attributes: [
          'statut',
          [sequelize.fn('COUNT', sequelize.col('statut')), 'count']
        ],
        group: ['statut']
      }),
      
      Company.count({ where: { statut: 'Active' } }),
      
      Company.count({
        where: {
          brExpiryDate: { [Op.between]: [now, thirtyDaysFromNow] },
          statut: 'Active'
        }
      }),
      
      Company.count({
        where: {
          annualReturnDueDate: { [Op.between]: [now, thirtyDaysFromNow] },
          statut: 'Active'
        }
      })
    ]);

    res.json({
      success: true,
      data: {
        total,
        active,
        byStatus: byStatus.map(s => ({ status: s.statut, count: parseInt(s.dataValues.count) })),
        brExpiringSoon,
        annualReturnDue
      }
    });
  } catch (error) {
    console.error('❌ Company stats error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des statistiques sociétés',
      error: error.message 
    });
  }
};

// @desc    Get invoice statistics
// @route   GET /api/dashboard/invoices/stats
// @access  Private
exports.getInvoiceStats = async (req, res) => {
  try {
    const now = new Date();
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    const [total, byStatus, byCurrency, pending, upcoming, overdue] = await Promise.all([
      Invoice.findOne({
        attributes: [
          [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
          [sequelize.fn('SUM', sequelize.col('montantFacture')), 'totalAmount'],
          [sequelize.fn('SUM', sequelize.literal("CASE WHEN statutPaiement = 'Payé' THEN montantFacture ELSE 0 END")), 'paidAmount']
        ]
      }),
      
      Invoice.findAll({
        attributes: [
          'statutPaiement',
          [sequelize.fn('COUNT', sequelize.col('statutPaiement')), 'count'],
          [sequelize.fn('SUM', sequelize.col('montantFacture')), 'amount']
        ],
        group: ['statutPaiement']
      }),
      
      Invoice.findAll({
        attributes: [
          'devise',
          [sequelize.fn('COUNT', sequelize.col('devise')), 'count'],
          [sequelize.fn('SUM', sequelize.col('montantFacture')), 'amount']
        ],
        group: ['devise']
      }),
      
      Invoice.findOne({
        where: {
          statutPaiement: { [Op.in]: ['En attente', 'Partiel'] }
        },
        attributes: [
          [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
          [sequelize.fn('SUM', sequelize.col('montantFacture')), 'amount']
        ]
      }),
      
      Invoice.findOne({
        where: {
          prochaineEcheance: { [Op.between]: [now, thirtyDaysFromNow] },
          statutPaiement: { [Op.in]: ['En attente', 'Partiel'] }
        },
        attributes: [
          [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
          [sequelize.fn('SUM', sequelize.col('montantFacture')), 'amount']
        ]
      }),
      
      Invoice.findOne({
        where: {
          prochaineEcheance: { [Op.lt]: now },
          statutPaiement: { [Op.in]: ['En attente', 'Partiel'] }
        },
        attributes: [
          [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
          [sequelize.fn('SUM', sequelize.col('montantFacture')), 'amount']
        ]
      })
    ]);

    res.json({
      success: true,
      data: {
        total: {
          count: parseInt(total.dataValues.count) || 0,
          totalAmount: parseFloat(total.dataValues.totalAmount) || 0,
          paidAmount: parseFloat(total.dataValues.paidAmount) || 0
        },
        byStatus: byStatus.map(s => ({
          status: s.statutPaiement,
          count: parseInt(s.dataValues.count),
          amount: parseFloat(s.dataValues.amount)
        })),
        byCurrency: byCurrency.map(c => ({
          currency: c.devise,
          count: parseInt(c.dataValues.count),
          amount: parseFloat(c.dataValues.amount)
        })),
        pending: {
          count: parseInt(pending?.dataValues?.count) || 0,
          amount: parseFloat(pending?.dataValues?.amount) || 0
        },
        upcoming: {
          count: parseInt(upcoming?.dataValues?.count) || 0,
          amount: parseFloat(upcoming?.dataValues?.amount) || 0
        },
        overdue: {
          count: parseInt(overdue?.dataValues?.count) || 0,
          amount: parseFloat(overdue?.dataValues?.amount) || 0
        }
      }
    });
  } catch (error) {
    console.error('❌ Invoice stats error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des statistiques factures',
      error: error.message 
    });
  }
};

// @desc    Get recent activity
// @route   GET /api/dashboard/activity/recent
// @access  Private
exports.getRecentActivity = async (req, res) => {
  try {
    const { limit = 20 } = req.query;

    const activities = await ActivityLog.findAll({
      limit: parseInt(limit),
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: User,
          as: 'activityUser',
          attributes: ['id', 'nom', 'prenom', 'email']
        }
      ]
    });

    const result = activities.map(activity => ({
      id: activity.id,
      user: activity.activityUser ? 
        `${activity.activityUser.prenom} ${activity.activityUser.nom}` : 
        'Système',
      userEmail: activity.activityUser?.email,
      action: activity.action,
      entityType: activity.entityType,
      description: getActivityDescription(activity),
      timestamp: activity.createdAt,
      ipAddress: activity.ipAddress,
      status: activity.status
    }));

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('❌ Recent activity error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des activités récentes',
      error: error.message 
    });
  }
};

// Helper function for activity descriptions
const getActivityDescription = (activity) => {
  const actionMap = {
    'CREATE': 'a créé',
    'UPDATE': 'a modifié',
    'DELETE': 'a supprimé',
    'VIEW': 'a consulté',
    'LOGIN': 's\'est connecté',
    'LOGOUT': 's\'est déconnecté',
    '2FA_VERIFY': 'a vérifié 2FA',
    'DOWNLOAD': 'a téléchargé',
    'UPLOAD': 'a téléchargé',
    'STATUS_CHANGE': 'a changé le statut de',
    'EXPORT': 'a exporté'
  };

  const entityMap = {
    'client': 'client',
    'company': 'société',
    'invoice': 'facture',
    'document': 'document',
    'user': 'utilisateur',
    'reminder': 'rappel'
  };

  const action = actionMap[activity.action] || activity.action;
  const entity = entityMap[activity.entityType] || activity.entityType;
  
  return `${action} ${entity}`;
};