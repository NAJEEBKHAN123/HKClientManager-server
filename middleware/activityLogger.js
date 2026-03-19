// middleware/activityLogger.js
const ActivityLog = require('../models/ActivityLog');

const activityLogger = (action, entityType) => {
  return async (req, res, next) => {
    const startTime = Date.now();
    
    // Store the original end function
    const originalEnd = res.end;
    const originalJson = res.json;
    
    // Create a new end function
    res.end = function(chunk, encoding) {
      res.end = originalEnd;
      res.end(chunk, encoding);
      
      // Log after response
      logActivity(req, res, action, entityType, startTime);
    };
    
    // Handle json responses
    res.json = function(data) {
      res.json = originalJson;
      res.json(data);
      
      // Log after response
      logActivity(req, res, action, entityType, startTime);
    };
    
    next();
  };
};

const logActivity = async (req, res, action, entityType, startTime) => {
  try {
    const duration = Date.now() - startTime;
    const userId = req.user ? req.user.id : null;
    const userEmail = req.user ? req.user.email : null;
    const userRole = req.user ? req.user.role : null;
    
    // Don't log GET requests for list endpoints (too many)
    if (req.method === 'GET' && !req.params.id) {
      return;
    }
    
    // Don't log health checks
    if (req.path === '/api/health') {
      return;
    }
    
    await ActivityLog.create({
      userId,
      userEmail,
      userRole,
      action,
      entityType,
      entityId: req.params.id || null,
      ipAddress: req.ip || req.connection.remoteAddress,
      userAgent: req.get('User-Agent'),
      requestMethod: req.method,
      requestUrl: req.originalUrl,
      status: res.statusCode < 400 ? 'success' : 'failure',
      duration,
      metadata: {
        query: req.query,
        params: req.params,
        body: sanitizeBody(req.body)
      }
    });
  } catch (error) {
    console.error('❌ Activity log error:', error);
  }
};

const sanitizeBody = (body) => {
  if (!body) return {};
  const sanitized = { ...body };
  // Remove sensitive data
  delete sanitized.password;
  delete sanitized.token;
  delete sanitized.twoFactorSecret;
  delete sanitized.twoFactorToken;
  return sanitized;
};

// Helper to log custom activities (for controllers)
const logCustomActivity = async (req, action, entityType, entityId, metadata = {}) => {
  try {
    await ActivityLog.create({
      userId: req.user ? req.user.id : null,
      userEmail: req.user ? req.user.email : null,
      userRole: req.user ? req.user.role : null,
      action,
      entityType,
      entityId,
      ipAddress: req.ip || req.connection.remoteAddress,
      userAgent: req.get('User-Agent'),
      status: 'success',
      metadata
    });
  } catch (error) {
    console.error('❌ Custom activity log error:', error);
  }
};

module.exports = { activityLogger, logCustomActivity };