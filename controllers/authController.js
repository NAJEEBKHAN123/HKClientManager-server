// controllers/authController.js
const User = require('../models/User');
const Role = require('../models/Role');
const { generateToken, generateRefreshToken } = require('../utils/jwt');
const { generateSecret, generateQRCode, verifyToken } = require('../utils/2fa');
// const { sendEmail } = require('../utils/email');
const crypto = require('crypto');

// @desc    Register with 2FA setup
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
  try {
    const { email, password, nom, prenom, role } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ 
        message: 'Un utilisateur avec cet email existe déjà' 
      });
    }

    // Generate 2FA secret (mandatory as per Section 6)
    const secret = generateSecret(email);

    // Create user
    const user = await User.create({
      email,
      password,
      nom,
      prenom,
      role: role || 'assistant',
      twoFactorSecret: secret.base32,
      twoFactorEnabled: true,
      twoFactorVerified: false
    });

    // Generate QR code
    const qrCode = await generateQRCode(secret.otpauth_url);

    res.status(201).json({
      success: true,
      message: 'Utilisateur créé. Scannez le QR code avec Google Authenticator.',
      user: {
        id: user.id,
        email: user.email,
        nom: user.nom,
        prenom: user.prenom,
        role: user.role
      },
      qrCode,
      secret: secret.base32 // Only shown once!
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Login with email, password and 2FA
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res) => {
  try {
    const { email, password, token } = req.body;

    // Find user
    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(401).json({ 
        message: 'Email ou mot de passe incorrect' 
      });
    }

    // Check if account is locked
    if (user.isLocked()) {
      const waitTime = Math.ceil((user.lockUntil - Date.now()) / 60000);
      return res.status(423).json({ 
        message: `Compte verrouillé. Réessayez dans ${waitTime} minutes.` 
      });
    }

    // Verify password
    const validPassword = await user.comparePassword(password);
    if (!validPassword) {
      await user.incrementLoginAttempts();
      return res.status(401).json({ 
        message: 'Email ou mot de passe incorrect' 
      });
    }

    // Verify 2FA token
    if (!verifyToken(user.twoFactorSecret, token)) {
      return res.status(401).json({ 
        message: 'Code 2FA invalide' 
      });
    }

    // Reset login attempts on success
    await user.resetLoginAttempts();

    // Update last login
    await user.update({
      lastLogin: new Date(),
      lastLoginIP: req.ip,
      twoFactorVerified: true
    });

    // Generate tokens
    const accessToken = generateToken(user);
    const refreshToken = generateRefreshToken(user);

    // Set cookies (session-based auth as per Section 2)
    res.cookie('token', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 15 * 60 * 1000 // 15 minutes
    });

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({
      success: true,
      message: 'Connexion réussie',
      user: {
        id: user.id,
        email: user.email,
        nom: user.nom,
        prenom: user.prenom,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Logout
// @route   POST /api/auth/logout
// @access  Private
exports.logout = async (req, res) => {
  res.clearCookie('token');
  res.clearCookie('refreshToken');
  res.json({ 
    success: true, 
    message: 'Déconnexion réussie' 
  });
};

// @desc    Refresh token
// @route   POST /api/auth/refresh-token
// @access  Public
exports.refreshToken = async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({ 
        message: 'Token de rafraîchissement manquant' 
      });
    }

    const decoded = require('../utils/jwt').verifyRefreshToken(refreshToken);
    const user = await User.findByPk(decoded.id);

    if (!user || !user.isActive) {
      return res.status(401).json({ 
        message: 'Token invalide' 
      });
    }

    const newToken = require('../utils/jwt').generateToken(user);

    res.cookie('token', newToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 15 * 60 * 1000
    });

    res.json({ success: true });
  } catch (error) {
    res.status(401).json({ 
      message: 'Token de rafraîchissement invalide' 
    });
  }
};

// @desc    Get current user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = async (req, res) => {
  res.json({
    success: true,
    user: {
      id: req.user.id,
      email: req.user.email,
      nom: req.user.nom,
      prenom: req.user.prenom,
      role: req.user.role,
      lastLogin: req.user.lastLogin
    }
  });
};