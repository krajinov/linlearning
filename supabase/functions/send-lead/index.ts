// Sends a follow-up email to a lead based on template (e.g. Welcome, Check-In).
// POST body: { leadId: string, template: string }
// Requires RESEND_API_KEY in Edge Function secrets. Optional: FROM_EMAIL.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RESEND_API = "https://api.resend.com/emails";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TEMPLATES: Record<string, { subject: string; getBody: (name: string) => string }> = {
  Welcome: {
    subject: "Welcome – we're glad to connect",
    getBody: (name) =>
      `Hi ${name},\n\nThanks for your interest. We're glad you reached out and look forward to connecting with you.\n\nBest regards`,
  },
  "Check-In": {
    subject: "Quick check-in",
    getBody: (name) =>
      `Hi ${name},\n\nJust checking in to see if you have any questions or if we can help with anything.\n\nBest regards`,
  },
};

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

  try {
    const body = await req.json();
    const leadId = body?.leadId ?? body?.lead_id;
    const template = (body?.template ?? "").trim();

    if (!leadId) {
      return new Response(
        JSON.stringify({ error: "Missing leadId in request body" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!template || !TEMPLATES[template]) {
      return new Response(
        JSON.stringify({
          error: "Invalid or missing template. Use one of: " + Object.keys(TEMPLATES).join(", "),
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: lead, error: leadError } = await supabase
      .from("leads")
      .select("email, name")
      .eq("id", leadId)
      .single();

    if (leadError || !lead) {
      console.error("Lead not found:", leadId, leadError?.message ?? "no data");
      return new Response(
        JSON.stringify({ error: "Lead not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!lead.email?.trim()) {
      return new Response(
        JSON.stringify({ error: "Lead has no email" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const name = lead.name ?? "there";
    const t = TEMPLATES[template];
    const text = t.getBody(name);
    const html = `<p>${text.replace(/\n/g, "</p><p>")}</p>`;

    const res = await fetch(RESEND_API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [lead.email],
        subject: t.subject,
        text,
        html,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("Resend API error:", res.status, err);
      return new Response(
        JSON.stringify({ error: "Failed to send email" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ status: "sent", template }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("send-lead error:", e);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
