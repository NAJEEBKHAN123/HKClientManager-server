// controllers/documentController.js
const { Document, Client, Company, User } = require('../models');
const { sequelize } = require('../config/database');
const { logCustomActivity } = require('../middleware/activityLogger');
const { storageDir } = require('../middleware/upload');
const fs = require('fs');
const path = require('path');
const { Op } = require('sequelize');

// @desc    Upload document
// @route   POST /api/documents/upload
// @access  Private
exports.uploadDocument = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Aucun fichier fourni' });
    }

    const {
      clientId,
      companyId,
      documentType,
      description,
      expiryDate
    } = req.body;

    // Validate client if provided
    if (clientId) {
      const client = await Client.findByPk(clientId);
      if (!client) {
        await transaction.rollback();
        // Delete uploaded file
        fs.unlinkSync(req.file.path);
        return res.status(404).json({ message: 'Client non trouvé' });
      }
    }

    // Validate company if provided
    if (companyId) {
      const company = await Company.findByPk(companyId);
      if (!company) {
        await transaction.rollback();
        fs.unlinkSync(req.file.path);
        return res.status(404).json({ message: 'Société non trouvée' });
      }
    }

    // Create document record
    const document = await Document.create({
      clientId: clientId || null,
      companyId: companyId || null,
      userId: req.user.id,
      documentType: documentType || 'other',
      originalFilename: req.file.originalname,
      storedFilename: path.basename(req.file.path),
      filePath: req.file.path,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      description,
      expiryDate,
      uploadedBy: req.user.id,
      accessLog: []
    }, { transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'UPLOAD',
      'document',
      document.id,
      {
        documentType,
        filename: req.file.originalname,
        fileSize: req.file.size,
        clientId,
        companyId
      }
    );

    res.status(201).json({
      success: true,
      message: 'Document téléchargé avec succès',
      data: {
        id: document.id,
        documentType: document.documentType,
        originalFilename: document.originalFilename,
        fileSize: document.fileSize,
        mimeType: document.mimeType,
        createdAt: document.createdAt
      }
    });
  } catch (error) {
    await transaction.rollback();
    // Delete file if database insert failed
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    console.error('❌ Upload error:', error);
    res.status(500).json({
      message: 'Erreur lors du téléchargement',
      error: error.message
    });
  }
};

// @desc    Get all documents with filtering
// @route   GET /api/documents
// @access  Private
exports.getDocuments = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      documentType,
      clientId,
      companyId,
      userId,
      search,
      sortBy = 'createdAt',
      sortOrder = 'DESC'
    } = req.query;

    const where = {};

    if (documentType) where.documentType = documentType;
    if (clientId) where.clientId = clientId;
    if (companyId) where.companyId = companyId;
    if (userId) where.uploadedBy = userId;

    // Search by filename
    if (search) {
      where.originalFilename = { [Op.iLike]: `%${search}%` };
    }

    const offset = (page - 1) * limit;

    const documents = await Document.findAndCountAll({
      where,
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact', 'email']
        },
        {
          model: Company,
          as: 'company',
          attributes: ['id', 'nomSociete', 'companyNumber']
        },
        {
          model: User,
          as: 'uploader',
          attributes: ['id', 'nom', 'prenom', 'email']
        }
      ],
      order: [[sortBy, sortOrder]],
      limit: parseInt(limit),
      offset: parseInt(offset),
      distinct: true
    });

    res.json({
      success: true,
      data: documents.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: documents.count,
        pages: Math.ceil(documents.count / limit)
      }
    });
  } catch (error) {
    console.error('❌ Get documents error:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération des documents',
      error: error.message
    });
  }
};

// @desc    Get single document
// @route   GET /api/documents/:id
// @access  Private
exports.getDocument = async (req, res) => {
  try {
    const document = await Document.findByPk(req.params.id, {
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact']
        },
        {
          model: Company,
          as: 'company',
          attributes: ['id', 'nomSociete']
        },
        {
          model: User,
          as: 'uploader',
          attributes: ['id', 'nom', 'prenom', 'email']
        }
      ]
    });

    if (!document) {
      return res.status(404).json({ message: 'Document non trouvé' });
    }

    res.json({
      success: true,
      data: document
    });
  } catch (error) {
    console.error('❌ Get document error:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération du document',
      error: error.message
    });
  }
};

// @desc    Download document (secure access with logging)
// @route   GET /api/documents/:id/download
// @access  Private
exports.downloadDocument = async (req, res) => {
  try {
    const document = await Document.findByPk(req.params.id);

    if (!document) {
      return res.status(404).json({ message: 'Document non trouvé' });
    }

    // Check if file exists
    if (!fs.existsSync(document.filePath)) {
      return res.status(404).json({ message: 'Fichier non trouvé sur le serveur' });
    }

    // Log access (Section 4.5 requirement)
    await document.logAccess(req.user.id, req.ip);

    // Log activity
    await logCustomActivity(
      req,
      'DOWNLOAD',
      'document',
      document.id,
      {
        filename: document.originalFilename,
        fileSize: document.fileSize
      }
    );

    // Set headers for download
    res.setHeader('Content-Type', document.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${document.originalFilename}"`);
    res.setHeader('Content-Length', document.fileSize);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // Send file
    res.sendFile(document.filePath);
  } catch (error) {
    console.error('❌ Download error:', error);
    res.status(500).json({
      message: 'Erreur lors du téléchargement',
      error: error.message
    });
  }
};

// @desc    View document in browser (for PDFs, images)
// @route   GET /api/documents/:id/view
// @access  Private
exports.viewDocument = async (req, res) => {
  try {
    const document = await Document.findByPk(req.params.id);

    if (!document) {
      return res.status(404).json({ message: 'Document non trouvé' });
    }

    // Check if file exists
    if (!fs.existsSync(document.filePath)) {
      return res.status(404).json({ message: 'Fichier non trouvé sur le serveur' });
    }

    // Only allow viewing for certain types
    const viewableTypes = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!viewableTypes.includes(document.mimeType)) {
      return res.status(400).json({
        message: 'Ce type de fichier ne peut pas être affiché. Utilisez le téléchargement.'
      });
    }

    // Log access
    await document.logAccess(req.user.id, req.ip);

    // Log activity
    await logCustomActivity(
      req,
      'VIEW',
      'document',
      document.id,
      {
        filename: document.originalFilename,
        action: 'view_in_browser'
      }
    );

    // Set headers for viewing
    res.setHeader('Content-Type', document.mimeType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // Send file
    res.sendFile(document.filePath);
  } catch (error) {
    console.error('❌ View error:', error);
    res.status(500).json({
      message: 'Erreur lors de l\'affichage',
      error: error.message
    });
  }
};

// @desc    Delete document
// @route   DELETE /api/documents/:id
// @access  Private (admin only)
exports.deleteDocument = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const document = await Document.findByPk(req.params.id, { transaction });

    if (!document) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Document non trouvé' });
    }

    // Delete physical file
    if (fs.existsSync(document.filePath)) {
      fs.unlinkSync(document.filePath);
    }

    // Delete database record
    await document.destroy({ transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'DELETE',
      'document',
      req.params.id,
      {
        filename: document.originalFilename,
        documentType: document.documentType
      }
    );

    res.json({
      success: true,
      message: 'Document supprimé avec succès'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Delete error:', error);
    res.status(500).json({
      message: 'Erreur lors de la suppression',
      error: error.message
    });
  }
};

// @desc    Get document access log
// @route   GET /api/documents/:id/access-log
// @access  Private (admin, manager)
exports.getAccessLog = async (req, res) => {
  try {
    const document = await Document.findByPk(req.params.id, {
      attributes: ['id', 'originalFilename', 'accessLog'],
      include: [
        {
          model: User,
          as: 'uploader',
          attributes: ['id', 'nom', 'prenom']
        }
      ]
    });

    if (!document) {
      return res.status(404).json({ message: 'Document non trouvé' });
    }

    // Get user details for access log
    const accessLogWithUsers = await Promise.all(
      document.accessLog.map(async (entry) => {
        const user = await User.findByPk(entry.accessedBy, {
          attributes: ['id', 'nom', 'prenom', 'email']
        });
        return {
          ...entry,
          user
        };
      })
    );

    res.json({
      success: true,
      data: {
        documentId: document.id,
        filename: document.originalFilename,
        uploader: document.uploader,
        accessLog: accessLogWithUsers
      }
    });
  } catch (error) {
    console.error('❌ Get access log error:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération du journal d\'accès',
      error: error.message
    });
  }
};

// @desc    Get documents by client
// @route   GET /api/documents/client/:clientId
// @access  Private
exports.getDocumentsByClient = async (req, res) => {
  try {
    const documents = await Document.findAll({
      where: { clientId: req.params.clientId },
      include: [
        {
          model: Company,
          as: 'company',
          attributes: ['id', 'nomSociete']
        },
        {
          model: User,
          as: 'uploader',
          attributes: ['id', 'nom', 'prenom']
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      data: documents
    });
  } catch (error) {
    console.error('❌ Get documents by client error:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération des documents',
      error: error.message
    });
  }
};

// @desc    Get documents by company
// @route   GET /api/documents/company/:companyId
// @access  Private
exports.getDocumentsByCompany = async (req, res) => {
  try {
    const documents = await Document.findAll({
      where: { companyId: req.params.companyId },
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact']
        },
        {
          model: User,
          as: 'uploader',
          attributes: ['id', 'nom', 'prenom']
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      data: documents
    });
  } catch (error) {
    console.error('❌ Get documents by company error:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération des documents',
      error: error.message
    });
  }
};