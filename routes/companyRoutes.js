// routes/companyRoutes.js
const express = require('express');
const router = express.Router();
const { body, param } = require('express-validator');
const companyController = require('../controllers/companyController');
const { protect } = require('../middleware/auth');
const { authorize, isAdmin } = require('../middleware/roles');
const { validateRequest } = require('../middleware/validate');

// Validation rules
const companyValidation = [
  body('clientId').isInt().withMessage('ID client invalide'),
  body('nomSociete').notEmpty().withMessage('Le nom de la société est requis'),
  body('companyNumber').notEmpty().withMessage('Le numéro de société est requis'),
  body('dateIncorporation').isISO8601().withMessage('Date d\'incorporation invalide'),
  body('shareholder').notEmpty().withMessage('L\'actionnaire est requis'),
  body('director').notEmpty().withMessage('Le directeur est requis'),
  body('secretary').notEmpty().withMessage('Le secrétaire est requis'),
  body('registeredAddress').notEmpty().withMessage('L\'adresse enregistrée est requise'),
  body('brExpiryDate').isISO8601().withMessage('Date d\'expiration BR invalide'),
  body('annualReturnDueDate').isISO8601().withMessage('Date d\'échéance rapport annuel invalide'),
  body('statut').optional().isIn(['Active', 'Pending', 'Closed']).withMessage('Statut invalide')
];

const kycValidation = [
  body('clientName').optional().isObject(),
  body('businessInfo').optional().isObject()
];

const idValidation = [
  param('id').isInt().withMessage('ID invalide')
];

// Apply authentication to all routes
router.use(protect);

// Statistics route (placed before /:id routes)
router.get('/stats/expiry-summary', companyController.getExpirySummary);

// CRUD routes
router.route('/')
  .get(companyController.getCompanies)
  .post(
    authorize('admin', 'manager'),
    companyValidation,
    validateRequest,
    companyController.createCompany
  );

router.route('/:id')
  .get(idValidation, validateRequest, companyController.getCompanyById)
  .put(
    authorize('admin', 'manager'),
    idValidation,
    companyValidation,
    validateRequest,
    companyController.updateCompany
  )
  .delete(
    isAdmin,
    idValidation,
    validateRequest,
    companyController.deleteCompany
  );

// KYC routes
router.patch('/:id/kyc',
  authorize('admin', 'manager'),
  idValidation,
  kycValidation,
  validateRequest,
  companyController.updateKYC
);

// Document routes
router.patch('/:id/documents',
  authorize('admin', 'manager'),
  idValidation,
  companyController.updateDocuments
);

// Get companies by client
router.get('/client/:clientId',
  param('clientId').isInt().withMessage('ID client invalide'),
  validateRequest,
  companyController.getCompaniesByClient
);

module.exports = router;