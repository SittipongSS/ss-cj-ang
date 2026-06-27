-- ============================================================
-- Migration: ตาราง holidays — วันหยุดสำหรับคำนวณ "วันทำการ" (LD 60/90)
--
-- เหตุผล: เดิม hardcode วันหยุดไว้ใน src/utils/dateHelpers.js (THAI_HOLIDAYS)
--   ต้องแก้โค้ดทุกปี ย้ายมาเก็บใน DB ให้ admin แก้เองผ่านหน้า "ปฏิทินวันหยุด"
--
--   ระบบจะโหลดวันหยุดจากตารางนี้มาใช้แทน hardcode
--   (ถ้าตารางนี้ว่าง/โหลดไม่ได้ จะ fallback ไปใช้ THAI_HOLIDAYS ในโค้ด)
--
-- รันใน Supabase SQL Editor ครั้งเดียว (idempotent — ปลอดภัยกับข้อมูลเดิม)
-- ============================================================

CREATE TABLE IF NOT EXISTS holidays (
  holiday_date TEXT PRIMARY KEY,            -- 'YYYY-MM-DD'
  name         TEXT NOT NULL DEFAULT '',     -- ชื่อวันหยุด
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: อ่านได้ทุกคนที่ล็อกอิน, แต่ "เพิ่ม/แก้/ลบ" ได้เฉพาะ admin
--   ใช้ helper public.get_my_role() (สร้างไว้แล้วใน supabase-rls-role-based.sql)
--   รูปแบบเดียวกับตาราง products
ALTER TABLE holidays ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  -- ลบ policy เก่า (ทั้งแบบ permissive เดิม และ admin-only เพื่อให้ re-run ได้)
  DROP POLICY IF EXISTS holidays_all_authenticated      ON holidays;
  DROP POLICY IF EXISTS "All authenticated read holidays" ON holidays;
  DROP POLICY IF EXISTS "Admin insert holidays"         ON holidays;
  DROP POLICY IF EXISTS "Admin update holidays"         ON holidays;
  DROP POLICY IF EXISTS "Admin delete holidays"         ON holidays;
END $$;

-- SELECT: ทุกคนที่ login แล้วดูได้ (เพื่อให้ระบบคำนวณวันทำการของทุก role ถูกต้อง)
CREATE POLICY "All authenticated read holidays"
  ON holidays FOR SELECT
  USING (auth.role() = 'authenticated');

-- INSERT: Admin เท่านั้น
CREATE POLICY "Admin insert holidays"
  ON holidays FOR INSERT
  WITH CHECK (public.get_my_role() = 'admin');

-- UPDATE: Admin เท่านั้น
CREATE POLICY "Admin update holidays"
  ON holidays FOR UPDATE
  USING (public.get_my_role() = 'admin');

-- DELETE: Admin เท่านั้น
CREATE POLICY "Admin delete holidays"
  ON holidays FOR DELETE
  USING (public.get_my_role() = 'admin');

-- ----- Seed: วันหยุดราชการไทย 2025-2026 (จาก THAI_HOLIDAYS เดิม) -----
INSERT INTO holidays (holiday_date, name) VALUES
  -- 2025
  ('2025-01-01', 'วันขึ้นปีใหม่'),
  ('2025-02-12', 'วันมาฆบูชา'),
  ('2025-04-07', 'ชดเชยวันจักรี'),
  ('2025-04-14', 'วันสงกรานต์'),
  ('2025-04-15', 'วันสงกรานต์'),
  ('2025-04-16', 'ชดเชยวันสงกรานต์'),
  ('2025-05-01', 'วันแรงงานแห่งชาติ'),
  ('2025-05-05', 'ชดเชยวันฉัตรมงคล'),
  ('2025-05-12', 'ชดเชยวันวิสาขบูชา'),
  ('2025-06-03', 'วันเฉลิมฯ สมเด็จพระนางเจ้าฯ พระบรมราชินี'),
  ('2025-07-10', 'วันอาสาฬหบูชา'),
  ('2025-07-11', 'วันเข้าพรรษา'),
  ('2025-07-28', 'วันเฉลิมฯ พระบาทสมเด็จพระเจ้าอยู่หัว'),
  ('2025-08-12', 'วันแม่แห่งชาติ'),
  ('2025-10-13', 'วันคล้ายวันสวรรคต ร.9'),
  ('2025-10-23', 'วันปิยมหาราช'),
  ('2025-12-05', 'วันพ่อแห่งชาติ'),
  ('2025-12-10', 'วันรัฐธรรมนูญ'),
  ('2025-12-31', 'วันสิ้นปี'),
  -- 2026 (โดยประมาณ — รอประกาศ ครม. ยืนยัน)
  ('2026-01-01', 'วันขึ้นปีใหม่'),
  ('2026-03-03', 'วันมาฆบูชา'),
  ('2026-04-06', 'วันจักรี'),
  ('2026-04-13', 'วันสงกรานต์'),
  ('2026-04-14', 'วันสงกรานต์'),
  ('2026-04-15', 'วันสงกรานต์'),
  ('2026-05-01', 'วันแรงงานแห่งชาติ'),
  ('2026-05-04', 'วันฉัตรมงคล'),
  ('2026-05-31', 'วันวิสาขบูชา'),
  ('2026-06-01', 'ชดเชยวันวิสาขบูชา'),
  ('2026-06-03', 'วันเฉลิมฯ สมเด็จพระนางเจ้าฯ พระบรมราชินี'),
  ('2026-07-28', 'วันเฉลิมฯ พระบาทสมเด็จพระเจ้าอยู่หัว'),
  ('2026-07-29', 'วันอาสาฬหบูชา'),
  ('2026-07-30', 'วันเข้าพรรษา'),
  ('2026-08-12', 'วันแม่แห่งชาติ'),
  ('2026-10-13', 'วันคล้ายวันสวรรคต ร.9'),
  ('2026-10-23', 'วันปิยมหาราช'),
  ('2026-12-07', 'ชดเชยวันพ่อแห่งชาติ'),
  ('2026-12-10', 'วันรัฐธรรมนูญ'),
  ('2026-12-31', 'วันสิ้นปี')
ON CONFLICT (holiday_date) DO NOTHING;
