// controllers/reminderController.js
const { Reminder, Client, Company, Invoice, Document, User } = require('../models');
const { sequelize } = require('../config/database');
const { logCustomActivity } = require('../middleware/activityLogger');
const { Op } = require('sequelize');
const { manualTrigger, updateSettings } = require('../services/reminderService');

// @desc    Get all reminders
// @route   GET /api/reminders
// @access  Private
exports.getReminders = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      type,
      status,
      priority,
      clientId,
      companyId,
      startDate,
      endDate,
      sortBy = 'dueDate',
      sortOrder = 'ASC'
    } = req.query;

    const where = {};

    if (type) where.type = type;
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (clientId) where.clientId = clientId;
    if (companyId) where.companyId = companyId;

    if (startDate || endDate) {
      where.dueDate = {};
      if (startDate) where.dueDate[Op.gte] = startDate;
      if (endDate) where.dueDate[Op.lte] = endDate;
    }

    const offset = (page - 1) * limit;

    const reminders = await Reminder.findAndCountAll({
      where,
      include: [
        {
          model: Client,
          as: 'reminderClient',
          attributes: ['id', 'nomContact', 'prenomContact', 'email']
        },
        {
          model: Company,
          as: 'reminderCompany',
          attributes: ['id', 'nomSociete', 'companyNumber']
        },
        {
          model: Invoice,
          as: 'reminderInvoice',
          attributes: ['id', 'invoiceNumber', 'montantFacture']
        },
        {
          model: Document,
          as: 'reminderDocument',
          attributes: ['id', 'originalFilename', 'documentType']
        },
        {
          model: User,
          as: 'acknowledger',
          attributes: ['id', 'nom', 'prenom']
        }
      ],
      order: [[sortBy, sortOrder]],
      limit: parseInt(limit),
      offset: parseInt(offset),
      distinct: true
    });

    // Add virtual fields
    const remindersWithVirtuals = reminders.rows.map(reminder => {
      const r = reminder.toJSON();
      r.daysUntilDue = reminder.daysUntilDue();
      r.isOverdue = reminder.isOverdue();
      r.statusColor = reminder.statusColor();
      return r;
    });

    res.json({
      success: true,
      data: remindersWithVirtuals,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: reminders.count,
        pages: Math.ceil(reminders.count / limit)
      }
    });
  } catch (error) {
    console.error('❌ Get reminders error:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération des rappels',
      error: error.message
    });
  }
};

// @desc    Get single reminder
// @route   GET /api/reminders/:id
// @access  Private
exports.getReminderById = async (req, res) => {
  try {
    const reminder = await Reminder.findByPk(req.params.id, {
      include: [
        {
          model: Client,
          as: 'reminderClient',
          attributes: ['id', 'nomContact', 'prenomContact', 'email', 'telephone']
        },
        {
          model: Company,
          as: 'reminderCompany',
          attributes: ['id', 'nomSociete', 'companyNumber', 'brExpiryDate']
        },
        {
          model: Invoice,
          as: 'reminderInvoice',
          attributes: ['id', 'invoiceNumber', 'montantFacture', 'devise']
        },
        {
          model: Document,
          as: 'reminderDocument',
          attributes: ['id', 'originalFilename', 'documentType', 'expiryDate']
        },
        {
          model: User,
          as: 'acknowledger',
          attributes: ['id', 'nom', 'prenom', 'email']
        },
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'nom', 'prenom']
        }
      ]
    });

    if (!reminder) {
      return res.status(404).json({ message: 'Rappel non trouvé' });
    }

    const reminderData = reminder.toJSON();
    reminderData.daysUntilDue = reminder.daysUntilDue();
    reminderData.isOverdue = reminder.isOverdue();
    reminderData.statusColor = reminder.statusColor();

    res.json({
      success: true,
      data: reminderData
    });
  } catch (error) {
    console.error('❌ Get reminder error:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération du rappel',
      error: error.message
    });
  }
};

// @desc    Create manual reminder
// @route   POST /api/reminders
// @access  Private (admin, manager)
exports.createReminder = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const reminderData = {
      ...req.body,
      createdBy: req.user.id
    };

    const reminder = await Reminder.create(reminderData, { transaction });

    await transaction.commit();

    await logCustomActivity(
      req,
      'CREATE',
      'reminder',
      reminder.id,
      {
        type: reminder.type,
        title: reminder.title,
        dueDate: reminder.dueDate
      }
    );

    res.status(201).json({
      success: true,
      message: 'Rappel créé avec succès',
      data: reminder
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Create reminder error:', error);
    res.status(500).json({
      message: 'Erreur lors de la création du rappel',
      error: error.message
    });
  }
};

// @desc    Update reminder
// @route   PUT /api/reminders/:id
// @access  Private (admin, manager)
exports.updateReminder = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const reminder = await Reminder.findByPk(req.params.id, { transaction });

    if (!reminder) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Rappel non trouvé' });
    }

    const oldData = reminder.toJSON();
    await reminder.update(req.body, { transaction });

    await transaction.commit();

    await logCustomActivity(
      req,
      'UPDATE',
      'reminder',
      reminder.id,
      {
        old: oldData,
        new: req.body,
        changes: Object.keys(req.body)
      }
    );

    res.json({
      success: true,
      message: 'Rappel mis à jour avec succès',
      data: reminder
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Update reminder error:', error);
    res.status(500).json({
      message: 'Erreur lors de la mise à jour du rappel',
      error: error.message
    });
  }
};

// @desc    Delete reminder
// @route   DELETE /api/reminders/:id
// @access  Private (admin only)
exports.deleteReminder = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const reminder = await Reminder.findByPk(req.params.id, { transaction });

    if (!reminder) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Rappel non trouvé' });
    }

    await reminder.destroy({ transaction });
    await transaction.commit();

    await logCustomActivity(
      req,
      'DELETE',
      'reminder',
      req.params.id,
      {
        type: reminder.type,
        title: reminder.title
      }
    );

    res.json({
      success: true,
      message: 'Rappel supprimé avec succès'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('❌ Delete reminder error:', error);
    res.status(500).json({
      message: 'Erreur lors de la suppression du rappel',
      error: error.message
    });
  }
};

// @desc    Acknowledge reminder
// @route   PATCH /api/reminders/:id/acknowledge
// @access  Private
exports.acknowledgeReminder = async (req, res) => {
  try {
    const { notes } = req.body;
    const reminder = await Reminder.findByPk(req.params.id);

    if (!reminder) {
      return res.status(404).json({ message: 'Rappel non trouvé' });
    }

    reminder.status = 'acknowledged';
    reminder.acknowledgedBy = req.user.id;
    reminder.acknowledgedAt = new Date();
    reminder.acknowledgedNotes = notes;
    await reminder.save();

    await logCustomActivity(
      req,
      'UPDATE',
      'reminder',
      reminder.id,
      { action: 'acknowledge' }
    );

    res.json({
      success: true,
      message: 'Rappel marqué comme vu',
      data: reminder
    });
  } catch (error) {
    console.error('❌ Acknowledge error:', error);
    res.status(500).json({
      message: 'Erreur lors de la mise à jour',
      error: error.message
    });
  }
};

// @desc    Complete reminder
// @route   PATCH /api/reminders/:id/complete
// @access  Private (admin, manager)
exports.completeReminder = async (req, res) => {
  try {
    const reminder = await Reminder.findByPk(req.params.id);

    if (!reminder) {
      return res.status(404).json({ message: 'Rappel non trouvé' });
    }

    reminder.status = 'completed';
    if (!reminder.acknowledgedBy) {
      reminder.acknowledgedBy = req.user.id;
      reminder.acknowledgedAt = new Date();
    }
    await reminder.save();

    await logCustomActivity(
      req,
      'UPDATE',
      'reminder',
      reminder.id,
      { action: 'complete' }
    );

    res.json({
      success: true,
      message: 'Rappel marqué comme terminé',
      data: reminder
    });
  } catch (error) {
    console.error('❌ Complete error:', error);
    res.status(500).json({
      message: 'Erreur lors de la mise à jour',
      error: error.message
    });
  }
};

// @desc    Snooze reminder
// @route   PATCH /api/reminders/:id/snooze
// @access  Private
exports.snoozeReminder = async (req, res) => {
  try {
    const { days } = req.body;
    const reminder = await Reminder.findByPk(req.params.id);

    if (!reminder) {
      return res.status(404).json({ message: 'Rappel non trouvé' });
    }

    const newReminderDate = new Date(reminder.reminderDate);
    newReminderDate.setDate(newReminderDate.getDate() + days);
    
    reminder.reminderDate = newReminderDate;
    reminder.status = 'pending';
    reminder.emailSent = false;
    reminder.dashboardNotified = false;
    await reminder.save();

    await logCustomActivity(
      req,
      'UPDATE',
      'reminder',
      reminder.id,
      { action: 'snooze', days }
    );

    res.json({
      success: true,
      message: `Rappel reporté de ${days} jours`,
      data: reminder
    });
  } catch (error) {
    console.error('❌ Snooze error:', error);
    res.status(500).json({
      message: 'Erreur lors du report',
      error: error.message
    });
  }
};

// @desc    Get dashboard reminders (today's and upcoming)
// @route   GET /api/reminders/dashboard
// @access  Private
exports.getDashboardReminders = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const sevenDaysFromNow = new Date(today);
    sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
    
    const thirtyDaysFromNow = new Date(today);
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    // Today's reminders
    const todayReminders = await Reminder.findAll({
      where: {
        reminderDate: {
          [Op.gte]: today,
          [Op.lt]: tomorrow
        },
        status: { [Op.in]: ['pending', 'sent'] }
      },
      include: [
        {
          model: Client,
          as: 'reminderClient',
          attributes: ['id', 'nomContact', 'prenomContact']
        }
      ],
      order: [['reminderDate', 'ASC']]
    });

    // This week's reminders
    const thisWeekReminders = await Reminder.findAll({
      where: {
        reminderDate: {
          [Op.gte]: tomorrow,
          [Op.lt]: sevenDaysFromNow
        },
        status: { [Op.in]: ['pending', 'sent'] }
      },
      include: [
        {
          model: Client,
          as: 'reminderClient',
          attributes: ['id', 'nomContact', 'prenomContact']
        }
      ],
      order: [['reminderDate', 'ASC']],
      limit: 10
    });

    // Overdue reminders
    const overdueReminders = await Reminder.findAll({
      where: {
        dueDate: { [Op.lt]: today },
        status: { [Op.in]: ['pending', 'sent'] }
      },
      include: [
        {
          model: Client,
          as: 'reminderClient',
          attributes: ['id', 'nomContact', 'prenomContact']
        }
      ],
      order: [['dueDate', 'ASC']]
    });

    // Counts
    const counts = {
      today: todayReminders.length,
      thisWeek: thisWeekReminders.length,
      overdue: overdueReminders.length,
      total: await Reminder.count({
        where: {
          status: { [Op.in]: ['pending', 'sent'] }
        }
      })
    };

    res.json({
      success: true,
      data: {
        today: todayReminders,
        thisWeek: thisWeekReminders,
        overdue: overdueReminders,
        counts
      }
    });
  } catch (error) {
    console.error('❌ Get dashboard reminders error:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération des rappels',
      error: error.message
    });
  }
};

// @desc    Get reminder statistics
// @route   GET /api/reminders/stats
// @access  Private
exports.getReminderStats = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const stats = await Reminder.findAll({
      attributes: [
        'type',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: {
        status: { [Op.in]: ['pending', 'sent'] }
      },
      group: ['type']
    });

    const byPriority = await Reminder.findAll({
      attributes: [
        'priority',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: {
        status: { [Op.in]: ['pending', 'sent'] }
      },
      group: ['priority']
    });

    res.json({
      success: true,
      data: {
        byType: stats,
        byPriority
      }
    });
  } catch (error) {
    console.error('❌ Get reminder stats error:', error);
    res.status(500).json({
      message: 'Erreur lors de la récupération des statistiques',
      error: error.message
    });
  }
};

// @desc    Manual trigger reminder check (admin only)
// @route   POST /api/reminders/trigger
// @access  Private (admin only)
exports.manualTrigger = async (req, res) => {
  try {
    await manualTrigger();
    
    await logCustomActivity(
      req,
      'SYSTEM',
      'reminder',
      null,
      { action: 'manual_trigger' }
    );

    res.json({
      success: true,
      message: 'Vérification manuelle des rappels lancée'
    });
  } catch (error) {
    console.error('❌ Manual trigger error:', error);
    res.status(500).json({
      message: 'Erreur lors du déclenchement manuel',
      error: error.message
    });
  }
};

// @desc    Update reminder settings (admin only)
// @route   PUT /api/reminders/settings
// @access  Private (admin only)
exports.updateSettings = async (req, res) => {
  try {
    updateSettings(req.body);
    
    await logCustomActivity(
      req,
      'UPDATE',
      'setting',
      null,
      { settings: req.body }
    );

    res.json({
      success: true,
      message: 'Paramètres mis à jour avec succès',
      data: req.body
    });
  } catch (error) {
    console.error('❌ Update settings error:', error);
    res.status(500).json({
      message: 'Erreur lors de la mise à jour des paramètres',
      error: error.message
    });
  }
};