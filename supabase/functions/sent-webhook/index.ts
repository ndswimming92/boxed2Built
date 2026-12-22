import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

/**
 * Receives webhook events from Sent (sent.dm): message delivery status,
 * inbound replies, STOP/START/HELP keywords, channel (10DLC / WhatsApp)
 * registration updates, and template reviews.
 *
 * Runs with verify_jwt = false: Sent sends no Supabase token. Every request is
 * authenticated by Sent's HMAC signature instead. Secrets (the whsec_... value
 * from the webhook's page in the Sent dashboard) are read from
 * SENT_WEBHOOK_SECRET_V2 (v2 webhook) and SENT_WEBHOOK_SECRET (v1 webhook);
 * a delivery passes if it matches either, so both can run during the switch.
 *
 * Headers: v2 webhooks send webhook-id / webhook-timestamp / webhook-signature;
 * v1 sent the same names with an x- prefix. Both are accepted.
 *
 * Signature: webhook-signature = "v1," + base64(HMAC-SHA256(
 *   base64decode(secret without "whsec_"),
 *   `${webhook-id}.${webhook-timestamp}.${rawBody}`))
 *
 * Every event is stored once in sent_events, keyed on the event id header
 * (identical on each retry). contact.opt_out / contact.opt_in also update
 * sms_contact_status, ignoring signals older than the stored one.
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MAX_AGE_SECONDS = 300;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Reads a webhook header in its v2 form (webhook-*) or its v1 form (x-webhook-*). */
function hdr(req: Request, name: string): string | null {
  return req.headers.get(`webhook-${name}`) ?? req.headers.get(`x-webhook-${name}`);
}

async function expectedSignature(secret: string, signedContent: string): Promise<string | null> {
  let keyBytes: Uint8Array<ArrayBuffer>;
  try {
    keyBytes = Uint8Array.from(atob(secret.trim().replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  } catch {
    console.error("[sent-webhook] a webhook secret is not valid base64 after the whsec_ prefix");
    return null;
  }
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedContent));
  return `v1,${btoa(String.fromCharCode(...new Uint8Array(mac)))}`;
}

async function verifySignature(req: Request, rawBody: string): Promise<boolean> {
  const secrets = [Deno.env.get("SENT_WEBHOOK_SECRET_V2"), Deno.env.get("SENT_WEBHOOK_SECRET")]
    .filter((s): s is string => !!s && !!s.trim());
  if (secrets.length === 0) {
    console.error("[sent-webhook] neither SENT_WEBHOOK_SECRET_V2 nor SENT_WEBHOOK_SECRET is set");
    return false;
  }

  const webhookId = hdr(req, "id");
  const timestamp = hdr(req, "timestamp");
  const signature = hdr(req, "signature");
  if (!webhookId || !timestamp || !signature) return false;

  // Reject stale or far-future deliveries so a captured request can't be replayed.
  // Sent signs each retry when it is sent, so retries still pass this window.
  const ageSeconds = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(ageSeconds) || ageSeconds > MAX_AGE_SECONDS) return false;

  const signedContent = `${webhookId}.${timestamp}.${rawBody}`;
  // The signature header may hold a space-separated list (sent during secret rotation).
  const sent = signature.split(" ").map((sig) => sig.trim()).filter(Boolean);
  for (const secret of secrets) {
    const expected = await expectedSignature(secret, signedContent);
    if (expected && sent.some((sig) => timingSafeEqual(sig, expected))) return true;
  }
  return false;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

function toIso(v: unknown): string {
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString();
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const rawBody = await req.text();
    if (!(await verifySignature(req, rawBody))) return json({ error: "Invalid signature" }, 401);

    let event: Record<string, unknown>;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    const p = (event.payload ?? {}) as Record<string, unknown>;
    const field = str(event.field) ?? "unknown";
    // Template events for statuses Sent has no sub-type for omit `event`.
    const eventType = str(event.event) ?? str(hdr(req, "event-type")) ?? field;
    const eventId =
      str(hdr(req, "event-id")) ?? str(hdr(req, "id")) ?? `${eventType}:${str(p.message_id) ?? ""}:${str(event.timestamp) ?? ""}`;
    const occurredAt = toIso(event.timestamp);

    // Who's who differs by family: message.received names the customer as
    // inbound_number; outbound status events name them as outbound_number;
    // contact events use from (customer) / to (our number).
    let contactPhone: string | null = null;
    let ourNumber: string | null = null;
    let body: string | null = null;
    let status: string | null = null;

    if (field === "message" && eventType === "message.received") {
      contactPhone = str(p.inbound_number);
      ourNumber = str(p.outbound_number);
      body = str(p.text);
      status = "RECEIVED";
    } else if (field === "message") {
      contactPhone = str(p.outbound_number);
      body = str(p.body);
      status = str(p.message_status);
    } else if (field === "contact") {
      contactPhone = str(p.from);
      ourNumber = str(p.to);
      body = str(p.text);
      status = typeof p.opt_out === "boolean" ? (p.opt_out ? "OPTED_OUT" : "OPTED_IN") : null;
    } else if (field === "channel") {
      ourNumber = str(p.sender_value);
      status = str(p.status);
    } else if (field === "templates") {
      status = str(p.status);
    } else if (field === "call") {
      ourNumber = str(p.number);
    }

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { error: insertError } = await admin.from("sent_events").insert({
      sent_event_id: eventId,
      field,
      event_type: eventType,
      message_id: str(p.message_id),
      contact_phone: contactPhone,
      our_number: ourNumber,
      channel: str(p.channel),
      status,
      body,
      reason_code: str(p.reason_code),
      reason: str(p.reason),
      occurred_at: occurredAt,
      attempt: Number(hdr(req, "attempt")) || null,
      payload: event,
    });

    // 23505: already stored by an earlier attempt. Carry on rather than returning,
    // so a consent update that failed on that attempt still lands on this one
    // (the update below is idempotent).
    const duplicate = insertError?.code === "23505";
    if (insertError && !duplicate) throw insertError;

    // Keep current texting consent in sync with STOP / START.
    if ((eventType === "contact.opt_out" || eventType === "contact.opt_in") && contactPhone) {
      const { error: consentError } = await admin.rpc("apply_sms_consent_signal", {
        p_phone: contactPhone,
        p_opted_out: eventType === "contact.opt_out",
        p_event: eventType,
        p_keyword: str(p.text),
        p_signal_at: occurredAt,
      });
      if (consentError) throw consentError;
    }

    if (!duplicate && (eventType === "channel.rejected" || eventType === "channel.changes_requested")) {
      console.warn(`[sent-webhook] ${eventType} for ${str(p.channel)}: ${str(p.reason) ?? "no reason given"}`);
    }

    return json(duplicate ? { ok: true, duplicate: true } : { ok: true });
  } catch (err) {
    console.error("[sent-webhook] error:", err);
    // Non-2xx makes Sent retry with backoff.
    return json({ error: "Internal server error" }, 500);
  }
});
