// services/reminderService.js
const cron = require('node-cron');
const { Op } = require('sequelize');
const Reminder = require('../models/Reminder');
const Client = require('../models/Client');
const Company = require('../models/Company');
const Invoice = require('../models/Invoice');
const Document = require('../models/Document');
const { sendReminderEmail } = require('../utils/email');
const { logActivity } = require('../utils/logger');

// Default settings (configurable by admin)
let settings = {
  annualReturnDays: 30,
  brRenewalDays: 30,
  serviceRenewalDays: 30,
  paymentDueDays: 7,
  documentExpiryDays: 30,
  checkInterval: '0 8 * * *', // 8 AM daily
  emailNotifications: true,
  dashboardNotifications: true
};

// Update settings function
const updateSettings = (newSettings) => {
  settings = { ...settings, ...newSettings };
  console.log('✅ Reminder settings updated:', settings);
};

// Main reminder check function
const checkReminders = async () => {
  console.log('🔍 Checking reminders...', new Date().toISOString());
  
  try {
    const now = new Date();
    
    // 1. Find reminders that need to be sent
    const remindersToSend = await Reminder.findAll({
      where: {
        status: 'pending',
        reminderDate: { [Op.lte]: now },
        [Op.or]: [
          { emailSent: false },
          { dashboardNotified: false }
        ]
      },
      include: [
        {
          model: Client,
          as: 'reminderClient',
          attributes: ['id', 'nomContact', 'prenomContact', 'email', 'telephone']
        },
        {
          model: Company,
          as: 'reminderCompany',
          attributes: ['id', 'nomSociete', 'companyNumber']
        }
      ]
    });

    console.log(`📊 Found ${remindersToSend.length} reminders to process`);

    for (const reminder of remindersToSend) {
      await processReminder(reminder);
    }

    // 2. Create new reminders for upcoming events
    await createUpcomingReminders();

    // 3. Clean up old completed reminders
    await cleanupOldReminders();

  } catch (error) {
    console.error('❌ Error in reminder service:', error);
  }
};

// Process individual reminder
const processReminder = async (reminder) => {
  try {
    console.log(`Processing reminder: ${reminder.id} - ${reminder.title}`);

    // Send email if enabled and not sent
    if (settings.emailNotifications && !reminder.emailSent) {
      if (reminder.reminderClient && reminder.reminderClient.email) {
        const emailData = {
          type: reminder.type,
          title: reminder.title,
          description: reminder.description,
          dueDate: reminder.dueDate,
          daysLeft: reminder.daysUntilDue(),
          clientName: `${reminder.reminderClient.prenomContact} ${reminder.reminderClient.nomContact}`,
          companyName: reminder.reminderCompany?.nomSociete
        };
        
        await sendReminderEmail(reminder.reminderClient.email, emailData);
        reminder.emailSent = true;
        reminder.emailSentAt = new Date();
        console.log(`✅ Email sent for reminder ${reminder.id}`);
      }
    }

    // Mark as dashboard notified
    if (!reminder.dashboardNotified) {
      reminder.dashboardNotified = true;
      reminder.dashboardNotifiedAt = new Date();
    }

    // Update status if both notifications done
    if ((!settings.emailNotifications || reminder.emailSent) && reminder.dashboardNotified) {
      reminder.status = 'sent';
    }

    await reminder.save();

  } catch (error) {
    console.error(`❌ Error processing reminder ${reminder.id}:`, error);
  }
};

// Create upcoming reminders automatically
const createUpcomingReminders = async () => {
  try {
    console.log('Creating upcoming reminders...');
    
    await createBRReminders();
    await createAnnualReturnReminders();
    await createServiceRenewalReminders();
    await createPaymentReminders();
    await createDocumentExpiryReminders();

  } catch (error) {
    console.error('Error creating upcoming reminders:', error);
  }
};

// Create BR renewal reminders
const createBRReminders = async () => {
  try {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + settings.brRenewalDays);

    const companies = await Company.findAll({
      where: {
        brExpiryDate: {
          [Op.between]: [new Date(), futureDate]
        },
        statut: 'Active'
      },
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact', 'email']
        }
      ]
    });

    for (const company of companies) {
      // Check if reminder already exists
      const existing = await Reminder.findOne({
        where: {
          type: 'br_renewal',
          companyId: company.id,
          status: { [Op.in]: ['pending', 'sent'] }
        }
      });

      if (!existing && company.owner) {
        const reminderDate = new Date(company.brExpiryDate);
        reminderDate.setDate(reminderDate.getDate() - settings.brRenewalDays);

        await Reminder.create({
          type: 'br_renewal',
          clientId: company.owner.id,
          companyId: company.id,
          title: `Renouvellement BR - ${company.nomSociete}`,
          description: `La Business Registration de ${company.nomSociete} expire le ${new Date(company.brExpiryDate).toLocaleDateString('fr-FR')}`,
          dueDate: company.brExpiryDate,
          reminderDate: reminderDate,
          daysBeforeExpiry: settings.brRenewalDays,
          priority: 'high',
          createdBy: null // System created
        });

        console.log(`✅ Created BR reminder for ${company.nomSociete}`);
      }
    }
  } catch (error) {
    console.error('Error creating BR reminders:', error);
  }
};

// Create Annual Return reminders
const createAnnualReturnReminders = async () => {
  try {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + settings.annualReturnDays);

    const companies = await Company.findAll({
      where: {
        annualReturnDueDate: {
          [Op.between]: [new Date(), futureDate]
        },
        statut: 'Active'
      },
      include: [
        {
          model: Client,
          as: 'client',
          attributes: ['id', 'nomContact', 'prenomContact', 'email']
        }
      ]
    });

    for (const company of companies) {
      const existing = await Reminder.findOne({
        where: {
          type: 'annual_return',
          companyId: company.id,
          status: { [Op.in]: ['pending', 'sent'] }
        }
      });

      if (!existing && company.owner) {
        const reminderDate = new Date(company.annualReturnDueDate);
        reminderDate.setDate(reminderDate.getDate() - settings.annualReturnDays);

        await Reminder.create({
          type: 'annual_return',
          clientId: company.owner.id,
          companyId: company.id,
          title: `Rapport Annuel - ${company.nomSociete}`,
          description: `Le rapport annuel de ${company.nomSociete} est dû le ${new Date(company.annualReturnDueDate).toLocaleDateString('fr-FR')}`,
          dueDate: company.annualReturnDueDate,
          reminderDate: reminderDate,
          daysBeforeExpiry: settings.annualReturnDays,
          priority: 'high',
          createdBy: null
        });

        console.log(`✅ Created Annual Return reminder for ${company.nomSociete}`);
      }
    }
  } catch (error) {
    console.error('Error creating Annual Return reminders:', error);
  }
};

// Create Service Renewal reminders
const createServiceRenewalReminders = async () => {
  try {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + settings.serviceRenewalDays);

    const invoices = await Invoice.findAll({
      where: {
        abonnementAnnuel: true,
        prochaineEcheance: {
          [Op.between]: [new Date(), futureDate]
        },
        statutPaiement: { [Op.in]: ['En attente', 'Partiel'] }
      },
      include: [
        {
          model: Client,
          as: 'invoiceClient',
          attributes: ['id', 'nomContact', 'prenomContact', 'email']
        },
        {
          model: Company,
          as: 'invoiceCompany',
          attributes: ['id', 'nomSociete']
        }
      ]
    });

    for (const invoice of invoices) {
      const existing = await Reminder.findOne({
        where: {
          type: 'service_renewal',
          invoiceId: invoice.id,
          status: { [Op.in]: ['pending', 'sent'] }
        }
      });

      if (!existing && invoice.invoiceClient) {
        const reminderDate = new Date(invoice.prochaineEcheance);
        reminderDate.setDate(reminderDate.getDate() - settings.serviceRenewalDays);

        await Reminder.create({
          type: 'service_renewal',
          clientId: invoice.invoiceClient.id,
          companyId: invoice.invoiceCompany?.id,
          invoiceId: invoice.id,
          title: `Renouvellement service - ${invoice.invoiceNumber}`,
          description: `Renouvellement annuel de ${invoice.montantFacture} ${invoice.devise}`,
          dueDate: invoice.prochaineEcheance,
          reminderDate: reminderDate,
          daysBeforeExpiry: settings.serviceRenewalDays,
          priority: 'medium',
          createdBy: null
        });

        console.log(`✅ Created Service Renewal reminder for invoice ${invoice.invoiceNumber}`);
      }
    }
  } catch (error) {
    console.error('Error creating Service Renewal reminders:', error);
  }
};

// Create Payment reminders
const createPaymentReminders = async () => {
  try {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + settings.paymentDueDays);

    const invoices = await Invoice.findAll({
      where: {
        prochaineEcheance: {
          [Op.between]: [new Date(), futureDate]
        },
        statutPaiement: { [Op.in]: ['En attente', 'Partiel'] }
      },
      include: [
        {
          model: Client,
          as: 'invoiceClient',
          attributes: ['id', 'nomContact', 'prenomContact', 'email']
        }
      ]
    });

    for (const invoice of invoices) {
      const existing = await Reminder.findOne({
        where: {
          type: 'payment_due',
          invoiceId: invoice.id,
          status: { [Op.in]: ['pending', 'sent'] }
        }
      });

      if (!existing && invoice.invoiceClient) {
        const reminderDate = new Date(invoice.prochaineEcheance);
        reminderDate.setDate(reminderDate.getDate() - settings.paymentDueDays);

        await Reminder.create({
          type: 'payment_due',
          clientId: invoice.invoiceClient.id,
          invoiceId: invoice.id,
          title: `Paiement dû - ${invoice.invoiceNumber}`,
          description: `Facture de ${invoice.montantFacture} ${invoice.devise} à échéance le ${new Date(invoice.prochaineEcheance).toLocaleDateString('fr-FR')}`,
          dueDate: invoice.prochaineEcheance,
          reminderDate: reminderDate,
          daysBeforeExpiry: settings.paymentDueDays,
          priority: 'high',
          createdBy: null
        });

        console.log(`✅ Created Payment reminder for invoice ${invoice.invoiceNumber}`);
      }
    }
  } catch (error) {
    console.error('Error creating Payment reminders:', error);
  }
};

// Create Document Expiry reminders
const createDocumentExpiryReminders = async () => {
  try {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + settings.documentExpiryDays);

    const documents = await Document.findAll({
      where: {
        expiryDate: {
          [Op.between]: [new Date(), futureDate]
        }
      },
      include: [
        {
          model: Client,
          as: 'documentClient',
          attributes: ['id', 'nomContact', 'prenomContact', 'email']
        },
        {
          model: Company,
          as: 'documentCompany',
          attributes: ['id', 'nomSociete']
        }
      ]
    });

    for (const document of documents) {
      const existing = await Reminder.findOne({
        where: {
          type: 'document_expiry',
          documentId: document.id,
          status: { [Op.in]: ['pending', 'sent'] }
        }
      });

      if (!existing && document.documentClient) {
        const reminderDate = new Date(document.expiryDate);
        reminderDate.setDate(reminderDate.getDate() - settings.documentExpiryDays);

        await Reminder.create({
          type: 'document_expiry',
          clientId: document.documentClient.id,
          companyId: document.documentCompany?.id,
          documentId: document.id,
          title: `Document expirant - ${document.originalFilename}`,
          description: `Le document ${document.originalFilename} expire le ${new Date(document.expiryDate).toLocaleDateString('fr-FR')}`,
          dueDate: document.expiryDate,
          reminderDate: reminderDate,
          daysBeforeExpiry: settings.documentExpiryDays,
          priority: 'medium',
          createdBy: null
        });

        console.log(`✅ Created Document expiry reminder for ${document.originalFilename}`);
      }
    }
  } catch (error) {
    console.error('Error creating Document expiry reminders:', error);
  }
};

// Clean up old completed reminders
const cleanupOldReminders = async () => {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const deleted = await Reminder.destroy({
      where: {
        status: 'completed',
        updatedAt: { [Op.lt]: thirtyDaysAgo }
      }
    });

    if (deleted > 0) {
      console.log(`🧹 Cleaned up ${deleted} old completed reminders`);
    }
  } catch (error) {
    console.error('Error cleaning up old reminders:', error);
  }
};

// Manual trigger for testing
const manualTrigger = async () => {
  console.log('🚀 Manual reminder trigger');
  await checkReminders();
};

// Start the cron job
const startReminderService = () => {
  console.log(`⏰ Starting reminder service with schedule: ${settings.checkInterval}`);
  
  // Schedule the job
  cron.schedule(settings.checkInterval, checkReminders, {
    scheduled: true,
    timezone: "Europe/Paris"
  });

  // Run once immediately on start
  setTimeout(checkReminders, 5000);
  
  console.log('✅ Reminder service started');
};

module.exports = {
  startReminderService,
  manualTrigger,
  updateSettings
};