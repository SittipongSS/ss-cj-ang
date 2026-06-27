-- =============================================
-- Personal Tasks (งานส่วนตัว) สำหรับ Scent & Sense
-- =============================================

CREATE TABLE IF NOT EXISTS public.personal_tasks (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name               TEXT NOT NULL DEFAULT '',
  assignee           TEXT NOT NULL,
  project_id         UUID REFERENCES public.projects(id) ON DELETE SET NULL, -- เผื่ออ้างอิงโปรเจกต์
  role               TEXT NOT NULL DEFAULT 'Other', -- แผนกหรือบทบาท เผื่อ filter
  finish_date        DATE,
  status             TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed')),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_personal_tasks_assignee   ON public.personal_tasks(assignee);
CREATE INDEX IF NOT EXISTS idx_personal_tasks_project_id ON public.personal_tasks(project_id);

-- =============================================
-- RLS (Row Level Security)
-- =============================================
ALTER TABLE public.personal_tasks ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  DROP POLICY IF EXISTS "All authenticated can read personal_tasks"  ON public.personal_tasks;
  DROP POLICY IF EXISTS "Editor and Admin can insert personal_tasks" ON public.personal_tasks;
  DROP POLICY IF EXISTS "Editor and Admin can update personal_tasks" ON public.personal_tasks;
  DROP POLICY IF EXISTS "Admin can delete personal_tasks"            ON public.personal_tasks;
END $$;

CREATE POLICY "All authenticated can read personal_tasks"
  ON public.personal_tasks FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Editor and Admin can insert personal_tasks"
  ON public.personal_tasks FOR INSERT
  WITH CHECK (public.get_my_role() IN ('editor', 'admin'));

CREATE POLICY "Editor and Admin can update personal_tasks"
  ON public.personal_tasks FOR UPDATE
  USING (public.get_my_role() IN ('editor', 'admin'));

CREATE POLICY "Admin can delete personal_tasks"
  ON public.personal_tasks FOR DELETE
  USING (public.get_my_role() = 'admin');

-- Realtime
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.personal_tasks;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;
