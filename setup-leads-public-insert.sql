-- Allow public (anonymous) lead form submissions to insert into leads.
-- Run this in Supabase SQL Editor if onboarding/lead form submissions are not saved.
-- (RLS was only allowing authenticated users; this adds INSERT for anon.)

DROP POLICY IF EXISTS "leads_public_insert" ON leads;
CREATE POLICY "leads_public_insert" ON leads
  FOR INSERT WITH CHECK (true);
