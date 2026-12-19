import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  CODE_RE,
  MAX_AUTO,
  MAX_BATCH,
  MAX_IMPORT,
  STATUSES,
  clampPageSize,
  extractFromText,
  referralUrl,
  shouldNotify,
  validDiscordWebhook,
  type LinkStatus,
} from "./referral";
import { checkEmbed, checkUrl, postDiscord, readWebhook, writeWebhook } from "./yamii.server";

type Db = SupabaseClient<Database>;

function fail(scope: string, error: { message: string }): never {
  console.error(scope, error.message);
  throw new Error("Une erreur est survenue. Réessayez.");
}

async function logActivity(db: Db, eventType: string, description: string, result?: string) {
  const { error } = await db
    .from("activity")
    .insert({ event_type: eventType, description, result: result ?? null });
  if (error) console.error("logActivity", error.message);
}

const DEFAULT_SETTINGS = {
  discord_enabled: false,
  notify_on_invalid: true,
  notify_on_unknown: false,
  notify_on_error: true,
  page_size: 50,
};

async function readSettings(db: Db) {
  const { data, error } = await db
    .from("user_settings")
    .select("discord_enabled, notify_on_invalid, notify_on_unknown, notify_on_error, page_size")
    .maybeSingle();
  if (error) fail("readSettings", error);
  return data ?? DEFAULT_SETTINGS;
}

function asStatus(value: string): LinkStatus {
  return (STATUSES as readonly string[]).includes(value) ? (value as LinkStatus) : "PENDING";
}

// ── Stats ───────────────────────────────────────────────

const statsSchema = z.object({
  total: z.number(),
  valid: z.number(),
  invalid: z.number(),
  unknown: z.number(),
  pending: z.number(),
  error: z.number(),
  last_check: z.string().nullable(),
  activity_count: z.number(),
});

export const getStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("get_link_stats");
    if (error) fail("getStats", error);
    return statsSchema.parse(data);
  });

// ── Links ───────────────────────────────────────────────

const SORTS = [
  "added_desc",
  "added_asc",
  "checked_desc",
  "checked_asc",
  "code_asc",
  "status",
] as const;

const listLinksInput = z.object({
  status: z.string().optional(),
  q: z.string().max(200).optional(),
  sort: z.enum(SORTS).optional(),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(1000).default(50),
});

export const listLinks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => listLinksInput.parse(d))
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("links")
      .select("id, code, url, status, detail, added_at, checked_at");
    const status = (data.status ?? "").toUpperCase();
    if (status && status !== "ALL") query = query.eq("status", status);
    // Keep only characters a code or URL can hold, so the text is safe inside the filter.
    const q = (data.q ?? "").replace(/[^A-Za-z0-9:/.?=&-]/g, "");
    if (q) query = query.or(`code.ilike.%${q}%,url.ilike.%${q}%`);
    switch (data.sort ?? "added_desc") {
      case "added_asc":
        query = query.order("id", { ascending: true });
        break;
      case "checked_desc":
        query = query
          .order("checked_at", { ascending: false, nullsFirst: false })
          .order("id", { ascending: false });
        break;
      case "checked_asc":
        query = query
          .order("checked_at", { ascending: true, nullsFirst: false })
          .order("id", { ascending: true });
        break;
      case "code_asc":
        query = query.order("code", { ascending: true }).order("id", { ascending: true });
        break;
      case "status":
        query = query.order("status", { ascending: true }).order("id", { ascending: false });
        break;
      default:
        query = query.order("id", { ascending: false });
    }
    const { data: rows, error } = await query.range(data.offset, data.offset + data.limit - 1);
    if (error) fail("listLinks", error);
    return rows.map((r) => ({ ...r, status: asStatus(r.status) }));
  });

export const importLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().max(200_000) }).parse(d))
  .handler(async ({ data, context }) => {
    const pairs = extractFromText(data.text).slice(0, MAX_IMPORT);
    if (!pairs.length) throw new Error("Aucun lien ou code valide détecté.");
    const { data: inserted, error } = await context.supabase
      .from("links")
      .upsert(
        pairs.map((p) => ({ code: p.code, url: p.url, user_id: context.userId })),
        { onConflict: "user_id,code", ignoreDuplicates: true },
      )
      .select("id");
    if (error) fail("importLinks", error);
    const added = inserted.length;
    const duplicates = pairs.length - added;
    if (added) {
      await logActivity(
        context.supabase,
        "IMPORT",
        `${added} lien(s) ajouté(s)`,
        `duplicates=${duplicates}`,
      );
    }
    return { added, duplicates };
  });

const idInput = z.object({ id: z.number().int().positive() });

export const deleteLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: removed, error } = await context.supabase
      .from("links")
      .delete()
      .eq("id", data.id)
      .select("code");
    if (error) fail("deleteLink", error);
    const row = removed[0];
    if (!row) throw new Error("Lien introuvable");
    await logActivity(context.supabase, "DELETE", `Lien ${row.code} supprimé`);
    return { ok: true };
  });

export const clearLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ confirm: z.literal("DELETE_ALL") }).parse(d))
  .handler(async ({ context }) => {
    const { count, error } = await context.supabase
      .from("links")
      .delete({ count: "exact" })
      .eq("user_id", context.userId);
    if (error) fail("clearLinks", error);
    await logActivity(context.supabase, "CLEAR", `${count ?? 0} lien(s) supprimé(s)`);
    return { deleted: count ?? 0 };
  });

export const resetAll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ confirm: z.literal("RESET_ALL") }).parse(d))
  .handler(async ({ context }) => {
    const links = await context.supabase.from("links").delete().eq("user_id", context.userId);
    if (links.error) fail("resetAll.links", links.error);
    const activity = await context.supabase.from("activity").delete().eq("user_id", context.userId);
    if (activity.error) fail("resetAll.activity", activity.error);
    await logActivity(context.supabase, "RESET", "Base de données réinitialisée");
    return { ok: true };
  });

// ── Verification ────────────────────────────────────────

export const getPendingIds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        afterId: z.number().int().min(0).default(0),
        limit: z.number().int().min(1).max(MAX_AUTO).default(MAX_BATCH),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("links")
      .select("id")
      .in("status", ["PENDING", "ERROR"])
      .gt("id", data.afterId)
      .order("id", { ascending: true })
      .limit(data.limit);
    if (error) fail("getPendingIds", error);
    return rows.map((r) => r.id);
  });

export const markLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.number().int().positive(), valid: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    // Only a person can confirm a link: the checker itself never returns VALID.
    const status = data.valid ? "VALID" : "UNKNOWN";
    const { data: rows, error } = await context.supabase
      .from("links")
      .update({ status, detail: data.valid ? "Confirmé manuellement." : "Confirmation retirée." })
      .eq("id", data.id)
      .select("code");
    if (error) fail("markLink", error);
    const row = rows[0];
    if (!row) throw new Error("Lien introuvable");
    await logActivity(context.supabase, "MARK", `${row.code} → ${status}`);
    return { ok: true };
  });

export const checkLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: link, error } = await db
      .from("links")
      .select("id, code")
      .eq("id", data.id)
      .maybeSingle();
    if (error) fail("checkLink", error);
    if (!link) throw new Error("Lien introuvable");

    // The address is always rebuilt from the code, so only claude.ai is ever fetched.
    const url = referralUrl(link.code);
    const outcome = CODE_RE.test(link.code)
      ? await checkUrl(url)
      : ({ status: "ERROR", detail: "Code de parrainage invalide." } as const);
    const checkedAt = new Date().toISOString();

    const update = await db
      .from("links")
      .update({ status: outcome.status, detail: outcome.detail, checked_at: checkedAt, url })
      .eq("id", link.id);
    if (update.error) fail("checkLink.update", update.error);
    await logActivity(db, "CHECK", `${link.code} → ${outcome.status}`, outcome.detail);

    const settings = await readSettings(db);
    if (settings.discord_enabled && shouldNotify(outcome.status, settings)) {
      const webhook = await readWebhook(context.userId);
      if (webhook && validDiscordWebhook(webhook)) {
        await postDiscord(
          webhook,
          checkEmbed({ code: link.code, url }, outcome.status, outcome.detail, checkedAt),
        );
      }
    }

    return {
      id: link.id,
      code: link.code,
      url,
      status: outcome.status,
      detail: outcome.detail,
      checked_at: checkedAt,
    };
  });

// ── Activity ────────────────────────────────────────────

const activityInput = z.object({
  type: z.string().max(40).optional(),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(1000).default(80),
});

export const listActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => activityInput.parse(d))
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("activity")
      .select("id, event_type, description, result, created_at");
    const type = (data.type ?? "").toUpperCase();
    if (type && type !== "ALL") query = query.eq("event_type", type);
    const { data: rows, error } = await query
      .order("id", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (error) fail("listActivity", error);
    return rows;
  });

// ── Settings / Discord ──────────────────────────────────

export const getSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const settings = await readSettings(context.supabase);
    const webhook = await readWebhook(context.userId);
    // The webhook itself is never returned.
    return { ...settings, discord_configured: Boolean(webhook) };
  });

const settingsInput = z.object({
  page_size: z.number().optional(),
  notify_on_invalid: z.boolean().optional(),
  notify_on_unknown: z.boolean().optional(),
  notify_on_error: z.boolean().optional(),
});

function prefsPatch(data: z.infer<typeof settingsInput>) {
  return {
    ...(data.page_size !== undefined ? { page_size: clampPageSize(data.page_size) } : {}),
    ...(data.notify_on_invalid !== undefined ? { notify_on_invalid: data.notify_on_invalid } : {}),
    ...(data.notify_on_unknown !== undefined ? { notify_on_unknown: data.notify_on_unknown } : {}),
    ...(data.notify_on_error !== undefined ? { notify_on_error: data.notify_on_error } : {}),
  };
}

export const updateSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => settingsInput.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("user_settings")
      .upsert(
        { user_id: context.userId, ...prefsPatch(data), updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    if (error) fail("updateSettings", error);
    return { ok: true };
  });

const discordInput = settingsInput.extend({
  webhook: z.string().max(500).optional(),
  enabled: z.boolean().optional(),
  clear: z.boolean().optional(),
});

export const setDiscord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => discordInput.parse(d))
  .handler(async ({ data, context }) => {
    const current = await readSettings(context.supabase);
    let configured = Boolean(await readWebhook(context.userId));
    let enabled = data.enabled ?? current.discord_enabled;

    const webhook = (data.webhook ?? "").trim();
    if (webhook) {
      if (!validDiscordWebhook(webhook)) {
        throw new Error(
          "URL webhook invalide. Utilisez une URL officielle discord.com/api/webhooks/...",
        );
      }
      await writeWebhook(context.userId, webhook);
      configured = true;
    }
    if (data.clear) {
      await writeWebhook(context.userId, null);
      configured = false;
      enabled = false;
    }
    if (enabled && !configured) throw new Error("Ajoutez d'abord un webhook Discord valide.");

    const { error } = await context.supabase.from("user_settings").upsert(
      {
        user_id: context.userId,
        discord_enabled: enabled,
        ...prefsPatch(data),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) fail("setDiscord", error);
    await logActivity(context.supabase, "SETTINGS", "Configuration Discord mise à jour");
    return { discord_enabled: enabled, discord_configured: configured };
  });

export const testDiscord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const webhook = await readWebhook(context.userId);
    if (!webhook || !validDiscordWebhook(webhook)) {
      throw new Error("Aucun webhook valide enregistré.");
    }
    const ok = await postDiscord(webhook, {
      username: "YAMII",
      content: "`YAMII V4` · Test de connexion Discord réussi.",
      allowed_mentions: { parse: [] },
    });
    if (!ok) throw new Error("Discord a refusé le test. Vérifiez le webhook.");
    await logActivity(context.supabase, "DISCORD", "Test de notification réussi");
    return { ok: true };
  });
