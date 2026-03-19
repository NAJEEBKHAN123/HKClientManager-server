// utils/2fa.js
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');

exports.generateSecret = (email) => {
  return speakeasy.generateSecret({
    name: `HK Client Manager (${email})`,
    issuer: 'HK Client Manager'
  });
};

exports.generateQRCode = async (otpauthUrl) => {
  return await QRCode.toDataURL(otpauthUrl);
};

exports.verifyToken = (secret, token) => {
  return speakeasy.totp.verify({
    secret: secret,
    encoding: 'base32',
    token: token,
    window: 2
  });
};