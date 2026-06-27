-- แก้ไขปัญหา permission denied for table users ใน RLS Policy
-- สาเหตุเพราะ role 'authenticated' ไม่มีสิทธิ์ query ตาราง auth.users โดยตรง
-- วิธีแก้คือใช้ฟังก์ชัน auth.jwt() เพื่อดึงข้อมูลจาก Token แทน

-- 1. แก้ไข Policy ของ project_updates
DO $$ BEGIN
  DROP POLICY IF EXISTS "Author and Admin can delete project_updates" ON public.project_updates;
  DROP POLICY IF EXISTS "Author and Admin can update project_updates" ON public.project_updates;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE POLICY "Author and Admin can delete project_updates"
  ON public.project_updates FOR DELETE
  USING (
    public.get_my_role() = 'admin' OR 
    author = (auth.jwt() -> 'user_metadata' ->> 'name') OR 
    author = (auth.jwt() ->> 'email')
  );

CREATE POLICY "Author and Admin can update project_updates"
  ON public.project_updates FOR UPDATE
  USING (
    public.get_my_role() = 'admin' OR 
    author = (auth.jwt() -> 'user_metadata' ->> 'name') OR 
    author = (auth.jwt() ->> 'email')
  );

-- 2. แก้ไข Policy ของ update_comments
DO $$ BEGIN
  DROP POLICY IF EXISTS "Author and Admin can delete update_comments" ON public.update_comments;
  DROP POLICY IF EXISTS "Author and Admin can update update_comments" ON public.update_comments;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE POLICY "Author and Admin can delete update_comments"
  ON public.update_comments FOR DELETE
  USING (
    public.get_my_role() = 'admin' OR 
    author = (auth.jwt() -> 'user_metadata' ->> 'name') OR 
    author = (auth.jwt() ->> 'email')
  );

CREATE POLICY "Author and Admin can update update_comments"
  ON public.update_comments FOR UPDATE
  USING (
    public.get_my_role() = 'admin' OR 
    author = (auth.jwt() -> 'user_metadata' ->> 'name') OR 
    author = (auth.jwt() ->> 'email')
  );
