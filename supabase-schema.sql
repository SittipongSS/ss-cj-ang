-- =============================================
-- Supabase Schema for Scent & Sense Tracking
-- วิธีใช้: ไปที่ Supabase Dashboard > SQL Editor > กด New Query > วาง SQL นี้ > กด Run
-- =============================================

-- 1. Products table
CREATE TABLE products (
  sku TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  volume TEXT NOT NULL DEFAULT '',
  price NUMERIC NOT NULL DEFAULT 0,
  units_per_box INTEGER,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Migration: If table already exists, run this instead:
-- ALTER TABLE products ADD COLUMN IF NOT EXISTS brand TEXT NOT NULL DEFAULT '';
-- ALTER TABLE products ADD COLUMN IF NOT EXISTS units_per_box INTEGER;

-- 2. Forecasts table
CREATE TABLE forecasts (
  id TEXT PRIMARY KEY,
  product_sku TEXT NOT NULL REFERENCES products(sku) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  month TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  history JSONB NOT NULL DEFAULT '[]',
  original_month TEXT NOT NULL,
  effective_month TEXT NOT NULL,
  shift_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_forecasts_sku ON forecasts(product_sku);
CREATE INDEX idx_forecasts_month ON forecasts(month);
CREATE INDEX idx_forecasts_effective ON forecasts(effective_month);

-- 3. Purchase Orders table
CREATE TABLE purchase_orders (
  id TEXT PRIMARY KEY,
  po_number TEXT NOT NULL,
  product_sku TEXT NOT NULL REFERENCES products(sku) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  price_per_unit NUMERIC NOT NULL DEFAULT 0,
  order_date TEXT NOT NULL,
  delivery_date TEXT NOT NULL,
  delivery_month TEXT NOT NULL,
  quote_ref TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Migration: If purchase_orders table already exists, run this:
-- ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS quote_ref TEXT NOT NULL DEFAULT '';

CREATE INDEX idx_po_sku ON purchase_orders(product_sku);
CREATE INDEX idx_po_delivery ON purchase_orders(delivery_month);

-- 4. Production Tracking table
CREATE TABLE IF NOT EXISTS production_tracking (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  po_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  packaging_date TEXT,
  qc1_date TEXT,
  production_date TEXT,
  qc2_date TEXT,
  delivery_date TEXT,
  actual_delivered_date TEXT,
  production_note TEXT DEFAULT '',
  status_override TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(po_id)
);

-- Migration: If purchase_orders table exists, run these to support Split PO logic:
-- ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS split_from_po_number TEXT;
-- ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS original_quantity INTEGER;

-- 5. Enable Row Level Security (allow all for now, add auth later)
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to products" ON products FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to forecasts" ON forecasts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to purchase_orders" ON purchase_orders FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to production_tracking" ON production_tracking FOR ALL USING (true) WITH CHECK (true);

-- 6. Product Types table
CREATE TABLE IF NOT EXISTS product_types (
  id                  SERIAL PRIMARY KEY,
  main_category_code  VARCHAR(2)   NOT NULL,
  main_category_name  VARCHAR(50)  NOT NULL,
  type_code           VARCHAR(3)   NOT NULL,
  name                VARCHAR(100) NOT NULL,
  name_th             VARCHAR(100),
  UNIQUE(main_category_code, type_code)
);

ALTER TABLE product_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to product_types" ON product_types FOR ALL USING (true) WITH CHECK (true);
