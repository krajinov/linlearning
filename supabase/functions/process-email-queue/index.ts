// Process email queue: claim up to 10 pending entries and send via Resend client.
// Set RESEND_API_KEY in Supabase Edge Function secrets. Optional: FROM_EMAIL.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "npm:resend@4.0.0";

const BATCH_SIZE = 10;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type QueueRow = {
  id: string;
  to_email: string;
  subject: string;
  body_text: string | null;
  body_html: string | null;
  status: string;
  created_at: string;
  sent_at: string | null;
  error_message: string | null;
};

/** HTML email template: wraps subject and body for consistent layout. */
function emailTemplate(subject: string, bodyHtml: string, bodyText: string): { html: string; text: string } {
  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.5; max-width: 600px; margin: 0 auto; padding: 1rem;">
  <div style="margin-bottom: 1rem; font-size: 0.875rem; color: #64748b;">${escapeHtml(subject)}</div>
  <div>${bodyHtml || escapeHtml(bodyText) || "(No content)"}</div>
  <hr style="margin-top: 1.5rem; border: none; border-top: 1px solid #e2e8f0;">
  <p style="font-size: 0.75rem; color: #94a3b8;">This message was sent from your request form.</p>
</body>
</html>`.trim();
  return { html, text: bodyText || "(No content)" };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sendViaResend(
  row: QueueRow,
  resend: Resend,
  fromEmail: string
): Promise<{ ok: boolean; error?: string }> {
  const { html, text } = emailTemplate(
    row.subject,
    row.body_html ?? "",
    row.body_text ?? ""
  );
  const { error } = await resend.emails.send({
    from: fromEmail,
    to: row.to_email,
    subject: row.subject,
    html,
    text,
  });
  if (error) return { ok: false, error: String(error) };
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const apiKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("FROM_EMAIL") ?? "onboarding@resend.dev";

  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "RESEND_API_KEY not configured" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    const { data: rows, error: rpcError } = await supabase.rpc("claim_email_queue_batch", {
      max_count: BATCH_SIZE,
    });

    if (rpcError) {
      console.error("claim_email_queue_batch failed:", rpcError);
      return new Response(
        JSON.stringify({ error: rpcError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const batch = (rows ?? []) as QueueRow[];
    const now = new Date().toISOString();
    let sent = 0;
    let failed = 0;

    const resend = new Resend(apiKey);
    for (const row of batch) {
      const result = await sendViaResend(row, resend, fromEmail);
      if (result.ok) {
        await supabase
          .from("email_queue")
          .update({ status: "sent", sent_at: now, error_message: null })
          .eq("id", row.id);
        sent++;
      } else {
        await supabase
          .from("email_queue")
          .update({ status: "failed", sent_at: null, error_message: result.error })
          .eq("id", row.id);
        failed++;
      }
    }

    return new Response(
      JSON.stringify({
        processed: batch.length,
        sent,
        failed,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("process-email-queue error:", e);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
