-- =============================================
-- TABLE: system_settings
-- ใช้สำหรับเก็บค่าตั้งค่าของระบบ เช่น AI API Keys
-- =============================================
CREATE TABLE IF NOT EXISTS public.system_settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by  TEXT
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  DROP POLICY IF EXISTS "All authenticated can read system_settings" ON public.system_settings;
  DROP POLICY IF EXISTS "Only admins can modify system_settings" ON public.system_settings;
END $$;

-- ทุกคนในระบบสามารถอ่าน key ได้ เพื่อนำไปเรียก AI
CREATE POLICY "All authenticated can read system_settings"
  ON public.system_settings FOR SELECT
  USING (auth.role() = 'authenticated');

-- เฉพาะ Admin (หรือเจ้าของระบบ) สามารถเพิ่ม/ลบ/แก้ไขได้
CREATE POLICY "Only admins can modify system_settings"
  ON public.system_settings FOR ALL
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- ใส่ค่าเริ่มต้นสำหรับ Gemini API Key (ว่างเปล่า)
INSERT INTO public.system_settings (key, value)
VALUES ('GEMINI_API_KEY', '')
ON CONFLICT (key) DO NOTHING;
