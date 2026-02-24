-- =====================================================
-- SIGN-UP FIX: "Database error saving new user"
-- =====================================================
-- If sign-up shows "Authentication Error: Database error saving new user",
-- the trigger on auth.users may be failing. This script disables that trigger
-- so the app creates the user record from the client instead.
-- Run this in the Supabase SQL Editor, then try signing up again.

-- 1. Disable the trigger (user record will be created by the app after sign-up)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 2. Ensure new users can insert their own row in public.users (for client-side sign-up)
DROP POLICY IF EXISTS "users_insert_own_on_signup" ON users;
CREATE POLICY "users_insert_own_on_signup" ON users
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Optional: drop the function if you no longer need it (trigger is already dropped)
-- DROP FUNCTION IF EXISTS handle_new_user() CASCADE;
