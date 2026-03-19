// middleware/roles.js
const Role = require('../models/Role');

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Non autorisé' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        message: 'Accès interdit - Droits insuffisants' 
      });
    }

    next();
  };
};

// Specific role checks
const isAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ 
    message: 'Accès réservé aux administrateurs' 
  });
};

const isManager = (req, res, next) => {
  if (req.user && ['admin', 'manager'].includes(req.user.role)) {
    return next();
  }
  return res.status(403).json({ 
    message: 'Accès réservé aux gestionnaires' 
  });
};

module.exports = { authorize, isAdmin, isManager };