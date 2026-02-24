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
  user_agent?: string;
  /** Populated by DB trigger; only exposed to sub_admin (via leads_limited view). */
  phone_hash?: string;
  /** Populated by DB trigger; only exposed to sub_admin (via leads_limited view). */
  email_hash?: string;
  /** Masked for sub_admin display, e.g. ne***@gmail.com */
  email_display?: string;
  /** Masked for sub_admin display, e.g. 434***2323 */
  phone_display?: string;
}

export type LeadInsert = Omit<Lead, "id" | "created_at">;

// Audit logs (visible only to super_admin; app inserts, super_admin reads)
export interface AuditLog {
  id: string;
  event_time: string;
  user_id: string | null;
  role: string;
  action: string;
  table_name: string;
  lead_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
}

export type AuditLogInsert = Omit<AuditLog, "id"> & {
  event_time?: string;
};

// Email queue: insert to queue; processEmailQueue (Edge Function) sends in batches of 10.
export interface EmailQueue {
  id: string;
  to_email: string;
  subject: string;
  body_text: string | null;
  body_html: string | null;
  status: "pending" | "processing" | "sent" | "failed";
  created_at: string;
  sent_at: string | null;
  error_message: string | null;
}

export type EmailQueueInsert = Omit<EmailQueue, "id" | "created_at" | "sent_at" | "error_message"> & {
  status?: "pending";
};

/** Queue an email for sending. Processed in batches of 10 by the process-email-queue Edge Function. Requires authenticated user (RLS). */
export async function queueEmail(params: {
  to_email: string;
  subject: string;
  body_text?: string | null;
  body_html?: string | null;
}): Promise<{ error?: string }> {
  if (!isSupabaseConfigured) return { error: "Supabase not configured" };
  const { error } = await supabase.from("email_queue").insert({
    to_email: params.to_email,
    subject: params.subject,
    body_text: params.body_text ?? null,
    body_html: params.body_html ?? null,
    status: "pending",
  });
  if (error) return { error: error.message };
  return {};
}

/** Submit a lead via the rate-limited edge function (5 submissions per IP per hour). Returns leadId on success so the client can trigger the confirmation email. */
export async function submitLeadWithRateLimit(
  data: LeadInsert & Record<string, unknown>
): Promise<{ error?: string; leadId?: string }> {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) {
    return { error: "Supabase not configured" };
  }
  const url = `${supabaseUrl}/functions/v1/submit-lead`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${supabaseAnonKey}`,
      apikey: supabaseAnonKey,
    },
    body: JSON.stringify(data),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (json?.error as string) ||
      (res.status === 429
        ? "Too many submissions. Please try again later."
        : "Submission failed.");
    return { error: message };
  }
  return { leadId: json.leadId ?? undefined };
}

/** Trigger the send-confirmation-email Edge Function for a lead. Call after submit-lead succeeds. */
export async function sendLeadConfirmationEmail(leadId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) return;
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/send-confirmation-email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${supabaseAnonKey}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({ leadId }),
    });
    if (!res.ok) {
      console.warn("send-confirmation-email failed:", res.status, await res.text());
    }
  } catch (e) {
    console.warn("send-confirmation-email error:", e);
  }
}

/** Send a follow-up email to a lead using a template (e.g. Welcome, Check-In). POSTs to send-lead edge function. */
export async function submitFollowUp(
  leadId: string,
  template: string
): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) {
    return { error: "Supabase not configured" };
  }
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/send-lead`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${supabaseAnonKey}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({ leadId, template }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = (json?.error as string) || "Failed to send follow-up";
      return { error: message };
    }
    return {};
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to send follow-up";
    return { error: message };
  }
}

/** Log an audit event. Fire-and-forget; failures are logged to console only. */
export async function logAuditEvent(params: {
  user_id: string | null;
  role: string;
  action: string;
  table_name: string;
  lead_id?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
}): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const { error } = await supabase.from("audit_logs").insert({
      user_id: params.user_id,
      role: params.role,
      action: params.action,
      table_name: params.table_name,
      lead_id: params.lead_id ?? null,
      ip_address: params.ip_address ?? null,
      user_agent: params.user_agent ?? null,
    });
    if (error) console.warn("Audit log insert failed:", error.message);
  } catch (e) {
    console.warn("Audit log insert failed:", e);
  }
}
