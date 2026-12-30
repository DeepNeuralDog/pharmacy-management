CREATE TABLE IF NOT EXISTS prescription_uploads (
    id BIGSERIAL PRIMARY KEY,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL CHECK (file_size > 0),
    original_data BYTEA NOT NULL,
    model TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
    extracted_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    processing_error TEXT,
    processing_attempts INTEGER NOT NULL DEFAULT 0 CHECK (processing_attempts >= 0),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE prescription_uploads
    ADD COLUMN IF NOT EXISTS processing_error TEXT;

ALTER TABLE prescription_uploads
    ADD COLUMN IF NOT EXISTS storage_key TEXT;

ALTER TABLE prescription_uploads
    ALTER COLUMN original_data DROP NOT NULL;

ALTER TABLE prescription_uploads
    ADD COLUMN IF NOT EXISTS processing_attempts INTEGER NOT NULL DEFAULT 0;

ALTER TABLE prescription_uploads
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

ALTER TABLE prescription_uploads
    ADD COLUMN IF NOT EXISTS current_version INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS prescription_versions (
    id BIGSERIAL PRIMARY KEY,
    prescription_id BIGINT NOT NULL REFERENCES prescription_uploads(id) ON DELETE CASCADE,
    version INTEGER NOT NULL CHECK (version > 0),
    model TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
    extracted_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    processing_error TEXT,
    processing_attempts INTEGER NOT NULL DEFAULT 0 CHECK (processing_attempts >= 0),
    completed_at TIMESTAMPTZ,
    input_tokens BIGINT CHECK (input_tokens >= 0),
    output_tokens BIGINT CHECK (output_tokens >= 0),
    cached_input_tokens BIGINT NOT NULL DEFAULT 0 CHECK (cached_input_tokens >= 0),
    provider_cost_usd NUMERIC(20, 10) CHECK (provider_cost_usd >= 0),
    generation_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (prescription_id, version)
);

ALTER TABLE prescription_versions
    ADD COLUMN IF NOT EXISTS input_tokens BIGINT CHECK (input_tokens >= 0);

ALTER TABLE prescription_versions
    ADD COLUMN IF NOT EXISTS output_tokens BIGINT CHECK (output_tokens >= 0);

ALTER TABLE prescription_versions
    ADD COLUMN IF NOT EXISTS cached_input_tokens BIGINT NOT NULL DEFAULT 0 CHECK (cached_input_tokens >= 0);

ALTER TABLE prescription_versions
    ADD COLUMN IF NOT EXISTS provider_cost_usd NUMERIC(20, 10) CHECK (provider_cost_usd >= 0);

ALTER TABLE prescription_versions
    ADD COLUMN IF NOT EXISTS generation_id TEXT;

ALTER TABLE prescription_versions
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- Preserve a meaningful terminal timestamp for rows that existed before this field.
UPDATE prescription_uploads
SET completed_at = updated_at
WHERE status = 'completed' AND completed_at IS NULL;

UPDATE prescription_versions
SET completed_at = updated_at
WHERE status = 'completed' AND completed_at IS NULL;

-- Durable, one-per-version completion notices. These let the in-app toast
-- survive a refresh or navigation that happens while processing is finishing.
CREATE TABLE IF NOT EXISTS processing_notifications (
    id BIGSERIAL PRIMARY KEY,
    prescription_id BIGINT NOT NULL REFERENCES prescription_uploads(id) ON DELETE CASCADE,
    version_id BIGINT NOT NULL REFERENCES prescription_versions(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (event_type IN ('completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notified_at TIMESTAMPTZ,
    UNIQUE (version_id, event_type)
);

CREATE INDEX IF NOT EXISTS processing_notifications_pending_idx
    ON processing_notifications (created_at)
    WHERE notified_at IS NULL;

CREATE TABLE IF NOT EXISTS model_pricing (
    model TEXT PRIMARY KEY,
    provider TEXT NOT NULL CHECK (provider IN ('gemini')),
    input_usd_per_million NUMERIC(20, 10) CHECK (input_usd_per_million >= 0),
    cached_input_usd_per_million NUMERIC(20, 10) CHECK (cached_input_usd_per_million >= 0),
    output_usd_per_million NUMERIC(20, 10) CHECK (output_usd_per_million >= 0),
    notes TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Update provider constraint to only allow 'gemini' (migration from multi-provider)
DO $$
BEGIN
    ALTER TABLE model_pricing DROP CONSTRAINT IF EXISTS model_pricing_provider_check;
    ALTER TABLE model_pricing ADD CONSTRAINT model_pricing_provider_check
        CHECK (provider IN ('gemini'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS app_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    currency_code TEXT NOT NULL DEFAULT 'BDT',
    usd_to_currency_rate NUMERIC(20, 8) NOT NULL DEFAULT 121.50 CHECK (usd_to_currency_rate > 0),
    default_model TEXT NOT NULL DEFAULT 'gemini-3.6-flash',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO app_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS currency_rates (
    currency_code TEXT PRIMARY KEY CHECK (currency_code ~ '^[A-Z]{3}$'),
    usd_rate NUMERIC(20, 8) NOT NULL CHECK (usd_rate > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO currency_rates (currency_code, usd_rate)
SELECT currency_code, usd_to_currency_rate FROM app_settings
ON CONFLICT (currency_code) DO NOTHING;

INSERT INTO currency_rates (currency_code, usd_rate)
VALUES
    ('USD', 1),
    ('BDT', 121.50)
ON CONFLICT (currency_code) DO NOTHING;

-- Remove legacy non-Gemini model pricing entries (migration cleanup)
DELETE FROM model_pricing WHERE provider NOT IN ('gemini');

INSERT INTO prescription_versions (
    prescription_id, version, model, status, extracted_data,
    processing_error, processing_attempts, completed_at, created_at, updated_at
)
SELECT id, current_version, model, status, extracted_data,
       processing_error, processing_attempts, completed_at, created_at, updated_at
FROM prescription_uploads upload
WHERE NOT EXISTS (
    SELECT 1 FROM prescription_versions version
    WHERE version.prescription_id = upload.id
      AND version.version = upload.current_version
);

CREATE INDEX IF NOT EXISTS prescription_versions_prescription_idx
    ON prescription_versions (prescription_id, version DESC);

CREATE INDEX IF NOT EXISTS prescription_uploads_created_at_idx
    ON prescription_uploads (created_at DESC);

-- Fine-tuning corrections table: stores human-corrected prescriptions for VLM training
-- Can be sourced from prescription_uploads OR benchmarks (one of prescription_id or benchmark_id should be set)
CREATE TABLE IF NOT EXISTS finetuning_corrections (
    id BIGSERIAL PRIMARY KEY,
    prescription_id BIGINT REFERENCES prescription_uploads(id) ON DELETE CASCADE,
    benchmark_id BIGINT REFERENCES benchmarks(id) ON DELETE CASCADE,
    version_id BIGINT REFERENCES prescription_versions(id) ON DELETE SET NULL,
    corrected_data JSONB NOT NULL,
    image_data BYTEA,                             -- Deprecated, use image_url
    image_url TEXT,                               -- R2 storage key for image
    image_mime_type TEXT NOT NULL,
    editor_key TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add R2 URL column to finetuning_corrections (for existing tables)
ALTER TABLE finetuning_corrections ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Make image_data nullable (for migration)
ALTER TABLE finetuning_corrections ALTER COLUMN image_data DROP NOT NULL;

-- Add benchmark_id column for benchmark-sourced corrections (for existing tables)
ALTER TABLE finetuning_corrections ADD COLUMN IF NOT EXISTS benchmark_id BIGINT REFERENCES benchmarks(id) ON DELETE CASCADE;

-- Make prescription_id nullable (for benchmark-sourced corrections)
ALTER TABLE finetuning_corrections ALTER COLUMN prescription_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS finetuning_corrections_prescription_idx
    ON finetuning_corrections (prescription_id);

CREATE INDEX IF NOT EXISTS finetuning_corrections_created_at_idx
    ON finetuning_corrections (created_at DESC);

-- ============================================================================
-- BENCHMARKING SYSTEM TABLES
-- ============================================================================

-- Main benchmark records
CREATE TABLE IF NOT EXISTS benchmarks (
    id BIGSERIAL PRIMARY KEY,
    image_base64 TEXT,                            -- Resized image (deprecated, use image_url)
    thumbnail_base64 TEXT,                        -- Small thumbnail (deprecated, use thumbnail_url)
    image_url TEXT,                               -- R2 storage key for image
    thumbnail_url TEXT,                           -- R2 storage key for thumbnail
    mime_type TEXT NOT NULL,
    original_resolution TEXT NOT NULL,            -- e.g., "1920x1080"
    stored_resolution TEXT NOT NULL,              -- e.g., "1024x768"
    ground_truth JSONB,                           -- User-corrected data
    driving_model_response JSONB,                 -- Response from driving model (for display)
    status TEXT NOT NULL DEFAULT 'pending' 
        CHECK (status IN ('pending', 'processing', 'completed', 'graded')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add R2 URL columns to benchmarks (for existing tables)
ALTER TABLE benchmarks ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE benchmarks ADD COLUMN IF NOT EXISTS thumbnail_url TEXT;

-- Make base64 columns nullable (for migration)
ALTER TABLE benchmarks ALTER COLUMN image_base64 DROP NOT NULL;
ALTER TABLE benchmarks ALTER COLUMN thumbnail_base64 DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_benchmarks_status ON benchmarks(status);
CREATE INDEX IF NOT EXISTS idx_benchmarks_created_at ON benchmarks(created_at DESC);

-- Per-model benchmark results
CREATE TABLE IF NOT EXISTS benchmark_results (
    id BIGSERIAL PRIMARY KEY,
    benchmark_id BIGINT NOT NULL REFERENCES benchmarks(id) ON DELETE CASCADE,
    model TEXT NOT NULL,
    response JSONB,                               -- Model's extraction (null if failed)
    error_message TEXT,                           -- Error if extraction failed
    input_tokens BIGINT,
    output_tokens BIGINT,
    latency_ms INTEGER NOT NULL,
    
    -- Pre-calculated field losses (null until graded)
    loss_total FLOAT,
    loss_patient FLOAT,
    loss_prescriber FLOAT,
    loss_prescription_date FLOAT,
    loss_diagnosis FLOAT,
    loss_medications FLOAT,
    
    -- Sub-field losses for patient
    loss_patient_name FLOAT,
    loss_patient_age FLOAT,
    loss_patient_sex FLOAT,
    loss_patient_identifier FLOAT,
    
    -- Sub-field losses for medications (aggregated across all meds)
    loss_med_name FLOAT,
    loss_med_strength FLOAT,
    loss_med_dosage FLOAT,
    loss_med_frequency FLOAT,
    loss_med_duration FLOAT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (benchmark_id, model)
);

CREATE INDEX IF NOT EXISTS idx_benchmark_results_model ON benchmark_results(model);
CREATE INDEX IF NOT EXISTS idx_benchmark_results_benchmark_id ON benchmark_results(benchmark_id);
CREATE INDEX IF NOT EXISTS idx_benchmark_results_model_losses 
    ON benchmark_results(model, loss_total, loss_patient, loss_medications);

-- Named weight presets (multiple configurations for experimentation)
CREATE TABLE IF NOT EXISTS benchmark_weight_presets (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,                    -- e.g., "Default", "Medications Focus", "Patient Focus"
    is_active BOOLEAN NOT NULL DEFAULT FALSE,     -- Only one active at a time
    
    -- Main field weights (should sum to 1.0)
    weight_patient FLOAT NOT NULL DEFAULT 0.25,
    weight_prescriber FLOAT NOT NULL DEFAULT 0.20,
    weight_prescription_date FLOAT NOT NULL DEFAULT 0.20,
    weight_diagnosis FLOAT NOT NULL DEFAULT 0.10,
    weight_medications FLOAT NOT NULL DEFAULT 0.25,
    
    -- Patient sub-field weights (should sum to 1.0)
    weight_patient_name FLOAT NOT NULL DEFAULT 0.50,
    weight_patient_age FLOAT NOT NULL DEFAULT 0.20,
    weight_patient_sex FLOAT NOT NULL DEFAULT 0.15,
    weight_patient_identifier FLOAT NOT NULL DEFAULT 0.15,
    
    -- Medication sub-field weights (should sum to 1.0)
    weight_med_name FLOAT NOT NULL DEFAULT 0.40,
    weight_med_strength FLOAT NOT NULL DEFAULT 0.20,
    weight_med_dosage FLOAT NOT NULL DEFAULT 0.15,
    weight_med_frequency FLOAT NOT NULL DEFAULT 0.15,
    weight_med_duration FLOAT NOT NULL DEFAULT 0.10,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default weight preset
INSERT INTO benchmark_weight_presets (name, is_active)
VALUES ('Default', TRUE)
ON CONFLICT (name) DO NOTHING;

-- Ensure only one active preset at a time (enforced via trigger)
CREATE OR REPLACE FUNCTION ensure_single_active_preset()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.is_active = TRUE THEN
        UPDATE benchmark_weight_presets SET is_active = FALSE WHERE id != NEW.id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_single_active_preset ON benchmark_weight_presets;
CREATE TRIGGER trigger_single_active_preset
    AFTER INSERT OR UPDATE OF is_active ON benchmark_weight_presets
    FOR EACH ROW
    WHEN (NEW.is_active = TRUE)
    EXECUTE FUNCTION ensure_single_active_preset();

-- Ensure provider constraint only allows 'gemini' (final state)
DO $$
BEGIN
    ALTER TABLE model_pricing DROP CONSTRAINT IF EXISTS model_pricing_provider_check;
    ALTER TABLE model_pricing ADD CONSTRAINT model_pricing_provider_check
        CHECK (provider IN ('gemini'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

INSERT INTO model_pricing (model, provider, input_usd_per_million, output_usd_per_million, notes)
VALUES
    ('gemini-3.1-pro-preview', 'gemini', 1.25, 10.00, 'Gemini 3.1 Pro Preview - driving model'),
    ('gemini-3.6-flash', 'gemini', 0.15, 0.60, 'Gemini 3.6 Flash'),
    ('gemini-3.5-flash', 'gemini', 0.15, 0.60, 'Gemini 3.5 Flash'),
    ('gemini-3.5-flash-lite', 'gemini', 0.075, 0.30, 'Gemini 3.5 Flash Lite'),
    ('gemini-3.1-flash-lite', 'gemini', 0.075, 0.30, 'Gemini 3.1 Flash Lite'),
    ('gemini-2.5-pro', 'gemini', 1.25, 10.00, 'Gemini 2.5 Pro'),
    ('gemini-2.5-flash', 'gemini', 0.15, 0.60, 'Gemini 2.5 Flash'),
    ('gemini-2.5-flash-lite', 'gemini', 0.075, 0.30, 'Gemini 2.5 Flash Lite')
ON CONFLICT (model) DO UPDATE SET
    provider = EXCLUDED.provider,
    input_usd_per_million = EXCLUDED.input_usd_per_million,
    output_usd_per_million = EXCLUDED.output_usd_per_million,
    notes = EXCLUDED.notes,
    updated_at = NOW();

-- ============================================================================
-- PHARMACY MANAGEMENT SYSTEM TABLES
-- ============================================================================

-- Users & Authentication (replaces simple key auth)
CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    role TEXT NOT NULL CHECK (role IN ('owner', 'pharmacist', 'staff')),
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions(token);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON user_sessions(expires_at);

-- Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    address TEXT,
    payment_terms TEXT,
    notes TEXT,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- CLEAN TRANSACTIONAL DATA (Fresh Start for Unit-Based System)
-- ============================================================================
-- This clears all pharmacy transactional data to start fresh with new unit system
TRUNCATE TABLE stock_transactions, stock_batches, purchase_order_items, 
         purchase_orders, sale_items, sales, prescription_matches CASCADE;

-- Also clear products to start completely fresh
TRUNCATE TABLE products CASCADE;

-- Products (Medicine Catalog)
-- Packaging hierarchy: Base Unit -> Primary Pack -> Box
-- Example for tablets: 1 tablet -> 10 tablets/strip -> 10 strips/box
-- Example for syrup: 1 bottle (100ml) -> 3 bottles/box
-- Stock is always tracked in BASE UNITS (smallest sellable unit)
CREATE TABLE IF NOT EXISTS products (
    id BIGSERIAL PRIMARY KEY,
    barcode TEXT UNIQUE,
    sku TEXT UNIQUE,
    brand_name TEXT NOT NULL,
    generic_name TEXT,
    dosage_form TEXT,
    strength TEXT,
    
    -- Packaging structure (NO carton - Box is the largest unit)
    base_unit TEXT DEFAULT 'piece',                    -- 'tablet', 'capsule', 'bottle', 'vial', 'tube', 'piece'
    primary_pack_name TEXT DEFAULT 'strip',            -- 'strip', 'blister', 'bottle', 'vial', 'tube', NULL if no primary pack
    units_per_primary_pack INTEGER DEFAULT 10,         -- tablets per strip, 1 for bottles (bottle IS the primary pack)
    primary_packs_per_box INTEGER DEFAULT 10,          -- strips per box, bottles per box
    -- boxes_per_carton removed - Box is now the largest unit
    
    manufacturer TEXT,
    category TEXT,
    
    -- Legacy pricing columns (kept for backward compatibility, will be deprecated)
    -- New pricing is at batch level
    purchase_price NUMERIC(10, 2) DEFAULT 0,
    selling_price NUMERIC(10, 2) DEFAULT 0,
    
    -- Reorder level in BASE UNITS
    reorder_level INTEGER DEFAULT 10,
    storage_location TEXT,
    requires_prescription BOOLEAN DEFAULT FALSE,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'discontinued')),
    image_url TEXT,
    notes TEXT,
    created_by BIGINT REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add new packaging columns to existing products table (idempotent)
ALTER TABLE products ADD COLUMN IF NOT EXISTS base_unit TEXT DEFAULT 'piece';
ALTER TABLE products ADD COLUMN IF NOT EXISTS primary_pack_name TEXT DEFAULT 'strip';
ALTER TABLE products ADD COLUMN IF NOT EXISTS units_per_primary_pack INTEGER DEFAULT 10;
ALTER TABLE products ADD COLUMN IF NOT EXISTS primary_packs_per_box INTEGER DEFAULT 10;

-- Remove boxes_per_carton column if it exists (carton support removed)
ALTER TABLE products DROP COLUMN IF EXISTS boxes_per_carton;

-- Add pricing_unit column: 'base' = per tablet/bottle, 'primary_pack' = per strip
-- For tablets/capsules, prices should be per strip; for bottles/vials, per unit
ALTER TABLE products ADD COLUMN IF NOT EXISTS pricing_unit TEXT DEFAULT 'base';

-- Drop and recreate constraint to ensure clean state
DO $$
BEGIN
    ALTER TABLE products DROP CONSTRAINT IF EXISTS products_pricing_unit_check;
    ALTER TABLE products ADD CONSTRAINT products_pricing_unit_check 
        CHECK (pricing_unit IN ('base', 'primary_pack'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode) WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_name);
CREATE INDEX IF NOT EXISTS idx_products_generic ON products(generic_name);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);

-- Purchase Orders (define before stock_batches for FK reference)
CREATE TABLE IF NOT EXISTS purchase_orders (
    id BIGSERIAL PRIMARY KEY,
    order_number TEXT UNIQUE NOT NULL,
    supplier_id BIGINT NOT NULL REFERENCES suppliers(id),
    status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'ordered', 'partial', 'received', 'cancelled')),
    subtotal NUMERIC(12, 2) DEFAULT 0,
    discount NUMERIC(10, 2) DEFAULT 0,
    tax NUMERIC(10, 2) DEFAULT 0,
    total NUMERIC(12, 2) DEFAULT 0,
    notes TEXT,
    order_date DATE,
    expected_date DATE,
    received_date DATE,
    created_by BIGINT REFERENCES users(id),
    received_by BIGINT REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier ON purchase_orders(supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_date ON purchase_orders(created_at DESC);

-- Stock Batches (with expiry tracking and comprehensive pricing)
CREATE TABLE IF NOT EXISTS stock_batches (
    id BIGSERIAL PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    batch_number TEXT NOT NULL,
    
    -- Stock quantity (always in BASE UNITS - tablets, bottles, etc.)
    quantity INTEGER NOT NULL CHECK (quantity >= 0),
    initial_quantity INTEGER NOT NULL,
    
    expiry_date DATE NOT NULL,
    manufacture_date DATE,
    
    -- Legacy purchase_price column (deprecated, use purchase_price_per_base)
    purchase_price NUMERIC(10, 2),
    
    -- Original receive context (for traceability)
    received_quantity NUMERIC(10, 2),                        -- Original qty received (e.g., 2.5)
    received_unit TEXT DEFAULT 'unit'                        -- Unit received in ('unit', 'primary_pack', 'box')
        CHECK (received_unit IN ('unit', 'primary_pack', 'box')),
    purchase_price_per_received_unit NUMERIC(10, 4),         -- Price per received unit (e.g., 150/box)
    
    -- Calculated purchase prices (cost at each level)
    purchase_price_per_base NUMERIC(10, 4),                  -- Cost per tablet/bottle (e.g., 1.50)
    purchase_price_per_primary NUMERIC(10, 4),               -- Cost per strip (e.g., 15.00)
    purchase_price_per_box NUMERIC(10, 4),                   -- Cost per box (e.g., 150.00)
    
    -- User-set selling prices (batch-level pricing allows different prices per batch)
    selling_price_per_base NUMERIC(10, 4),                   -- Sell price per tablet/bottle
    selling_price_per_primary NUMERIC(10, 4),                -- Sell price per strip
    selling_price_per_box NUMERIC(10, 4),                    -- Sell price per box
    
    supplier_id BIGINT REFERENCES suppliers(id),
    purchase_order_id BIGINT REFERENCES purchase_orders(id),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (product_id, batch_number)
);

-- Add new columns to existing stock_batches table (idempotent)
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS received_quantity NUMERIC(10, 2);
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS received_unit TEXT DEFAULT 'unit';
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS purchase_price_per_received_unit NUMERIC(10, 4);
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS purchase_price_per_base NUMERIC(10, 4);
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS purchase_price_per_primary NUMERIC(10, 4);
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS purchase_price_per_box NUMERIC(10, 4);
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS selling_price_per_base NUMERIC(10, 4);
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS selling_price_per_primary NUMERIC(10, 4);
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS selling_price_per_box NUMERIC(10, 4);

-- Add constraint for received_unit
DO $$
BEGIN
    ALTER TABLE stock_batches DROP CONSTRAINT IF EXISTS stock_batches_received_unit_check;
    ALTER TABLE stock_batches ADD CONSTRAINT stock_batches_received_unit_check 
        CHECK (received_unit IN ('unit', 'primary_pack', 'box'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_stock_batches_product ON stock_batches(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_batches_expiry ON stock_batches(expiry_date);
CREATE INDEX IF NOT EXISTS idx_stock_batches_quantity ON stock_batches(quantity) WHERE quantity > 0;

-- Purchase Order Items (with unit tracking)
CREATE TABLE IF NOT EXISTS purchase_order_items (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id BIGINT NOT NULL REFERENCES products(id),
    
    -- Quantity with decimal support for partial boxes (e.g., 1.5 boxes)
    quantity_ordered NUMERIC(10, 2) NOT NULL CHECK (quantity_ordered > 0),
    quantity_received NUMERIC(10, 2) DEFAULT 0 CHECK (quantity_received >= 0),
    
    -- Unit tracking (what unit was ordered/priced in)
    order_unit TEXT DEFAULT 'box' CHECK (order_unit IN ('unit', 'primary_pack', 'box')),
    price_unit TEXT DEFAULT 'box' CHECK (price_unit IN ('unit', 'primary_pack', 'box')),
    
    unit_price NUMERIC(10, 2) NOT NULL,              -- Price per price_unit
    total NUMERIC(12, 2) NOT NULL,
    batch_number TEXT,
    expiry_date DATE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add new columns to existing purchase_order_items table (idempotent)
ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS order_unit TEXT DEFAULT 'box';
ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS price_unit TEXT DEFAULT 'box';

-- Change quantity columns to support decimals (for partial boxes)
ALTER TABLE purchase_order_items ALTER COLUMN quantity_ordered TYPE NUMERIC(10, 2);
ALTER TABLE purchase_order_items ALTER COLUMN quantity_received TYPE NUMERIC(10, 2);

-- Add constraints for unit columns
DO $$
BEGIN
    ALTER TABLE purchase_order_items DROP CONSTRAINT IF EXISTS purchase_order_items_order_unit_check;
    ALTER TABLE purchase_order_items ADD CONSTRAINT purchase_order_items_order_unit_check 
        CHECK (order_unit IN ('unit', 'primary_pack', 'box'));
    
    ALTER TABLE purchase_order_items DROP CONSTRAINT IF EXISTS purchase_order_items_price_unit_check;
    ALTER TABLE purchase_order_items ADD CONSTRAINT purchase_order_items_price_unit_check 
        CHECK (price_unit IN ('unit', 'primary_pack', 'box'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Sales
CREATE TABLE IF NOT EXISTS sales (
    id BIGSERIAL PRIMARY KEY,
    invoice_number TEXT UNIQUE NOT NULL,
    prescription_id BIGINT REFERENCES prescription_uploads(id),
    customer_name TEXT,
    customer_phone TEXT,
    customer_address TEXT,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount NUMERIC(10, 2) DEFAULT 0,
    tax NUMERIC(10, 2) DEFAULT 0,
    total NUMERIC(12, 2) NOT NULL DEFAULT 0,
    payment_method TEXT CHECK (payment_method IN ('cash', 'card', 'mobile', 'credit')),
    amount_paid NUMERIC(12, 2) DEFAULT 0,
    change_given NUMERIC(12, 2) DEFAULT 0,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'pending_fulfillment', 'completed', 'refunded', 'cancelled')),
    notes TEXT,
    sold_by BIGINT REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_status ON sales(status);
CREATE INDEX IF NOT EXISTS idx_sales_prescription ON sales(prescription_id) WHERE prescription_id IS NOT NULL;

-- Sale Items (with unit flexibility for selling)
CREATE TABLE IF NOT EXISTS sale_items (
    id BIGSERIAL PRIMARY KEY,
    sale_id BIGINT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id BIGINT NOT NULL REFERENCES products(id),
    batch_id BIGINT REFERENCES stock_batches(id),
    
    -- Quantity sold (can be in different units)
    quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
    
    -- Unit being sold in (allows selling by strip or by tablet)
    sale_unit TEXT DEFAULT 'unit' CHECK (sale_unit IN ('unit', 'primary_pack', 'box')),
    
    -- Quantity in base units (for inventory deduction - always calculated)
    quantity_base_units INTEGER NOT NULL DEFAULT 0,
    
    unit_price NUMERIC(10, 2) NOT NULL,              -- Price per sale_unit
    discount NUMERIC(10, 2) DEFAULT 0,
    total NUMERIC(12, 2) NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add new columns to existing sale_items table (idempotent)
ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS sale_unit TEXT DEFAULT 'unit';
ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS quantity_base_units INTEGER DEFAULT 0;

-- Change quantity to support decimals (for partial units like 0.5 box)
ALTER TABLE sale_items ALTER COLUMN quantity TYPE NUMERIC(10, 2);

-- Add constraint for sale_unit
DO $$
BEGIN
    ALTER TABLE sale_items DROP CONSTRAINT IF EXISTS sale_items_sale_unit_check;
    ALTER TABLE sale_items ADD CONSTRAINT sale_items_sale_unit_check 
        CHECK (sale_unit IN ('unit', 'primary_pack', 'box'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items(product_id);

-- Stock Transactions (Audit Log)
CREATE TABLE IF NOT EXISTS stock_transactions (
    id BIGSERIAL PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(id),
    batch_id BIGINT REFERENCES stock_batches(id),
    transaction_type TEXT NOT NULL CHECK (transaction_type IN 
        ('purchase', 'sale', 'adjustment_in', 'adjustment_out', 'return', 'expired', 'transfer', 'opening')),
    quantity INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    reference_type TEXT,
    reference_id BIGINT,
    notes TEXT,
    created_by BIGINT REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_transactions_product ON stock_transactions(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_transactions_date ON stock_transactions(created_at DESC);

-- Prescription Matching (for auto-draft integration)
CREATE TABLE IF NOT EXISTS prescription_matches (
    id BIGSERIAL PRIMARY KEY,
    prescription_id BIGINT NOT NULL REFERENCES prescription_uploads(id) ON DELETE CASCADE,
    medication_index INTEGER NOT NULL,
    extracted_name TEXT NOT NULL,
    extracted_strength TEXT,
    extracted_quantity TEXT,
    matched_product_id BIGINT REFERENCES products(id),
    match_confidence FLOAT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'manual', 'unavailable', 'skipped')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (prescription_id, medication_index)
);

CREATE INDEX IF NOT EXISTS idx_prescription_matches_prescription ON prescription_matches(prescription_id);

-- Alert Settings
CREATE TABLE IF NOT EXISTS alert_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    low_stock_enabled BOOLEAN DEFAULT TRUE,
    expiry_alert_days INTEGER[] DEFAULT ARRAY[30, 60, 90],
    reorder_notification BOOLEAN DEFAULT TRUE,
    email_alerts BOOLEAN DEFAULT FALSE,
    alert_email TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO alert_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

-- Dashboard Cache (for performance)
CREATE TABLE IF NOT EXISTS dashboard_cache (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    total_products INTEGER DEFAULT 0,
    total_stock_value NUMERIC(14, 2) DEFAULT 0,
    low_stock_count INTEGER DEFAULT 0,
    expiring_30d_count INTEGER DEFAULT 0,
    expiring_60d_count INTEGER DEFAULT 0,
    expiring_90d_count INTEGER DEFAULT 0,
    expired_count INTEGER DEFAULT 0,
    today_sales_count INTEGER DEFAULT 0,
    today_sales_total NUMERIC(12, 2) DEFAULT 0,
    week_sales_total NUMERIC(12, 2) DEFAULT 0,
    month_sales_total NUMERIC(12, 2) DEFAULT 0,
    pending_orders_count INTEGER DEFAULT 0,
    pending_fulfillment_count INTEGER DEFAULT 0,
    hot_selling_products JSONB DEFAULT '[]',
    reorder_suggestions JSONB DEFAULT '[]',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO dashboard_cache (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

-- Add dispensing columns to prescription_uploads for integration
ALTER TABLE prescription_uploads 
    ADD COLUMN IF NOT EXISTS dispensing_status TEXT 
        DEFAULT 'pending' CHECK (dispensing_status IN ('pending', 'draft_created', 'dispensed', 'cancelled'));

ALTER TABLE prescription_uploads
    ADD COLUMN IF NOT EXISTS draft_sale_id BIGINT REFERENCES sales(id);

-- Insert default owner user (password: admin123 - should be changed immediately)
-- Password hash is bcrypt of 'admin123'
INSERT INTO users (username, password_hash, name, role, status)
VALUES ('admin', '$2b$10$EnBUtLDBX9dVby5yV6RCLONNBikzzQl8xn40GVeYbisz2hLTTjHma', 'Admin User', 'owner', 'active')
ON CONFLICT (username) DO NOTHING;
