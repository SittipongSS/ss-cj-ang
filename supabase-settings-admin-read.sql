-- =============================================
-- SECURITY FIX: จำกัดการอ่าน system_settings ให้เฉพาะ Admin
-- เดิม: ผู้ใช้ที่ login ทุกคนอ่านได้ → GEMINI_API_KEY หลุดถึง browser ได้
-- ใหม่: เฉพาะ Admin อ่านได้ (ผู้ใช้ทั่วไปเรียก AI ผ่าน Edge Function แทน
--       ซึ่งอ่าน key ด้วย service role ฝั่ง server)
-- รันไฟล์นี้บน Supabase SQL Editor
-- =============================================

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  DROP POLICY IF EXISTS "All authenticated can read system_settings" ON public.system_settings;
  DROP POLICY IF EXISTS "Only admins can read system_settings" ON public.system_settings;
  DROP POLICY IF EXISTS "Only admins can modify system_settings" ON public.system_settings;
END $$;

-- อ่านได้เฉพาะ Admin เท่านั้น
CREATE POLICY "Only admins can read system_settings"
  ON public.system_settings FOR SELECT
  USING (public.get_my_role() = 'admin');

-- เพิ่ม/ลบ/แก้ไข ได้เฉพาะ Admin เท่านั้น (เหมือนเดิม)
CREATE POLICY "Only admins can modify system_settings"
  ON public.system_settings FOR ALL
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');
