-- =============================================
-- SQL สำหรับเพิ่มระบบการผูก PO เข้ากับโปรเจกต์ (Auto-Sync)
-- วิธีใช้: นำไปรันใน Supabase > SQL Editor
-- =============================================

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS po_id UUID;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS po_number TEXT;
