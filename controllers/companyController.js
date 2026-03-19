// controllers/companyController.js
const { Company, Client, User } = require('../models');
const { sequelize } = require('../config/database');
const { logCustomActivity } = require('../middleware/activityLogger');
const { Op } = require('sequelize');

// @desc    Get all companies with filtering
// @route   GET /api/companies
// @access  Private
exports.getCompanies = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search,
      statut,
      clientId,
      brExpiring,
      annualReturnDue,
      sortBy = 'createdAt',
      sortOrder = 'DESC'
    } = req.query;

    const where = {};

    if (statut) where.statut = statut;
    if (clientId) where.clientId = clientId;

    // Search
    if (search) {
      where[Op.or] = [
        { nomSociete: { [Op.iLike]: `%${search}%` } },
        { companyNumber: { [Op.iLike]: `%${search}%` } }
      ];
    }

    // Filter by expiring BR
    if (brExpiring === 'true') {
      const thirtyDays = new Date();
      thirtyDays.setDate(thirtyDays.getDate() + 30);
      where.brExpiryDate = {
        [Op.between]: [new Date(), thirtyDays]
      };
    }

    // Filter by annual return due
    if (annualReturnDue === 'true') {
      const thirtyDays = new Date();
      thirtyDays.setDate(thirtyDays.getDate() + 30);
      where.annualReturnDueDate = {
        [Op.between]: [new Date(), thirtyDays]
      };
    }

    const offset = (page - 1) * limit;

    const companies = await Company.findAndCountAll({
      where,
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact', 'email']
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

    // Add days until expiry to each company
    const now = new Date();
    const companiesWithExpiry = companies.rows.map(company => {
      const companyData = company.toJSON();
      
      if (company.brExpiryDate) {
        const brDays = Math.ceil((new Date(company.brExpiryDate) - now) / (1000 * 60 * 60 * 24));
        companyData.daysUntilBRExpiry = brDays;
        companyData.brExpiryStatus = brDays <= 30 ? 'urgent' : brDays <= 60 ? 'warning' : 'good';
      }
      
      if (company.annualReturnDueDate) {
        const arDays = Math.ceil((new Date(company.annualReturnDueDate) - now) / (1000 * 60 * 60 * 24));
        companyData.daysUntilAnnualReturn = arDays;
        companyData.annualReturnStatus = arDays <= 30 ? 'urgent' : arDays <= 60 ? 'warning' : 'good';
      }
      
      return companyData;
    });

    res.json({
      success: true,
      data: companiesWithExpiry,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: companies.count,
        pages: Math.ceil(companies.count / limit)
      }
    });
  } catch (error) {
    console.error('❌ Get companies error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des sociétés',
      error: error.message 
    });
  }
};

// @desc    Get single company by ID
// @route   GET /api/companies/:id
// @access  Private
exports.getCompanyById = async (req, res) => {
  try {
    const company = await Company.findByPk(req.params.id, {
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact', 'email', 'telephone']
        },
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'nom', 'prenom', 'email']
        },
        {
          model: User,
          as: 'updater',
          attributes: ['id', 'nom', 'prenom', 'email']
        }
      ]
    });

    if (!company) {
      return res.status(404).json({ 
        message: 'Société non trouvée' 
      });
    }

    // Log activity
    await logCustomActivity(
      req,
      'VIEW',
      'company',
      company.id,
      { companyName: company.nomSociete }
    );

    res.json({
      success: true,
      data: company
    });
  } catch (error) {
    console.error('❌ Get company error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération de la société',
      error: error.message 
    });
  }
};

// @desc    Create new company
// @route   POST /api/companies
// @access  Private (admin, manager)
exports.createCompany = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    // Check if client exists
    const client = await Client.findByPk(req.body.clientId);
    if (!client) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Client non trouvé' 
      });
    }

    // Check if company number already exists
    const existingCompany = await Company.findOne({
      where: { companyNumber: req.body.companyNumber }
    });

    if (existingCompany) {
      await transaction.rollback();
      return res.status(400).json({ 
        message: 'Une société avec ce numéro existe déjà' 
      });
    }

    const companyData = {
      ...req.body,
      createdBy: req.user.id,
      updatedBy: req.user.id
    };

    const company = await Company.create(companyData, { transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'CREATE',
      'company',
      company.id,
      { 
        companyName: company.nomSociete,
        clientId: company.clientId
      }
    );

    res.status(201).json({
      success: true,
      message: 'Société créée avec succès',
      data: company
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Create company error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la création de la société',
      error: error.message 
    });
  }
};

// @desc    Update company
// @route   PUT /api/companies/:id
// @access  Private (admin, manager)
exports.updateCompany = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const company = await Company.findByPk(req.params.id, { transaction });

    if (!company) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Société non trouvée' 
      });
    }

    // If company number is being changed, check for duplicates
    if (req.body.companyNumber && req.body.companyNumber !== company.companyNumber) {
      const existingCompany = await Company.findOne({
        where: { companyNumber: req.body.companyNumber }
      });

      if (existingCompany) {
        await transaction.rollback();
        return res.status(400).json({ 
          message: 'Une société avec ce numéro existe déjà' 
        });
      }
    }

    const oldData = company.toJSON();
    await company.update(req.body, { transaction });
    company.updatedBy = req.user.id;
    await company.save({ transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'UPDATE',
      'company',
      company.id,
      { 
        old: oldData,
        new: req.body,
        changes: Object.keys(req.body)
      }
    );

    res.json({
      success: true,
      message: 'Société mise à jour avec succès',
      data: company
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Update company error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la mise à jour de la société',
      error: error.message 
    });
  }
};

// @desc    Delete company
// @route   DELETE /api/companies/:id
// @access  Private (admin only)
exports.deleteCompany = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const company = await Company.findByPk(req.params.id, { transaction });

    if (!company) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Société non trouvée' 
      });
    }

    const companyName = company.nomSociete;
    await company.destroy({ transaction });
    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'DELETE',
      'company',
      req.params.id,
      { 
        companyName,
        clientId: company.clientId
      }
    );

    res.json({
      success: true,
      message: 'Société supprimée avec succès'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Delete company error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la suppression de la société',
      error: error.message 
    });
  }
};

// @desc    Update KYC data
// @route   PATCH /api/companies/:id/kyc
// @access  Private (admin, manager)
exports.updateKYC = async (req, res) => {
  try {
    const company = await Company.findByPk(req.params.id);

    if (!company) {
      return res.status(404).json({ 
        message: 'Société non trouvée' 
      });
    }

    // Merge existing KYC with new data
    const updatedKYC = {
      clientName: {
        ...company.kyc.clientName,
        ...(req.body.clientName || {})
      },
      businessInfo: {
        ...company.kyc.businessInfo,
        ...(req.body.businessInfo || {})
      }
    };

    company.kyc = updatedKYC;
    company.updatedBy = req.user.id;
    await company.save();

    // Log activity
    await logCustomActivity(
      req,
      'UPDATE',
      'company',
      company.id,
      { 
        action: 'KYC_UPDATE',
        companyName: company.nomSociete
      }
    );

    res.json({
      success: true,
      message: 'KYC mis à jour avec succès',
      data: company.kyc
    });
  } catch (error) {
    console.error('❌ Update KYC error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la mise à jour du KYC',
      error: error.message 
    });
  }
};

// @desc    Get companies by client
// @route   GET /api/companies/client/:clientId
// @access  Private
exports.getCompaniesByClient = async (req, res) => {
  try {
    const companies = await Company.findAll({
      where: { clientId: req.params.clientId },
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'nom', 'prenom']
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      data: companies
    });
  } catch (error) {
    console.error('❌ Get companies by client error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des sociétés',
      error: error.message 
    });
  }
};

// @desc    Update document references
// @route   PATCH /api/companies/:id/documents
// @access  Private (admin, manager)
exports.updateDocuments = async (req, res) => {
  try {
    const company = await Company.findByPk(req.params.id);

    if (!company) {
      return res.status(404).json({ 
        message: 'Société non trouvée' 
      });
    }

    // Merge existing documents with new ones
    const updatedDocs = {
      ...company.documents,
      ...req.body
    };

    company.documents = updatedDocs;
    company.updatedBy = req.user.id;
    await company.save();

    res.json({
      success: true,
      message: 'Documents mis à jour avec succès',
      data: company.documents
    });
  } catch (error) {
    console.error('❌ Update documents error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la mise à jour des documents',
      error: error.message 
    });
  }
};

// @desc    Get expiry summary statistics
// @route   GET /api/companies/stats/expiry-summary
// @access  Private
exports.getExpirySummary = async (req, res) => {
  try {
    const now = new Date();
    const thirtyDays = new Date();
    thirtyDays.setDate(thirtyDays.getDate() + 30);
    const sixtyDays = new Date();
    sixtyDays.setDate(sixtyDays.getDate() + 60);
    const ninetyDays = new Date();
    ninetyDays.setDate(ninetyDays.getDate() + 90);

    // BR Expiry stats
    const brStats = {
      expired: await Company.count({
        where: {
          brExpiryDate: { [Op.lt]: now },
          statut: 'Active'
        }
      }),
      expiring30: await Company.count({
        where: {
          brExpiryDate: { [Op.between]: [now, thirtyDays] },
          statut: 'Active'
        }
      }),
      expiring60: await Company.count({
        where: {
          brExpiryDate: { [Op.between]: [thirtyDays, sixtyDays] },
          statut: 'Active'
        }
      }),
      expiring90: await Company.count({
        where: {
          brExpiryDate: { [Op.between]: [sixtyDays, ninetyDays] },
          statut: 'Active'
        }
      })
    };

    // Annual Return stats
    const arStats = {
      expired: await Company.count({
        where: {
          annualReturnDueDate: { [Op.lt]: now },
          statut: 'Active'
        }
      }),
      expiring30: await Company.count({
        where: {
          annualReturnDueDate: { [Op.between]: [now, thirtyDays] },
          statut: 'Active'
        }
      }),
      expiring60: await Company.count({
        where: {
          annualReturnDueDate: { [Op.between]: [thirtyDays, sixtyDays] },
          statut: 'Active'
        }
      }),
      expiring90: await Company.count({
        where: {
          annualReturnDueDate: { [Op.between]: [sixtyDays, ninetyDays] },
          statut: 'Active'
        }
      })
    };

    res.json({
      success: true,
      data: {
        br: brStats,
        annualReturn: arStats,
        totalActive: await Company.count({ where: { statut: 'Active' } })
      }
    });
  } catch (error) {
    console.error('❌ Get expiry summary error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des statistiques',
      error: error.message 
    });
  }
};