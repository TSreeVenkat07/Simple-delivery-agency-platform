// backend/config/database.js
const { Pool } = require('pg');
const fs = require('fs').promises;
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config();

/**
 * Database configuration object for PostgreSQL
 */
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'delivery_partner_portal',
    port: parseInt(process.env.DB_PORT) || 5432,
    
    // Connection pool settings
    max: parseInt(process.env.DB_CONNECTION_LIMIT) || 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
};

/**
 * Create the PostgreSQL connection pool
 */
const pool = new Pool(dbConfig);

/**
 * Test database connection
 */
const testConnection = async () => {
    try {
        const client = await pool.connect();
        console.log('✅ Database connected successfully (PostgreSQL)');
        console.log(`📊 Connected to: ${dbConfig.host}:${dbConfig.port}/${dbConfig.database}`);
        
        // Test query
        const res = await client.query('SELECT 1 + 1 as result');
        console.log(`🔍 Test query result: ${res.rows[0].result}`);
        
        client.release();
        return true;
    } catch (error) {
        console.error('❌ Database connection failed:', error.message);
        return false;
    }
};

/**
 * Initialize database schema
 */
const initializeDatabase = async () => {
    try {
        console.log('🔄 Initializing database schema...');
        
        const schemaPath = path.join(__dirname, '../../database/schema.sql');
        const schemaSQL = await fs.readFile(schemaPath, 'utf8');
        
        const client = await pool.connect();
        try {
            // Execute the schema script
            // PostgreSQL's client.query can execute multiple statements separated by semicolon
            await client.query(schemaSQL);
            console.log('✅ Database schema initialized successfully');
        } finally {
            client.release();
        }
        
    } catch (error) {
        console.error('❌ Database initialization failed:', error.message);
    }
};

/**
 * Execute a query with positional parameters ($1, $2, ...)
 */
const executeQuery = async (text, params = []) => {
    const startTime = Date.now();
    try {
        const res = await pool.query(text, params);
        const executionTime = Date.now() - startTime;
        
        if (executionTime > 1000) {
            console.warn(`🐌 Slow query detected (${executionTime}ms):`, text.substring(0, 100) + '...');
        }
        
        return [res.rows, res.fields];
    } catch (error) {
        console.error('❌ Database query error:', {
            query: text.substring(0, 200) + '...',
            params: params,
            error: error.message
        });
        throw error;
    }
};

/**
 * Execute a transaction
 */
const executeTransaction = async (queries) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const results = [];
        for (const { query, params } of queries) {
            const res = await client.query(query, params || []);
            results.push(res.rows);
        }
        await client.query('COMMIT');
        return results;
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('❌ Transaction failed:', error.message);
        throw error;
    } finally {
        client.release();
    }
};

/**
 * Close database connection pool
 */
const closeConnection = async () => {
    try {
        await pool.end();
        console.log('👋 Database connection pool closed');
    } catch (error) {
        console.error('❌ Error closing database connection:', error.message);
    }
};

// Initialize database on module load
const init = async () => {
    const connected = await testConnection();
    if (connected && process.env.NODE_ENV === 'development') {
        // Only auto-initialize in development
        // await initializeDatabase(); 
    }
};

init();

module.exports = {
    pool,
    query: (text, params) => pool.query(text, params),
    execute: executeQuery, // For compatibility with existing code structure but uses $ params
    executeQuery,
    executeTransaction,
    testConnection,
    initializeDatabase,
    closeConnection,
    config: dbConfig
};
