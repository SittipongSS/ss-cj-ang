-- =============================================
-- 1. TABLE: update_comments
-- =============================================
CREATE TABLE IF NOT EXISTS public.update_comments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  update_id   UUID NOT NULL REFERENCES public.project_updates(id) ON DELETE CASCADE,
  author      TEXT NOT NULL,
  content     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_update_comments_update_id ON public.update_comments(update_id);

ALTER TABLE public.update_comments ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  DROP POLICY IF EXISTS "All authenticated can read update_comments" ON public.update_comments;
  DROP POLICY IF EXISTS "Authenticated can insert update_comments" ON public.update_comments;
  DROP POLICY IF EXISTS "Author and Admin can delete update_comments" ON public.update_comments;
END $$;

CREATE POLICY "All authenticated can read update_comments"
  ON public.update_comments FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated can insert update_comments"
  ON public.update_comments FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Author and Admin can delete update_comments"
  ON public.update_comments FOR DELETE
  USING (
    public.get_my_role() = 'admin' OR 
    (author = (SELECT raw_user_meta_data->>'name' FROM auth.users WHERE id = auth.uid()) OR author = (SELECT email FROM auth.users WHERE id = auth.uid()))
  );

-- เปิด Realtime ให้ตาราง update_comments
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.update_comments;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

-- =============================================
-- 2. TABLE: notifications
-- =============================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_name   TEXT NOT NULL, -- ชื่อพนักงานที่ได้รับการแจ้งเตือน (ผู้ถูกแท็กหรือเจ้าของโพสต์)
  sender_name TEXT NOT NULL, -- ชื่อคนที่ทำให้เกิดการแจ้งเตือน
  type        TEXT NOT NULL, -- 'MENTION' หรือ 'COMMENT'
  update_id   UUID REFERENCES public.project_updates(id) ON DELETE CASCADE,
  is_read     BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_name ON public.notifications(user_name);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON public.notifications(is_read);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  DROP POLICY IF EXISTS "All authenticated can read all notifications" ON public.notifications;
  DROP POLICY IF EXISTS "Authenticated can insert notifications" ON public.notifications;
  DROP POLICY IF EXISTS "Users can update their own notifications" ON public.notifications;
  DROP POLICY IF EXISTS "Users can delete their own notifications" ON public.notifications;
END $$;

-- ในที่นี้ยอมให้ดึงมาทั้งหมดแล้วค่อยไปกรองใน React เพื่อความง่าย (หรือจะกรองด้วย RLS ก็ได้ แต่ user_name เป็น string อาจจะไม่ตรงกับ auth.email เสมอไป)
CREATE POLICY "All authenticated can read all notifications"
  ON public.notifications FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated can insert notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Users can update their own notifications"
  ON public.notifications FOR UPDATE
  USING (auth.role() = 'authenticated');

CREATE POLICY "Users can delete their own notifications"
  ON public.notifications FOR DELETE
  USING (auth.role() = 'authenticated');

-- เปิด Realtime ให้ตาราง notifications
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;
