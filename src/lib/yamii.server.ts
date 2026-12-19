import { classifyResponse, type CheckOutcome, type LinkStatus } from "./referral";

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; YAMII-Referral-Monitor/4.0)",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
};

export async function checkUrl(url: string): Promise<CheckOutcome> {
  try {
    const response = await fetch(url, {
      headers: HEADERS,
      redirect: "follow",
      signal: AbortSignal.timeout(18_000),
    });
    const body = await response.text();
    return classifyResponse(response.status, body);
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    if (name === "TimeoutError" || name === "AbortError") {
      return { status: "ERROR", detail: "Délai d'attente dépassé." };
    }
    return { status: "ERROR", detail: `Erreur réseau : ${name}.` };
  }
}

/** The webhook is a secret: it lives in a server-only table and never reaches the browser. */
export async function readWebhook(userId: string): Promise<string> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("discord_webhooks")
    .select("webhook")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("readWebhook", error.message);
    throw new Error("Impossible de lire la configuration Discord.");
  }
  return data?.webhook ?? "";
}

export async function writeWebhook(userId: string, webhook: string | null): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = webhook
    ? await supabaseAdmin
        .from("discord_webhooks")
        .upsert(
          { user_id: userId, webhook, updated_at: new Date().toISOString() },
          { onConflict: "user_id" },
        )
    : await supabaseAdmin.from("discord_webhooks").delete().eq("user_id", userId);
  if (error) {
    console.error("writeWebhook", error.message);
    throw new Error("Impossible d'enregistrer la configuration Discord.");
  }
}

export async function postDiscord(webhook: string, payload: unknown): Promise<boolean> {
  try {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

const COLORS: Record<LinkStatus, number> = {
  VALID: 0x4a7c59,
  INVALID: 0xa85a5a,
  UNKNOWN: 0x8a7a4a,
  ERROR: 0x6b6b6b,
  PENDING: 0x555555,
};

export function checkEmbed(
  link: { code: string; url: string },
  status: LinkStatus,
  detail: string,
  checkedAt: string,
) {
  return {
    username: "YAMII",
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: `CHECK · ${status}`,
        description: `\`${link.url}\``,
        color: COLORS[status],
        fields: [
          { name: "CODE", value: `\`${link.code}\``, inline: true },
          { name: "DETAIL", value: (detail || "—").slice(0, 900), inline: false },
        ],
        footer: { text: "YAMII V4 · Referral Monitor" },
        timestamp: checkedAt,
      },
    ],
  };
}
