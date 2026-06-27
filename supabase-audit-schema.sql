-- =============================================
-- Audit Log Schema for Scent & Sense Tracking
-- วิธีใช้: ไปที่ Supabase Dashboard > SQL Editor > กด New Query > วาง SQL นี้ > กด Run
-- =============================================

-- สร้างตาราง audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'DELETE', 'IMPORT', 'BULK_DELETE', 'SHIFT', 'COVERAGE')),
  table_name TEXT NOT NULL CHECK (table_name IN ('products', 'forecasts', 'purchase_orders')),
  record_id TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for fast queries
CREATE INDEX idx_audit_user ON audit_logs(user_id);
CREATE INDEX idx_audit_table ON audit_logs(table_name);
CREATE INDEX idx_audit_action ON audit_logs(action);
CREATE INDEX idx_audit_created ON audit_logs(created_at DESC);

-- RLS
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Authenticated users can read all audit logs
CREATE POLICY "Authenticated read audit logs" ON audit_logs
  FOR SELECT USING (auth.role() = 'authenticated');

-- Authenticated users can insert (write their own actions)
CREATE POLICY "Authenticated write audit logs" ON audit_logs
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Nobody can update or delete audit logs (immutable log)
