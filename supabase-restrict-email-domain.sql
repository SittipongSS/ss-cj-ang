-- =============================================
-- SQL Migration: Restrict Email Domain to @scentandsense.co.th
-- (Version 2: Solves permission denied for schema auth)
-- วิธีใช้: ไปที่ Supabase Dashboard > SQL Editor > กด New Query > วาง SQL นี้ > กด Run
-- =============================================

-- 1. สร้าง Trigger Function ใน public schema (ซึ่งปกติมีสิทธิ์ในการเข้าถึงและสร้างฟังก์ชันได้)
CREATE OR REPLACE FUNCTION public.check_email_domain()
RETURNS TRIGGER AS $$
BEGIN
  -- ตรวจสอบว่าอีเมลลงท้ายด้วย @scentandsense.co.th หรือไม่
  IF NEW.email NOT LIKE '%@scentandsense.co.th' THEN
    RAISE EXCEPTION 'ระบบอนุญาตเฉพาะอีเมลโดเมน @scentandsense.co.th เท่านั้น';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. สร้าง Trigger บนตาราง auth.users และเรียกฟังก์ชันจาก public schema
DROP TRIGGER IF EXISTS restrict_email_domain ON auth.users;
CREATE TRIGGER restrict_email_domain
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.check_email_domain();
