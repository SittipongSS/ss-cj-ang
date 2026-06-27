-- ================================================
-- Migration: อัปเดต role constraint ใน project_tasks
-- เหตุผล: เพิ่ม role ใหม่ SA, PC, PD, LG, ALL
--         และเปลี่ยน AE→SA, AC→SA ให้ตรงกับ template ใหม่
-- วิธีรัน: วางใน Supabase SQL Editor แล้วกด Run
-- ================================================

-- Step 1: แปลง role เดิม AE→SA, AC→SA ในแถวที่มีอยู่แล้ว
UPDATE public.project_tasks SET role = 'SA' WHERE role IN ('AE', 'AC');

-- Step 2: ลบ constraint เดิม
ALTER TABLE public.project_tasks
  DROP CONSTRAINT IF EXISTS project_tasks_role_check;

-- Step 3: สร้าง constraint ใหม่ครอบทุก role ที่ใช้งาน
ALTER TABLE public.project_tasks
  ADD CONSTRAINT project_tasks_role_check
  CHECK (role IN ('SA', 'RD', 'PC', 'PD', 'QC', 'LG', 'WH', 'ALL'));

-- Step 4: อัปเดต default value ให้ตรงกัน
ALTER TABLE public.project_tasks
  ALTER COLUMN role SET DEFAULT 'SA';

-- ตรวจสอบผลลัพธ์
SELECT
  conname   AS constraint_name,
  pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'public.project_tasks'::regclass
  AND contype = 'c'
  AND conname LIKE '%role%';
