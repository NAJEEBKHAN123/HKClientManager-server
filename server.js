const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const { sequelize, testConnection } = require('./config/database');
const { apiLimiter, authLimiter } = require('./middleware/rateLimiter');
const auditLog = require('./middleware/audit');
const sessionTimeout = require('./middleware/sessionTimeout');
const { csrfProtection, csrfErrorHandler } = require('./middleware/csrf');
const { scheduleBackups } = require('./utils/backup');

// Import models (just to ensure they're loaded)
require('./models/User');
require('./models/Role');
require('./models/ActivityLog');
require('./models/Client');
require('./models/Company');
require('./models/Invoice');
require('./models/Document');
require('./models/Reminder');

// Import routes
const authRoutes = require('./routes/authRoutes');
const activityRoutes = require('./routes/activityRoutes');
const clientRoutes = require('./routes/clientRoutes');
const companyRoutes = require('./routes/companyRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const documentRoutes = require('./routes/documentRoutes');
const reminderRoutes = require('./routes/reminderRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');

// Import services
const { startReminderService } = require('./services/reminderService');

const app = express();
const PORT = process.env.PORT || 5000;

// Security middleware (Section 6)
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// CORS
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:3000',
  credentials: true,
  optionsSuccessStatus: 200
}));

// Rate limiting
app.use('/api/', apiLimiter);

// Session timeout middleware (15 minutes)
app.use(sessionTimeout);

// Audit logging (Section 6)
app.use(auditLog);

// CSRF Protection (skip for auth routes and GET requests)
app.use((req, res, next) => {
  // Skip CSRF for GET requests and auth endpoints
  if (req.method === 'GET' || 
      req.path.startsWith('/api/auth/login') || 
      req.path.startsWith('/api/auth/register') ||
      req.path.startsWith('/api/auth/verify-2fa') ||
      req.path.startsWith('/api/auth/refresh-token')) {
    return next();
  }
  
  // Apply CSRF protection to all other routes
  csrfProtection(req, res, next);
});

// CSRF Error Handler
app.use(csrfErrorHandler);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/dashboard', dashboardRoutes);

// CSRF token endpoint (for frontend to get token)
app.get('/api/csrf-token', csrfProtection, (req, res) => {
  res.json({
    success: true,
    csrfToken: req.csrfToken()
  });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'HK Client Manager API',
    database: sequelize.isDefined ? 'connected' : 'disconnected',
    timestamp: new Date()
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('❌ Error:', err.stack);
  
  res.status(err.status || 500).json({
    message: err.message || 'Erreur interne du serveur',
    error: process.env.NODE_ENV === 'development' ? {
      message: err.message,
      stack: err.stack
    } : {}
  });
});

// Start server
const startServer = async () => {
  try {
    await testConnection();
    
    // Sync database (development only)
    if (process.env.NODE_ENV === 'development') {
      await sequelize.sync({ alter: true });
      console.log('✅ Database synced');
      
      // Log available tables
      const tables = await sequelize.showAllSchemas();
      console.log('📊 Tables:', tables);
    }
    
    // Start log cleanup scheduler
    const { scheduleLogCleanup } = require('./utils/cleanupLogs');
    scheduleLogCleanup();
    
    // Start reminder service
    startReminderService();
    
    // Start daily backups (only in production)
    if (process.env.NODE_ENV === 'production') {
      scheduleBackups();
    }
    
    app.listen(PORT, '127.0.0.1', () => {
      console.log(`✅ Server running on http://127.0.0.1:${PORT}`);
      console.log(`🔒 Environment: ${process.env.NODE_ENV}`);
      console.log('\n📌 Registered Routes:');
      console.log('   - GET  /api/health');
      console.log('   - GET  /api/csrf-token');
      console.log('   - POST /api/auth/register');
      console.log('   - POST /api/auth/login');
      console.log('   - POST /api/auth/logout');
      console.log('   - POST /api/auth/refresh-token');
      console.log('   - GET  /api/auth/me');
      console.log('   - GET  /api/activities');
      console.log('   - GET  /api/activities/user/:userId');
      console.log('   - GET  /api/activities/entity/:entityType/:entityId');
      console.log('   - GET  /api/activities/summary');
      console.log('   - GET  /api/clients');
      console.log('   - POST /api/clients');
      console.log('   - GET  /api/clients/:id');
      console.log('   - PUT  /api/clients/:id');
      console.log('   - DELETE /api/clients/:id');
      console.log('   - PATCH /api/clients/:id/status');
      console.log('   - POST /api/clients/:id/notes');
      console.log('   - PATCH /api/clients/:id/assign');
      console.log('   - GET  /api/clients/:id/status-history');
      console.log('   - GET  /api/clients/by-status');
      console.log('   - POST /api/clients/import');
      console.log('   - GET  /api/clients/kanban/board');
      console.log('   - POST /api/clients/kanban/bulk-update');
      console.log('   - GET  /api/clients/kanban/stats');
      console.log('   - GET  /api/clients/kanban/config');
      console.log('   - GET  /api/companies');
      console.log('   - POST /api/companies');
      console.log('   - GET  /api/companies/:id');
      console.log('   - PUT  /api/companies/:id');
      console.log('   - DELETE /api/companies/:id');
      console.log('   - PATCH /api/companies/:id/kyc');
      console.log('   - PATCH /api/companies/:id/documents');
      console.log('   - GET  /api/companies/client/:clientId');
      console.log('   - GET  /api/companies/stats/expiry-summary');
      console.log('   - GET  /api/invoices');
      console.log('   - POST /api/invoices');
      console.log('   - GET  /api/invoices/:id');
      console.log('   - PUT  /api/invoices/:id');
      console.log('   - DELETE /api/invoices/:id');
      console.log('   - GET  /api/invoices/stats');
      console.log('   - GET  /api/invoices/client/:clientId');
      console.log('   - POST /api/invoices/:id/payments');
      console.log('   - GET  /api/reminders');
      console.log('   - POST /api/reminders');
      console.log('   - GET  /api/reminders/:id');
      console.log('   - PUT  /api/reminders/:id');
      console.log('   - DELETE /api/reminders/:id');
      console.log('   - GET  /api/reminders/dashboard');
      console.log('   - GET  /api/reminders/stats');
      console.log('   - PATCH /api/reminders/:id/acknowledge');
      console.log('   - PATCH /api/reminders/:id/complete');
      console.log('   - PATCH /api/reminders/:id/snooze');
      console.log('   - POST /api/reminders/trigger');
      console.log('   - PUT  /api/reminders/settings');
      console.log('   - GET  /api/dashboard/overview');
      console.log('   - GET  /api/dashboard/clients/stats');
      console.log('   - GET  /api/dashboard/clients/timeline');
      console.log('   - GET  /api/dashboard/companies/stats');
      console.log('   - GET  /api/dashboard/invoices/stats');
      console.log('   - GET  /api/dashboard/activity/recent');
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, closing connections...');
  await sequelize.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, closing connections...');
  await sequelize.close();
  process.exit(0);
});