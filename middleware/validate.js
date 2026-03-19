// middleware/validate.js
const { validationResult } = require('express-validator');

/**
 * Middleware to validate request using express-validator
 * Checks for validation errors and returns formatted response
 */
const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map(err => ({
      field: err.path || err.param,
      message: err.msg,
      value: err.value
    }));

    return res.status(400).json({
      success: false,
      message: 'Erreur de validation',
      errors: formattedErrors
    });
  }
  
  next();
};

/**
 * Custom validation rules for common fields
 */
const validationRules = {
  // Email validation
  email: (field = 'email') => ({
    in: ['body'],
    isEmail: {
      errorMessage: `${field} doit être un email valide`
    },
    normalizeEmail: true,
    trim: true
  }),

  // Password validation
  password: (minLength = 8, field = 'password') => ({
    in: ['body'],
    isLength: {
      options: { min: minLength },
      errorMessage: `${field} doit contenir au moins ${minLength} caractères`
    },
    matches: {
      options: /^(?=.*[A-Za-z])(?=.*\d)/,
      errorMessage: `${field} doit contenir au moins une lettre et un chiffre`
    }
  }),

  // Phone validation
  phone: (field = 'telephone') => ({
    in: ['body'],
    matches: {
      options: /^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,4}[-\s.]?[0-9]{1,9}$/,
      errorMessage: `${field} n'est pas valide`
    },
    trim: true
  }),

  // Required field
  required: (field) => ({
    in: ['body'],
    notEmpty: {
      errorMessage: `${field} est requis`
    },
    trim: true
  }),

  // Integer ID
  id: (field = 'id', location = 'params') => ({
    in: [location],
    isInt: {
      errorMessage: `${field} doit être un nombre entier valide`
    },
    toInt: true
  }),

  // Date validation
  date: (field = 'date') => ({
    in: ['body'],
    isISO8601: {
      errorMessage: `${field} doit être une date valide (YYYY-MM-DD)`
    },
    toDate: true
  }),

  // Boolean validation
  boolean: (field = 'value') => ({
    in: ['body'],
    isBoolean: {
      errorMessage: `${field} doit être vrai ou faux`
    },
    toBoolean: true
  }),

  // Enum validation
  enum: (field, allowedValues) => ({
    in: ['body'],
    isIn: {
      options: [allowedValues],
      errorMessage: `${field} doit être une des valeurs: ${allowedValues.join(', ')}`
    }
  }),

  // URL validation
  url: (field = 'url') => ({
    in: ['body'],
    isURL: {
      errorMessage: `${field} doit être une URL valide`
    },
    trim: true
  }),

  // Min length
  minLength: (field, min) => ({
    in: ['body'],
    isLength: {
      options: { min },
      errorMessage: `${field} doit contenir au moins ${min} caractères`
    },
    trim: true
  }),

  // Max length
  maxLength: (field, max) => ({
    in: ['body'],
    isLength: {
      options: { max },
      errorMessage: `${field} ne peut pas dépasser ${max} caractères`
    },
    trim: true
  })
};

/**
 * Sanitize input data
 */
const sanitizeInput = (req, res, next) => {
  // Trim strings
  if (req.body) {
    Object.keys(req.body).forEach(key => {
      if (typeof req.body[key] === 'string') {
        req.body[key] = req.body[key].trim();
      }
    });
  }
  next();
};

/**
 * Validate MongoDB ObjectId (if using MongoDB)
 * For PostgreSQL, we use isInt instead
 */
const validateId = (req, res, next) => {
  const id = req.params.id;
  
  if (id && !/^\d+$/.test(id)) {
    return res.status(400).json({
      success: false,
      message: 'ID invalide'
    });
  }
  
  next();
};

module.exports = {
  validateRequest,
  validationRules,
  sanitizeInput,
  validateId
};