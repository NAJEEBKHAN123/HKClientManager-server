// routes/invoiceRoutes.js
const express = require('express');
const router = express.Router();
const { body, param } = require('express-validator');
const invoiceController = require('../controllers/invoiceController');
const { protect } = require('../middleware/auth');
const { authorize, isAdmin } = require('../middleware/roles');
const { validateRequest } = require('../middleware/validate');

// Validation rules
const invoiceValidation = [
  body('clientId').isInt().withMessage('ID client invalide'),
  body('companyId').optional().isInt().withMessage('ID société invalide'),
  body('montantFacture').isFloat({ min: 0 }).withMessage('Montant facturé invalide'),
  body('devise').isIn(['EUR', 'USD', 'HKD', 'GBP', 'CNY', 'SGD']).withMessage('Devise invalide'),
  body('statutPaiement').optional().isIn(['Payé', 'En attente', 'Partiel']).withMessage('Statut invalide'),
  body('dateFacture').isISO8601().withMessage('Date facture invalide'),
  body('abonnementAnnuel').optional().isBoolean(),
  body('prochaineEcheance').optional().isISO8601().withMessage('Date échéance invalide')
];

const paymentValidation = [
  body('amount').isFloat({ min: 0.01 }).withMessage('Montant invalide'),
  body('method').isIn(['Bank Transfer', 'Credit Card', 'Cash', 'Cheque', 'Other']).withMessage('Méthode invalide'),
  body('date').optional().isISO8601().withMessage('Date invalide'),
  body('reference').optional().isString()
];

const idValidation = [
  param('id').isInt().withMessage('ID invalide')
];

// Apply authentication to all routes
router.use(protect);

// Statistics route
router.get('/stats', invoiceController.getInvoiceStats);

// Get invoices by client
router.get('/client/:clientId',
  param('clientId').isInt().withMessage('ID client invalide'),
  validateRequest,
  invoiceController.getInvoicesByClient
);
// Add these routes (around line 45)

// Get all payments for an invoice
router.get('/:id/payments',
  protect,
  idValidation,
  validateRequest,
  invoiceController.getInvoicePayments
);

// Delete payment (admin only)
router.delete('/payments/:id',
  protect,
  isAdmin,
  param('id').isInt().withMessage('ID invalide'),
  validateRequest,
  invoiceController.deletePayment
);

// CRUD routes
router.route('/')
  .get(invoiceController.getInvoices)
  .post(
    authorize('admin', 'manager'),
    invoiceValidation,
    validateRequest,
    invoiceController.createInvoice
  );

router.route('/:id')
  .get(idValidation, validateRequest, invoiceController.getInvoiceById)
  .put(
    authorize('admin', 'manager'),
    idValidation,
    invoiceValidation,
    validateRequest,
    invoiceController.updateInvoice
  )
  .delete(
    isAdmin,
    idValidation,
    validateRequest,
    invoiceController.deleteInvoice
  );

// Payment routes
router.post('/:id/payments',
  authorize('admin', 'manager'),
  idValidation,
  paymentValidation,
  validateRequest,
  invoiceController.addPayment
);

module.exports = router;