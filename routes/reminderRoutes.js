// routes/reminderRoutes.js
const express = require('express');
const router = express.Router();
const { body, param } = require('express-validator');
const reminderController = require('../controllers/reminderController');
const { protect } = require('../middleware/auth');
const { authorize, isAdmin } = require('../middleware/roles');
const { validateRequest } = require('../middleware/validate');

// Validation rules
const reminderValidation = [
  body('type').isIn([
    'annual_return', 'br_renewal', 'service_renewal',
    'payment_due', 'document_expiry', 'task', 'follow_up'
  ]).withMessage('Type de rappel invalide'),
  body('clientId').isInt().withMessage('ID client invalide'),
  body('title').notEmpty().withMessage('Le titre est requis'),
  body('dueDate').isISO8601().withMessage('Date d\'échéance invalide'),
  body('reminderDate').isISO8601().withMessage('Date de rappel invalide'),
  body('priority').optional().isIn(['low', 'medium', 'high', 'urgent'])
];

const idValidation = [
  param('id').isInt().withMessage('ID invalide')
];

const snoozeValidation = [
  body('days').isInt({ min: 1, max: 30 }).withMessage('Nombre de jours invalide')
];

// Apply authentication to all routes
router.use(protect);

// Dashboard and stats routes
router.get('/dashboard', reminderController.getDashboardReminders);
router.get('/stats', reminderController.getReminderStats);

// Settings (admin only)
router.put('/settings', isAdmin, reminderController.updateSettings);

// Manual trigger (admin only)
router.post('/trigger', isAdmin, reminderController.manualTrigger);

// CRUD routes
router.route('/')
  .get(reminderController.getReminders)
  .post(
    authorize('admin', 'manager'),
    reminderValidation,
    validateRequest,
    reminderController.createReminder
  );

router.route('/:id')
  .get(idValidation, validateRequest, reminderController.getReminderById)
  .put(
    authorize('admin', 'manager'),
    idValidation,
    reminderValidation,
    validateRequest,
    reminderController.updateReminder
  )
  .delete(
    isAdmin,
    idValidation,
    validateRequest,
    reminderController.deleteReminder
  );

// Status update routes
router.patch('/:id/acknowledge',
  idValidation,
  validateRequest,
  reminderController.acknowledgeReminder
);

router.patch('/:id/complete',
  authorize('admin', 'manager'),
  idValidation,
  validateRequest,
  reminderController.completeReminder
);

router.patch('/:id/snooze',
  idValidation,
  snoozeValidation,
  validateRequest,
  reminderController.snoozeReminder
);

module.exports = router;