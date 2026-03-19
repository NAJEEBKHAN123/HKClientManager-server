// middleware/auth.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token;

  // Check cookie first (session-based auth as per Section 2)
  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }
  // Check Authorization header as fallback
  else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ 
      message: 'Non autorisé - Token manquant' 
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    const user = await User.findByPk(decoded.id, {
      attributes: { exclude: ['password', 'twoFactorSecret'] }
    });

    if (!user) {
      return res.status(401).json({ 
        message: 'Non autorisé - Utilisateur non trouvé' 
      });
    }

    if (!user.isActive) {
      return res.status(401).json({ 
        message: 'Compte désactivé' 
      });
    }

    if (!user.twoFactorVerified) {
      return res.status(401).json({ 
        message: '2FA non vérifié' 
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Session expirée' });
    }
    return res.status(401).json({ message: 'Token invalide' });
  }
};

module.exports = { protect };