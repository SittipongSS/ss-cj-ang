-- =============================================
-- Project ISO Timeline fields (FM-SA Timeline document)
-- วิธีใช้: Supabase Dashboard > SQL Editor > วาง SQL นี้ > Run
--
-- เพิ่มฟิลด์หัว/ท้ายเอกสาร ISO ให้ projects และช่อง override กริดสัปดาห์ให้ project_tasks
-- ปลอดภัยกับข้อมูลเดิม (ADD COLUMN IF NOT EXISTS ทั้งหมด)
-- =============================================

-- ===== projects: ฟิลด์หัว/ท้ายเอกสาร ISO =====
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS doc_number       TEXT NOT NULL DEFAULT '';  -- เลขที่เอกสาร
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS product_name     TEXT NOT NULL DEFAULT '';  -- Product Name (แยกจากชื่อโปรเจกต์)
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS product_code     TEXT NOT NULL DEFAULT '';  -- Product Code
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS order_qty        TEXT NOT NULL DEFAULT '';  -- ปริมาณการสั่งซื้อ
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS production_qty   TEXT NOT NULL DEFAULT '';  -- ปริมาณการผลิต
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS ae_supervisor    TEXT NOT NULL DEFAULT '';  -- AE Supervisor
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS key_account_exec TEXT NOT NULL DEFAULT '';  -- Key Account Executive
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS customer_email   TEXT NOT NULL DEFAULT '';  -- Email ลูกค้า
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS prepared_by      TEXT NOT NULL DEFAULT '';  -- ผู้จัดทำ (Project Coordinator)
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS reviewed_by      TEXT NOT NULL DEFAULT '';  -- ผู้ตรวจสอบ (RD Supervisor)

-- ===== project_tasks: override กริดสัปดาห์ =====
-- null  = ระบายอัตโนมัติจาก start_date/finish_date
-- jsonb = รายการ key ช่องสัปดาห์ที่ผู้ใช้กดเลือกเอง เช่น ["2026-2-W1","2026-2-W2"]
ALTER TABLE public.project_tasks ADD COLUMN IF NOT EXISTS cells_override JSONB;

-- ตรวจผล
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND ((table_name = 'projects' AND column_name IN (
        'doc_number','product_name','product_code','order_qty','production_qty',
        'ae_supervisor','key_account_exec','customer_email','prepared_by','reviewed_by'))
   OR (table_name = 'project_tasks' AND column_name = 'cells_override'))
ORDER BY table_name, column_name;
