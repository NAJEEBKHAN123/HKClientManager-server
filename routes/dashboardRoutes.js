// routes/dashboardRoutes.js
const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const { protect } = require('../middleware/auth');

// All dashboard routes require authentication
router.use(protect);

// Main dashboard overview (Section 7)
router.get('/overview', dashboardController.getOverview);

// Client statistics
router.get('/clients/stats', dashboardController.getClientStats);
router.get('/clients/timeline', dashboardController.getClientTimeline);

// Company statistics
router.get('/companies/stats', dashboardController.getCompanyStats);

// Invoice statistics
router.get('/invoices/stats', dashboardController.getInvoiceStats);

// Recent activity
router.get('/activity/recent', dashboardController.getRecentActivity);

module.exports = router;