// backend/models/Partner.js
const db = require('../config/database');

class Partner {
    constructor(partnerData) {
        this.id = partnerData.id;
        this.user_id = partnerData.user_id;
        this.full_name = partnerData.full_name;
        this.phone = partnerData.phone;
        this.email = partnerData.email;
        this.date_of_birth = partnerData.date_of_birth;
        this.address = partnerData.address;
        this.city = partnerData.city;
        this.state = partnerData.state;
        this.pincode = partnerData.pincode;
        this.emergency_contact_name = partnerData.emergency_contact_name;
        this.emergency_contact_phone = partnerData.emergency_contact_phone;
        this.vehicle_type = partnerData.vehicle_type;
        this.vehicle_number = partnerData.vehicle_number;
        this.bank_account_number = partnerData.bank_account_number;
        this.ifsc_code = partnerData.ifsc_code;
        this.status = partnerData.status;
        this.is_online = partnerData.is_online || false;
        this.balance = partnerData.balance || 0.00;
        this.rejection_reason = partnerData.rejection_reason;
        this.approved_at = partnerData.approved_at;
        this.rejected_at = partnerData.rejected_at;
        this.created_at = partnerData.created_at;
        this.updated_at = partnerData.updated_at;
    }

    /**
     * Create a new partner application
     */
    static async create(partnerData) {
        try {
            const {
                user_id, full_name, phone, email, date_of_birth, address, city, state, pincode,
                emergency_contact_name, emergency_contact_phone, vehicle_type, vehicle_number,
                bank_account_number, ifsc_code
            } = partnerData;

            // Validate required fields
            const requiredFields = {
                user_id, full_name, phone, email, vehicle_type
            };

            for (const [key, value] of Object.entries(requiredFields)) {
                if (!value) {
                    throw new Error(`${key} is required`);
                }
            }

            // Validate phone number format
            const phoneRegex = /^[6-9]\d{9}$/;
            if (!phoneRegex.test(phone)) {
                throw new Error('Invalid phone number format');
            }

            // Validate email format
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                throw new Error('Invalid email format');
            }

            // Check if phone number already exists
            const existingPhone = await Partner.phoneExists(phone);
            if (existingPhone) {
                throw new Error('Phone number is already registered');
            }

            // Check if vehicle number already exists (if provided)
            if (vehicle_number) {
                const existingVehicle = await Partner.vehicleNumberExists(vehicle_number);
                if (existingVehicle) {
                    throw new Error('Vehicle number is already registered');
                }
            }

            // Check if user already has a partner profile
            const existingPartner = await Partner.findByUserId(user_id);
            if (existingPartner) {
                throw new Error('Partner profile already exists for this user');
            }

            const [rows] = await db.execute(`
                INSERT INTO partners (
                    user_id, full_name, phone, email, date_of_birth, address, city, state, pincode,
                    emergency_contact_name, emergency_contact_phone, vehicle_type, vehicle_number,
                    bank_account_number, ifsc_code, status, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                RETURNING id
            `, [
                user_id, full_name, phone, email, date_of_birth, address, city, state, pincode,
                emergency_contact_name, emergency_contact_phone, vehicle_type, vehicle_number,
                bank_account_number, ifsc_code
            ]);

            const newPartner = rows[0];
            console.log(`✅ New partner application created: ${full_name} (ID: ${newPartner.id})`);

            return {
                id: newPartner.id,
                user_id,
                full_name,
                phone,
                email,
                status: 'pending',
                created_at: new Date(),
                updated_at: new Date()
            };
        } catch (error) {
            console.error('❌ Error creating partner:', error.message);
            throw new Error(`Partner creation failed: ${error.message}`);
        }
    }

    /**
     * Find partner by ID
     */
    static async findById(id) {
        try {
            const [rows] = await db.execute(
                'SELECT * FROM partners WHERE id = $1 LIMIT 1',
                [id]
            );
            
            return rows.length > 0 ? new Partner(rows[0]) : null;
        } catch (error) {
            console.error('❌ Error finding partner by ID:', error.message);
            throw new Error(`Failed to find partner: ${error.message}`);
        }
    }

    /**
     * Find partner by user ID
     */
    static async findByUserId(userId) {
        try {
            const [rows] = await db.execute(
                'SELECT * FROM partners WHERE user_id = $1 LIMIT 1',
                [userId]
            );
            
            return rows.length > 0 ? new Partner(rows[0]) : null;
        } catch (error) {
            console.error('❌ Error finding partner by user ID:', error.message);
            throw new Error(`Failed to find partner: ${error.message}`);
        }
    }

    /**
     * Get all partners with pagination and filtering
     */
    static async findAll(options = {}) {
        try {
            const { 
                page = 1, 
                limit = 10, 
                status = null, 
                city = null, 
                vehicle_type = null,
                search = null,
                sortBy = 'created_at',
                sortOrder = 'DESC'
            } = options;
            
            const offset = (page - 1) * limit;
            const allowedSortFields = ['id', 'full_name', 'status', 'city', 'created_at'];
            const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'created_at';
            const validSortOrder = ['ASC', 'DESC'].includes(sortOrder.toUpperCase()) ? sortOrder.toUpperCase() : 'DESC';
            
            let query = `
                SELECT p.*, u.email as user_email,
                       COUNT(d.id) as total_documents,
                       SUM(CASE WHEN d.verification_status = 'verified' THEN 1 ELSE 0 END) as verified_documents
                FROM partners p 
                JOIN users u ON p.user_id = u.id 
                LEFT JOIN documents d ON p.id = d.partner_id
            `;
            
            const conditions = [];
            const params = [];
            let paramCount = 1;
            
            // Add filters
            if (status) {
                conditions.push(`p.status = $${paramCount++}`);
                params.push(status);
            }
            
            if (city) {
                conditions.push(`p.city LIKE $${paramCount++}`);
                params.push(`%${city}%`);
            }
            
            if (vehicle_type) {
                conditions.push(`p.vehicle_type = $${paramCount++}`);
                params.push(vehicle_type);
            }
            
            if (search) {
                conditions.push(`(p.full_name LIKE $${paramCount} OR p.phone LIKE $${paramCount} OR p.email LIKE $${paramCount})`);
                paramCount++;
                const searchTerm = `%${search}%`;
                params.push(searchTerm); // Combined for simplify, but in reality might need more complex handling
            }
            
            if (conditions.length > 0) {
                query += ' WHERE ' + conditions.join(' AND ');
            }
            
            query += ` GROUP BY p.id, u.email ORDER BY p.${validSortBy} ${validSortOrder} LIMIT $${paramCount++} OFFSET $${paramCount++}`;
            params.push(limit, offset);
            
            const [rows] = await db.execute(query, params);
            
            // Get total count
            let countQuery = 'SELECT COUNT(DISTINCT p.id) as total FROM partners p JOIN users u ON p.user_id = u.id';
            const countParams = [];
            
            if (conditions.length > 0) {
                countQuery += ' WHERE ' + conditions.join(' AND '); 
                countParams.push(...params.slice(0, -2));
            }
            
            const [countResult] = await db.execute(countQuery, countParams);
            const total = parseInt(countResult[0].total);
            
            return {
                partners: rows,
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
            console.error('❌ Error fetching partners:', error.message);
            throw new Error(`Failed to fetch partners: ${error.message}`);
        }
    }

    /**
     * Update partner status with logging
     */
    static async updateStatus(id, status, adminId = null, reason = null) {
        try {
            const validStatuses = ['pending', 'verified', 'approved', 'rejected'];
            if (!validStatuses.includes(status)) {
                throw new Error(`Invalid status: ${status}`);
            }

            // Get current partner data
            const partner = await Partner.findById(id);
            if (!partner) {
                throw new Error('Partner not found');
            }

            // Prepare status-specific updates
            const updates = ['status = $1', 'updated_at = CURRENT_TIMESTAMP'];
            const params = [status];
            let paramCount = 2;

            if (status === 'approved') {
                updates.push('approved_at = CURRENT_TIMESTAMP');
                updates.push('rejected_at = NULL');
                updates.push('rejection_reason = NULL');
            } else if (status === 'rejected') {
                updates.push('rejected_at = CURRENT_TIMESTAMP');
                updates.push('approved_at = NULL');
                if (reason) {
                    updates.push(`rejection_reason = $${paramCount++}`);
                    params.push(reason);
                }
            }

            params.push(id);
            const idParam = `$${paramCount}`;

            await db.execute(
                `UPDATE partners SET ${updates.join(', ')} WHERE id = ${idParam}`,
                params
            );

            // Log admin action
            if (adminId) {
                await db.execute(
                    'INSERT INTO activity_logs (user_id, action, entity_type, entity_id, metadata, created_at) VALUES ($1, $2, \'partner\', $3, $4, CURRENT_TIMESTAMP)',
                    [
                        adminId, 
                        status === 'approved' ? 'approve_partner' : 'reject_partner', 
                        id, 
                        JSON.stringify({ reason: reason || `Partner status changed to ${status}` })
                    ]
                );
            }

            console.log(`✅ Partner status updated: ID ${id} → ${status}`);
            return true;
        } catch (error) {
            console.error('❌ Error updating partner status:', error.message);
            throw new Error(`Status update failed: ${error.message}`);
        }
    }

    /**
     * Update partner information
     */
    static async updateById(id, updateData) {
        try {
            const allowedFields = [
                'full_name', 'phone', 'email', 'date_of_birth', 'address', 'city', 'state', 'pincode',
                'emergency_contact_name', 'emergency_contact_phone', 'vehicle_type', 'vehicle_number',
                'bank_account_number', 'ifsc_code'
            ];
            
            const fields = [];
            const values = [];
            let paramCount = 1;
            
            // Build dynamic update query
            for (const [key, value] of Object.entries(updateData)) {
                if (allowedFields.includes(key) && value !== undefined) {
                    // Validate specific fields
                    if (key === 'phone') {
                        const phoneRegex = /^[6-9]\d{9}$/;
                        if (!phoneRegex.test(value)) {
                            throw new Error('Invalid phone number format');
                        }
                        
                        // Check phone uniqueness
                        const existingPhone = await Partner.phoneExists(value, id);
                        if (existingPhone) {
                            throw new Error('Phone number already exists');
                        }
                    }
                    
                    if (key === 'email') {
                        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                        if (!emailRegex.test(value)) {
                            throw new Error('Invalid email format');
                        }
                    }
                    
                    if (key === 'vehicle_number' && value) {
                        const existingVehicle = await Partner.vehicleNumberExists(value, id);
                        if (existingVehicle) {
                            throw new Error('Vehicle number already exists');
                        }
                    }
                    
                    fields.push(`${key} = $${paramCount++}`);
                    values.push(value);
                }
            }
            
            if (fields.length === 0) {
                throw new Error('No valid fields provided for update');
            }
            
            values.push(id);
            const idParam = `$${paramCount}`;
            
            await db.execute(
                `UPDATE partners SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ${idParam}`,
                values
            );
            
            console.log(`✅ Partner updated: ID ${id}`);
            return true;
        } catch (error) {
            console.error('❌ Error updating partner:', error.message);
            throw new Error(`Partner update failed: ${error.message}`);
        }
    }

    /**
     * Get partner with documents
     */
    static async findByIdWithDocuments(id) {
        try {
            const partner = await Partner.findById(id);
            if (!partner) {
                return null;
            }
            
            const [documents] = await db.execute(
                'SELECT * FROM documents WHERE partner_id = $1 ORDER BY uploaded_at DESC',
                [id]
            );
            
            return {
                partner,
                documents
            };
        } catch (error) {
            console.error('❌ Error finding partner with documents:', error.message);
            throw new Error(`Failed to find partner with documents: ${error.message}`);
        }
    }

    /**
     * Get partner statistics
     */
    static async getStatistics() {
        try {
            const [generalStats] = await db.execute(`
                SELECT 
                    COUNT(*) as total_partners,
                    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_partners,
                    SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) as verified_partners,
                    SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_partners,
                    SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_partners,
                    SUM(CASE WHEN created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days' THEN 1 ELSE 0 END) as new_partners_week,
                    SUM(CASE WHEN created_at >= CURRENT_TIMESTAMP - INTERVAL '30 days' THEN 1 ELSE 0 END) as new_partners_month,
                    AVG(EXTRACT(EPOCH FROM (COALESCE(approved_at, rejected_at, CURRENT_TIMESTAMP) - created_at)) / 86400) as avg_processing_days
                FROM partners
            `);
            
            // Get vehicle type distribution
            const [vehicleStats] = await db.execute(`
                SELECT 
                    vehicle_type,
                    COUNT(*) as count,
                    ROUND(COUNT(*) * 100.0 / NULLIF((SELECT COUNT(*) FROM partners), 0), 2) as percentage
                FROM partners
                GROUP BY vehicle_type
                ORDER BY count DESC
            `);
            
            // Get city distribution (top 10)
            const [cityStats] = await db.execute(`
                SELECT 
                    city,
                    COUNT(*) as count
                FROM partners
                WHERE city IS NOT NULL AND city != ''
                GROUP BY city
                ORDER BY count DESC
                LIMIT 10
            `);
            
            // Get monthly registration trends
            const [monthlyStats] = await db.execute(`
                SELECT 
                    TO_CHAR(created_at, 'YYYY-MM') as month,
                    COUNT(*) as registrations
                FROM partners
                WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL '12 months'
                GROUP BY month
                ORDER BY month ASC
            `);
            
            return {
                general: generalStats[0],
                vehicle_distribution: vehicleStats,
                city_distribution: cityStats,
                monthly_trends: monthlyStats
            };
        } catch (error) {
            console.error('❌ Error getting partner statistics:', error.message);
            throw new Error('Failed to get partner statistics');
        }
    }

    /**
     * Check if phone number exists
     */
    static async phoneExists(phone, excludeId = null) {
        try {
            let query = 'SELECT id FROM partners WHERE phone = $1';
            const params = [phone];
            
            if (excludeId) {
                query += ' AND id != $2';
                params.push(excludeId);
            }
            
            const [rows] = await db.execute(query, params);
            return rows.length > 0;
        } catch (error) {
            console.error('❌ Error checking phone existence:', error.message);
            throw new Error('Phone check failed');
        }
    }

    /**
     * Check if vehicle number exists
     */
    static async vehicleNumberExists(vehicleNumber, excludeId = null) {
        try {
            let query = 'SELECT id FROM partners WHERE vehicle_number = $1';
            const params = [vehicleNumber];
            
            if (excludeId) {
                query += ' AND id != $2';
                params.push(excludeId);
            }
            
            const [rows] = await db.execute(query, params);
            return rows.length > 0;
        } catch (error) {
            console.error('❌ Error checking vehicle number existence:', error.message);
            throw new Error('Vehicle number check failed');
        }
    }

    /**
     * Delete partner (cascade documents)
     */
    static async deleteById(id) {
        try {
            // First delete associated documents (PG handles cascade if set, but let's be safe)
            await db.execute('DELETE FROM documents WHERE partner_id = $1', [id]);
            
            // Then delete partner
            await db.execute('DELETE FROM partners WHERE id = $1', [id]);
            
            console.log(`✅ Partner deleted: ID ${id}`);
            return true;
        } catch (error) {
            console.error('❌ Error deleting partner:', error.message);
            throw new Error(`Partner deletion failed: ${error.message}`);
        }
    }

    /**
     * Get partners by status
     */
    static async findByStatus(status, limit = null) {
        try {
            let query = 'SELECT * FROM partners WHERE status = $1 ORDER BY created_at DESC';
            const params = [status];
            
            if (limit) {
                query += ' LIMIT $2';
                params.push(limit);
            }
            
            const [rows] = await db.execute(query, params);
            return rows.map(partner => new Partner(partner));
        } catch (error) {
            console.error('❌ Error finding partners by status:', error.message);
            throw new Error(`Failed to find partners by status: ${error.message}`);
        }
    }

    /**
     * Get partner's application progress
     */
    async getApplicationProgress() {
        try {
            // Get document verification progress
            const [docProgress] = await db.execute(`
                SELECT 
                    COUNT(*) as total_docs,
                    SUM(CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END) as verified_docs,
                    SUM(CASE WHEN verification_status = 'rejected' THEN 1 ELSE 0 END) as rejected_docs
                FROM documents 
                WHERE partner_id = $1
            `, [this.id]);
            
            const docs = docProgress[0];
            const requiredDocs = 7; // Total required documents
            
            const progress = {
                application_submitted: true,
                documents_uploaded: parseInt(docs.total_docs) >= requiredDocs,
                documents_verified: parseInt(docs.verified_docs) >= requiredDocs,
                final_approval: this.status === 'approved',
                overall_progress: 0
            };
            
            // Calculate overall progress percentage
            let completedSteps = 0;
            if (progress.application_submitted) completedSteps++;
            if (progress.documents_uploaded) completedSteps++;
            if (progress.documents_verified) completedSteps++;
            if (progress.final_approval) completedSteps++;
            
            progress.overall_progress = Math.round((completedSteps / 4) * 100);
            
            return progress;
        } catch (error) {
            console.error('❌ Error getting application progress:', error.message);
            throw new Error('Failed to get application progress');
        }
    }

    /**
     * Serialize partner data
     */
    toJSON() {
        return {
            id: this.id,
            user_id: this.user_id,
            full_name: this.full_name,
            phone: this.phone,
            email: this.email,
            date_of_birth: this.date_of_birth,
            address: this.address,
            city: this.city,
            state: this.state,
            pincode: this.pincode,
            emergency_contact_name: this.emergency_contact_name,
            emergency_contact_phone: this.emergency_contact_phone,
            vehicle_type: this.vehicle_type,
            vehicle_number: this.vehicle_number,
            bank_account_number: this.bank_account_number?.replace(/\d(?=\d{4})/g, '*'), // Mask account number
            ifsc_code: this.ifsc_code,
            status: this.status,
            is_online: this.is_online,
            balance: parseFloat(this.balance || 0).toFixed(2),
            rejection_reason: this.rejection_reason,
            approved_at: this.approved_at,
            rejected_at: this.rejected_at,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }
}

module.exports = Partner;
