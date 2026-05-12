
// backend/middleware/upload.js
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Ensure upload directories exist
const ensureDirectoryExists = (dirPath) => {
    try {
        if (fs.existsSync(dirPath)) {
            const stats = fs.lstatSync(dirPath);
            if (stats.isDirectory()) {
                return;
            }
            // If it exists but is not a directory, remove it
            fs.unlinkSync(dirPath);
        }
        fs.mkdirSync(dirPath, { recursive: true });
        console.log(`Created directory: ${dirPath}`);
    } catch (error) {
        console.error(`Error ensuring directory ${dirPath}:`, error.message);
    }
};

// Initialize upload directories
const initializeUploadDirs = () => {
    const basePath = 'backend/uploads';
    const dirs = [
        `${basePath}/documents`,
        `${basePath}/photos`,
        `${basePath}/temp`,
        `${basePath}/rejected`
    ];
    
    dirs.forEach(dir => {
        ensureDirectoryExists(dir);
    });
};

// Initialize directories on module load
initializeUploadDirs();

// File type configurations
const FILE_CONFIGS = {
    photo: {
        destination: 'backend/uploads/photos/',
        mimeTypes: ['image/jpeg', 'image/jpg', 'image/png'],
        extensions: ['.jpg', '.jpeg', '.png'],
        maxSize: 2 * 1024 * 1024, // 2MB
        description: 'Profile photo'
    },
    aadhar_front: {
        destination: 'backend/uploads/documents/',
        mimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'],
        extensions: ['.jpg', '.jpeg', '.png', '.pdf'],
        maxSize: 5 * 1024 * 1024, // 5MB
        description: 'Aadhar card front'
    },
    aadhar_back: {
        destination: 'backend/uploads/documents/',
        mimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'],
        extensions: ['.jpg', '.jpeg', '.png', '.pdf'],
        maxSize: 5 * 1024 * 1024, // 5MB
        description: 'Aadhar card back'
    },
    license_front: {
        destination: 'backend/uploads/documents/',
        mimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'],
        extensions: ['.jpg', '.jpeg', '.png', '.pdf'],
        maxSize: 5 * 1024 * 1024, // 5MB
        description: 'Driving license front'
    },
    license_back: {
        destination: 'backend/uploads/documents/',
        mimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'],
        extensions: ['.jpg', '.jpeg', '.png', '.pdf'],
        maxSize: 5 * 1024 * 1024, // 5MB
        description: 'Driving license back'
    },
    bank_passbook: {
        destination: 'backend/uploads/documents/',
        mimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'],
        extensions: ['.jpg', '.jpeg', '.png', '.pdf'],
        maxSize: 5 * 1024 * 1024, // 5MB
        description: 'Bank passbook'
    },
    vehicle_rc: {
        destination: 'backend/uploads/documents/',
        mimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'],
        extensions: ['.jpg', '.jpeg', '.png', '.pdf'],
        maxSize: 5 * 1024 * 1024, // 5MB
        description: 'Vehicle registration certificate'
    }
};

// Generate secure filename
const generateSecureFilename = (originalName, fieldName) => {
    const timestamp = Date.now();
    const randomBytes = crypto.randomBytes(8).toString('hex');
    const sanitizedName = originalName.replace(/[^a-zA-Z0-9.\-_]/g, '');
    const extension = path.extname(sanitizedName);
    const baseName = path.basename(sanitizedName, extension);
    
    return `${fieldName}-${timestamp}-${randomBytes}-${baseName}${extension}`;
};

// Configure multer storage
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const config = FILE_CONFIGS[file.fieldname];
        
        if (!config) {
            return cb(new Error(`Unsupported field: ${file.fieldname}`), null);
        }
        
        const uploadPath = config.destination;
        
        // Ensure directory exists
        ensureDirectoryExists(uploadPath);
        cb(null, uploadPath);
    },
    
    filename: (req, file, cb) => {
        try {
            const filename = generateSecureFilename(file.originalname, file.fieldname);
            cb(null, filename);
        } catch (error) {
            cb(error, null);
        }
    }
});

// Enhanced file filter with security checks
const fileFilter = (req, file, cb) => {
    try {
        const config = FILE_CONFIGS[file.fieldname];
        
        if (!config) {
            return cb(new Error(`Unsupported document type: ${file.fieldname}`), false);
        }
        
        // Check MIME type
        if (!config.mimeTypes.includes(file.mimetype)) {
            return cb(new Error(
                `Invalid file type for ${config.description}. ` +
                `Allowed types: ${config.extensions.join(', ')}`
            ), false);
        }
        
        // Check file extension
        const fileExtension = path.extname(file.originalname).toLowerCase();
        if (!config.extensions.includes(fileExtension)) {
            return cb(new Error(
                `Invalid file extension for ${config.description}. ` +
                `Allowed extensions: ${config.extensions.join(', ')}`
            ), false);
        }
        
        // Security checks
        if (file.originalname.length > 255) {
            return cb(new Error('Filename is too long (max 255 characters)'), false);
        }
        
        // Check for dangerous file patterns
        const dangerousPatterns = [
            /\.(exe|bat|cmd|com|pif|scr|vbs|js|jar|php|asp|aspx|jsp)$/i,
            /\.\./,  // Path traversal
            /[<>:"|?*]/,  // Invalid filename characters
            /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i  // Reserved names
        ];
        
        for (const pattern of dangerousPatterns) {
            if (pattern.test(file.originalname)) {
                return cb(new Error('Filename contains dangerous patterns'), false);
            }
        }
        
        // Check for null bytes
        if (file.originalname.indexOf('\0') !== -1) {
            return cb(new Error('Filename contains null bytes'), false);
        }
        
        cb(null, true);
        
    } catch (error) {
        cb(error, false);
    }
};

// Create multer instance with comprehensive configuration
const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB max file size
        files: 10, // Maximum 10 files per request
        fields: 20, // Maximum 20 form fields
        fieldNameSize: 100, // Maximum field name length
        fieldSize: 1024 * 1024, // Maximum field value size (1MB for non-file fields)
        parts: 30 // Maximum number of parts (fields + files)
    }
});

// Predefined upload configurations for different scenarios
const partnerDocumentUpload = upload.fields([
    { name: 'aadhar_front', maxCount: 1 },
    { name: 'aadhar_back', maxCount: 1 },
    { name: 'license_front', maxCount: 1 },
    { name: 'license_back', maxCount: 1 },
    { name: 'photo', maxCount: 1 },
    { name: 'bank_passbook', maxCount: 1 },
    { name: 'vehicle_rc', maxCount: 1 }
]);

// Single document upload
const singleDocumentUpload = (fieldName, maxSize = null) => {
    const config = FILE_CONFIGS[fieldName];
    
    if (!config) {
        throw new Error(`Invalid document type: ${fieldName}`);
    }
    
    const customUpload = multer({
        storage: storage,
        fileFilter: fileFilter,
        limits: {
            fileSize: maxSize || config.maxSize,
            files: 1
        }
    });
    
    return customUpload.single(fieldName);
};

// Multiple files upload for specific field
const multipleFileUpload = (fieldName, maxCount = 5) => {
    return upload.array(fieldName, maxCount);
};

// Error handling middleware for multer errors
const handleUploadError = (error, req, res, next) => {
    console.error('Upload error:', error);
    
    if (error instanceof multer.MulterError) {
        switch (error.code) {
            case 'LIMIT_FILE_SIZE':
                return res.status(400).json({
                    error: 'File too large',
                    message: 'File size exceeds the maximum allowed limit',
                    code: 'FILE_TOO_LARGE',
                    maxSize: '5MB',
                    field: error.field
                });
                
            case 'LIMIT_FILE_COUNT':
                return res.status(400).json({
                    error: 'Too many files',
                    message: 'Maximum number of files exceeded',
                    code: 'TOO_MANY_FILES',
                    maxFiles: 10
                });
                
            case 'LIMIT_UNEXPECTED_FILE':
                return res.status(400).json({
                    error: 'Unexpected file field',
                    message: `Unexpected field "${error.field}"`,
                    code: 'UNEXPECTED_FIELD',
                    field: error.field
                });
                
            case 'LIMIT_PART_COUNT':
                return res.status(400).json({
                    error: 'Too many form parts',
                    message: 'Request contains too many parts',
                    code: 'TOO_MANY_PARTS'
                });
                
            case 'LIMIT_FIELD_KEY':
                return res.status(400).json({
                    error: 'Field name too long',
                    message: 'Form field name is too long',
                    code: 'FIELD_NAME_TOO_LONG'
                });
                
            case 'LIMIT_FIELD_VALUE':
                return res.status(400).json({
                    error: 'Field value too long',
                    message: 'Form field value is too long',
                    code: 'FIELD_VALUE_TOO_LONG'
                });
                
            case 'LIMIT_FIELD_COUNT':
                return res.status(400).json({
                    error: 'Too many fields',
                    message: 'Request contains too many form fields',
                    code: 'TOO_MANY_FIELDS'
                });
                
            default:
                return res.status(400).json({
                    error: 'Upload error',
                    message: error.message || 'An error occurred during file upload',
                    code: 'UPLOAD_ERROR'
                });
        }
    }
    
    // Handle custom validation errors
    if (error.message) {
        return res.status(400).json({
            error: 'File validation error',
            message: error.message,
            code: 'VALIDATION_ERROR'
        });
    }
    
    // Pass other errors to error handler
    next(error);
};

// Validate required documents for partner onboarding
const validatePartnerDocuments = (req, res, next) => {
    try {
        if (!req.files || Object.keys(req.files).length === 0) {
            return res.status(400).json({
                error: 'No files uploaded',
                message: 'At least one document must be uploaded',
                code: 'NO_FILES'
            });
        }
        
        const requiredFields = [
            'aadhar_front', 'aadhar_back', 'license_front', 'license_back',
            'photo', 'bank_passbook', 'vehicle_rc'
        ];
        
        const uploadedFields = Object.keys(req.files);
        const missingFields = requiredFields.filter(field => !uploadedFields.includes(field));
        
        if (missingFields.length > 0) {
            return res.status(400).json({
                error: 'Missing required documents',
                message: `Please upload all required documents`,
                code: 'MISSING_DOCUMENTS',
                missingFields: missingFields.map(field => FILE_CONFIGS[field]?.description || field),
                required: requiredFields.length,
                uploaded: uploadedFields.length
            });
        }
        
        // Validate individual file sizes
        for (const [fieldName, files] of Object.entries(req.files)) {
            const config = FILE_CONFIGS[fieldName];
            
            for (const file of files) {
                if (file.size > config.maxSize) {
                    return res.status(400).json({
                        error: 'File too large',
                        message: `${config.description} exceeds size limit`,
                        code: 'FILE_TOO_LARGE',
                        field: fieldName,
                        maxSize: `${config.maxSize / (1024 * 1024)}MB`,
                        actualSize: `${(file.size / (1024 * 1024)).toFixed(2)}MB`
                    });
                }
            }
        }
        
        next();
        
    } catch (error) {
        console.error('Document validation error:', error);
        next(error);
    }
};

// Clean up uploaded files (for error cases)
const cleanupUploadedFiles = (req) => {
    try {
        if (req.files) {
            // Handle multiple fields with files
            for (const fieldName in req.files) {
                const files = req.files[fieldName];
                files.forEach(file => {
                    fs.unlink(file.path, (err) => {
                        if (err) {
                            console.error('Error deleting file:', file.path, err);
                        } else {
                            console.log('Cleaned up file:', file.path);
                        }
                    });
                });
            }
        } else if (req.file) {
            // Handle single file
            fs.unlink(req.file.path, (err) => {
                if (err) {
                    console.error('Error deleting file:', req.file.path, err);
                } else {
                    console.log('Cleaned up file:', req.file.path);
                }
            });
        }
    } catch (error) {
        console.error('Error during file cleanup:', error);
    }
};

// Middleware to clean up files on error
const cleanupOnError = (req, res, next) => {
    const originalSend = res.send;
    const originalJson = res.json;
    const originalEnd = res.end;
    
    // Override response methods to detect errors
    res.send = function(data) {
        if (res.statusCode >= 400) {
            cleanupUploadedFiles(req);
        }
        originalSend.call(this, data);
    };
    
    res.json = function(data) {
        if (res.statusCode >= 400) {
            cleanupUploadedFiles(req);
        }
        originalJson.call(this, data);
    };
    
    res.end = function(data) {
        if (res.statusCode >= 400) {
            cleanupUploadedFiles(req);
        }
        originalEnd.call(this, data);
    };
    
    next();
};

// Get detailed file information
const getFileInfo = (file) => {
    return {
        fieldname: file.fieldname,
        originalname: file.originalname,
        filename: file.filename,
        path: file.path,
        mimetype: file.mimetype,
        size: file.size,
        sizeFormatted: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
        uploadedAt: new Date().toISOString(),
        config: FILE_CONFIGS[file.fieldname]
    };
};

// Virus scan placeholder (integrate with antivirus solution)
const virusScan = async (req, res, next) => {
    try {
        // Placeholder for virus scanning
        // In production, integrate with ClamAV or similar
        console.log('Virus scan: PASSED (placeholder)');
        next();
    } catch (error) {
        console.error('Virus scan error:', error);
        cleanupUploadedFiles(req);
        res.status(400).json({
            error: 'Security scan failed',
            message: 'File failed security screening',
            code: 'SECURITY_SCAN_FAILED'
        });
    }
};

module.exports = {
    // Main upload configurations
    partnerDocumentUpload,
    singleDocumentUpload,
    multipleFileUpload,
    
    // Validation middleware
    validatePartnerDocuments,
    handleUploadError,
    cleanupOnError,
    virusScan,
    
    // Utility functions
    getFileInfo,
    cleanupUploadedFiles,
    ensureDirectoryExists,
    
    // Raw multer instance for custom configurations
    upload,
    
    // Configuration constants
    FILE_CONFIGS,
    
    // File paths
    UPLOAD_PATHS: {
        DOCUMENTS: 'backend/uploads/documents/',
        PHOTOS: 'backend/uploads/photos/',
        TEMP: 'backend/uploads/temp/',
        REJECTED: 'backend/uploads/rejected/'
    }
};
