-- Run this in Supabase Dashboard > SQL Editor
-- Creates user_roles table and updates RLS policies for authenticated access

-- 1. Create user_roles table
CREATE TABLE IF NOT EXISTS user_roles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'editor', 'viewer')),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id)
);

-- 2. Create get_my_role helper function (security definer to bypass RLS and avoid recursion)
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid() LIMIT 1;
$$;

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

-- Users can read their own role
CREATE POLICY "Users can read own role" ON user_roles
  FOR SELECT USING (auth.uid() = user_id);

-- Only admins can manage roles (using get_my_role() to prevent infinite recursion)
CREATE POLICY "Admin can manage roles" ON user_roles
  FOR ALL USING (
    public.get_my_role() = 'admin'
  );

-- 2. Update RLS for products (authenticated users only)
DROP POLICY IF EXISTS "Allow all access to products" ON products;
CREATE POLICY "Authenticated read products" ON products
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Editor write products" ON products
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Editor update products" ON products
  FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "Admin delete products" ON products
  FOR DELETE USING (auth.role() = 'authenticated');

-- 3. Update RLS for forecasts
DROP POLICY IF EXISTS "Allow all access to forecasts" ON forecasts;
CREATE POLICY "Authenticated read forecasts" ON forecasts
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Editor write forecasts" ON forecasts
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Editor update forecasts" ON forecasts
  FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "Admin delete forecasts" ON forecasts
  FOR DELETE USING (auth.role() = 'authenticated');

-- 4. Update RLS for purchase_orders
DROP POLICY IF EXISTS "Allow all access to purchase_orders" ON purchase_orders;
CREATE POLICY "Authenticated read POs" ON purchase_orders
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Editor write POs" ON purchase_orders
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Editor update POs" ON purchase_orders
  FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "Admin delete POs" ON purchase_orders
  FOR DELETE USING (auth.role() = 'authenticated');

-- HOW TO USE:
-- 1. Run this SQL in Supabase Dashboard > SQL Editor
-- 2. Go to Authentication > Users > Add user (add each team member)
-- 3. Run: INSERT INTO user_roles (user_id, role) VALUES ('USER_UUID_HERE', 'admin');
--    for the first admin user
-- 4. Enable Google provider: Authentication > Providers > Google

-- 5. Update RLS for customers
DROP POLICY IF EXISTS "Allow all access to customers" ON customers;
CREATE POLICY "Authenticated read customers" ON customers
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Editor write customers" ON customers
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Editor update customers" ON customers
  FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "Admin delete customers" ON customers
  FOR DELETE USING (auth.role() = 'authenticated');

-- 6. Update RLS for components
DROP POLICY IF EXISTS "Allow all access to components" ON components;
CREATE POLICY "Authenticated read components" ON components
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Editor write components" ON components
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Editor update components" ON components
  FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "Admin delete components" ON components
  FOR DELETE USING (auth.role() = 'authenticated');

-- 7. Update RLS for product_bom
DROP POLICY IF EXISTS "Allow all access to product_bom" ON product_bom;
CREATE POLICY "Authenticated read product_bom" ON product_bom
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Editor write product_bom" ON product_bom
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Editor update product_bom" ON product_bom
  FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "Admin delete product_bom" ON product_bom
  FOR DELETE USING (auth.role() = 'authenticated');

-- 8. Update RLS for production_tracking
DROP POLICY IF EXISTS "Allow all access to production_tracking" ON production_tracking;
CREATE POLICY "Authenticated read production_tracking" ON production_tracking
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Editor write production_tracking" ON production_tracking
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "Editor update production_tracking" ON production_tracking
  FOR UPDATE USING (auth.role() = 'authenticated');
CREATE POLICY "Admin delete production_tracking" ON production_tracking
  FOR DELETE USING (auth.role() = 'authenticated');
