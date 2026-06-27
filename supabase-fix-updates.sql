-- 1. Ensure foreign keys have ON DELETE CASCADE for update_comments
DO $$ BEGIN
  ALTER TABLE public.update_comments DROP CONSTRAINT IF EXISTS update_comments_update_id_fkey;
  ALTER TABLE public.update_comments DROP CONSTRAINT IF EXISTS fk_update_comments_update_id;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.update_comments
ADD CONSTRAINT update_comments_update_id_fkey
FOREIGN KEY (update_id) REFERENCES public.project_updates(id) ON DELETE CASCADE;

-- 2. Ensure foreign keys have ON DELETE CASCADE for notifications
DO $$ BEGIN
  ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_update_id_fkey;
  ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS fk_notifications_update_id;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.notifications
ADD CONSTRAINT notifications_update_id_fkey
FOREIGN KEY (update_id) REFERENCES public.project_updates(id) ON DELETE CASCADE;

-- 3. Add UPDATE policy for project_updates (which was missing)
DO $$ BEGIN
  DROP POLICY IF EXISTS "Author and Admin can update project_updates" ON public.project_updates;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE POLICY "Author and Admin can update project_updates"
  ON public.project_updates FOR UPDATE
  USING (
    public.get_my_role() = 'admin' OR 
    (author = (SELECT raw_user_meta_data->>'name' FROM auth.users WHERE id = auth.uid()) OR author = (SELECT email FROM auth.users WHERE id = auth.uid()))
  );
