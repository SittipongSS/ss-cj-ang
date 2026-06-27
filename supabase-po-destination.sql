-- Migration: เพิ่ม "สถานที่ส่ง" (destination) ใน purchase_orders
-- ใช้เลือก/พิมพ์สถานที่ส่งตั้งแต่ตอนเพิ่ม PO และนำไปแสดงในหน้า Production Tracking
-- รันครั้งเดียวบน Supabase SQL editor ก่อนใช้งานฟีเจอร์นี้

ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS destination TEXT;

-- ตั้งค่าเริ่มต้นให้ข้อมูลเดิมเป็น 'บางปะกง'
UPDATE purchase_orders SET destination = 'บางปะกง' WHERE destination IS NULL;
