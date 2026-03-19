// middleware/sessionTimeout.js
const SESSION_TIMEOUT = 15 * 60 * 1000; // 15 minutes

const sessionTimeout = (req, res, next) => {
  if (req.user) {
    const now = Date.now();
    const lastActivity = req.session.lastActivity || now;
    
    if (now - lastActivity > SESSION_TIMEOUT) {
      // Clear cookies
      res.clearCookie('token');
      res.clearCookie('refreshToken');
      
      return res.status(401).json({
        success: false,
        message: 'Session expirée. Veuillez vous reconnecter.'
      });
    }
    
    req.session.lastActivity = now;
  }
  next();
};

module.exports = sessionTimeout;