// middleware/upload.js
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Files stored OUTSIDE public root (Section 4.5)
const storageDir = process.env.FILE_STORAGE_PATH || path.join(__dirname, '../../storage/uploads');

// Create directory if it doesn't exist
if (!fs.existsSync(storageDir)) {
  fs.mkdirSync(storageDir, { recursive: true, mode: 0o750 });
}

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Create subfolders based on document type
    const documentType = req.body.documentType || 'other';
    const typeDir = path.join(storageDir, documentType);
    
    if (!fs.existsSync(typeDir)) {
      fs.mkdirSync(typeDir, { mode: 0o750 });
    }
    
    // If client-specific folder
    if (req.body.clientId) {
      const clientDir = path.join(typeDir, `client-${req.body.clientId}`);
      if (!fs.existsSync(clientDir)) {
        fs.mkdirSync(clientDir, { mode: 0o750 });
      }
      cb(null, clientDir);
    } 
    // If company-specific folder
    else if (req.body.companyId) {
      const companyDir = path.join(typeDir, `company-${req.body.companyId}`);
      if (!fs.existsSync(companyDir)) {
        fs.mkdirSync(companyDir, { mode: 0o750 });
      }
      cb(null, companyDir);
    } else {
      cb(null, typeDir);
    }
  },
  filename: (req, file, cb) => {
    // Generate secure random filename
    const randomName = crypto.randomBytes(16).toString('hex');
    const ext = path.extname(file.originalname).toLowerCase();
    const timestamp = Date.now();
    cb(null, `${randomName}-${timestamp}${ext}`);
  }
});

// File filter - validate file types (Section 4.5)
const fileFilter = (req, file, cb) => {
  const allowedMimes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ];
  
  const allowedExts = [
    '.jpg', '.jpeg', '.png', '.pdf', 
    '.doc', '.docx', '.xls', '.xlsx'
  ];
  
  const ext = path.extname(file.originalname).toLowerCase();
  const isValidExt = allowedExts.includes(ext);
  const isValidMime = allowedMimes.includes(file.mimetype);
  
  if (isValidExt && isValidMime) {
    cb(null, true);
  } else {
    cb(new Error('Type de fichier invalide. Formats autorisés: JPG, PNG, PDF, DOC, DOCX, XLS, XLSX'), false);
  }
};

// Max file size: 10MB (Section 4.5)
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB
  }
});

// Clean up temp files on error
const handleUploadError = (err, req, res, next) => {
  if (req.file) {
    fs.unlink(req.file.path, (unlinkErr) => {
      if (unlinkErr) console.error('Error deleting file:', unlinkErr);
    });
  }
  
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        message: 'Fichier trop volumineux. Taille maximum: 10MB'
      });
    }
    return res.status(400).json({ message: err.message });
  }
  
  next(err);
};

module.exports = { upload, handleUploadError, storageDir };