-- ====================================================================
-- Delivery Partner Portal Database Schema (PostgreSQL Version)
-- Compatible with VS Code, Frontend, and Backend Integration
-- File: database/schema.sql
-- ====================================================================

-- Note: In PostgreSQL, you typically create the database first:
-- CREATE DATABASE delivery_partner_portal;
-- Then connect to it before running this script.

-- ====================================================================
-- CUSTOM ENUM TYPES
-- ====================================================================

DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('admin', 'partner');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'partner_status') THEN
        CREATE TYPE partner_status AS ENUM ('pending', 'document_review', 'verified', 'approved', 'rejected', 'suspended');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'gender_type') THEN
        CREATE TYPE gender_type AS ENUM ('male', 'female', 'other');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'vehicle_type_enum') THEN
        CREATE TYPE vehicle_type_enum AS ENUM ('bike', 'scooter', 'bicycle', 'car');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'document_type_enum') THEN
        CREATE TYPE document_type_enum AS ENUM (
            'aadhar_front', 'aadhar_back', 
            'license_front', 'license_back', 
            'photo', 'bank_passbook', 
            'vehicle_rc', 'vehicle_insurance',
            'police_verification', 'address_proof'
        );
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'verification_status_enum') THEN
        CREATE TYPE verification_status_enum AS ENUM ('pending', 'verified', 'rejected', 'expired');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'target_type_enum') THEN
        CREATE TYPE target_type_enum AS ENUM ('partner', 'document', 'user', 'system');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_type_enum') THEN
        CREATE TYPE notification_type_enum AS ENUM ('status_update', 'document_required', 'approval', 'rejection', 'system');
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'setting_type_enum') THEN
        CREATE TYPE setting_type_enum AS ENUM ('string', 'number', 'boolean', 'json');
    END IF;
END $$;

-- ====================================================================
-- HELPER FUNCTION FOR UPDATED_AT
-- ====================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- ====================================================================
-- USERS TABLE
-- ====================================================================
CREATE TABLE IF NOT EXISTS "users" (
  "id" SERIAL PRIMARY KEY,
  "email" VARCHAR(255) NOT NULL UNIQUE,
  "password" VARCHAR(255) NOT NULL,
  "role" user_role NOT NULL DEFAULT 'partner',
  "is_active" BOOLEAN DEFAULT TRUE,
  "email_verified_at" TIMESTAMP NULL,
  "last_login_at" TIMESTAMP NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_users_email" ON "users" ("email");
CREATE INDEX IF NOT EXISTS "idx_users_role" ON "users" ("role");
CREATE INDEX IF NOT EXISTS "idx_users_active" ON "users" ("is_active");

CREATE TRIGGER "trig_users_updated_at"
BEFORE UPDATE ON "users"
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ====================================================================
-- PARTNERS TABLE
-- ====================================================================
CREATE TABLE IF NOT EXISTS "partners" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "full_name" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(20) NOT NULL UNIQUE,
  "email" VARCHAR(255) NOT NULL,
  "date_of_birth" DATE NULL,
  "gender" gender_type NULL,
  
  -- Address Information
  "address" TEXT NULL,
  "city" VARCHAR(100) NULL,
  "state" VARCHAR(100) NULL,
  "pincode" VARCHAR(10) NULL,
  "latitude" DECIMAL(10, 8) NULL,
  "longitude" DECIMAL(11, 8) NULL,
  
  -- Emergency Contact
  "emergency_contact_name" VARCHAR(255) NULL,
  "emergency_contact_phone" VARCHAR(20) NULL,
  "emergency_contact_relation" VARCHAR(50) NULL,
  
  -- Vehicle Information
  "vehicle_type" vehicle_type_enum NOT NULL,
  "vehicle_number" VARCHAR(20) NULL,
  "vehicle_model" VARCHAR(100) NULL,
  "vehicle_year" INT NULL,
  
  -- Bank Details
  "bank_name" VARCHAR(100) NULL,
  "bank_account_number" VARCHAR(50) NULL,
  "account_holder_name" VARCHAR(255) NULL,
  "ifsc_code" VARCHAR(20) NULL,
  "upi_id" VARCHAR(100) NULL,
  
  -- Application Status
  "status" partner_status DEFAULT 'pending',
  "rejection_reason" TEXT NULL,
  "admin_notes" TEXT NULL,
  
  -- Timestamps
  "submitted_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "approved_at" TIMESTAMP NULL,
  "rejected_at" TIMESTAMP NULL,
  "activated_at" TIMESTAMP NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_partners_user_id" ON "partners" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_partners_phone" ON "partners" ("phone");
CREATE INDEX IF NOT EXISTS "idx_partners_status" ON "partners" ("status");
CREATE INDEX IF NOT EXISTS "idx_partners_city" ON "partners" ("city");
CREATE INDEX IF NOT EXISTS "idx_partners_created_at" ON "partners" ("created_at");

CREATE TRIGGER "trig_partners_updated_at"
BEFORE UPDATE ON "partners"
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ====================================================================
-- DOCUMENTS TABLE
-- ====================================================================
CREATE TABLE IF NOT EXISTS "documents" (
  "id" SERIAL PRIMARY KEY,
  "partner_id" INT NOT NULL REFERENCES "partners"("id") ON DELETE CASCADE,
  "document_type" document_type_enum NOT NULL,
  "file_path" VARCHAR(500) NOT NULL,
  "file_name" VARCHAR(255) NOT NULL,
  "original_name" VARCHAR(255) NOT NULL,
  "file_size" INT NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "file_hash" VARCHAR(64) NULL,
  
  -- Verification Details
  "verification_status" verification_status_enum DEFAULT 'pending',
  "admin_remarks" TEXT NULL,
  "verified_by" INT NULL REFERENCES "users"("id") ON DELETE SET NULL,
  "auto_verified" BOOLEAN DEFAULT FALSE,
  "confidence_score" DECIMAL(5,2) NULL,
  
  -- Extracted Information (OCR results)
  "extracted_data" JSONB NULL,
  "validation_errors" JSONB NULL,
  
  -- Timestamps
  "uploaded_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "verified_at" TIMESTAMP NULL,
  "expires_at" TIMESTAMP NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE ("partner_id", "document_type")
);

CREATE INDEX IF NOT EXISTS "idx_documents_partner_id" ON "documents" ("partner_id");
CREATE INDEX IF NOT EXISTS "idx_documents_type" ON "documents" ("document_type");
CREATE INDEX IF NOT EXISTS "idx_documents_status" ON "documents" ("verification_status");
CREATE INDEX IF NOT EXISTS "idx_documents_uploaded_at" ON "documents" ("uploaded_at");

CREATE TRIGGER "trig_documents_updated_at"
BEFORE UPDATE ON "documents"
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ====================================================================
-- ADMIN ACTIONS TABLE
-- ====================================================================
CREATE TABLE IF NOT EXISTS "admin_actions" (
  "id" SERIAL PRIMARY KEY,
  "admin_id" INT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "target_type" target_type_enum NOT NULL,
  "target_id" INT NULL,
  "action" VARCHAR(100) NOT NULL,
  "description" TEXT NULL,
  "old_values" JSONB NULL,
  "new_values" JSONB NULL,
  "ip_address" VARCHAR(45) NULL,
  "user_agent" VARCHAR(500) NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_admin_actions_admin_id" ON "admin_actions" ("admin_id");
CREATE INDEX IF NOT EXISTS "idx_admin_actions_target" ON "admin_actions" ("target_type", "target_id");
CREATE INDEX IF NOT EXISTS "idx_admin_actions_action" ON "admin_actions" ("action");
CREATE INDEX IF NOT EXISTS "idx_admin_actions_created_at" ON "admin_actions" ("created_at");

-- ====================================================================
-- NOTIFICATIONS TABLE
-- ====================================================================
CREATE TABLE IF NOT EXISTS "notifications" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "type" notification_type_enum NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "message" TEXT NOT NULL,
  "data" JSONB NULL,
  "read_at" TIMESTAMP NULL,
  "expires_at" TIMESTAMP NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_notifications_user_id" ON "notifications" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_notifications_type" ON "notifications" ("type");
CREATE INDEX IF NOT EXISTS "idx_notifications_read" ON "notifications" ("read_at");
CREATE INDEX IF NOT EXISTS "idx_notifications_created_at" ON "notifications" ("created_at");

-- ====================================================================
-- SYSTEM SETTINGS TABLE
-- ====================================================================
CREATE TABLE IF NOT EXISTS "system_settings" (
  "id" SERIAL PRIMARY KEY,
  "key" VARCHAR(100) NOT NULL UNIQUE,
  "value" TEXT NULL,
  "type" setting_type_enum DEFAULT 'string',
  "description" TEXT NULL,
  "is_public" BOOLEAN DEFAULT FALSE,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_system_settings_key" ON "system_settings" ("key");
CREATE INDEX IF NOT EXISTS "idx_system_settings_public" ON "system_settings" ("is_public");

CREATE TRIGGER "trig_system_settings_updated_at"
BEFORE UPDATE ON "system_settings"
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ====================================================================
-- ACTIVITY LOGS TABLE
-- ====================================================================
CREATE TABLE IF NOT EXISTS "activity_logs" (
  "id" BIGSERIAL PRIMARY KEY,
  "user_id" INT NULL REFERENCES "users"("id") ON DELETE SET NULL,
  "session_id" VARCHAR(100) NULL,
  "action" VARCHAR(100) NOT NULL,
  "entity_type" VARCHAR(50) NULL,
  "entity_id" INT NULL,
  "ip_address" VARCHAR(45) NULL,
  "user_agent" VARCHAR(500) NULL,
  "metadata" JSONB NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_activity_logs_user_id" ON "activity_logs" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_activity_logs_action" ON "activity_logs" ("action");
CREATE INDEX IF NOT EXISTS "idx_activity_logs_entity" ON "activity_logs" ("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "idx_activity_logs_created_at" ON "activity_logs" ("created_at");
CREATE INDEX IF NOT EXISTS "idx_activity_logs_session" ON "activity_logs" ("session_id");

-- ====================================================================
-- INITIAL DATA
-- ====================================================================

-- Insert default admin user (password: admin123 - CHANGE IN PRODUCTION!)
INSERT INTO "users" ("email", "password", "role", "is_active", "created_at", "updated_at") VALUES
('admin@deliveryportal.com', '$2b$10$rOlK8qyqkP3R6.yXt4Qi5.CL0C4L1j/iKshuZoaYFLFgkJnT2CfPa', 'admin', TRUE, NOW(), NOW())
ON CONFLICT ("email") DO NOTHING;

-- Insert system settings
INSERT INTO "system_settings" ("key", "value", "type", "description", "is_public") VALUES
('app_name', 'Delivery Partner Portal', 'string', 'Application name', TRUE),
('app_version', '1.0.0', 'string', 'Application version', TRUE),
('registration_enabled', 'true', 'boolean', 'Allow new partner registrations', FALSE),
('max_file_size', '5242880', 'number', 'Maximum file upload size in bytes (5MB)', FALSE),
('supported_file_types', '["image/jpeg", "image/png", "application/pdf"]', 'json', 'Supported file MIME types', FALSE),
('auto_approval_enabled', 'false', 'boolean', 'Enable automatic partner approval', FALSE),
('notification_email', 'notifications@deliveryportal.com', 'string', 'Email for system notifications', FALSE)
ON CONFLICT ("key") DO NOTHING;

-- ====================================================================
-- VIEWS
-- ====================================================================

CREATE OR REPLACE VIEW "partner_overview" AS
SELECT 
    p.*,
    u.email as user_email,
    u.is_active as user_active,
    u.last_login_at,
    COUNT(d.id) as total_documents,
    SUM(CASE WHEN d.verification_status = 'verified' THEN 1 ELSE 0 END) as verified_documents,
    SUM(CASE WHEN d.verification_status = 'pending' THEN 1 ELSE 0 END) as pending_documents,
    SUM(CASE WHEN d.verification_status = 'rejected' THEN 1 ELSE 0 END) as rejected_documents
FROM "partners" p
LEFT JOIN "users" u ON p.user_id = u.id
LEFT JOIN "documents" d ON p.id = d.partner_id
GROUP BY p.id, u.email, u.is_active, u.last_login_at;

-- ====================================================================
-- TRIGGERS FOR LOGGING
-- ====================================================================

CREATE OR REPLACE FUNCTION log_partner_status_change()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
        INSERT INTO activity_logs (
            user_id, action, entity_type, entity_id, 
            metadata, created_at
        ) VALUES (
            NEW.user_id, 
            'status_changed_to_' || NEW.status, 
            'partner', 
            NEW.id,
            jsonb_build_object(
                'old_status', OLD.status,
                'new_status', NEW.status,
                'rejection_reason', NEW.rejection_reason
            ),
            NOW()
        );
    END IF;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER "trig_log_partner_status_change"
AFTER UPDATE ON "partners"
FOR EACH ROW EXECUTE FUNCTION log_partner_status_change();

-- Success message
SELECT 'Database schema created successfully!' as message;
