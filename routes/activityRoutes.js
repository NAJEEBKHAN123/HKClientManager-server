// routes/activityRoutes.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { isAdmin, isManager } = require('../middleware/roles');
const ActivityLog = require('../models/ActivityLog');
const { Op } = require('sequelize');

// Get all activities (admin only)
router.get('/', protect, isAdmin, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 50,
      userId,
      action,
      entityType,
      startDate,
      endDate,
      status
    } = req.query;

    const where = {};
    
    if (userId) where.userId = userId;
    if (action) where.action = action;
    if (entityType) where.entityType = entityType;
    if (status) where.status = status;
    
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt[Op.gte] = new Date(startDate);
      if (endDate) where.createdAt[Op.lte] = new Date(endDate);
    }

    const offset = (page - 1) * limit;
    
    const logs = await ActivityLog.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset),
      include: [{
        association: 'user',
        attributes: ['id', 'nom', 'prenom', 'email']
      }]
    });

    res.json({
      success: true,
      data: logs.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: logs.count,
        pages: Math.ceil(logs.count / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get activities for specific user
router.get('/user/:userId', protect, isManager, async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;
    
    const logs = await ActivityLog.findAndCountAll({
      where: { userId: req.params.userId },
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    res.json({
      success: true,
      data: logs.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: logs.count,
        pages: Math.ceil(logs.count / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get activities for specific entity
router.get('/entity/:entityType/:entityId', protect, async (req, res) => {
  try {
    const logs = await ActivityLog.findAll({
      where: {
        entityType: req.params.entityType,
        entityId: req.params.entityId
      },
      order: [['createdAt', 'DESC']],
      limit: 50
    });

    res.json({
      success: true,
      data: logs
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get activity summary
router.get('/summary', protect, isAdmin, async (req, res) => {
  try {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    
    const summary = await ActivityLog.findAll({
      attributes: [
        'action',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: {
        createdAt: {
          [Op.gte]: startOfDay
        }
      },
      group: ['action']
    });

    res.json({
      success: true,
      data: summary
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;