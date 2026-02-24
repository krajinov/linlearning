-- =====================================================
-- LEADS: phone_hash, email_hash + RLS (super_admin raw, sub_admin hashed only)
-- =====================================================
-- Requires: pgcrypto (run CREATE EXTENSION IF NOT EXISTS pgcrypto; if not already)
-- Run after setup-database.sql

-- =====================================================
-- 1. EXTENSION (if not already created)
-- =====================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =====================================================
-- 2. ADD COLUMNS TO LEADS
-- =====================================================
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS phone_hash TEXT,
  ADD COLUMN IF NOT EXISTS email_hash TEXT,
  ADD COLUMN IF NOT EXISTS email_display TEXT,
  ADD COLUMN IF NOT EXISTS phone_display TEXT;

-- =====================================================
-- 3. TRIGGER: AUTO-POPULATE HASHES + MASKED DISPLAY ON INSERT/UPDATE
-- =====================================================
CREATE OR REPLACE FUNCTION leads_set_hashes()
RETURNS TRIGGER AS $$
BEGIN
  NEW.phone_hash := encode(digest(COALESCE(NEW.phone, ''), 'sha256'), 'hex');
  NEW.email_hash := encode(digest(COALESCE(NEW.email, ''), 'sha256'), 'hex');
  -- Masked display for sub_admin: e.g. ne***@gmail.com, 434***2323
  IF NEW.email IS NOT NULL AND length(trim(NEW.email)) > 0 THEN
    IF position('@' in NEW.email) > 0 THEN
      NEW.email_display := left(NEW.email, 2) || '***' || substring(NEW.email from position('@' in NEW.email));
    ELSE
      NEW.email_display := left(NEW.email, 2) || '***';
    END IF;
  ELSE
    NEW.email_display := NULL;
  END IF;
  IF NEW.phone IS NOT NULL AND length(trim(NEW.phone)) > 0 THEN
    IF length(NEW.phone) <= 7 THEN
      NEW.phone_display := left(NEW.phone, 1) || '***' || right(NEW.phone, 1);
    ELSE
      NEW.phone_display := left(NEW.phone, 3) || '***' || right(NEW.phone, 4);
    END IF;
  ELSE
    NEW.phone_display := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS leads_trigger_set_hashes ON leads;
DROP TRIGGER IF EXISTS leads_trigger_set_hashes_full ON leads;
CREATE TRIGGER leads_trigger_set_hashes
  BEFORE INSERT OR UPDATE ON leads
  FOR EACH ROW
  EXECUTE FUNCTION leads_set_hashes();

-- =====================================================
-- 4. BACKFILL EXISTING ROWS (hashes + masked display)
-- =====================================================
UPDATE leads
SET
  phone_hash = encode(digest(COALESCE(phone, ''), 'sha256'), 'hex'),
  email_hash = encode(digest(COALESCE(email, ''), 'sha256'), 'hex'),
  email_display = CASE
    WHEN email IS NOT NULL AND length(trim(email)) > 0 AND position('@' in email) > 0
    THEN left(email, 2) || '***' || substring(email from position('@' in email))
    WHEN email IS NOT NULL AND length(trim(email)) > 0 THEN left(email, 2) || '***'
    ELSE NULL
  END,
  phone_display = CASE
    WHEN phone IS NOT NULL AND length(trim(phone)) > 0 AND length(phone) <= 7
    THEN left(phone, 1) || '***' || right(phone, 1)
    WHEN phone IS NOT NULL AND length(trim(phone)) > 0
    THEN left(phone, 3) || '***' || right(phone, 4)
    ELSE NULL
  END
WHERE phone_hash IS NULL OR email_hash IS NULL OR email_display IS NULL OR phone_display IS NULL;

-- =====================================================
-- 5. VIEW FOR SUB_ADMIN (masked email_display, phone_display; no raw email/phone)
-- =====================================================
DROP VIEW IF EXISTS leads_limited;
CREATE VIEW leads_limited AS
SELECT
  id,
  created_at,
  name,
  email_display,
  phone_display,
  phone_hash,
  email_hash,
  source,
  interest,
  notes,
  assigned_to
FROM leads
WHERE assigned_to = (SELECT id FROM users WHERE user_id = auth.uid());

-- =====================================================
-- 6. RLS ON LEADS: SUPER_ADMIN SEES FULL; SUB_ADMIN CANNOT SELECT
-- =====================================================
DROP POLICY IF EXISTS "authenticated_access_leads" ON leads;
DROP POLICY IF EXISTS "leads_super_admin_all" ON leads;
DROP POLICY IF EXISTS "leads_sub_admin_insert" ON leads;
DROP POLICY IF EXISTS "leads_sub_admin_update_own" ON leads;

-- Super admin: full access (SELECT, INSERT, UPDATE, DELETE)
CREATE POLICY "leads_super_admin_all" ON leads
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM users u
      JOIN roles r ON r.id = u.role_id
      WHERE u.user_id = auth.uid() AND r.name = 'super_admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM users u
      JOIN roles r ON r.id = u.role_id
      WHERE u.user_id = auth.uid() AND r.name = 'super_admin'
    )
  );

-- Sub admin: can only INSERT (e.g. creating leads) and UPDATE/DELETE their assigned leads (no SELECT — they use the view)
CREATE POLICY "leads_sub_admin_insert" ON leads
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM users u
      JOIN roles r ON r.id = u.role_id
      WHERE u.user_id = auth.uid() AND r.name = 'sub_admin'
    )
  );

CREATE POLICY "leads_sub_admin_update_own" ON leads
  FOR UPDATE
  TO authenticated
  USING (
    assigned_to = (SELECT id FROM users WHERE user_id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM users u
      JOIN roles r ON r.id = u.role_id
      WHERE u.user_id = auth.uid() AND r.name = 'sub_admin'
    )
  )
  WITH CHECK (true);

-- Public (anon) insert for lead form — keep as is
-- leads_public_insert already exists

-- =====================================================
-- 7. VIEW ACCESS
-- =====================================================
-- leads_limited runs with definer rights and filters by assigned_to = current user;
-- sub_admin queries this view to see only their leads (hashed columns only).
GRANT SELECT ON leads_limited TO authenticated;