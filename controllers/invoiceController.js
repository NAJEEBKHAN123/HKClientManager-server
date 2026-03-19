// controllers/invoiceController.js
const { Invoice, Client, Company, User } = require('../models');
const { sequelize } = require('../config/database');
const { logCustomActivity } = require('../middleware/activityLogger');
const { Op } = require('sequelize');

// @desc    Get all invoices with filtering
// @route   GET /api/invoices
// @access  Private
exports.getInvoices = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      statutPaiement,
      clientId,
      companyId,
      devise,
      abonnementAnnuel,
      startDate,
      endDate,
      search,
      sortBy = 'dateFacture',
      sortOrder = 'DESC'
    } = req.query;

    const where = {};

    if (statutPaiement) where.statutPaiement = statutPaiement;
    if (clientId) where.clientId = clientId;
    if (companyId) where.companyId = companyId;
    if (devise) where.devise = devise;
    if (abonnementAnnuel !== undefined) where.abonnementAnnuel = abonnementAnnuel === 'true';

    // Date range filter
    if (startDate || endDate) {
      where.dateFacture = {};
      if (startDate) where.dateFacture[Op.gte] = startDate;
      if (endDate) where.dateFacture[Op.lte] = endDate;
    }

    // Search by invoice number
    if (search) {
      where.invoiceNumber = { [Op.iLike]: `%${search}%` };
    }

    const offset = (page - 1) * limit;

    const invoices = await Invoice.findAndCountAll({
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
          as: 'creator',
          attributes: ['id', 'nom', 'prenom']
        }
      ],
      order: [[sortBy, sortOrder]],
      limit: parseInt(limit),
      offset: parseInt(offset),
      distinct: true
    });

    // Add calculated fields
    const invoicesWithDetails = invoices.rows.map(invoice => {
      const inv = invoice.toJSON();
      inv.remainingAmount = invoice.remainingAmount();
      inv.overdue = invoice.prochaineEcheance && 
        new Date(invoice.prochaineEcheance) < new Date() && 
        invoice.statutPaiement !== 'Payé';
      return inv;
    });

    res.json({
      success: true,
      data: invoicesWithDetails,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: invoices.count,
        pages: Math.ceil(invoices.count / limit)
      }
    });
  } catch (error) {
    console.error('❌ Get invoices error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des factures',
      error: error.message 
    });
  }
};

// @desc    Get single invoice by ID
// @route   GET /api/invoices/:id
// @access  Private
exports.getInvoiceById = async (req, res) => {
  try {
    const invoice = await Invoice.findByPk(req.params.id, {
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact', 'email', 'telephone']
        },
        {
          model: Company,
          as: 'company',
          attributes: ['id', 'nomSociete', 'companyNumber']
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

    if (!invoice) {
      return res.status(404).json({ 
        message: 'Facture non trouvée' 
      });
    }

    // Add calculated fields
    const invoiceData = invoice.toJSON();
    invoiceData.remainingAmount = invoice.remainingAmount();
    invoiceData.overdue = invoice.prochaineEcheance && 
      new Date(invoice.prochaineEcheance) < new Date() && 
      invoice.statutPaiement !== 'Payé';

    // Log activity
    await logCustomActivity(
      req,
      'VIEW',
      'invoice',
      invoice.id,
      { invoiceNumber: invoice.invoiceNumber }
    );

    res.json({
      success: true,
      data: invoiceData
    });
  } catch (error) {
    console.error('❌ Get invoice error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération de la facture',
      error: error.message 
    });
  }
};

// @desc    Create new invoice
// @route   POST /api/invoices
// @access  Private (admin, manager)
exports.createInvoice = async (req, res) => {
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

    // Check if company exists (if provided)
    if (req.body.companyId) {
      const company = await Company.findByPk(req.body.companyId);
      if (!company) {
        await transaction.rollback();
        return res.status(404).json({ 
          message: 'Société non trouvée' 
        });
      }
    }

    const invoiceData = {
      ...req.body,
      createdBy: req.user.id,
      updatedBy: req.user.id,
      payments: req.body.payments || []
    };

    const invoice = await Invoice.create(invoiceData, { transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'CREATE',
      'invoice',
      invoice.id,
      { 
        invoiceNumber: invoice.invoiceNumber,
        montant: invoice.montantFacture,
        clientId: invoice.clientId
      }
    );

    res.status(201).json({
      success: true,
      message: 'Facture créée avec succès',
      data: invoice
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Create invoice error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la création de la facture',
      error: error.message 
    });
  }
};

// @desc    Update invoice
// @route   PUT /api/invoices/:id
// @access  Private (admin, manager)
exports.updateInvoice = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const invoice = await Invoice.findByPk(req.params.id, { transaction });

    if (!invoice) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Facture non trouvée' 
      });
    }

    const oldData = invoice.toJSON();
    await invoice.update(req.body, { transaction });
    invoice.updatedBy = req.user.id;
    await invoice.save({ transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'UPDATE',
      'invoice',
      invoice.id,
      { 
        old: oldData,
        new: req.body,
        changes: Object.keys(req.body)
      }
    );

    res.json({
      success: true,
      message: 'Facture mise à jour avec succès',
      data: invoice
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Update invoice error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la mise à jour de la facture',
      error: error.message 
    });
  }
};

// @desc    Delete invoice
// @route   DELETE /api/invoices/:id
// @access  Private (admin only)
exports.deleteInvoice = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const invoice = await Invoice.findByPk(req.params.id, { transaction });

    if (!invoice) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Facture non trouvée' 
      });
    }

    const invoiceNumber = invoice.invoiceNumber;
    await invoice.destroy({ transaction });
    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'DELETE',
      'invoice',
      req.params.id,
      { 
        invoiceNumber,
        clientId: invoice.clientId
      }
    );

    res.json({
      success: true,
      message: 'Facture supprimée avec succès'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Delete invoice error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la suppression de la facture',
      error: error.message 
    });
  }
};

// @desc    Add payment to invoice
// @route   POST /api/invoices/:id/payments
// @access  Private (admin, manager)
exports.addPayment = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { amount, date, method, reference } = req.body;
    const invoice = await Invoice.findByPk(req.params.id, { transaction });

    if (!invoice) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Facture non trouvée' 
      });
    }

    // Calculate remaining amount
    const currentPayments = invoice.payments || [];
    const totalPaid = currentPayments.reduce((sum, p) => sum + p.amount, 0);
    const remaining = invoice.montantFacture - totalPaid;

    if (amount > remaining) {
      await transaction.rollback();
      return res.status(400).json({ 
        message: `Le paiement (${amount}) dépasse le montant restant dû (${remaining})` 
      });
    }

    // Add payment
    const newPayment = {
      amount,
      date: date || new Date(),
      method,
      reference,
      receivedBy: req.user.id
    };

    const updatedPayments = [...currentPayments, newPayment];
    const newTotalPaid = totalPaid + amount;

    // Update invoice
    invoice.payments = updatedPayments;
    
    // Update status based on total paid
    if (newTotalPaid >= invoice.montantFacture) {
      invoice.statutPaiement = 'Payé';
      invoice.datePaiement = new Date();
    } else {
      invoice.statutPaiement = 'Partiel';
    }

    invoice.updatedBy = req.user.id;
    await invoice.save({ transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'UPDATE',
      'invoice',
      invoice.id,
      { 
        action: 'PAYMENT_ADDED',
        amount,
        newStatus: invoice.statutPaiement
      }
    );

    res.json({
      success: true,
      message: 'Paiement ajouté avec succès',
      data: {
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        statutPaiement: invoice.statutPaiement,
        totalPaid: newTotalPaid,
        remaining: invoice.montantFacture - newTotalPaid,
        payments: invoice.payments
      }
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Add payment error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de l\'ajout du paiement',
      error: error.message 
    });
  }
};

// @desc    Get invoice statistics
// @route   GET /api/invoices/stats
// @access  Private
exports.getInvoiceStats = async (req, res) => {
  try {
    const now = new Date();
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    // Total amounts by status
    const totals = await Invoice.findAll({
      attributes: [
        'statutPaiement',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('montantFacture')), 'total']
      ],
      group: ['statutPaiement']
    });

    // Upcoming payments (next 30 days)
    const upcoming = await Invoice.findAll({
      where: {
        prochaineEcheance: {
          [Op.between]: [now, thirtyDaysFromNow]
        },
        statutPaiement: { [Op.in]: ['En attente', 'Partiel'] }
      },
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact']
        }
      ],
      order: [['prochaineEcheance', 'ASC']]
    });

    // Overdue invoices
    const overdue = await Invoice.findAll({
      where: {
        prochaineEcheance: { [Op.lt]: now },
        statutPaiement: { [Op.in]: ['En attente', 'Partiel'] }
      },
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact']
        }
      ],
      order: [['prochaineEcheance', 'ASC']]
    });

    // Monthly totals (current year)
    const currentYear = now.getFullYear();
    const monthlyStats = await Invoice.findAll({
      attributes: [
        [sequelize.fn('EXTRACT', sequelize.literal('MONTH FROM "dateFacture"')), 'month'],
        [sequelize.fn('SUM', sequelize.col('montantFacture')), 'total']
      ],
      where: {
        dateFacture: {
          [Op.gte]: new Date(currentYear, 0, 1),
          [Op.lte]: new Date(currentYear, 11, 31)
        }
      },
      group: [sequelize.fn('EXTRACT', sequelize.literal('MONTH FROM "dateFacture"'))],
      order: [[sequelize.fn('EXTRACT', sequelize.literal('MONTH FROM "dateFacture"')), 'ASC']]
    });

    res.json({
      success: true,
      data: {
        totals,
        upcomingCount: upcoming.length,
        upcomingTotal: upcoming.reduce((sum, inv) => sum + inv.remainingAmount(), 0),
        upcomingList: upcoming,
        overdueCount: overdue.length,
        overdueTotal: overdue.reduce((sum, inv) => sum + inv.remainingAmount(), 0),
        overdueList: overdue,
        monthlyStats
      }
    });
  } catch (error) {
    console.error('❌ Get invoice stats error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des statistiques',
      error: error.message 
    });
  }
};

// @desc    Get invoices by client
// @route   GET /api/invoices/client/:clientId
// @access  Private
exports.getInvoicesByClient = async (req, res) => {
  try {
    const invoices = await Invoice.findAll({
      where: { clientId: req.params.clientId },
      include: [
        {
          model: Company,
          as: 'company',
          attributes: ['id', 'nomSociete']
        }
      ],
      order: [['dateFacture', 'DESC']]
    });

    const totalDue = invoices
      .filter(inv => inv.statutPaiement !== 'Payé')
      .reduce((sum, inv) => sum + inv.remainingAmount(), 0);

    res.json({
      success: true,
      data: {
        invoices,
        totalDue,
        count: invoices.length
      }
    });
  } catch (error) {
    console.error('❌ Get invoices by client error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des factures',
      error: error.message 
    });
  }
};

// @desc    Get all payments for an invoice
// @route   GET /api/invoices/:id/payments
// @access  Private
exports.getInvoicePayments = async (req, res) => {
  try {
    const payments = await Payment.findAll({
      where: { invoiceId: req.params.id },
      include: [
        {
          model: User,
          as: 'receiver',
          attributes: ['id', 'nom', 'prenom']
        }
      ],
      order: [['paymentDate', 'DESC']]
    });

    res.json({
      success: true,
      data: payments
    });
  } catch (error) {
    console.error('❌ Get payments error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la récupération des paiements',
      error: error.message 
    });
  }
};

// @desc    Add payment to invoice (UPDATED)
// @route   POST /api/invoices/:id/payments
// @access  Private (admin, manager)
exports.addPayment = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { amount, paymentDate, paymentMethod, reference, notes } = req.body;
    const invoice = await Invoice.findByPk(req.params.id, { transaction });

    if (!invoice) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Facture non trouvée' 
      });
    }

    // Calculate total paid so far
    const totalPaid = await Payment.sum('amount', {
      where: { invoiceId: invoice.id },
      transaction
    }) || 0;

    const remaining = parseFloat(invoice.montantFacture) - totalPaid;

    if (amount > remaining) {
      await transaction.rollback();
      return res.status(400).json({ 
        message: `Le paiement (${amount}) dépasse le montant restant dû (${remaining})` 
      });
    }

    // Create payment record
    const payment = await Payment.create({
      invoiceId: invoice.id,
      amount,
      paymentDate: paymentDate || new Date(),
      paymentMethod,
      reference,
      notes,
      receivedBy: req.user.id
    }, { transaction });

    // Update invoice status
    const newTotalPaid = totalPaid + amount;
    
    if (newTotalPaid >= parseFloat(invoice.montantFacture)) {
      invoice.statutPaiement = 'Payé';
      invoice.datePaiement = paymentDate || new Date();
    } else {
      invoice.statutPaiement = 'Partiel';
    }

    invoice.updatedBy = req.user.id;
    await invoice.save({ transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'CREATE',
      'payment',
      payment.id,
      { 
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        amount
      }
    );

    res.status(201).json({
      success: true,
      message: 'Paiement ajouté avec succès',
      data: {
        payment,
        invoice: {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          statutPaiement: invoice.statutPaiement,
          totalPaid: newTotalPaid,
          remaining: parseFloat(invoice.montantFacture) - newTotalPaid
        }
      }
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Add payment error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de l\'ajout du paiement',
      error: error.message 
    });
  }
};

// @desc    Delete payment
// @route   DELETE /api/payments/:id
// @access  Private (admin only)
exports.deletePayment = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const payment = await Payment.findByPk(req.params.id, {
      include: [{ model: Invoice, as: 'invoice' }],
      transaction
    });

    if (!payment) {
      await transaction.rollback();
      return res.status(404).json({ 
        message: 'Paiement non trouvé' 
      });
    }

    const invoice = payment.invoice;
    await payment.destroy({ transaction });

    // Update invoice status
    const totalPaid = await Payment.sum('amount', {
      where: { invoiceId: invoice.id },
      transaction
    }) || 0;

    if (totalPaid <= 0) {
      invoice.statutPaiement = 'En attente';
      invoice.datePaiement = null;
    } else if (totalPaid < parseFloat(invoice.montantFacture)) {
      invoice.statutPaiement = 'Partiel';
    } else {
      invoice.statutPaiement = 'Payé';
    }

    invoice.updatedBy = req.user.id;
    await invoice.save({ transaction });

    await transaction.commit();

    // Log activity
    await logCustomActivity(
      req,
      'DELETE',
      'payment',
      payment.id,
      { 
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        amount: payment.amount
      }
    );

    res.json({
      success: true,
      message: 'Paiement supprimé avec succès',
      data: {
        invoiceId: invoice.id,
        statutPaiement: invoice.statutPaiement,
        remaining: parseFloat(invoice.montantFacture) - totalPaid
      }
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Delete payment error:', error);
    res.status(500).json({ 
      message: 'Erreur lors de la suppression du paiement',
      error: error.message 
    });
  }
};