// backend/models/Document.js
const db = require('../config/database');
const fs = require('fs').promises;
const path = require('path');

class Document {
    constructor(documentData) {
        this.id = documentData.id;
        this.partner_id = documentData.partner_id;
        this.document_type = documentData.document_type;
        this.file_path = documentData.file_path;
        this.file_name = documentData.file_name;
        this.original_name = documentData.original_name;
        this.file_size = documentData.file_size;
        this.mime_type = documentData.mime_type;
        this.verification_status = documentData.verification_status;
        this.admin_remarks = documentData.admin_remarks;
        this.verified_by = documentData.verified_by;
        this.uploaded_at = documentData.uploaded_at;
        this.verified_at = documentData.verified_at;
    }

    /**
     * Create a new document record
     */
    static async create(documentData) {
        try {
            const {
                partner_id,
                document_type,
                file_path,
                file_name,
                original_name,
                file_size,
                mime_type,
                verification_status = 'pending'
            } = documentData;

            // Validate required fields
            if (!partner_id || !document_type || !file_path) {
                throw new Error('Missing required fields: partner_id, document_type, file_path');
            }

            // Validate document type
            if (!Document.isValidDocumentType(document_type)) {
                throw new Error(`Invalid document type: ${document_type}`);
            }

            // Check if partner exists
            const [partnerCheck] = await db.execute(
                'SELECT id FROM partners WHERE id = $1',
                [partner_id]
            );

            if (partnerCheck.length === 0) {
                throw new Error('Partner not found');
            }

            // Check if document of this type already exists for partner
            const existingDoc = await Document.findByPartnerAndType(partner_id, document_type);
            if (existingDoc.length > 0) {
                // Update existing document instead of creating new
                return await Document.updateDocument(existingDoc[0].id, {
                    file_path,
                    file_name,
                    original_name,
                    file_size,
                    mime_type,
                    verification_status: 'pending',
                    admin_remarks: null,
                    verified_by: null,
                    verified_at: null
                });
            }

            const [rows] = await db.execute(`
                INSERT INTO documents (
                    partner_id, document_type, file_path, file_name, original_name, file_size, 
                    mime_type, verification_status, uploaded_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)
                RETURNING id
            `, [partner_id, document_type, file_path, file_name, original_name, file_size, mime_type, verification_status]);

            const newDoc = rows[0];
            console.log(`✅ Document uploaded: ${document_type} for partner ${partner_id}`);

            return {
                id: newDoc.id,
                partner_id,
                document_type,
                file_path,
                file_name,
                original_name,
                file_size,
                mime_type,
                verification_status,
                uploaded_at: new Date()
            };
        } catch (error) {
            console.error('❌ Error creating document:', error.message);
            throw new Error(`Document creation failed: ${error.message}`);
        }
    }

    /**
     * Find document by ID
     */
    static async findById(id) {
        try {
            const [rows] = await db.execute(
                'SELECT * FROM documents WHERE id = $1 LIMIT 1',
                [id]
            );
            
            return rows.length > 0 ? new Document(rows[0]) : null;
        } catch (error) {
            console.error('❌ Error finding document by ID:', error.message);
            throw new Error(`Failed to find document: ${error.message}`);
        }
    }

    /**
     * Find all documents for a partner
     */
    static async findByPartnerId(partnerId) {
        try {
            const [rows] = await db.execute(
                'SELECT * FROM documents WHERE partner_id = $1 ORDER BY uploaded_at DESC',
                [partnerId]
            );
            
            return rows.map(doc => new Document(doc));
        } catch (error) {
            console.error('❌ Error finding documents for partner:', error.message);
            throw new Error(`Failed to find documents for partner: ${error.message}`);
        }
    }

    /**
     * Find documents by type and partner
     */
    static async findByPartnerAndType(partnerId, documentType) {
        try {
            const [rows] = await db.execute(
                'SELECT * FROM documents WHERE partner_id = $1 AND document_type = $2',
                [partnerId, documentType]
            );
            
            return rows.map(doc => new Document(doc));
        } catch (error) {
            console.error('❌ Error finding documents by type:', error.message);
            throw new Error(`Failed to find documents by type: ${error.message}`);
        }
    }

    /**
     * Update document verification status
     */
    static async updateVerificationStatus(id, status, adminRemarks = null, adminId = null) {
        try {
            const validStatuses = ['pending', 'verified', 'rejected'];
            if (!validStatuses.includes(status)) {
                throw new Error(`Invalid verification status: ${status}`);
            }

            // Get current document data
            const document = await Document.findById(id);
            if (!document) {
                throw new Error('Document not found');
            }

            const updateFields = ['verification_status = $1'];
            const updateValues = [status];
            let paramCount = 2;

            if (adminRemarks) {
                updateFields.push(`admin_remarks = $${paramCount++}`);
                updateValues.push(adminRemarks);
            }

            if (adminId) {
                updateFields.push(`verified_by = $${paramCount++}`);
                updateValues.push(adminId);
            }

            if (status === 'verified' || status === 'rejected') {
                updateFields.push('verified_at = CURRENT_TIMESTAMP');
            } else {
                updateFields.push('verified_at = NULL');
            }

            updateValues.push(id);
            const idParam = `$${paramCount}`;

            await db.execute(
                `UPDATE documents SET ${updateFields.join(', ')} WHERE id = ${idParam}`,
                updateValues
            );

            // Log admin action
            if (adminId) {
                await db.execute(
                    'INSERT INTO activity_logs (user_id, action, entity_type, entity_id, metadata, created_at) VALUES ($1, $2, \'document\', $3, $4, CURRENT_TIMESTAMP)',
                    [
                        adminId, 
                        'verify_document', 
                        id, 
                        JSON.stringify({ 
                            type: document.document_type, 
                            status: status, 
                            remarks: adminRemarks || 'No remarks' 
                        })
                    ]
                );
            }

            console.log(`✅ Document verification updated: ${document.document_type} → ${status}`);
            return true;
        } catch (error) {
            console.error('❌ Error updating document verification:', error.message);
            throw new Error(`Document verification update failed: ${error.message}`);
        }
    }

    /**
     * Update document file information
     */
    static async updateDocument(id, updateData) {
        try {
            const allowedFields = [
                'file_path', 'file_name', 'original_name', 'file_size', 'mime_type', 
                'verification_status', 'admin_remarks', 'verified_by', 'verified_at'
            ];
            
            const fields = [];
            const values = [];
            let paramCount = 1;
            
            for (const [key, value] of Object.entries(updateData)) {
                if (allowedFields.includes(key) && value !== undefined) {
                    fields.push(`${key} = $${paramCount++}`);
                    values.push(value);
                }
            }
            
            if (fields.length === 0) {
                throw new Error('No valid fields provided for update');
            }
            
            fields.push('uploaded_at = CURRENT_TIMESTAMP');
            values.push(id);
            const idParam = `$${paramCount}`;
            
            await db.execute(
                `UPDATE documents SET ${fields.join(', ')} WHERE id = ${idParam}`,
                values
            );
            
            console.log(`✅ Document updated: ID ${id}`);
            return true;
        } catch (error) {
            console.error('❌ Error updating document:', error.message);
            throw new Error(`Document update failed: ${error.message}`);
        }
    }

    /**
     * Get all documents with pagination and filtering
     */
    static async findAll(options = {}) {
        try {
            const {
                page = 1,
                limit = 10,
                verification_status = null,
                document_type = null,
                partner_id = null,
                sortBy = 'uploaded_at',
                sortOrder = 'DESC'
            } = options;

            const offset = (page - 1) * limit;
            const allowedSortFields = ['id', 'document_type', 'verification_status', 'uploaded_at'];
            const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'uploaded_at';
            const validSortOrder = ['ASC', 'DESC'].includes(sortOrder.toUpperCase()) ? sortOrder.toUpperCase() : 'DESC';

            let query = `
                SELECT d.*, p.full_name as partner_name, p.phone as partner_phone, p.email as partner_email
                FROM documents d
                JOIN partners p ON d.partner_id = p.id
            `;

            const conditions = [];
            const params = [];
            let paramCount = 1;

            if (verification_status) {
                conditions.push(`d.verification_status = $${paramCount++}`);
                params.push(verification_status);
            }

            if (document_type) {
                conditions.push(`d.document_type = $${paramCount++}`);
                params.push(document_type);
            }

            if (partner_id) {
                conditions.push(`d.partner_id = $${paramCount++}`);
                params.push(partner_id);
            }

            if (conditions.length > 0) {
                query += ' WHERE ' + conditions.join(' AND ');
            }

            query += ` ORDER BY d.${validSortBy} ${validSortOrder} LIMIT $${paramCount++} OFFSET $${paramCount++}`;
            params.push(limit, offset);

            const [rows] = await db.execute(query, params);

            // Get total count
            let countQuery = 'SELECT COUNT(*) as total FROM documents d JOIN partners p ON d.partner_id = p.id';
            const countParams = [];

            if (conditions.length > 0) {
                countQuery += ' WHERE ' + conditions.join(' AND '); 
                countParams.push(...params.slice(0, -2));
            }

            const [countResult] = await db.execute(countQuery, countParams);
            const total = parseInt(countResult[0].total);

            return {
                documents: rows,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    totalPages: Math.ceil(total / limit),
                    hasNext: page * limit < total,
                    hasPrev: page > 1
                }
            };
        } catch (error) {
            console.error('❌ Error fetching documents:', error.message);
            throw new Error(`Failed to fetch documents: ${error.message}`);
        }
    }

    /**
     * Get document statistics
     */
    static async getStatistics() {
        try {
            const [generalStats] = await db.execute(`
                SELECT 
                    COUNT(*) as total_documents,
                    SUM(CASE WHEN verification_status = 'pending' THEN 1 ELSE 0 END) as pending_documents,
                    SUM(CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END) as verified_documents,
                    SUM(CASE WHEN verification_status = 'rejected' THEN 1 ELSE 0 END) as rejected_documents,
                    SUM(CASE WHEN uploaded_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours' THEN 1 ELSE 0 END) as new_documents_24h,
                    AVG(file_size) as avg_file_size,
                    MAX(file_size) as max_file_size
                FROM documents
            `);

            // Get document type distribution
            const [typeStats] = await db.execute(`
                SELECT 
                    document_type,
                    COUNT(*) as count,
                    SUM(CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END) as verified_count,
                    SUM(CASE WHEN verification_status = 'rejected' THEN 1 ELSE 0 END) as rejected_count,
                    ROUND(AVG(file_size), 2) as avg_size
                FROM documents
                GROUP BY document_type
                ORDER BY count DESC
            `);

            // Get verification trends
            const [verificationTrends] = await db.execute(`
                SELECT 
                    TO_CHAR(verified_at, 'YYYY-MM-DD') as date,
                    COUNT(*) as verifications
                FROM documents
                WHERE verified_at >= CURRENT_TIMESTAMP - INTERVAL '30 days'
                AND verification_status IN ('verified', 'rejected')
                GROUP BY date
                ORDER BY date DESC
                LIMIT 30
            `);

            return {
                general: generalStats[0],
                type_distribution: typeStats,
                verification_trends: verificationTrends
            };
        } catch (error) {
            console.error('❌ Error getting document statistics:', error.message);
            throw new Error('Failed to get document statistics');
        }
    }

    /**
     * Delete document and associated file
     */
    static async deleteById(id) {
        try {
            // Get document info first
            const document = await Document.findById(id);
            if (!document) {
                throw new Error('Document not found');
            }

            // Delete from database
            await db.execute(
                'DELETE FROM documents WHERE id = $1',
                [id]
            );

            // Delete physical file
            try {
                await fs.unlink(document.file_path);
                console.log(`🗑️ File deleted: ${document.file_path}`);
            } catch (fileError) {
                console.warn('⚠️ Could not delete physical file:', fileError.message);
                // Don't throw error for file deletion failure
            }

            console.log(`✅ Document deleted: ID ${id}`);
            return true;
        } catch (error) {
            console.error('❌ Error deleting document:', error.message);
            throw new Error(`Document deletion failed: ${error.message}`);
        }
    }

    /**
     * Get partner's document verification progress
     */
    static async getPartnerVerificationProgress(partnerId) {
        try {
            const requiredDocTypes = [
                'aadhar_front', 'aadhar_back', 'license_front', 'license_back',
                'photo', 'bank_passbook', 'vehicle_rc'
            ];

            const [documents] = await db.execute(
                'SELECT document_type, verification_status FROM documents WHERE partner_id = $1',
                [partnerId]
            );

            const uploadedTypes = documents.map(doc => doc.document_type);
            const verifiedDocs = documents.filter(doc => doc.verification_status === 'verified');
            const rejectedDocs = documents.filter(doc => doc.verification_status === 'rejected');

            const progress = {
                total_required: requiredDocTypes.length,
                uploaded: documents.length,
                verified: verifiedDocs.length,
                rejected: rejectedDocs.length,
                pending: documents.filter(doc => doc.verification_status === 'pending').length,
                missing: requiredDocTypes.filter(type => !uploadedTypes.includes(type)),
                completion_percentage: Math.round((verifiedDocs.length / requiredDocTypes.length) * 100),
                upload_percentage: Math.round((documents.length / requiredDocTypes.length) * 100)
            };

            // Determine next steps
            progress.next_steps = [];
            
            if (progress.missing.length > 0) {
                progress.next_steps.push(`Upload missing documents: ${progress.missing.join(', ')}`);
            }
            
            if (progress.rejected > 0) {
                progress.next_steps.push('Re-upload rejected documents');
            }
            
            if (progress.pending > 0) {
                progress.next_steps.push('Wait for document verification');
            }
            
            if (progress.next_steps.length === 0) {
                progress.next_steps.push('All documents verified - awaiting final approval');
            }

            return progress;
        } catch (error) {
            console.error('❌ Error getting verification progress:', error.message);
            throw new Error(`Failed to get verification progress: ${error.message}`);
        }
    }

    /**
     * Bulk update document status
     */
    static async bulkUpdateStatus(documentIds, status, adminRemarks = null, adminId = null) {
        try {
            const validStatuses = ['pending', 'verified', 'rejected'];
            if (!validStatuses.includes(status)) {
                throw new Error(`Invalid status: ${status}`);
            }

            if (!Array.isArray(documentIds) || documentIds.length === 0) {
                throw new Error('Document IDs array is required');
            }

            const placeholders = documentIds.map((_, i) => `$${i + 1}`).join(',');
            const updateFields = [`verification_status = $${documentIds.length + 1}`];
            const updateValues = [...documentIds, status];
            let paramCount = documentIds.length + 2;

            if (adminRemarks) {
                updateFields.push(`admin_remarks = $${paramCount++}`);
                updateValues.push(adminRemarks);
            }

            if (adminId) {
                updateFields.push(`verified_by = $${paramCount++}`);
                updateValues.push(adminId);
            }

            if (status === 'verified' || status === 'rejected') {
                updateFields.push('verified_at = CURRENT_TIMESTAMP');
            }

            const [rows] = await db.execute(
                `UPDATE documents SET ${updateFields.join(', ')} WHERE id IN (${placeholders}) RETURNING partner_id`,
                updateValues
            );

            // Log admin actions
            if (adminId && rows.length > 0) {
                const partnerIds = [...new Set(rows.map(r => r.partner_id))];
                for (const partnerId of partnerIds) {
                    await db.execute(
                        'INSERT INTO activity_logs (user_id, action, entity_type, entity_id, metadata, created_at) VALUES ($1, $2, \'partner\', $3, $4, CURRENT_TIMESTAMP)',
                        [
                            adminId, 
                            'bulk_verify_document', 
                            partnerId, 
                            JSON.stringify({ status: status, remarks: adminRemarks || 'No remarks' })
                        ]
                    );
                }
            }

            console.log(`✅ Bulk status update: ${rows.length} documents → ${status}`);
            return rows.length;
        } catch (error) {
            console.error('❌ Error bulk updating documents:', error.message);
            throw new Error(`Bulk update failed: ${error.message}`);
        }
    }

    /**
     * Check if all required documents are verified for a partner
     */
    static async areAllDocumentsVerified(partnerId) {
        try {
            const requiredDocTypes = [
                'aadhar_front', 'aadhar_back', 'license_front', 'license_back',
                'photo', 'bank_passbook', 'vehicle_rc'
            ];

            const [rows] = await db.execute(
                'SELECT document_type FROM documents WHERE partner_id = $1 AND verification_status = \'verified\'',
                [partnerId]
            );

            const verifiedTypes = rows.map(doc => doc.document_type);
            return requiredDocTypes.every(type => verifiedTypes.includes(type));
        } catch (error) {
            console.error('❌ Error checking document verification status:', error.message);
            throw new Error(`Failed to check document verification status: ${error.message}`);
        }
    }

    /**
     * Get file extension validation rules
     */
    static getValidExtensions(documentType) {
        const validExtensions = {
            'aadhar_front': ['.jpg', '.jpeg', '.png', '.pdf'],
            'aadhar_back': ['.jpg', '.jpeg', '.png', '.pdf'],
            'license_front': ['.jpg', '.jpeg', '.png', '.pdf'],
            'license_back': ['.jpg', '.jpeg', '.png', '.pdf'],
            'photo': ['.jpg', '.jpeg', '.png'],
            'bank_passbook': ['.jpg', '.jpeg', '.png', '.pdf'],
            'vehicle_rc': ['.jpg', '.jpeg', '.png', '.pdf']
        };

        return validExtensions[documentType] || ['.jpg', '.jpeg', '.png', '.pdf'];
    }

    /**
     * Validate document type
     */
    static isValidDocumentType(documentType) {
        const validTypes = [
            'aadhar_front', 'aadhar_back', 'license_front', 'license_back',
            'photo', 'bank_passbook', 'vehicle_rc'
        ];
        return validTypes.includes(documentType);
    }

    /**
     * Get document type display name
     */
    static getDocumentTypeName(documentType) {
        const typeNames = {
            'aadhar_front': 'Aadhar Card (Front)',
            'aadhar_back': 'Aadhar Card (Back)',
            'license_front': 'Driving License (Front)',
            'license_back': 'Driving License (Back)',
            'photo': 'Profile Photo',
            'bank_passbook': 'Bank Passbook/Statement',
            'vehicle_rc': 'Vehicle Registration Certificate'
        };

        return typeNames[documentType] || documentType;
    }

    /**
     * Serialize document data
     */
    toJSON() {
        return {
            id: this.id,
            partner_id: this.partner_id,
            document_type: this.document_type,
            document_name: Document.getDocumentTypeName(this.document_type),
            file_path: this.file_path,
            file_name: this.file_name,
            original_name: this.original_name,
            file_size: this.file_size,
            file_size_formatted: this.file_size ? `${(this.file_size / (1024 * 1024)).toFixed(2)} MB` : null,
            mime_type: this.mime_type,
            verification_status: this.verification_status,
            admin_remarks: this.admin_remarks,
            verified_by: this.verified_by,
            uploaded_at: this.uploaded_at,
            verified_at: this.verified_at
        };
    }
}

module.exports = Document;
