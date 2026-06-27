-- =============================================
-- Project Updates / Activity Log
-- วิธีใช้: Supabase Dashboard > SQL Editor > วาง SQL นี้ > Run
-- =============================================

-- ===== TABLE: project_updates =====
CREATE TABLE IF NOT EXISTS public.project_updates (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  task_id     UUID REFERENCES public.project_tasks(id) ON DELETE SET NULL,
  author      TEXT NOT NULL,
  content     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_updates_project_id ON public.project_updates(project_id);

-- =============================================
-- RLS
-- =============================================
ALTER TABLE public.project_updates ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  DROP POLICY IF EXISTS "All authenticated can read project_updates"   ON public.project_updates;
  DROP POLICY IF EXISTS "Authenticated can insert project_updates"  ON public.project_updates;
  DROP POLICY IF EXISTS "Author and Admin can delete project_updates"  ON public.project_updates;
END $$;

CREATE POLICY "All authenticated can read project_updates"
  ON public.project_updates FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated can insert project_updates"
  ON public.project_updates FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Author and Admin can delete project_updates"
  ON public.project_updates FOR DELETE
  USING (
    public.get_my_role() = 'admin' OR 
    (author = (SELECT raw_user_meta_data->>'name' FROM auth.users WHERE id = auth.uid()) OR author = (SELECT email FROM auth.users WHERE id = auth.uid()))
  );

-- เปิด Realtime ให้ตาราง project_updates
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.project_updates;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

-- ตรวจผล
SELECT tablename, policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'project_updates'
ORDER BY tablename, cmd;
