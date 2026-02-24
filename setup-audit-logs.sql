-- =====================================================
-- AUDIT LOGS TABLE (super admin only)
-- =====================================================
-- Run this in the Supabase SQL editor after setup-database.sql
-- Records event_time, user_id, role, action, table_name, lead_id, ip_address, user_agent

-- =====================================================
-- 1. CREATE TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_time TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  ip_address TEXT,
  user_agent TEXT
);

-- Optional: index for super admin queries (filter by time and lead)
CREATE INDEX IF NOT EXISTS idx_audit_logs_event_time ON audit_logs (event_time DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_lead_id ON audit_logs (lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs (user_id) WHERE user_id IS NOT NULL;

COMMENT ON TABLE audit_logs IS 'Append-only audit trail; visible only to super_admin.';

-- =====================================================
-- 2. ENABLE ROW LEVEL SECURITY
-- =====================================================

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 3. RLS POLICIES
-- =====================================================

-- Only super_admin can read audit logs
DROP POLICY IF EXISTS "audit_logs_super_admin_select" ON audit_logs;
CREATE POLICY "audit_logs_super_admin_select" ON audit_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM users u
      JOIN roles r ON r.id = u.role_id
      WHERE u.user_id = auth.uid()
        AND r.name = 'super_admin'
    )
  );

-- Authenticated users can insert (app writes one row per audited action)
DROP POLICY IF EXISTS "audit_logs_authenticated_insert" ON audit_logs;
CREATE POLICY "audit_logs_authenticated_insert" ON audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- No UPDATE/DELETE for authenticated: audit is append-only (only service role can modify if needed)
