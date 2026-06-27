-- ============================================================
-- Migration: stage แรกของการผลิต = "สั่งสาร + สั่งบรรจุภัณฑ์" (ทำคู่ขนาน)
--   + flag ต่อรายการ สำหรับเคสลูกค้านำบรรจุภัณฑ์ (PM) มาเอง
--
-- รันใน Supabase SQL Editor ครั้งเดียว (idempotent — ปลอดภัยกับข้อมูลเดิม)
-- ============================================================

-- วันสั่งสาร (กลิ่น/เคมี) — ทำคู่ขนานกับ packaging_date (สั่งบรรจุภัณฑ์)
-- เก็บเป็น TEXT เหมือน stage อื่น (รองรับวันที่ไทย เช่น 20.5.26 หรือคำอธิบาย)
ALTER TABLE production_tracking ADD COLUMN IF NOT EXISTS material_date TEXT;

-- แหล่งบรรจุภัณฑ์: 'us' = เราจัดหา/สั่งผลิต, 'customer' = ลูกค้านำมาเอง
-- ถ้า 'customer' → ช่องสั่งบรรจุภัณฑ์ไม่นับเป็นงานค้าง
ALTER TABLE production_tracking
  ADD COLUMN IF NOT EXISTS packaging_source TEXT NOT NULL DEFAULT 'us';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_pt_packaging_source') THEN
    ALTER TABLE production_tracking
      ADD CONSTRAINT chk_pt_packaging_source CHECK (packaging_source IN ('us', 'customer'));
  END IF;
END $$;

-- หมายเหตุ:
-- * packaging_date เดิม (เคย = "ตรวจรับบรรจุภัณฑ์") ตอนนี้หมายถึง "วันสั่งบรรจุภัณฑ์"
--   ข้อมูลเดิมไม่ต้องย้าย — ความหมายเปลี่ยนแต่ค่ายังใช้ได้
-- * stage 1 ใน UI รวม material_date + packaging_date เป็นช่องเดียว "สั่งสาร + บรรจุภัณฑ์"
