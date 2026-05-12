// backend/models/User.js
const db = require('../config/database');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

class User {
    constructor(userData) {
        this.id = userData.id;
        this.email = userData.email;
        this.password = userData.password;
        this.role = userData.role;
        this.created_at = userData.created_at;
        this.updated_at = userData.updated_at;
    }

    /**
     * Create a new user account
     */
    static async create(userData) {
        try {
            const { email, password, role = 'partner' } = userData;
            
            // Validate email format
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                throw new Error('Invalid email format');
            }
            
            // Validate password strength
            if (password.length < 6) {
                throw new Error('Password must be at least 6 characters long');
            }
            
            // Check if user already exists
            const existingUser = await User.findByEmail(email);
            if (existingUser) {
                throw new Error('User with this email already exists');
            }
            
            // Hash password with salt rounds
            const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 10;
            const hashedPassword = await bcrypt.hash(password, saltRounds);
            
            // Insert user into database
            const [rows] = await db.execute(
                'INSERT INTO users (email, password, role, created_at, updated_at) VALUES ($1, $2, $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) RETURNING id',
                [email, hashedPassword, role]
            );
            
            const newUser = rows[0];
            console.log(`✅ New user created: ${email} (ID: ${newUser.id})`);
            
            return {
                id: newUser.id,
                email,
                role,
                created_at: new Date(),
                updated_at: new Date()
            };
        } catch (error) {
            console.error('❌ Error creating user:', error.message);
            throw new Error(`User creation failed: ${error.message}`);
        }
    }

    /**
     * Find user by email address
     */
    static async findByEmail(email) {
        try {
            const [rows] = await db.execute(
                'SELECT * FROM users WHERE email = $1 LIMIT 1',
                [email]
            );
            
            return rows.length > 0 ? new User(rows[0]) : null;
        } catch (error) {
            console.error('❌ Error finding user by email:', error.message);
            throw new Error(`Failed to find user: ${error.message}`);
        }
    }

    /**
     * Find user by ID
     */
    static async findById(id) {
        try {
            const [rows] = await db.execute(
                'SELECT * FROM users WHERE id = $1 LIMIT 1',
                [id]
            );
            
            return rows.length > 0 ? new User(rows[0]) : null;
        } catch (error) {
            console.error('❌ Error finding user by ID:', error.message);
            throw new Error(`Failed to find user: ${error.message}`);
        }
    }

    /**
     * Verify user password
     */
    async verifyPassword(password) {
        try {
            return await bcrypt.compare(password, this.password);
        } catch (error) {
            console.error('❌ Error verifying password:', error.message);
            throw new Error('Password verification failed');
        }
    }

    /**
     * Generate JWT token for user
     */
    generateToken() {
        try {
            const payload = {
                userId: this.id,
                email: this.email,
                role: this.role
            };
            
            const options = {
                expiresIn: process.env.JWT_EXPIRES_IN || '24h',
                issuer: process.env.JWT_ISSUER || 'delivery-partner-portal'
            };
            
            return jwt.sign(payload, process.env.JWT_SECRET || 'fallback_secret', options);
        } catch (error) {
            console.error('❌ Error generating token:', error.message);
            throw new Error('Token generation failed');
        }
    }

    /**
     * Update user information
     */
    static async updateById(id, updateData) {
        try {
            const allowedFields = ['email', 'password', 'role'];
            const fields = [];
            const values = [];
            let paramCount = 1;
            
            // Build dynamic update query with allowed fields only
            for (const [key, value] of Object.entries(updateData)) {
                if (allowedFields.includes(key) && value !== undefined) {
                    if (key === 'password') {
                        // Hash password if updating
                        const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 10;
                        const hashedPassword = await bcrypt.hash(value, saltRounds);
                        fields.push(`${key} = $${paramCount++}`);
                        values.push(hashedPassword);
                    } else if (key === 'email') {
                        // Validate email format
                        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                        if (!emailRegex.test(value)) {
                            throw new Error('Invalid email format');
                        }
                        
                        // Check email uniqueness
                        const existingUser = await User.findByEmail(value);
                        if (existingUser && existingUser.id !== parseInt(id)) {
                            throw new Error('Email already exists');
                        }
                        
                        fields.push(`${key} = $${paramCount++}`);
                        values.push(value);
                    } else {
                        fields.push(`${key} = $${paramCount++}`);
                        values.push(value);
                    }
                }
            }
            
            if (fields.length === 0) {
                throw new Error('No valid fields provided for update');
            }
            
            values.push(id);
            const idParam = `$${paramCount}`;
            
            const [rows] = await db.execute(
                `UPDATE users SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ${idParam}`,
                values
            );
            
            console.log(`✅ User updated: ID ${id}`);
            return true;
        } catch (error) {
            console.error('❌ Error updating user:', error.message);
            throw new Error(`User update failed: ${error.message}`);
        }
    }

    /**
     * Delete user account
     */
    static async deleteById(id) {
        try {
            // Check if user has associated partner data
            const [partnerRows] = await db.execute(
                'SELECT id FROM partners WHERE user_id = $1',
                [id]
            );
            
            if (partnerRows.length > 0) {
                throw new Error('Cannot delete user with associated partner data');
            }
            
            await db.execute(
                'DELETE FROM users WHERE id = $1',
                [id]
            );
            
            console.log(`✅ User deleted: ID ${id}`);
            return true;
        } catch (error) {
            console.error('❌ Error deleting user:', error.message);
            throw new Error(`User deletion failed: ${error.message}`);
        }
    }

    /**
     * Get all users with pagination and filtering
     */
    static async findAll(options = {}) {
        try {
            const { 
                page = 1, 
                limit = 10, 
                role = null, 
                search = null,
                sortBy = 'created_at',
                sortOrder = 'DESC'
            } = options;
            
            const offset = (page - 1) * limit;
            const allowedSortFields = ['id', 'email', 'role', 'created_at', 'updated_at'];
            const allowedSortOrders = ['ASC', 'DESC'];
            
            // Validate sort parameters
            const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'created_at';
            const validSortOrder = allowedSortOrders.includes(sortOrder.toUpperCase()) ? sortOrder.toUpperCase() : 'DESC';
            
            let query = 'SELECT id, email, role, created_at, updated_at FROM users';
            const conditions = [];
            const params = [];
            let paramCount = 1;
            
            // Add filters
            if (role) {
                conditions.push(`role = $${paramCount++}`);
                params.push(role);
            }
            
            if (search) {
                conditions.push(`email LIKE $${paramCount++}`);
                params.push(`%${search}%`);
            }
            
            if (conditions.length > 0) {
                query += ' WHERE ' + conditions.join(' AND ');
            }
            
            query += ` ORDER BY ${validSortBy} ${validSortOrder} LIMIT $${paramCount++} OFFSET $${paramCount++}`;
            params.push(limit, offset);
            
            const [rows] = await db.execute(query, params);
            
            // Get total count for pagination
            let countQuery = 'SELECT COUNT(*) as total FROM users';
            const countParams = [];
            
            if (conditions.length > 0) {
                countQuery += ' WHERE ' + conditions.join(' AND ');
                countParams.push(...params.slice(0, -2)); 
            }
            
            const [countResult] = await db.execute(countQuery, countParams);
            const total = parseInt(countResult[0].total);
            
            return {
                users: rows.map(user => new User(user)),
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
            console.error('❌ Error fetching users:', error.message);
            throw new Error(`Failed to fetch users: ${error.message}`);
        }
    }

    /**
     * Get user statistics
     */
    static async getStatistics() {
        try {
            const [result] = await db.execute(`
                SELECT 
                    COUNT(*) as total_users,
                    SUM(CASE WHEN role = 'partner' THEN 1 ELSE 0 END) as total_partners,
                    SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) as total_admins,
                    SUM(CASE WHEN created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days' THEN 1 ELSE 0 END) as new_users_week,
                    SUM(CASE WHEN created_at >= CURRENT_TIMESTAMP - INTERVAL '30 days' THEN 1 ELSE 0 END) as new_users_month,
                    SUM(CASE WHEN created_at >= CURRENT_TIMESTAMP - INTERVAL '1 year' THEN 1 ELSE 0 END) as new_users_year
                FROM users
            `);
            
            return result[0];
        } catch (error) {
            console.error('❌ Error getting user statistics:', error.message);
            throw new Error('Failed to get user statistics');
        }
    }

    /**
     * Check if email exists (excluding specific user ID)
     */
    static async emailExists(email, excludeId = null) {
        try {
            let query = 'SELECT id FROM users WHERE email = $1';
            const params = [email];
            
            if (excludeId) {
                query += ' AND id != $2';
                params.push(excludeId);
            }
            
            const [rows] = await db.execute(query, params);
            return rows.length > 0;
        } catch (error) {
            console.error('❌ Error checking email existence:', error.message);
            throw new Error('Email check failed');
        }
    }

    /**
     * Update user's last login timestamp
     */
    async updateLastLogin() {
        try {
            await db.execute(
                'UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE id = $1',
                [this.id]
            );
            
            this.updated_at = new Date();
        } catch (error) {
            console.error('❌ Error updating last login:', error.message);
        }
    }

    /**
     * Change user password
     */
    async changePassword(currentPassword, newPassword) {
        try {
            // Verify current password
            const isValidPassword = await this.verifyPassword(currentPassword);
            if (!isValidPassword) {
                throw new Error('Current password is incorrect');
            }
            
            // Validate new password
            if (newPassword.length < 6) {
                throw new Error('New password must be at least 6 characters long');
            }
            
            // Hash new password
            const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 10;
            const hashedPassword = await bcrypt.hash(newPassword, saltRounds);
            
            // Update password in database
            await db.execute(
                'UPDATE users SET password = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
                [hashedPassword, this.id]
            );
            
            this.password = hashedPassword;
            this.updated_at = new Date();
            
            console.log(`✅ Password changed for user: ${this.email}`);
            return true;
        } catch (error) {
            console.error('❌ Error changing password:', error.message);
            throw new Error(`Password change failed: ${error.message}`);
        }
    }

    /**
     * Serialize user data (remove sensitive information)
     */
    toJSON() {
        const { password, ...userWithoutPassword } = this;
        return userWithoutPassword;
    }

    /**
     * Get user's full profile with related data
     */
    async getProfile() {
        try {
            const profile = this.toJSON();
            
            // If user is a partner, get partner details
            if (this.role === 'partner') {
                const [partnerRows] = await db.execute(
                    'SELECT * FROM partners WHERE user_id = $1 LIMIT 1',
                    [this.id]
                );
                
                if (partnerRows.length > 0) {
                    profile.partner = partnerRows[0];
                    
                    // Get document count
                    const [docRows] = await db.execute(
                        'SELECT COUNT(*) as total_documents, SUM(CASE WHEN verification_status = \'verified\' THEN 1 ELSE 0 END) as verified_documents FROM documents WHERE partner_id = $1',
                        [partnerRows[0].id]
                    );
                    
                    profile.documents = docRows[0];
                }
            }
            
            return profile;
        } catch (error) {
            console.error('❌ Error getting user profile:', error.message);
            throw new Error('Failed to get user profile');
        }
    }
}

module.exports = User;
