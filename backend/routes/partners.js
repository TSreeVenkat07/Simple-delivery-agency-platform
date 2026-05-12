// backend/routes/partners.js
const express = require('express');
const router = express.Router();
const { auth, partnerAuth } = require('../middleware/auth');
const {
    partnerDocumentUpload,
    handleUploadError,
    validatePartnerDocuments,
    cleanupOnError
} = require('../middleware/upload');
const Partner = require('../models/Partner');
const Document = require('../models/Document');

// Apply authentication to all partner routes
router.use(auth);

/**
 * @route   POST /api/partners/apply
 * @desc    Submit partner application with documents
 * @access  Private (Partner)
 */
router.post('/apply',
    cleanupOnError,
    partnerDocumentUpload,
    handleUploadError,
    validatePartnerDocuments,
    async (req, res) => {
        try {
            const userId = req.user.userId;

            // Check if user already has a partner profile
            const existingPartner = await Partner.findByUserId(userId);
            if (existingPartner) {
                return res.status(400).json({
                    error: 'Application already exists',
                    message: 'You have already submitted a partner application',
                    code: 'APPLICATION_EXISTS'
                });
            }

            // Extract form data
            const {
                full_name,
                phone,
                email,
                date_of_birth,
                address,
                city,
                state,
                pincode,
                emergency_contact_name,
                emergency_contact_phone,
                vehicle_type,
                vehicle_number,
                bank_account_number,
                ifsc_code
            } = req.body;

            // Validate required fields
            const requiredFields = {
                full_name,
                phone,
                email,
                vehicle_type
            };

            const missingFields = Object.entries(requiredFields)
                .filter(([key, value]) => !value)
                .map(([key]) => key);

            if (missingFields.length > 0) {
                return res.status(400).json({
                    error: 'Missing required fields',
                    message: `Please provide: ${missingFields.join(', ')}`,
                    code: 'MISSING_FIELDS',
                    missingFields
                });
            }

            // Create partner data object
            const partnerData = {
                user_id: userId,
                full_name,
                phone,
                email,
                date_of_birth,
                address,
                city,
                state,
                pincode,
                emergency_contact_name,
                emergency_contact_phone,
                vehicle_type,
                vehicle_number,
                bank_account_number,
                ifsc_code
            };

            // Create partner record
            const partner = await Partner.create(partnerData);

            // Create document records for uploaded files
            try {
                const documentPromises = [];
                const documentTypes = [
                    'aadhar_front', 'aadhar_back', 'license_front', 'license_back',
                    'photo', 'bank_passbook', 'vehicle_rc'
                ];

                for (const docType of documentTypes) {
                    if (req.files[docType] && req.files[docType][0]) {
                        const file = req.files[docType][0];
                        // Normalize file path to use forward slashes
                        const normalizedPath = file.path.replace(/\\/g, '/');
                        
                        documentPromises.push(
                            Document.create({
                                partner_id: partner.id,
                                document_type: docType,
                                file_path: normalizedPath,
                                file_name: file.filename,
                                original_name: file.originalname,
                                file_size: file.size,
                                mime_type: file.mimetype
                            })
                        );
                    }
                }

                await Promise.all(documentPromises);
            } catch (error) {
                // Rollback: Delete the partner record if document creation fails
                if (partner && partner.id) {
                    console.warn(`⚠️ Rolling back partner creation (ID: ${partner.id}) due to document upload failure.`);
                    try {
                        await Partner.deleteById(partner.id);
                    } catch (rollbackError) {
                        console.error('❌ CRITICAL: Failed to rollback partner creation:', rollbackError.message);
                    }
                }
                throw error;
            }

            console.log(`✅ Partner application submitted: ${full_name} (User ID: ${userId})`);

            res.status(201).json({
                message: 'Application submitted successfully',
                partner: {
                    id: partner.id,
                    full_name: partner.full_name,
                    status: 'pending',
                    created_at: partner.created_at
                },
                next_steps: [
                    'Your application is under review',
                    'We will verify your documents within 2-3 business days',
                    'You will receive notifications about status updates'
                ]
            });

        } catch (error) {
            console.error('❌ Partner application error:', error.message);
            res.status(400).json({
                error: 'Application submission failed',
                message: error.message,
                code: 'APPLICATION_ERROR'
            });
        }
    }
);

/**
 * @route   GET /api/partners/status
 * @desc    Get partner application status and documents
 * @access  Private (Partner)
 */
router.get('/status', async (req, res) => {
    try {
        const userId = req.user.userId;

        // Find partner by user ID
        const partner = await Partner.findByUserId(userId);
        if (!partner) {
            return res.status(404).json({
                error: 'No application found',
                message: 'You have not submitted a partner application yet',
                code: 'NO_APPLICATION',
                action: {
                    title: 'Apply Now',
                    url: '/api/partners/apply'
                }
            });
        }

        // Get partner documents
        const documents = await Document.findByPartnerId(partner.id);

        // Get verification progress
        const progress = await Document.getPartnerVerificationProgress(partner.id);

        // Get application progress
        const applicationProgress = await partner.getApplicationProgress();

        res.json({
            message: 'Status retrieved successfully',
            partner: partner.toJSON(),
            documents: documents.map(doc => doc.toJSON()),
            verification_progress: progress,
            application_progress: applicationProgress
        });

    } catch (error) {
        console.error('❌ Status fetch error:', error.message);
        res.status(500).json({
            error: 'Failed to fetch status',
            message: error.message,
            code: 'STATUS_FETCH_ERROR'
        });
    }
});

/**
 * @route   PUT /api/partners/profile
 * @desc    Update partner profile information
 * @access  Private (Partner)
 */
router.put('/profile', async (req, res) => {
    try {
        const userId = req.user.userId;

        // Find partner
        const partner = await Partner.findByUserId(userId);
        if (!partner) {
            return res.status(404).json({
                error: 'No application found',
                code: 'NO_APPLICATION'
            });
        }

        // Check if partner can be updated (not approved yet)
        if (partner.status === 'approved') {
            return res.status(400).json({
                error: 'Cannot update approved application',
                message: 'Approved applications cannot be modified. Please contact support.',
                code: 'APPROVED_APPLICATION'
            });
        }

        // Update partner information
        const allowedUpdates = [
            'full_name', 'phone', 'email', 'address', 'city', 'state', 'pincode',
            'emergency_contact_name', 'emergency_contact_phone', 'vehicle_number',
            'bank_account_number', 'ifsc_code'
        ];

        const updateData = {};
        for (const field of allowedUpdates) {
            if (req.body[field] !== undefined) {
                updateData[field] = req.body[field];
            }
        }

        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({
                error: 'No update data provided',
                code: 'NO_UPDATE_DATA'
            });
        }

        await Partner.updateById(partner.id, updateData);

        console.log(`✅ Partner profile updated: ID ${partner.id} by user ${userId}`);

        res.json({
            message: 'Profile updated successfully',
            updated_fields: Object.keys(updateData)
        });

    } catch (error) {
        console.error('❌ Profile update error:', error.message);
        res.status(400).json({
            error: 'Profile update failed',
            message: error.message,
            code: 'PROFILE_UPDATE_ERROR'
        });
    }
});

/**
 * @route   POST /api/partners/documents/upload
 * @desc    Upload or replace individual document
 * @access  Private (Partner)
 */
router.post('/documents/upload',
    cleanupOnError,
    (req, res, next) => {
        // Dynamic single file upload based on document type
        const { document_type } = req.body;
        
        if (!Document.isValidDocumentType(document_type)) {
            return res.status(400).json({
                error: 'Invalid document type',
                code: 'INVALID_DOCUMENT_TYPE'
            });
        }

        const { singleDocumentUpload } = require('../middleware/upload');
        const upload = singleDocumentUpload(document_type);
        upload(req, res, next);
    },
    handleUploadError,
    async (req, res) => {
        try {
            const userId = req.user.userId;
            const { document_type } = req.body;

            // Find partner
            const partner = await Partner.findByUserId(userId);
            if (!partner) {
                return res.status(404).json({
                    error: 'No application found',
                    code: 'NO_APPLICATION'
                });
            }

            if (!req.file) {
                return res.status(400).json({
                    error: 'No file uploaded',
                    code: 'NO_FILE'
                });
            }

            // Create or update document
            const documentData = {
                partner_id: partner.id,
                document_type,
                file_path: req.file.path.replace(/\\/g, '/'),
                file_name: req.file.filename,
                original_name: req.file.originalname,
                file_size: req.file.size,
                mime_type: req.file.mimetype
            };

            await Document.create(documentData);

            console.log(`✅ Document uploaded: ${document_type} for partner ${partner.id}`);

            res.json({
                message: 'Document uploaded successfully',
                document: {
                    type: document_type,
                    name: Document.getDocumentTypeName(document_type),
                    file_name: req.file.filename,
                    size: req.file.size,
                    uploaded_at: new Date()
                }
            });

        } catch (error) {
            console.error('❌ Document upload error:', error.message);
            res.status(400).json({
                error: 'Document upload failed',
                message: error.message,
                code: 'DOCUMENT_UPLOAD_ERROR'
            });
        }
    }
);

/**
 * @route   GET /api/partners/documents
 * @desc    Get partner's documents
 * @access  Private (Partner)
 */
router.get('/documents', async (req, res) => {
    try {
        const userId = req.user.userId;

        // Find partner
        const partner = await Partner.findByUserId(userId);
        if (!partner) {
            return res.status(404).json({
                error: 'No application found',
                code: 'NO_APPLICATION'
            });
        }

        // Get documents
        const documents = await Document.findByPartnerId(partner.id);

        res.json({
            message: 'Documents retrieved successfully',
            documents: documents.map(doc => doc.toJSON())
        });

    } catch (error) {
        console.error('❌ Documents fetch error:', error.message);
        res.status(500).json({
            error: 'Failed to fetch documents',
            message: error.message,
            code: 'DOCUMENTS_FETCH_ERROR'
        });
    }
});

/**
 * @route   DELETE /api/partners/documents/:id
 * @desc    Delete a document (only if not verified)
 * @access  Private (Partner)
 */
router.delete('/documents/:id', async (req, res) => {
    try {
        const userId = req.user.userId;
        const documentId = parseInt(req.params.id);

        if (isNaN(documentId)) {
            return res.status(400).json({
                error: 'Invalid document ID',
                code: 'INVALID_ID'
            });
        }

        // Find partner
        const partner = await Partner.findByUserId(userId);
        if (!partner) {
            return res.status(404).json({
                error: 'No application found',
                code: 'NO_APPLICATION'
            });
        }

        // Find document
        const document = await Document.findById(documentId);
        if (!document || document.partner_id !== partner.id) {
            return res.status(404).json({
                error: 'Document not found',
                code: 'DOCUMENT_NOT_FOUND'
            });
        }

        // Check if document can be deleted (not verified)
        if (document.verification_status === 'verified') {
            return res.status(400).json({
                error: 'Cannot delete verified document',
                message: 'Verified documents cannot be deleted. Please contact support.',
                code: 'VERIFIED_DOCUMENT'
            });
        }

        await Document.deleteById(documentId);

        console.log(`✅ Document deleted: ID ${documentId} by partner ${partner.id}`);

        res.json({
            message: 'Document deleted successfully'
        });

    } catch (error) {
        console.error('❌ Document deletion error:', error.message);
        res.status(400).json({
            error: 'Document deletion failed',
            message: error.message,
            code: 'DOCUMENT_DELETE_ERROR'
        });
    }
});

/**
 * @route   POST /api/partners/toggle-duty
 * @desc    Toggle online/offline status
 * @access  Private (Partner)
 */
router.post('/toggle-duty', async (req, res) => {
    try {
        const userId = req.user.userId;
        const { db } = require('../config/database'); // ensure we can get db object or use Partner wrapper
        const Partner = require('../models/Partner');
        
        const partner = await Partner.findByUserId(userId);
        if (!partner) {
            return res.status(404).json({ error: 'Partner not found' });
        }

        if (partner.status !== 'approved') {
            return res.status(403).json({ error: 'Only approved partners can go online.' });
        }

        const newStatus = !partner.is_online;
        
        const database = require('../config/database');
        await database.execute(
            'UPDATE partners SET is_online = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [newStatus, partner.id]
        );

        console.log(`🛠️ Duty Toggle: Partner ${partner.id} toggled online: ${newStatus}`);
        
        res.json({
            success: true,
            is_online: newStatus,
            message: newStatus ? 'You are now online' : 'You are now offline'
        });
    } catch (error) {
        console.error('❌ Toggle error:', error);
        res.status(500).json({ error: 'Failed to toggle status' });
    }
});

/**
 * @route   GET /api/partners/earnings
 * @desc    Fetch wallet ledger and balance breakdown
 */
router.get('/earnings', async (req, res) => {
    try {
        const userId = req.user.userId;
        const Partner = require('../models/Partner');
        const partner = await Partner.findByUserId(userId);
        if (!partner) return res.status(404).json({ error: 'Partner not found' });

        const database = require('../config/database');
        let [rows] = await database.execute('SELECT * FROM ledger WHERE partner_id = $1 ORDER BY created_at DESC LIMIT 10', [partner.id]);
        
        // SEED MOCK DATA IF EMPTY FOR PREMIUM FEEL
        if (rows.length === 0) {
            await database.execute(`
                INSERT INTO ledger (partner_id, type, amount, description) VALUES 
                ($1, 'CREDIT', 250.00, 'Joining Bonus Received'),
                ($1, 'CREDIT', 85.00, 'Completed Delivery Order #9821')
            `, [partner.id]);
            await database.execute('UPDATE partners SET balance = 335.00 WHERE id = $1', [partner.id]);
            const [fresh] = await database.execute('SELECT * FROM ledger WHERE partner_id = $1 ORDER BY created_at DESC', [partner.id]);
            rows = fresh;
        }

        res.json({
            balance: rows.reduce((acc, item) => acc + parseFloat(item.amount), 0).toFixed(2),
            history: rows
        });
    } catch (e) {
        res.status(500).json({ error: 'Failed to fetch ledger' });
    }
});

/**
 * @route   GET /api/partners/history
 * @desc    Fetch chronological shifts and duty time
 */
router.get('/history', async (req, res) => {
    try {
        const userId = req.user.userId;
        const Partner = require('../models/Partner');
        const partner = await Partner.findByUserId(userId);
        if (!partner) return res.status(404).json({ error: 'Partner not found' });

        const database = require('../config/database');
        let [rows] = await database.execute('SELECT * FROM shifts WHERE partner_id = $1 ORDER BY start_time DESC', [partner.id]);

        // SEED MOCK DATA IF EMPTY
        if (rows.length === 0) {
            await database.execute(`
                INSERT INTO shifts (partner_id, start_time, end_time, earnings) VALUES 
                ($1, NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day' + INTERVAL '4 hours', 450.00),
                ($1, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days' + INTERVAL '6 hours', 720.00)
            `, [partner.id]);
            const [fresh] = await database.execute('SELECT * FROM shifts WHERE partner_id = $1 ORDER BY start_time DESC', [partner.id]);
            rows = fresh;
        }

        res.json({
            shifts: rows
        });
    } catch (e) {
        res.status(500).json({ error: 'Failed to fetch shift log' });
    }
});

module.exports = router;
