// middleware/audit.js
const ActivityLog = require('../models/ActivityLog');

const auditLog = async (req, res, next) => {
  // Store the original end function
  const originalEnd = res.end;
  const originalJson = res.json;
  
  // Create a new end function
  res.end = function(chunk, encoding) {
    // Restore original end
    res.end = originalEnd;
    
    // Call original end
    res.end(chunk, encoding);
    
    // Log after response is sent
    logActivity(req, res);
  };
  
  // Handle json responses
  res.json = function(data) {
    res.json = originalJson;
    res.json(data);
    
    // Log after response
    logActivity(req, res);
  };
  
  next();
};

const logActivity = async (req, res) => {
  try {
    // Don't log health checks
    if (req.path === '/api/health') return;
    
    // Don't log GET requests for lists (too many)
    if (req.method === 'GET' && !req.params.id) return;
    
    const userId = req.user ? req.user.id : null;
    const userEmail = req.user ? req.user.email : null;
    const userRole = req.user ? req.user.role : null;
    
    // Map HTTP methods to actions
    let action = 'VIEW';
    if (req.method === 'POST') action = 'CREATE';
    else if (req.method === 'PUT') action = 'UPDATE';
    else if (req.method === 'PATCH') action = 'UPDATE';
    else if (req.method === 'DELETE') action = 'DELETE';
    
    // Determine entity type from URL
    const pathParts = req.path.split('/');
    let entityType = 'unknown';
    if (pathParts.length >= 3) {
      entityType = pathParts[2]; // /api/clients -> clients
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
      metadata: {
        query: req.query,
        params: req.params,
        body: sanitizeBody(req.body)
      }
    });
  } catch (error) {
    console.error('❌ Audit log error:', error);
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

module.exports = auditLog;