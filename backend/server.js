// backend/server.js
const express = require('express');
const path = require('path');
const cors = require('cors');
const dotenv = require('dotenv');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');

// Load environment variables first
dotenv.config();

// Initialize Express app
const app = express();

// Trust proxy for scalable deployments (load balancers, reverse proxies)
// This is critical for express-rate-limit to use the real client IP instead of the proxy IP.
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "cdn.tailwindcss.com", "cdnjs.cloudflare.com"],
            scriptSrcAttr: ["'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'", "cdnjs.cloudflare.com", "fonts.googleapis.com"],
            fontSrc: ["'self'", "cdnjs.cloudflare.com", "fonts.gstatic.com"],
            imgSrc: ["'self'", "data:", "blob:"],
            connectSrc: ["'self'", "http://localhost:*", "ws://localhost:*"]
        }
    },
    crossOriginEmbedderPolicy: false
}));

// CORS configuration for frontend integration
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

// Logging middleware
app.use(morgan('combined', {
    skip: (req, res) => process.env.NODE_ENV === 'test'
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Static file serving for frontend
app.use('/', express.static(path.join(__dirname, '../frontend'), {
    maxAge: process.env.NODE_ENV === 'production' ? '1y' : 0,
    etag: true,
    lastModified: true
}));

// Uploads directory for document storage
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
    maxAge: process.env.NODE_ENV === 'production' ? '1y' : 0,
    setHeaders: (res, filePath) => {
        // Security headers for uploaded files
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
    }
}));

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'development',
        version: process.env.npm_package_version || '1.0.0'
    });
});

// API Routes
try {
    const authRoutes = require('./routes/auth');
    const adminRoutes = require('./routes/admin');
    const partnerRoutes = require('./routes/partners');

    app.use('/api/auth', authRoutes);
    app.use('/api/admin', adminRoutes);
    app.use('/api/partners', partnerRoutes);
    
    console.log('✅ All routes loaded successfully');
} catch (error) {
    console.error('❌ Error loading routes:', error.message);
    if (process.env.NODE_ENV !== 'production') {
        console.error(error.stack);
    }
}

// Serve HTML pages for SPA routing
const htmlPages = [
    'index.html',
    'login.html', 
    'register.html',
    'admin-dashboard.html',
    'partner-dashboard.html',
    'onboarding.html'
];

// Route handlers for HTML pages
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/index.html'));
});

htmlPages.forEach(page => {
    // Handle extensionless routes (e.g., /login)
    const route = `/${page.replace('.html', '')}`;
    app.get(route, (req, res) => {
        res.sendFile(path.join(__dirname, '../frontend/pages', page));
    });
    
    // Handle routes with .html extension (e.g., /login.html)
    app.get(`/${page}`, (req, res) => {
        res.sendFile(path.join(__dirname, '../frontend/pages', page));
    });
});

// Handle client-side routing (SPA fallback)
app.get('/pages/:page', (req, res) => {
    const requestedPage = req.params.page;
    const fileName = requestedPage.endsWith('.html') ? requestedPage : `${requestedPage}.html`;
    const filePath = path.join(__dirname, '../frontend/pages', fileName);
    
    // Check if file exists
    require('fs').access(filePath, require('fs').constants.F_OK, (err) => {
        if (err) {
            return res.status(404).sendFile(path.join(__dirname, '../frontend/pages/index.html'));
        }
        res.sendFile(filePath);
    });
});

// Database connection test
app.get('/api/test-db', async (req, res) => {
    try {
        const db = require('./config/database');
        await db.testConnection();
        res.json({ 
            message: 'Database connection successful',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('Database connection failed:', error);
        res.status(500).json({ 
            error: 'Database connection failed',
            message: error.message
        });
    }
});

// 404 handler for API routes
app.use('/api/*', (req, res) => {
    res.status(404).json({
        error: 'API endpoint not found',
        path: req.originalUrl,
        method: req.method,
        timestamp: new Date().toISOString()
    });
});

// 404 handler for web pages
app.use('*', (req, res) => {
    // If it's an API request, return JSON
    if (req.originalUrl.startsWith('/api/')) {
        return res.status(404).json({
            error: 'API endpoint not found',
            path: req.originalUrl
        });
    }
    
    // Otherwise serve the main HTML page for client-side routing
    res.status(404).sendFile(path.join(__dirname, '../frontend/pages/index.html'));
});

// Global error handler
app.use((error, req, res, next) => {
    console.error('❌ Unhandled error:', error);
    
    // Don't send stack trace in production
    const errorResponse = {
        error: 'Internal Server Error',
        message: process.env.NODE_ENV === 'production' 
            ? 'Something went wrong on our end' 
            : error.message,
        timestamp: new Date().toISOString(),
        path: req.originalUrl
    };
    
    if (process.env.NODE_ENV !== 'production') {
        errorResponse.stack = error.stack;
    }
    
    res.status(error.status || 500).json(errorResponse);
});

// Server startup
const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => {
    console.log('🚀 Server started successfully!');
    console.log(`📍 Server running on http://localhost:${PORT}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`📊 Database: ${process.env.DB_NAME || 'delivery_partner_portal'}`);
    console.log('🎯 Available endpoints:');
    console.log('   🏠 Frontend: http://localhost:' + PORT);
    console.log('   🔑 Auth API: http://localhost:' + PORT + '/api/auth');
    console.log('   👑 Admin API: http://localhost:' + PORT + '/api/admin');
    console.log('   🤝 Partner API: http://localhost:' + PORT + '/api/partners');
    console.log('   ❤️ Health Check: http://localhost:' + PORT + '/health');
});

// Graceful shutdown handling
const gracefulShutdown = (signal) => {
    console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);
    
    server.close(() => {
        console.log('✅ HTTP server closed');
        
        // Close database connections
        try {
            const db = require('./config/database');
            if (db.closeConnection) {
                db.closeConnection();
                console.log('✅ Database connections closed');
            }
        } catch (error) {
            console.error('❌ Error closing database connections:', error.message);
        }
        
        console.log('🎉 Graceful shutdown completed');
        process.exit(0);
    });
    
    // Force shutdown after 10 seconds
    setTimeout(() => {
        console.error('⚠️ Forced shutdown after timeout');
        process.exit(1);
    }, 10000);
};

// Handle termination signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    console.error('💥 Uncaught Exception:', error);
    gracefulShutdown('UNCAUGHT_EXCEPTION');
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
    gracefulShutdown('UNHANDLED_REJECTION');
});

module.exports = app;
