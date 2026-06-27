-- =============================================
-- Supabase Schema for Phase 2.1: BOM & Customers Blueprint
-- วิธีใช้: ไปที่ Supabase Dashboard > SQL Editor > กด New Query > วาง SQL นี้ > กด Run
-- =============================================

-- 1. Customers Table (ระบบลูกค้า)
-- หมายเหตุ: โครงสร้างตารางลูกค้าถูกย้ายไปจัดการในไฟล์ supabase-customers.sql แล้ว
-- กรุณารันไฟล์ supabase-customers.sql แทน เพื่อป้องกันปัญหาข้อมูลสูญหายหรือโครงสร้างขัดแย้งกัน

-- 2. Update Products Table
-- เพิ่มฟิลด์สำหรับชื่อสูตร (RD) และ ผูกกับลูกค้า (Customer)
ALTER TABLE products ADD COLUMN IF NOT EXISTS formula_name TEXT DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_products_customer ON products(customer_id);

-- 3. Components Table (วัตถุดิบ/ส่วนประกอบ)
-- ออกแบบให้ category รองรับหลายหมวดหมู่จาก CSV ในอนาคต
CREATE TABLE IF NOT EXISTS components (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT DEFAULT '', -- เช่น Packaging, Chemical, Sticker ฯลฯ
  unit TEXT DEFAULT '',     -- เช่น ชิ้น, กรัม, kg, ml
  cost_price NUMERIC DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Product BOM Table (Bill of Materials)
-- ตารางบอกส่วนประกอบว่า 1 สินค้า ใช้วัตถุดิบอะไรบ้าง จำนวนเท่าไหร่
CREATE TABLE IF NOT EXISTS product_bom (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  product_sku TEXT NOT NULL REFERENCES products(sku) ON DELETE CASCADE,
  component_id UUID NOT NULL REFERENCES components(id) ON DELETE CASCADE,
  quantity NUMERIC NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(product_sku, component_id)
);

CREATE INDEX IF NOT EXISTS idx_bom_product_sku ON product_bom(product_sku);

-- 5. Enable Row Level Security (RLS)
ALTER TABLE components ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_bom ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to components" ON components FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to product_bom" ON product_bom FOR ALL USING (true) WITH CHECK (true);
