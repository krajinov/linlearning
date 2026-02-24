-- =====================================================
-- FORM SUBMISSIONS TABLE (RATE LIMITING)
-- =====================================================
-- Run this in the Supabase SQL editor after setup-database.sql
-- Used by the submit-lead edge function to enforce IP-based rate limits.

CREATE TABLE IF NOT EXISTS form_submissions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  ip_address TEXT NOT NULL,
  submitted_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Index for fast "count by IP in last hour" queries
CREATE INDEX IF NOT EXISTS idx_form_submissions_ip_submitted
  ON form_submissions (ip_address, submitted_at DESC);

-- Optional: restrict access to service role only (edge function uses service role)
ALTER TABLE form_submissions ENABLE ROW LEVEL SECURITY;

-- No policies: only service role can read/write (anon/authenticated get no access)
-- Edge function uses SUPABASE_SERVICE_ROLE_KEY to insert and count.

COMMENT ON TABLE form_submissions IS 'Tracks form submissions per IP for rate limiting (e.g. 5 per hour).';
