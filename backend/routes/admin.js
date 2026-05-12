// backend/routes/admin.js
const express = require('express');
const router = express.Router();

// Try-catch import to handle module errors gracefully
let Partner, Document, User;
try {
    Partner = require('../models/Partner');
} catch (error) {
    console.error('Error importing Partner model:', error.message);
}

try {
    Document = require('../models/Document');
} catch (error) {
    console.error('Error importing Document model:', error.message);
}

try {
    User = require('../models/User');
} catch (error) {
    console.error('Error importing User model:', error.message);
}

let auth, authorize;
try {
    const authMiddleware = require('../middleware/auth');
    auth = authMiddleware.auth;
    authorize = authMiddleware.authorize;
} catch (error) {
    console.error('Error importing auth middleware:', error.message);
}

// Apply authentication to all admin routes
router.use(auth);

// Apply admin authorization middleware
router.use((req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        res.status(403).json({
            error: 'Access forbidden',
            message: 'Admin privileges required'
        });
    }
});

/**
 * @route   GET /api/admin/dashboard
 * @desc    Get admin dashboard statistics
 * @access  Admin
 */
router.get('/dashboard', async (req, res) => {
    try {
        const [partnerStats, documentStats, userStats] = await Promise.all([
            Partner.getStatistics(),
            Document.getStatistics(),
            User.getStatistics()
        ]);

        res.json({
            message: 'Dashboard data retrieved successfully',
            data: {
                partners: partnerStats,
                documents: documentStats,
                users: userStats
            }
        });

    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).json({ 
            error: 'Failed to load dashboard', 
            message: error.message 
        });
    }
});

/**
 * @route   GET /api/admin/partners
 * @desc    Get all partners with filtering
 * @access  Admin
 */
router.get('/partners', async (req, res) => {
    try {
        const { 
            page = 1, 
            limit = 10, 
            status, 
            search,
            city,
            vehicle_type 
        } = req.query;

        const options = {
            page: parseInt(page),
            limit: parseInt(limit),
            status,
            search,
            city,
            vehicle_type
        };

        const partners = await Partner.findAll(options);
        res.json(partners);

    } catch (error) {
        console.error('Partners fetch error:', error);
        res.status(500).json({ 
            error: 'Failed to fetch partners', 
            message: error.message 
        });
    }
});

/**
 * @route   GET /api/admin/partners/:id
 * @desc    Get partner details with documents
 * @access  Admin
 */
router.get('/partners/:id', async (req, res) => {
    try {
        const partnerId = parseInt(req.params.id);

        if (isNaN(partnerId)) {
            return res.status(400).json({ 
                error: 'Invalid partner ID' 
            });
        }

        const data = await Partner.findByIdWithDocuments(partnerId);
        
        if (!data) {
            return res.status(404).json({ 
                error: 'Partner not found' 
            });
        }

        res.json({
            message: 'Partner details retrieved successfully',
            ...data
        });

    } catch (error) {
        console.error('Partner details error:', error);
        res.status(500).json({ 
            error: 'Failed to fetch partner details', 
            message: error.message 
        });
    }
});

/**
 * @route   PUT /api/admin/partners/:id/status
 * @desc    Update partner status
 * @access  Admin
 */
router.put('/partners/:id/status', async (req, res) => {
    try {
        const partnerId = parseInt(req.params.id);
        const { status, reason } = req.body;
        const adminId = req.user.userId;

        if (isNaN(partnerId)) {
            return res.status(400).json({ 
                error: 'Invalid partner ID' 
            });
        }

        const validStatuses = ['pending', 'verified', 'approved', 'rejected'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ 
                error: 'Invalid status',
                message: `Status must be one of: ${validStatuses.join(', ')}`
            });
        }

        await Partner.updateStatus(partnerId, status, adminId, reason);

        res.json({
            message: `Partner ${status} successfully`,
            data: {
                partnerId,
                status,
                reason,
                updatedBy: adminId,
                updatedAt: new Date()
            }
        });

    } catch (error) {
        console.error('Status update error:', error);
        res.status(400).json({ 
            error: 'Failed to update partner status', 
            message: error.message 
        });
    }
});

/**
 * @route   GET /api/admin/documents
 * @desc    Get documents with filtering
 * @access  Admin
 */
router.get('/documents', async (req, res) => {
    try {
        const { 
            page = 1, 
            limit = 10, 
            verification_status, 
            document_type,
            partner_id
        } = req.query;

        const options = {
            page: parseInt(page),
            limit: parseInt(limit),
            verification_status,
            document_type,
            partner_id: partner_id ? parseInt(partner_id) : null
        };

        const documents = await Document.findAll(options);
        res.json(documents);

    } catch (error) {
        console.error('Documents fetch error:', error);
        res.status(500).json({ 
            error: 'Failed to fetch documents', 
            message: error.message 
        });
    }
});

/**
 * @route   PUT /api/admin/documents/:id/verify
 * @desc    Update document verification status
 * @access  Admin
 */
router.put('/documents/:id/verify', async (req, res) => {
    try {
        const documentId = parseInt(req.params.id);
        const { status, remarks } = req.body;
        const adminId = req.user.userId;

        if (isNaN(documentId)) {
            return res.status(400).json({ 
                error: 'Invalid document ID' 
            });
        }

        const validStatuses = ['pending', 'verified', 'rejected'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ 
                error: 'Invalid verification status',
                message: `Status must be one of: ${validStatuses.join(', ')}`
            });
        }

        await Document.updateVerificationStatus(documentId, status, remarks, adminId);

        res.json({
            message: 'Document verification updated successfully',
            data: {
                documentId,
                status,
                remarks,
                verifiedBy: adminId,
                verifiedAt: new Date()
            }
        });

    } catch (error) {
        console.error('Document verification error:', error);
        res.status(400).json({ 
            error: 'Failed to update document verification', 
            message: error.message 
        });
    }
});

/**
 * @route   PUT /api/admin/documents/bulk/verify
 * @desc    Bulk update document verification
 * @access  Admin
 */
router.put('/documents/bulk/verify', async (req, res) => {
    try {
        const { documentIds, status, remarks } = req.body;
        const adminId = req.user.userId;

        if (!Array.isArray(documentIds) || documentIds.length === 0) {
            return res.status(400).json({
                error: 'Invalid document IDs',
                message: 'Please provide an array of document IDs'
            });
        }

        const validStatuses = ['pending', 'verified', 'rejected'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                error: 'Invalid verification status',
                message: `Status must be one of: ${validStatuses.join(', ')}`
            });
        }

        const updatedCount = await Document.bulkUpdateStatus(documentIds, status, remarks, adminId);

        res.json({
            message: `Successfully updated ${updatedCount} document(s)`,
            data: {
                updatedCount,
                status,
                remarks,
                verifiedBy: adminId,
                verifiedAt: new Date()
            }
        });

    } catch (error) {
        console.error('Bulk verification error:', error);
        res.status(400).json({
            error: 'Failed to bulk update documents',
            message: error.message
        });
    }
});

/**
 * @route   DELETE /api/admin/partners/:id
 * @desc    Delete partner and associated data
 * @access  Admin
 */
router.delete('/partners/:id', async (req, res) => {
    try {
        const partnerId = parseInt(req.params.id);
        const adminId = req.user.userId;

        if (isNaN(partnerId)) {
            return res.status(400).json({ 
                error: 'Invalid partner ID' 
            });
        }

        const partner = await Partner.findById(partnerId);
        if (!partner) {
            return res.status(404).json({ 
                error: 'Partner not found' 
            });
        }

        await Partner.deleteById(partnerId);

        res.json({
            message: 'Partner deleted successfully',
            data: {
                partnerId,
                deletedBy: adminId,
                deletedAt: new Date()
            }
        });

    } catch (error) {
        console.error('Partner deletion error:', error);
        res.status(400).json({
            error: 'Failed to delete partner',
            message: error.message
        });
    }
});

/**
 * @route   GET /api/admin/users
 * @desc    Get all users with filtering
 * @access  Admin
 */
router.get('/users', async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            role,
            search,
            sortBy = 'created_at',
            sortOrder = 'DESC'
        } = req.query;

        const options = {
            page: parseInt(page),
            limit: parseInt(limit),
            role,
            search,
            sortBy,
            sortOrder
        };

        const users = await User.findAll(options);
        res.json(users);

    } catch (error) {
        console.error('Users fetch error:', error);
        res.status(500).json({
            error: 'Failed to fetch users',
            message: error.message
        });
    }
});

module.exports = router;
