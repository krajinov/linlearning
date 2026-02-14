import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const hasValidEnv =
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl.startsWith("https://") &&
  supabaseUrl !== "your_supabase_project_url";

// Create Supabase client (use placeholder if env missing so app still loads)
let supabase: SupabaseClient;
try {
  supabase = createClient(
    hasValidEnv ? supabaseUrl : "https://placeholder.supabase.co",
    hasValidEnv ? supabaseAnonKey : "placeholder-anon-key"
  );
} catch {
  supabase = createClient("https://placeholder.supabase.co", "placeholder-anon-key");
}
export { supabase };

/** True when .env has real Supabase URL/key (not placeholder). Use to skip or warn on insert. */
export const isSupabaseConfigured = !!hasValidEnv;

// Database types for TypeScript
export interface Lead {
  id: string;
  created_at: string;
  name: string;
  email: string;
  phone?: string;
  source: string;
  interest: string;
  notes?: string;
  assigned_to?: string;
}

export type LeadInsert = Omit<Lead, "id" | "created_at">;
