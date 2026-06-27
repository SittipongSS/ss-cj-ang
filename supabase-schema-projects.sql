-- =============================================
-- Projects & Tasks (PM / Task Management) สำหรับ Scent & Sense
-- วิธีใช้: Supabase Dashboard > SQL Editor > วาง SQL นี้ > Run
--
-- รองรับ: ติดตามงานข้ามโปรเจกต์/ข้ามคนทั้งทีม (AE หน้าบ้าน / AC หลังบ้าน)
--          + ไทม์ไลน์ที่ประกอบจากระยะเวลาของแต่ละฝ่าย + actual vs planned
-- =============================================

-- ===== TABLE: projects =====
CREATE TABLE IF NOT EXISTS public.projects (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        TEXT NOT NULL,
  name        TEXT NOT NULL,
  customer    TEXT NOT NULL DEFAULT '',
  type        TEXT NOT NULL DEFAULT 'NPD' CHECK (type IN ('NPD', 'RE-ORDER')),
  urgency     TEXT NOT NULL DEFAULT 'Do Now' CHECK (urgency IN ('Do Now', 'Schedule', 'Delegate')),
  ae_owner    TEXT NOT NULL DEFAULT '',
  ac_owner    TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'In Progress', 'Completed', 'On Hold', 'Dropped')),
  start_date  DATE,
  due_date    DATE,
  product_main_category TEXT NOT NULL DEFAULT '',  -- หมวดหลักสินค้า (เช่น ODM / ธุรกิจบริการ) — ดึงจาก product_types
  product_sub_category  TEXT NOT NULL DEFAULT '',  -- หมวดรอง/ประเภทสินค้า — ดึงจาก product_types
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- เผื่อตาราง projects ถูกสร้างไปแล้วก่อนมีฟีเจอร์สินค้า → เพิ่มคอลัมน์ย้อนหลัง
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS product_main_category TEXT NOT NULL DEFAULT '';
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS product_sub_category  TEXT NOT NULL DEFAULT '';

-- ===== TABLE: project_tasks =====
CREATE TABLE IF NOT EXISTS public.project_tasks (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id         UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  step_order         INT  NOT NULL DEFAULT 0,
  name               TEXT NOT NULL DEFAULT '',
  role               TEXT NOT NULL DEFAULT 'SA' CHECK (role IN ('SA', 'RD', 'PC', 'PD', 'QC', 'LG', 'WH', 'ALL')),
  assignee           TEXT,
  duration_days      INT  NOT NULL DEFAULT 1,
  start_date         DATE,
  finish_date        DATE,
  actual_finish_date DATE,
  status             TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed')),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_tasks_project_id ON public.project_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_assignee   ON public.project_tasks(assignee);
CREATE INDEX IF NOT EXISTS idx_project_tasks_status     ON public.project_tasks(status);

-- =============================================
-- RLS (เลียนแบบ supabase-rls-role-based.sql)
--   viewer → SELECT
--   editor → SELECT + INSERT + UPDATE
--   admin  → SELECT + INSERT + UPDATE + DELETE
-- ใช้ helper public.get_my_role() ที่สร้างไว้แล้วใน supabase-user-roles.sql
-- =============================================
ALTER TABLE public.projects      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_tasks ENABLE ROW LEVEL SECURITY;

-- ----- projects -----
DO $$ BEGIN
  DROP POLICY IF EXISTS "All authenticated can read projects"   ON public.projects;
  DROP POLICY IF EXISTS "Editor and Admin can insert projects"  ON public.projects;
  DROP POLICY IF EXISTS "Editor and Admin can update projects"  ON public.projects;
  DROP POLICY IF EXISTS "Admin can delete projects"             ON public.projects;
END $$;

CREATE POLICY "All authenticated can read projects"
  ON public.projects FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Editor and Admin can insert projects"
  ON public.projects FOR INSERT
  WITH CHECK (public.get_my_role() IN ('editor', 'admin'));

CREATE POLICY "Editor and Admin can update projects"
  ON public.projects FOR UPDATE
  USING (public.get_my_role() IN ('editor', 'admin'));

CREATE POLICY "Admin can delete projects"
  ON public.projects FOR DELETE
  USING (public.get_my_role() = 'admin');

-- ----- project_tasks -----
DO $$ BEGIN
  DROP POLICY IF EXISTS "All authenticated can read project_tasks"  ON public.project_tasks;
  DROP POLICY IF EXISTS "Editor and Admin can insert project_tasks" ON public.project_tasks;
  DROP POLICY IF EXISTS "Editor and Admin can update project_tasks" ON public.project_tasks;
  DROP POLICY IF EXISTS "Admin can delete project_tasks"            ON public.project_tasks;
END $$;

CREATE POLICY "All authenticated can read project_tasks"
  ON public.project_tasks FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Editor and Admin can insert project_tasks"
  ON public.project_tasks FOR INSERT
  WITH CHECK (public.get_my_role() IN ('editor', 'admin'));

CREATE POLICY "Editor and Admin can update project_tasks"
  ON public.project_tasks FOR UPDATE
  USING (public.get_my_role() IN ('editor', 'admin'));

CREATE POLICY "Admin can delete project_tasks"
  ON public.project_tasks FOR DELETE
  USING (public.get_my_role() = 'admin');

-- =============================================
-- (ทางเลือก) เปิด Realtime ให้ทั้งสองตาราง เพื่อให้ทีมเห็นอัปเดตแบบ live
-- ถ้า publication supabase_realtime มีอยู่แล้ว:
-- =============================================
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.projects;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.project_tasks;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

-- ตรวจผล
SELECT tablename, policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('projects', 'project_tasks')
ORDER BY tablename, cmd;
