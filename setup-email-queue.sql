-- =====================================================
-- EMAIL QUEUE TABLE
-- =====================================================
-- Run this in the Supabase SQL editor.
-- processEmailQueue (Edge Function) fetches up to 10 pending rows and sends via email API.

CREATE TABLE IF NOT EXISTS email_queue (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_text TEXT,
  body_html TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  sent_at TIMESTAMPTZ,
  error_message TEXT
);

-- Index for processEmailQueue: fetch oldest pending, limit 10
CREATE INDEX IF NOT EXISTS idx_email_queue_status_created
  ON email_queue (created_at)
  WHERE status = 'pending';

ALTER TABLE email_queue ENABLE ROW LEVEL SECURITY;

-- Only service role (Edge Function) can read/update; authenticated users can insert (e.g. from app/dashboard).
CREATE POLICY "email_queue_authenticated_insert" ON email_queue
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "email_queue_service_all" ON email_queue
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE email_queue IS 'Outgoing emails queued for batch sending (e.g. 10 per run via processEmailQueue).';

-- Claim up to 10 pending rows for processing (avoids double-processing when multiple workers run).
CREATE OR REPLACE FUNCTION claim_email_queue_batch(max_count int DEFAULT 10)
RETURNS SETOF email_queue
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  UPDATE email_queue eq
  SET status = 'processing'
  WHERE eq.id IN (
    SELECT id FROM email_queue
    WHERE status = 'pending'
    ORDER BY created_at
    LIMIT max_count
    FOR UPDATE SKIP LOCKED
  )
  RETURNING *;
END;
$$;
