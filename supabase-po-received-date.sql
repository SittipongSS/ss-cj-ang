-- ============================================================
-- Migration: เพิ่ม "วันที่ได้รับ PO จริง" (received_date) ใน purchase_orders
--
-- เหตุผล: order_date = วันที่ออกเอกสาร PO ซึ่งอาจไม่เท่ากับวันที่เราได้รับ PO จริง
--   การคำนวณ Lead Time ผลิต (60/90 วันทำการ) ต้องนับจาก "วันที่ได้รับ PO"
--
-- รันใน Supabase SQL Editor ครั้งเดียว (idempotent — ปลอดภัยกับข้อมูลเดิม)
-- ============================================================

-- เก็บเป็น TEXT (YYYY-MM-DD) ให้สอดคล้องกับ order_date / delivery_date เดิม
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS received_date TEXT;

-- ข้อมูลเดิม: ตั้งค่าเริ่มต้นให้ received_date = order_date (สมมติว่าได้รับวันเดียวกับที่ออกเอกสาร)
UPDATE purchase_orders
   SET received_date = order_date
 WHERE received_date IS NULL;
