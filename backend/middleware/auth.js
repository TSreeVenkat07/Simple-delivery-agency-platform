
// backend/middleware/auth.js
const jwt = require('jsonwebtoken');
const db = require('../config/database');

/**
 * Authentication middleware to verify JWT tokens
 * and attach user information to the request object
 */
const auth = async (req, res, next) => {
    try {
        // Get token from Authorization header
        const authHeader = req.header('Authorization');
        
        if (!authHeader) {
            return res.status(401).json({ 
                error: 'Access denied',
                message: 'No authorization header provided',
                code: 'NO_AUTH_HEADER'
            });
        }
        
        // Extract token from "Bearer TOKEN" format
        const token = authHeader.replace('Bearer ', '');
        
        if (!token) {
            return res.status(401).json({ 
                error: 'Access denied',
                message: 'No token provided',
                code: 'NO_TOKEN'
            });
        }
        
        // Verify the JWT token
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
        
        // Optional: Verify user still exists in database
        const [users] = await db.execute(
            'SELECT id, email, role, created_at FROM users WHERE id = $1',
            [decoded.userId]
        );
        
        if (users.length === 0) {
            return res.status(401).json({ 
                error: 'Invalid token',
                message: 'User not found',
                code: 'USER_NOT_FOUND'
            });
        }
        
        const user = users[0];
        
        // Attach user information to request object
        req.user = {
            userId: user.id,
            email: user.email,
            role: user.role,
            created_at: user.created_at
        };
        
        // Continue to next middleware
        next();
        
    } catch (error) {
        console.error('Authentication error:', error);
        
        // Handle specific JWT errors
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({ 
                error: 'Invalid token',
                message: 'Token is malformed',
                code: 'MALFORMED_TOKEN'
            });
        }
        
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                error: 'Token expired',
                message: 'Please login again',
                code: 'TOKEN_EXPIRED'
            });
        }
        
        if (error.name === 'NotBeforeError') {
            return res.status(401).json({ 
                error: 'Token not active',
                message: 'Token is not active yet',
                code: 'TOKEN_NOT_ACTIVE'
            });
        }
        
        // Generic error for database or other issues
        res.status(500).json({ 
            error: 'Authentication failed',
            message: 'Internal server error during authentication',
            code: 'AUTH_SERVER_ERROR'
        });
    }
};

/**
 * Role-based authorization middleware
 * Ensures user has required role(s)
 */
const authorize = (...roles) => {
    return (req, res, next) => {
        try {
            // Check if user object exists (should be set by auth middleware)
            if (!req.user) {
                return res.status(401).json({
                    error: 'Authentication required',
                    message: 'User not authenticated',
                    code: 'NOT_AUTHENTICATED'
                });
            }
            
            // Check if user has required role
            if (!roles.includes(req.user.role)) {
                return res.status(403).json({
                    error: 'Access forbidden',
                    message: `Required role: ${roles.join(' or ')}. Current role: ${req.user.role}`,
                    code: 'INSUFFICIENT_ROLE'
                });
            }
            
            next();
            
        } catch (error) {
            console.error('Authorization error:', error);
            res.status(500).json({
                error: 'Authorization failed',
                message: 'Internal server error during authorization',
                code: 'AUTH_SERVER_ERROR'
            });
        }
    };
};

/**
 * Admin-only authorization middleware
 */
const adminAuth = authorize('admin');

/**
 * Partner-only authorization middleware
 */
const partnerAuth = authorize('partner');

/**
 * Optional authentication middleware
 * Attaches user info if token is present, but doesn't require it
 */
const optionalAuth = async (req, res, next) => {
    try {
        const authHeader = req.header('Authorization');
        
        if (!authHeader) {
            // No token provided, continue without user info
            return next();
        }
        
        const token = authHeader.replace('Bearer ', '');
        
        if (!token) {
            // No token provided, continue without user info
            return next();
        }
        
        // Try to verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
        
        // Get user from database
        const [users] = await db.execute(
            'SELECT id, email, role, created_at FROM users WHERE id = $1',
            [decoded.userId]
        );
        
        if (users.length > 0) {
            const user = users[0];
            req.user = {
                userId: user.id,
                email: user.email,
                role: user.role,
                created_at: user.created_at
            };
        }
        
        next();
        
    } catch (error) {
        // If token verification fails, continue without user info
        // This allows the endpoint to work for both authenticated and non-authenticated users
        next();
    }
};

const expressRateLimit = require('express-rate-limit');

/**
 * Rate limiting middleware using official express-rate-limit
 * Prevents brute force attacks and scales securely
 */
const rateLimit = (windowMs = 15 * 60 * 1000, maxRequests = 100) => {
    return expressRateLimit.rateLimit({
        windowMs,
        max: maxRequests,
        standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
        legacyHeaders: false, // Disable the `X-RateLimit-*` headers
        message: {
            error: 'Rate limit exceeded',
            message: `Too many requests. Maximum ${maxRequests} requests per ${windowMs / 1000} seconds`,
            code: 'RATE_LIMIT_EXCEEDED'
        },
        handler: (req, res, next, options) => {
            res.status(options.statusCode).json(options.message);
        }
    });
};

/**
 * API key validation middleware
 * For external integrations
 */
const validateApiKey = async (req, res, next) => {
    try {
        const apiKey = req.header('X-API-Key');
        
        if (!apiKey) {
            return res.status(401).json({
                error: 'API key required',
                message: 'X-API-Key header is required',
                code: 'API_KEY_REQUIRED'
            });
        }
        
        // In production, you would validate against a database of API keys
        const validApiKeys = process.env.VALID_API_KEYS ? process.env.VALID_API_KEYS.split(',') : [];
        
        if (!validApiKeys.includes(apiKey)) {
            return res.status(401).json({
                error: 'Invalid API key',
                message: 'The provided API key is not valid',
                code: 'INVALID_API_KEY'
            });
        }
        
        // Optionally, you can attach API key info to request
        req.apiKey = apiKey;
        
        next();
        
    } catch (error) {
        console.error('API key validation error:', error);
        res.status(500).json({
            error: 'API key validation failed',
            message: 'Internal server error during API key validation',
            code: 'API_KEY_SERVER_ERROR'
        });
    }
};

module.exports = {
    auth,
    authorize,
    adminAuth,
    partnerAuth,
    optionalAuth,
    rateLimit,
    validateApiKey
};
