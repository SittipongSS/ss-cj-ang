-- =============================================
-- SQL สำหรับอัปเดตระบบ Timeline และ Win/Loss Tracking
-- วิธีใช้: นำไปรันใน Supabase > SQL Editor
-- =============================================

-- 1. แก้ไขให้ column 'status' ของ projects รองรับสถานะ 'Dropped'
-- ลบเงื่อนไขเดิมก่อน
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_status_check;
-- สร้างเงื่อนไขใหม่ให้รองรับ Dropped
ALTER TABLE public.projects ADD CONSTRAINT projects_status_check CHECK (status IN ('New', 'In Progress', 'Completed', 'On Hold', 'Dropped'));

-- 2. เพิ่มช่องเก็บเหตุผล (loss_reason)
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS loss_reason TEXT;

-- 3. เพิ่มสถานะให้ Task รองรับว่าเป็น Milestone หรือไม่
ALTER TABLE public.project_tasks ADD COLUMN IF NOT EXISTS is_milestone BOOLEAN DEFAULT FALSE;

-- =============================================
-- จบการทำงาน
-- =============================================
