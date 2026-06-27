-- =============================================
-- Supabase Schema for Employees (Staff Management)
-- วิธีใช้: ไปที่ Supabase Dashboard > SQL Editor > กด New Query > วาง SQL นี้ > กด Run
-- =============================================

CREATE TABLE IF NOT EXISTS public.employees (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_code TEXT UNIQUE,
  name TEXT NOT NULL,
  nickname TEXT,
  email TEXT,
  phone TEXT,
  department TEXT NOT NULL, -- e.g., 'AE', 'AC', 'RD', 'QC', 'WH', 'Management'
  position TEXT, -- e.g., 'Senior AE', 'Supervisor'
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Index for searching and filtering
CREATE INDEX IF NOT EXISTS idx_employees_dept ON public.employees(department);
CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(status);

-- Enable RLS
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

-- Policy: All authenticated users can read (SELECT) the employees list (so they can see the dropdowns)
CREATE POLICY "All authenticated can read employees" 
ON public.employees FOR SELECT 
USING (auth.role() = 'authenticated');

-- Policy: Only Admins can insert, update, or delete
CREATE POLICY "Admin can insert employees" 
ON public.employees FOR INSERT 
WITH CHECK (public.get_my_role() = 'admin');

CREATE POLICY "Admin can update employees" 
ON public.employees FOR UPDATE 
USING (public.get_my_role() = 'admin');

CREATE POLICY "Admin can delete employees" 
ON public.employees FOR DELETE 
USING (public.get_my_role() = 'admin');

-- Optional: Add to Realtime
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.employees;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;
