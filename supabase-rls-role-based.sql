-- =============================================
-- Role-Based RLS Policies สำหรับ Scent & Sense
-- วิธีใช้: Supabase Dashboard > SQL Editor > วาง SQL นี้ > Run
--
-- Permission Matrix:
--   viewer  → SELECT ทุก table เท่านั้น
--   editor  → SELECT + INSERT + UPDATE สำหรับ forecasts, purchase_orders
--   admin   → SELECT + INSERT + UPDATE + DELETE ทุก table (รวม products)
-- =============================================

-- =============================================
-- HELPER FUNCTION: ตรวจ role ของ user ปัจจุบัน
-- (security definer เพื่อให้ query user_roles ได้โดยไม่ recursive)
-- =============================================
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid() LIMIT 1;
$$;


-- =============================================
-- TABLE: products
--   viewer  → SELECT
--   editor  → SELECT เท่านั้น (ห้ามแก้สินค้า)
--   admin   → SELECT + INSERT + UPDATE + DELETE
-- =============================================
DO $$ BEGIN
  -- ลบ policy เก่าก่อน
  DROP POLICY IF EXISTS "Authenticated read products"   ON products;
  DROP POLICY IF EXISTS "Editor write products"         ON products;
  DROP POLICY IF EXISTS "Editor update products"        ON products;
  DROP POLICY IF EXISTS "Admin delete products"         ON products;
  DROP POLICY IF EXISTS "Allow all access to products"  ON products;
END $$;

-- SELECT: ทุกคนที่ login แล้วดูได้
CREATE POLICY "All authenticated can read products"
  ON products FOR SELECT
  USING (auth.role() = 'authenticated');

-- INSERT: Admin เท่านั้น
CREATE POLICY "Admin can insert products"
  ON products FOR INSERT
  WITH CHECK (public.get_my_role() = 'admin');

-- UPDATE: Admin เท่านั้น
CREATE POLICY "Admin can update products"
  ON products FOR UPDATE
  USING (public.get_my_role() = 'admin');

-- DELETE: Admin เท่านั้น
CREATE POLICY "Admin can delete products"
  ON products FOR DELETE
  USING (public.get_my_role() = 'admin');


-- =============================================
-- TABLE: forecasts
--   viewer  → SELECT
--   editor  → SELECT + INSERT + UPDATE
--   admin   → SELECT + INSERT + UPDATE + DELETE
-- =============================================
DO $$ BEGIN
  DROP POLICY IF EXISTS "Authenticated read forecasts"  ON forecasts;
  DROP POLICY IF EXISTS "Editor write forecasts"        ON forecasts;
  DROP POLICY IF EXISTS "Editor update forecasts"       ON forecasts;
  DROP POLICY IF EXISTS "Admin delete forecasts"        ON forecasts;
  DROP POLICY IF EXISTS "Allow all access to forecasts" ON forecasts;
END $$;

-- SELECT: ทุกคนที่ login แล้วดูได้
CREATE POLICY "All authenticated can read forecasts"
  ON forecasts FOR SELECT
  USING (auth.role() = 'authenticated');

-- INSERT: Editor และ Admin
CREATE POLICY "Editor and Admin can insert forecasts"
  ON forecasts FOR INSERT
  WITH CHECK (public.get_my_role() IN ('editor', 'admin'));

-- UPDATE: Editor และ Admin
CREATE POLICY "Editor and Admin can update forecasts"
  ON forecasts FOR UPDATE
  USING (public.get_my_role() IN ('editor', 'admin'));

-- DELETE: Admin เท่านั้น
CREATE POLICY "Admin can delete forecasts"
  ON forecasts FOR DELETE
  USING (public.get_my_role() = 'admin');


-- =============================================
-- TABLE: purchase_orders
--   viewer  → SELECT
--   editor  → SELECT + INSERT + UPDATE
--   admin   → SELECT + INSERT + UPDATE + DELETE
-- =============================================
DO $$ BEGIN
  DROP POLICY IF EXISTS "Authenticated read POs"              ON purchase_orders;
  DROP POLICY IF EXISTS "Editor write POs"                    ON purchase_orders;
  DROP POLICY IF EXISTS "Editor update POs"                   ON purchase_orders;
  DROP POLICY IF EXISTS "Admin delete POs"                    ON purchase_orders;
  DROP POLICY IF EXISTS "Allow all access to purchase_orders" ON purchase_orders;
END $$;

-- SELECT: ทุกคนที่ login แล้วดูได้
CREATE POLICY "All authenticated can read POs"
  ON purchase_orders FOR SELECT
  USING (auth.role() = 'authenticated');

-- INSERT: Editor และ Admin
CREATE POLICY "Editor and Admin can insert POs"
  ON purchase_orders FOR INSERT
  WITH CHECK (public.get_my_role() IN ('editor', 'admin'));

-- UPDATE: Editor และ Admin
CREATE POLICY "Editor and Admin can update POs"
  ON purchase_orders FOR UPDATE
  USING (public.get_my_role() IN ('editor', 'admin'));

-- DELETE: Admin เท่านั้น
CREATE POLICY "Admin can delete POs"
  ON purchase_orders FOR DELETE
  USING (public.get_my_role() = 'admin');


-- =============================================
-- TABLE: audit_logs (ถ้ามี)
--   ทุก role → SELECT
--   ทุก role → INSERT (ระบบ log เอง)
--   ห้าม UPDATE / DELETE (immutable audit trail)
-- =============================================
DO $$ BEGIN
  DROP POLICY IF EXISTS "All can read audit logs"                ON audit_logs;
  DROP POLICY IF EXISTS "All can write audit logs"               ON audit_logs;
  DROP POLICY IF EXISTS "All authenticated can read audit logs"  ON audit_logs;
  DROP POLICY IF EXISTS "All authenticated can insert audit logs" ON audit_logs;

  CREATE POLICY "All authenticated can read audit logs"
    ON audit_logs FOR SELECT
    USING (auth.role() = 'authenticated');

  CREATE POLICY "All authenticated can insert audit logs"
    ON audit_logs FOR INSERT
    WITH CHECK (auth.role() = 'authenticated');
  -- ไม่มี UPDATE / DELETE policy → ห้ามแก้ไขหรือลบ audit log

EXCEPTION WHEN undefined_table THEN
  RAISE NOTICE 'Table audit_logs does not exist, skipping policies.';
END $$;


-- =============================================
-- TABLE: user_roles
--   อ่านได้เฉพาะ role ของตัวเอง
--   แก้ไขได้เฉพาะ Admin (และต้องทำผ่าน Supabase Dashboard เป็นหลัก)
-- =============================================
-- (policies เหล่านี้มีอยู่แล้วใน supabase-user-roles.sql จึงไม่ recreate ซ้ำ)


-- =============================================
-- ตรวจสอบผล: แสดง policies ที่สร้างใหม่ทั้งหมด
-- =============================================
SELECT
  schemaname,
  tablename,
  policyname,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('products', 'forecasts', 'purchase_orders', 'audit_logs')
ORDER BY tablename, cmd;
