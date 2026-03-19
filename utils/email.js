// utils/email.js
const nodemailer = require('nodemailer');
const logger = require('./logger');

// Create transporter
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: process.env.EMAIL_PORT == '465', // true for 465, false for other ports
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  },
  tls: {
    rejectUnauthorized: false // Only for development
  }
});

// Verify connection configuration
transporter.verify((error) => {
  if (error) {
    logger.error('❌ Email configuration error:', error);
  } else {
    logger.info('✅ Email server ready');
  }
});

// Send email function
const sendEmail = async (to, subject, html, text = '') => {
  try {
    const mailOptions = {
      from: `"HK Client Manager" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      text: text || html.replace(/<[^>]*>/g, ''), // Strip HTML for text version
      html
    };

    const info = await transporter.sendMail(mailOptions);
    logger.info(`📧 Email sent: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    logger.error('❌ Error sending email:', error);
    return { success: false, error: error.message };
  }
};

// Send reminder email (in French)
const sendReminderEmail = async (to, reminderData) => {
  const { type, companyName, dueDate, daysLeft, message } = reminderData;
  
  let subject, html;
  
  switch(type) {
    case 'br_renewal':
      subject = '🔔 Rappel: Renouvellement BR';
      html = `
        <h2 style="color: #333;">Bonjour,</h2>
        <p>La Business Registration (BR) de votre société <strong>${companyName}</strong> expire dans <strong>${daysLeft} jours</strong> (le ${new Date(dueDate).toLocaleDateString('fr-FR')}).</p>
        <p>Merci de prévoir le renouvellement.</p>
        <p>Cordialement,<br>Votre équipe HK Client Manager</p>
      `;
      break;
      
    case 'annual_return':
      subject = '🔔 Rappel: Rapport Annuel';
      html = `
        <h2 style="color: #333;">Bonjour,</h2>
        <p>Le rapport annuel de votre société <strong>${companyName}</strong> est dû dans <strong>${daysLeft} jours</strong> (le ${new Date(dueDate).toLocaleDateString('fr-FR')}).</p>
        <p>Merci de préparer les documents nécessaires.</p>
        <p>Cordialement,<br>Votre équipe HK Client Manager</p>
      `;
      break;
      
    case 'service_renewal':
      subject = '🔔 Rappel: Renouvellement de Service';
      html = `
        <h2 style="color: #333;">Bonjour,</h2>
        <p>Le renouvellement annuel de vos services arrive à échéance dans <strong>${daysLeft} jours</strong>.</p>
        <p>Merci de prévoir le paiement.</p>
        <p>Cordialement,<br>Votre équipe HK Client Manager</p>
      `;
      break;
      
    case 'payment_due':
      subject = '🔔 Rappel: Paiement dû';
      html = `
        <h2 style="color: #333;">Bonjour,</h2>
        <p>Un paiement est dû pour votre facture.</p>
        <p><strong>Montant:</strong> ${message}</p>
        <p>Date d'échéance: ${new Date(dueDate).toLocaleDateString('fr-FR')}</p>
        <p>Merci de procéder au règlement.</p>
        <p>Cordialement,<br>Votre équipe HK Client Manager</p>
      `;
      break;
      
    default:
      subject = '🔔 Rappel HK Client Manager';
      html = `
        <h2 style="color: #333;">Bonjour,</h2>
        <p>${message || reminderData.message}</p>
        <p>Cordialement,<br>Votre équipe HK Client Manager</p>
      `;
  }
  
  return await sendEmail(to, subject, html);
};

// Send welcome email with 2FA QR code
const sendWelcomeEmail = async (to, nom, prenom, qrCode, secret) => {
  const subject = 'Bienvenue sur HK Client Manager - Configuration 2FA';
  const html = `
    <h2 style="color: #333;">Bonjour ${prenom} ${nom},</h2>
    
    <p>Votre compte a été créé avec succès sur la plateforme HK Client Manager.</p>
    
    <div style="background-color: #f5f5f5; padding: 20px; border-radius: 5px; margin: 20px 0;">
      <h3 style="color: #444;">🔐 Configuration de l'authentification à deux facteurs (2FA)</h3>
      
      <p><strong>Étape 1:</strong> Installez Google Authenticator sur votre téléphone</p>
      <p><strong>Étape 2:</strong> Scannez le QR code ci-dessous avec l'application</p>
      
      <div style="text-align: center; margin: 20px 0;">
        <img src="${qrCode}" alt="QR Code 2FA" style="max-width: 200px;">
      </div>
      
      <p><strong>Ou entrez ce code manuellement:</strong> <code style="background: #eee; padding: 5px;">${secret}</code></p>
    </div>
    
    <p><strong>URL de connexion:</strong> ${process.env.CLIENT_URL || 'http://localhost:3000'}</p>
    
    <p>Ce message est automatique, merci de ne pas y répondre.</p>
    
    <p>Cordialement,<br>L'équipe HK Client Manager</p>
  `;
  
  return await sendEmail(to, subject, html);
};

// Send password reset email
const sendPasswordResetEmail = async (to, nom, prenom, resetToken) => {
  const resetUrl = `${process.env.CLIENT_URL || 'http://localhost:3000'}/reset-password/${resetToken}`;
  
  const subject = '🔐 Réinitialisation de mot de passe';
  const html = `
    <h2 style="color: #333;">Bonjour ${prenom} ${nom},</h2>
    
    <p>Vous avez demandé la réinitialisation de votre mot de passe.</p>
    
    <p>Cliquez sur le lien ci-dessous pour créer un nouveau mot de passe (valable 1 heure):</p>
    
    <div style="text-align: center; margin: 30px 0;">
      <a href="${resetUrl}" style="background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block;">
        Réinitialiser mon mot de passe
      </a>
    </div>
    
    <p>Si vous n'avez pas demandé cette réinitialisation, ignorez cet email.</p>
    
    <p>Cordialement,<br>L'équipe HK Client Manager</p>
  `;
  
  return await sendEmail(to, subject, html);
};

module.exports = { 
  sendEmail, 
  sendReminderEmail, 
  sendWelcomeEmail, 
  sendPasswordResetEmail 
};