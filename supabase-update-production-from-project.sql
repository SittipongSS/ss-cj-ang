-- ============================================================
-- Migration: รองรับ "ใบสั่งผลิต" ที่มาจากโปรเจกต์ (ไม่ต้องมี PO ลูกค้า)
-- production_tracking ผูกได้ทั้ง po_id (เดิม) และ project_id (ใหม่)
-- รันใน Supabase SQL Editor ครั้งเดียว — ปลอดภัยกับข้อมูลเดิม (idempotent)
-- ============================================================

-- 1. po_id ไม่บังคับอีกต่อไป (งานที่มาจากโปรเจกต์ไม่มี PO ลูกค้า)
ALTER TABLE production_tracking ALTER COLUMN po_id DROP NOT NULL;

-- 2. คอลัมน์ใหม่สำหรับใบสั่งผลิตที่ generate จากโปรเจกต์
ALTER TABLE production_tracking ADD COLUMN IF NOT EXISTS project_id    UUID REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE production_tracking ADD COLUMN IF NOT EXISTS product_sku   TEXT;
ALTER TABLE production_tracking ADD COLUMN IF NOT EXISTS quantity      INTEGER;
ALTER TABLE production_tracking ADD COLUMN IF NOT EXISTS source        TEXT NOT NULL DEFAULT 'po';  -- 'po' | 'project'
ALTER TABLE production_tracking ADD COLUMN IF NOT EXISTS quotation_ref TEXT;   -- เลขใบเสนอราคา (Jubili) = project.code
ALTER TABLE production_tracking ADD COLUMN IF NOT EXISTS quotation_url TEXT;   -- ลิงก์ใบเสนอราคาใน Jubili (optional)

-- 3. กันแถวกำพร้า: ต้องผูกกับ PO หรือโปรเจกต์อย่างน้อยหนึ่ง
--    (แถวเดิมมี po_id อยู่แล้วทั้งหมด จึงผ่าน constraint นี้)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_pt_source_link'
  ) THEN
    ALTER TABLE production_tracking
      ADD CONSTRAINT chk_pt_source_link CHECK (po_id IS NOT NULL OR project_id IS NOT NULL);
  END IF;
END $$;

-- 4. index ช่วย query ใบสั่งผลิตของแต่ละโปรเจกต์
CREATE INDEX IF NOT EXISTS idx_production_tracking_project ON production_tracking(project_id);

-- หมายเหตุ:
-- * UNIQUE(po_id) เดิมยังอยู่ได้ — Postgres ถือว่า NULL ต่างกันทุกตัว
--   ดังนั้นใบสั่งผลิตจากโปรเจกต์ (po_id = NULL) หลายแถวไม่ชนกัน
-- * การ upsert เดิม onConflict='po_id' ใช้กับงาน PO เท่านั้น
--   งานจากโปรเจกต์จะ insert/update ด้วย id ของแถวแทน
