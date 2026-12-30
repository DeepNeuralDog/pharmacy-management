-- Initial D1 (SQLite) schema for Prescription Reader.
-- Timestamps are stored as ISO-8601 UTC text (YYYY-MM-DDTHH:MM:SS.SSSZ).

CREATE TABLE IF NOT EXISTS prescription_uploads (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	filename TEXT NOT NULL,
	mime_type TEXT NOT NULL,
	file_size INTEGER NOT NULL CHECK (file_size > 0),
	storage_key TEXT NOT NULL,
	model TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
	extracted_data TEXT NOT NULL DEFAULT '{}',
	processing_error TEXT,
	processing_attempts INTEGER NOT NULL DEFAULT 0 CHECK (processing_attempts >= 0),
	completed_at TEXT,
	current_version INTEGER NOT NULL DEFAULT 1,
	dispensing_status TEXT DEFAULT 'pending' CHECK (dispensing_status IN ('pending', 'draft_created', 'dispensed', 'cancelled')),
	draft_sale_id INTEGER REFERENCES sales(id),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS prescription_versions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	prescription_id INTEGER NOT NULL REFERENCES prescription_uploads(id) ON DELETE CASCADE,
	version INTEGER NOT NULL CHECK (version > 0),
	model TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
	extracted_data TEXT NOT NULL DEFAULT '{}',
	processing_error TEXT,
	processing_attempts INTEGER NOT NULL DEFAULT 0 CHECK (processing_attempts >= 0),
	completed_at TEXT,
	input_tokens INTEGER CHECK (input_tokens >= 0),
	output_tokens INTEGER CHECK (output_tokens >= 0),
	cached_input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (cached_input_tokens >= 0),
	provider_cost_usd REAL CHECK (provider_cost_usd >= 0),
	generation_id TEXT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	UNIQUE (prescription_id, version)
);

CREATE TABLE IF NOT EXISTS processing_notifications (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	prescription_id INTEGER NOT NULL REFERENCES prescription_uploads(id) ON DELETE CASCADE,
	version_id INTEGER NOT NULL REFERENCES prescription_versions(id) ON DELETE CASCADE,
	event_type TEXT NOT NULL CHECK (event_type IN ('completed')),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	notified_at TEXT,
	UNIQUE (version_id, event_type)
);

CREATE TABLE IF NOT EXISTS model_pricing (
	model TEXT PRIMARY KEY,
	provider TEXT NOT NULL CHECK (provider IN ('gemini')),
	input_usd_per_million REAL CHECK (input_usd_per_million >= 0),
	cached_input_usd_per_million REAL CHECK (cached_input_usd_per_million >= 0),
	output_usd_per_million REAL CHECK (output_usd_per_million >= 0),
	notes TEXT,
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS app_settings (
	id INTEGER PRIMARY KEY CHECK (id = 1) DEFAULT 1,
	currency_code TEXT NOT NULL DEFAULT 'BDT',
	usd_to_currency_rate REAL NOT NULL DEFAULT 121.50 CHECK (usd_to_currency_rate > 0),
	default_model TEXT NOT NULL DEFAULT 'gemini-3.6-flash',
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS currency_rates (
	currency_code TEXT PRIMARY KEY CHECK (length(currency_code) = 3),
	usd_rate REAL NOT NULL CHECK (usd_rate > 0),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS benchmarks (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	image_url TEXT,
	thumbnail_url TEXT,
	mime_type TEXT NOT NULL,
	original_resolution TEXT NOT NULL,
	stored_resolution TEXT NOT NULL,
	ground_truth TEXT,
	driving_model_response TEXT,
	status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'graded')),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS benchmark_results (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	benchmark_id INTEGER NOT NULL REFERENCES benchmarks(id) ON DELETE CASCADE,
	model TEXT NOT NULL,
	response TEXT,
	error_message TEXT,
	input_tokens INTEGER,
	output_tokens INTEGER,
	latency_ms INTEGER NOT NULL,
	loss_total REAL,
	loss_patient REAL,
	loss_prescriber REAL,
	loss_prescription_date REAL,
	loss_diagnosis REAL,
	loss_medications REAL,
	loss_patient_name REAL,
	loss_patient_age REAL,
	loss_patient_sex REAL,
	loss_patient_identifier REAL,
	loss_med_name REAL,
	loss_med_strength REAL,
	loss_med_dosage REAL,
	loss_med_frequency REAL,
	loss_med_duration REAL,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	UNIQUE (benchmark_id, model)
);

CREATE TABLE IF NOT EXISTS benchmark_weight_presets (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL UNIQUE,
	is_active INTEGER NOT NULL DEFAULT 0,
	weight_patient REAL NOT NULL DEFAULT 0.25,
	weight_prescriber REAL NOT NULL DEFAULT 0.20,
	weight_prescription_date REAL NOT NULL DEFAULT 0.20,
	weight_diagnosis REAL NOT NULL DEFAULT 0.10,
	weight_medications REAL NOT NULL DEFAULT 0.25,
	weight_patient_name REAL NOT NULL DEFAULT 0.50,
	weight_patient_age REAL NOT NULL DEFAULT 0.20,
	weight_patient_sex REAL NOT NULL DEFAULT 0.15,
	weight_patient_identifier REAL NOT NULL DEFAULT 0.15,
	weight_med_name REAL NOT NULL DEFAULT 0.40,
	weight_med_strength REAL NOT NULL DEFAULT 0.20,
	weight_med_dosage REAL NOT NULL DEFAULT 0.15,
	weight_med_frequency REAL NOT NULL DEFAULT 0.15,
	weight_med_duration REAL NOT NULL DEFAULT 0.10,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS users (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	username TEXT UNIQUE NOT NULL,
	password_hash TEXT NOT NULL,
	name TEXT NOT NULL,
	email TEXT,
	phone TEXT,
	role TEXT NOT NULL CHECK (role IN ('owner', 'pharmacist', 'staff')),
	status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
	last_login_at TEXT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS user_sessions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	token TEXT UNIQUE NOT NULL,
	expires_at TEXT NOT NULL,
	ip_address TEXT,
	user_agent TEXT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS suppliers (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL,
	contact_person TEXT,
	phone TEXT,
	email TEXT,
	address TEXT,
	payment_terms TEXT,
	notes TEXT,
	status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS products (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	barcode TEXT UNIQUE,
	sku TEXT UNIQUE,
	brand_name TEXT NOT NULL,
	generic_name TEXT,
	dosage_form TEXT,
	strength TEXT,
	base_unit TEXT DEFAULT 'piece',
	primary_pack_name TEXT DEFAULT 'strip',
	units_per_primary_pack INTEGER DEFAULT 10,
	primary_packs_per_box INTEGER DEFAULT 10,
	manufacturer TEXT,
	category TEXT,
	purchase_price REAL DEFAULT 0,
	selling_price REAL DEFAULT 0,
	reorder_level INTEGER DEFAULT 10,
	storage_location TEXT,
	requires_prescription INTEGER DEFAULT 0,
	status TEXT DEFAULT 'active' CHECK (status IN ('active', 'discontinued')),
	image_url TEXT,
	notes TEXT,
	created_by INTEGER REFERENCES users(id),
	pricing_unit TEXT DEFAULT 'base' CHECK (pricing_unit IN ('base', 'primary_pack')),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS purchase_orders (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	order_number TEXT UNIQUE NOT NULL,
	supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
	status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'ordered', 'partial', 'received', 'cancelled')),
	subtotal REAL DEFAULT 0,
	discount REAL DEFAULT 0,
	tax REAL DEFAULT 0,
	total REAL DEFAULT 0,
	notes TEXT,
	order_date TEXT,
	expected_date TEXT,
	received_date TEXT,
	created_by INTEGER REFERENCES users(id),
	received_by INTEGER REFERENCES users(id),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS stock_batches (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
	batch_number TEXT NOT NULL,
	quantity INTEGER NOT NULL CHECK (quantity >= 0),
	initial_quantity INTEGER NOT NULL,
	expiry_date TEXT NOT NULL,
	manufacture_date TEXT,
	purchase_price REAL,
	received_quantity REAL,
	received_unit TEXT DEFAULT 'unit' CHECK (received_unit IN ('unit', 'primary_pack', 'box')),
	purchase_price_per_received_unit REAL,
	purchase_price_per_base REAL,
	purchase_price_per_primary REAL,
	purchase_price_per_box REAL,
	selling_price_per_base REAL,
	selling_price_per_primary REAL,
	selling_price_per_box REAL,
	supplier_id INTEGER REFERENCES suppliers(id),
	purchase_order_id INTEGER REFERENCES purchase_orders(id),
	received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	UNIQUE (product_id, batch_number)
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
	product_id INTEGER NOT NULL REFERENCES products(id),
	quantity_ordered REAL NOT NULL CHECK (quantity_ordered > 0),
	quantity_received REAL DEFAULT 0 CHECK (quantity_received >= 0),
	order_unit TEXT DEFAULT 'box' CHECK (order_unit IN ('unit', 'primary_pack', 'box')),
	price_unit TEXT DEFAULT 'box' CHECK (price_unit IN ('unit', 'primary_pack', 'box')),
	unit_price REAL NOT NULL,
	total REAL NOT NULL,
	batch_number TEXT,
	expiry_date TEXT,
	notes TEXT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sales (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	invoice_number TEXT UNIQUE NOT NULL,
	prescription_id INTEGER REFERENCES prescription_uploads(id),
	customer_name TEXT,
	customer_phone TEXT,
	customer_address TEXT,
	subtotal REAL NOT NULL DEFAULT 0,
	discount REAL DEFAULT 0,
	tax REAL DEFAULT 0,
	total REAL NOT NULL DEFAULT 0,
	payment_method TEXT CHECK (payment_method IN ('cash', 'card', 'mobile', 'credit')),
	amount_paid REAL DEFAULT 0,
	change_given REAL DEFAULT 0,
	status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'pending_fulfillment', 'completed', 'refunded', 'cancelled')),
	notes TEXT,
	sold_by INTEGER REFERENCES users(id),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sale_items (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
	product_id INTEGER NOT NULL REFERENCES products(id),
	batch_id INTEGER REFERENCES stock_batches(id),
	quantity REAL NOT NULL CHECK (quantity > 0),
	sale_unit TEXT DEFAULT 'unit' CHECK (sale_unit IN ('unit', 'primary_pack', 'box')),
	quantity_base_units INTEGER NOT NULL DEFAULT 0,
	unit_price REAL NOT NULL,
	discount REAL DEFAULT 0,
	total REAL NOT NULL,
	notes TEXT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS stock_transactions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	product_id INTEGER NOT NULL REFERENCES products(id),
	batch_id INTEGER REFERENCES stock_batches(id),
	transaction_type TEXT NOT NULL CHECK (transaction_type IN
		('purchase', 'sale', 'adjustment_in', 'adjustment_out', 'return', 'expired', 'transfer', 'opening')),
	quantity INTEGER NOT NULL,
	balance_after INTEGER NOT NULL,
	reference_type TEXT,
	reference_id INTEGER,
	notes TEXT,
	created_by INTEGER REFERENCES users(id),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS prescription_matches (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	prescription_id INTEGER NOT NULL REFERENCES prescription_uploads(id) ON DELETE CASCADE,
	medication_index INTEGER NOT NULL,
	extracted_name TEXT NOT NULL,
	extracted_strength TEXT,
	extracted_quantity TEXT,
	matched_product_id INTEGER REFERENCES products(id),
	match_confidence REAL,
	status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'manual', 'unavailable', 'skipped')),
	notes TEXT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	UNIQUE (prescription_id, medication_index)
);

CREATE TABLE IF NOT EXISTS finetuning_corrections (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	prescription_id INTEGER REFERENCES prescription_uploads(id) ON DELETE CASCADE,
	benchmark_id INTEGER REFERENCES benchmarks(id) ON DELETE CASCADE,
	version_id INTEGER REFERENCES prescription_versions(id) ON DELETE SET NULL,
	corrected_data TEXT NOT NULL,
	image_url TEXT,
	image_mime_type TEXT NOT NULL,
	editor_key TEXT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS alert_settings (
	id INTEGER PRIMARY KEY CHECK (id = 1) DEFAULT 1,
	low_stock_enabled INTEGER DEFAULT 1,
	expiry_alert_days TEXT DEFAULT '[30,60,90]',
	reorder_notification INTEGER DEFAULT 1,
	email_alerts INTEGER DEFAULT 0,
	alert_email TEXT,
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS dashboard_cache (
	id INTEGER PRIMARY KEY CHECK (id = 1) DEFAULT 1,
	total_products INTEGER DEFAULT 0,
	total_stock_value REAL DEFAULT 0,
	low_stock_count INTEGER DEFAULT 0,
	expiring_30d_count INTEGER DEFAULT 0,
	expiring_60d_count INTEGER DEFAULT 0,
	expiring_90d_count INTEGER DEFAULT 0,
	expired_count INTEGER DEFAULT 0,
	today_sales_count INTEGER DEFAULT 0,
	today_sales_total REAL DEFAULT 0,
	week_sales_total REAL DEFAULT 0,
	month_sales_total REAL DEFAULT 0,
	pending_orders_count INTEGER DEFAULT 0,
	pending_fulfillment_count INTEGER DEFAULT 0,
	hot_selling_products TEXT DEFAULT '[]',
	reorder_suggestions TEXT DEFAULT '[]',
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS processing_notifications_pending_idx
	ON processing_notifications (created_at) WHERE notified_at IS NULL;
CREATE INDEX IF NOT EXISTS prescription_versions_prescription_idx
	ON prescription_versions (prescription_id, version DESC);
CREATE INDEX IF NOT EXISTS prescription_uploads_created_at_idx
	ON prescription_uploads (created_at DESC);
CREATE INDEX IF NOT EXISTS finetuning_corrections_prescription_idx
	ON finetuning_corrections (prescription_id);
CREATE INDEX IF NOT EXISTS finetuning_corrections_created_at_idx
	ON finetuning_corrections (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_benchmarks_status ON benchmarks(status);
CREATE INDEX IF NOT EXISTS idx_benchmarks_created_at ON benchmarks(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_benchmark_results_model ON benchmark_results(model);
CREATE INDEX IF NOT EXISTS idx_benchmark_results_benchmark_id ON benchmark_results(benchmark_id);
CREATE INDEX IF NOT EXISTS idx_benchmark_results_model_losses
	ON benchmark_results(model, loss_total, loss_patient, loss_medications);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions(token);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON user_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode) WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_name);
CREATE INDEX IF NOT EXISTS idx_products_generic ON products(generic_name);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier ON purchase_orders(supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_date ON purchase_orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_batches_product ON stock_batches(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_batches_expiry ON stock_batches(expiry_date);
CREATE INDEX IF NOT EXISTS idx_stock_batches_quantity ON stock_batches(quantity) WHERE quantity > 0;
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_status ON sales(status);
CREATE INDEX IF NOT EXISTS idx_sales_prescription ON sales(prescription_id) WHERE prescription_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_transactions_product ON stock_transactions(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_transactions_date ON stock_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prescription_matches_prescription ON prescription_matches(prescription_id);

-- Seed data
INSERT OR IGNORE INTO app_settings (id) VALUES (1);
INSERT OR IGNORE INTO alert_settings (id) VALUES (1);
INSERT OR IGNORE INTO dashboard_cache (id) VALUES (1);

INSERT OR IGNORE INTO currency_rates (currency_code, usd_rate)
SELECT currency_code, usd_to_currency_rate FROM app_settings;
INSERT OR IGNORE INTO currency_rates (currency_code, usd_rate) VALUES ('USD', 1);
INSERT OR IGNORE INTO currency_rates (currency_code, usd_rate) VALUES ('BDT', 121.50);

INSERT INTO benchmark_weight_presets (name, is_active)
VALUES ('Default', 1)
ON CONFLICT (name) DO NOTHING;

INSERT INTO model_pricing (model, provider, input_usd_per_million, output_usd_per_million, notes, updated_at)
VALUES
	('gemini-3.1-pro-preview', 'gemini', 1.25, 10.00, 'Gemini 3.1 Pro Preview - driving model', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	('gemini-3.6-flash', 'gemini', 0.15, 0.60, 'Gemini 3.6 Flash', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	('gemini-3.5-flash', 'gemini', 0.15, 0.60, 'Gemini 3.5 Flash', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	('gemini-3.5-flash-lite', 'gemini', 0.075, 0.30, 'Gemini 3.5 Flash Lite', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	('gemini-3.1-flash-lite', 'gemini', 0.075, 0.30, 'Gemini 3.1 Flash Lite', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	('gemini-2.5-pro', 'gemini', 1.25, 10.00, 'Gemini 2.5 Pro', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	('gemini-2.5-flash', 'gemini', 0.15, 0.60, 'Gemini 2.5 Flash', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
	('gemini-2.5-flash-lite', 'gemini', 0.075, 0.30, 'Gemini 2.5 Flash Lite', strftime('%Y-%m-%dT%H:%M:%fZ','now'))
ON CONFLICT (model) DO UPDATE SET
	provider = excluded.provider,
	input_usd_per_million = excluded.input_usd_per_million,
	output_usd_per_million = excluded.output_usd_per_million,
	notes = excluded.notes,
	updated_at = excluded.updated_at;

INSERT INTO users (username, password_hash, name, role, status)
VALUES ('admin', '$2b$10$EnBUtLDBX9dVby5yV6RCLONNBikzzQl8xn40GVeYbisz2hLTTjHma', 'Admin User', 'owner', 'active')
ON CONFLICT (username) DO NOTHING;
