// routes/clientRoutes.js
const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const clientController = require('../controllers/clientController');
const { protect } = require('../middleware/auth');
const { authorize, isAdmin, isManager } = require('../middleware/roles');
const { validateRequest } = require('../middleware/validate');

// Validation rules
const clientValidation = [
  body('type').isIn(['particulier', 'societe', 'ecommerce'])
    .withMessage('Type de client invalide'),
  body('nomContact').notEmpty()
    .withMessage('Le nom de contact est requis'),
  body('prenomContact').notEmpty()
    .withMessage('Le prénom de contact est requis'),
  body('email').isEmail()
    .withMessage('Email invalide'),
  body('telephone').notEmpty()
    .withMessage('Le téléphone est requis'),
  body('pays').notEmpty()
    .withMessage('Le pays est requis'),
  body('source').isIn(['SEO', 'Ads', 'Referral', 'Direct', 'Other'])
    .withMessage('Source invalide'),
  body('dejaSocieteHK').optional().isBoolean()
];

const statusValidation = [
  body('statut').isIn([
    'Nouveau lead',
    'Contacter',
    'Intéressé',
    'En attente documents',
    'Paiement reçu',
    'Société créée',
    'Dossier clos',
    'Renouvellement à venir'
  ]).withMessage('Statut invalide'),
  body('notes').optional().isString()
];

const idValidation = [
  param('id').isInt().withMessage('ID invalide')
];

// Apply authentication to all routes
router.use(protect);

// GET /api/clients/by-status - Kanban stats
router.get('/by-status', clientController.getClientsByStatus);

// CRUD routes
router.route('/')
  .get(clientController.getClients)
  .post(
    authorize('admin', 'manager'),
    clientValidation,
    validateRequest,
    clientController.createClient
  );

router.route('/:id')
  .get(idValidation, validateRequest, clientController.getClientById)
  .put(
    authorize('admin', 'manager'),
    idValidation,
    clientValidation,
    validateRequest,
    clientController.updateClient
  )
  .delete(
    isAdmin,
    idValidation,
    validateRequest,
    clientController.deleteClient
  );

// Status update (for Kanban)
router.patch('/:id/status',
  authorize('admin', 'manager', 'assistant'),
  idValidation,
  statusValidation,
  validateRequest,
  clientController.updateClientStatus
);

// Add note
router.post('/:id/notes',
  authorize('admin', 'manager', 'assistant'),
  idValidation,
  body('note').notEmpty().withMessage('La note est requise'),
  validateRequest,
  clientController.addNote
);

// Assign responsable
router.patch('/:id/assign',
  authorize('admin', 'manager'),
  idValidation,
  body('responsableId').isInt().withMessage('ID responsable invalide'),
  validateRequest,
  clientController.assignResponsable
);

// Get status history
router.get('/:id/status-history',
  idValidation,
  validateRequest,
  clientController.getStatusHistory
);

// Import clients (Sales Navigator, Apollo, n8n)
router.post('/import',
  authorize('admin', 'manager'),
  body('source').isIn(['salesNavigator', 'apollo', 'n8n', 'manual'])
    .withMessage('Source invalide'),
  body('clients').isArray().withMessage('Liste de clients requise'),
  validateRequest,
  clientController.importClients
);

// routes/clientRoutes.js - ADD THESE ROUTES

// ==================== KANBAN ROUTES ====================

// Get Kanban board data
router.get('/kanban/board', 
  protect,
  clientController.getKanbanBoard
);

// Bulk update statuses (for drag & drop)
router.post('/kanban/bulk-update',
  protect,
  authorize('admin', 'manager'),
  body('updates').isArray().withMessage('Updates must be an array'),
  validateRequest,
  clientController.bulkUpdateStatus
);

// Get Kanban statistics
router.get('/kanban/stats',
  protect,
  clientController.getKanbanStats
);

// Get Kanban configuration (status colors, order)
router.get('/kanban/config',
  protect,
  clientController.getKanbanConfig
);

module.exports = router;