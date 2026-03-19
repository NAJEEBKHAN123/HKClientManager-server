// routes/documentRoutes.js
const express = require('express');
const router = express.Router();
const { body, param } = require('express-validator');
const documentController = require('../controllers/documentController');
const { protect } = require('../middleware/auth');
const { authorize, isAdmin } = require('../middleware/roles');
const { upload, handleUploadError } = require('../middleware/upload');
const { validateRequest } = require('../middleware/validate');

// Validation rules
const documentValidation = [
  body('documentType').isIn([
    'passeport', 'nnc1', 'certificate_incorporation', 'br_certificate',
    'annual_return', 'justificatif_domicile', 'certificat_enregistrement',
    'kyc', 'invoice', 'contract', 'other'
  ]).withMessage('Type de document invalide'),
  body('clientId').optional().isInt().withMessage('ID client invalide'),
  body('companyId').optional().isInt().withMessage('ID société invalide'),
  body('description').optional().isString(),
  body('expiryDate').optional().isISO8601().withMessage('Date d\'expiration invalide')
];

const idValidation = [
  param('id').isInt().withMessage('ID invalide')
];

// Apply authentication to all routes
router.use(protect);

// Get documents by client/company
router.get('/client/:clientId',
  param('clientId').isInt().withMessage('ID client invalide'),
  validateRequest,
  documentController.getDocumentsByClient
);

router.get('/company/:companyId',
  param('companyId').isInt().withMessage('ID société invalide'),
  validateRequest,
  documentController.getDocumentsByCompany
);

// Get access log (admin/manager only)
router.get('/:id/access-log',
  authorize('admin', 'manager'),
  idValidation,
  validateRequest,
  documentController.getAccessLog
);

// Download and view routes
router.get('/:id/download',
  idValidation,
  validateRequest,
  documentController.downloadDocument
);

router.get('/:id/view',
  idValidation,
  validateRequest,
  documentController.viewDocument
);

// CRUD routes
router.route('/')
  .get(documentController.getDocuments)
  .post(
    upload.single('document'),
    handleUploadError,
    documentValidation,
    validateRequest,
    documentController.uploadDocument
  );

router.route('/:id')
  .get(idValidation, validateRequest, documentController.getDocument)
  .delete(
    isAdmin,
    idValidation,
    validateRequest,
    documentController.deleteDocument
  );

module.exports = router;