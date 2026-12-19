// Rules for referral links: parsing, status classification and Discord checks.
// Client-safe: no secrets, no server-only imports.

export const STATUSES = ["PENDING", "VALID", "INVALID", "UNKNOWN", "ERROR"] as const;
export type LinkStatus = (typeof STATUSES)[number];

/** Most links checked in one batch run. */
export const MAX_BATCH = 15;
/** Most links one counted automatic run may cover. */
export const MAX_AUTO = 200;
/** Pause between two checks of a batch run. */
export const CHECK_DELAY_MS = 4000;
/** Most links accepted by one import. */
export const MAX_IMPORT = 300;

export const CODE_RE = /^[A-Za-z0-9]{8,12}$/;

const INVALID_PATTERNS = [
  "Ce lien de parrainage n'est plus valide.",
  "This referral link is no longer valid",
  "referral link is no longer valid",
  "lien de parrainage n'est plus valide",
];

export function referralUrl(code: string): string {
  return `https://claude.ai/referral/${code}?s=claude_ai`;
}

export interface ParsedLink {
  code: string;
  url: string;
}

/** Extracts unique referral codes from free text: full URLs first, then standalone codes. */
export function extractFromText(text: string): ParsedLink[] {
  const seen = new Set<string>();
  const results: ParsedLink[] = [];
  const add = (code: string | undefined) => {
    if (!code || seen.has(code)) return;
    seen.add(code);
    results.push({ code, url: referralUrl(code) });
  };
  const urlRe = /https?:\/\/(?:www\.)?claude\.ai\/referral\/([A-Za-z0-9]{8,12})(?:\?[^#\s]*)?/gi;
  for (const m of text.matchAll(urlRe)) add(m[1]);
  // A standalone code sits between separators (whitespace , ; |) or the text edges.
  const codeRe = /(?<![^\s,;|])([A-Za-z0-9]{8,12})(?![^\s,;|])/g;
  for (const m of text.matchAll(codeRe)) add(m[1]);
  return results;
}

export interface CheckOutcome {
  status: LinkStatus;
  detail: string;
}

/**
 * Decides a link's status from the page response.
 * VALID is never returned: an HTTP 200 alone proves nothing.
 * INVALID only when the official invalidity message is on the page.
 */
export function classifyResponse(httpStatus: number, body: string): CheckOutcome {
  const text = body.replace(/\s+/g, " ").toLowerCase();
  for (const pattern of INVALID_PATTERNS) {
    if (text.includes(pattern.toLowerCase())) {
      return { status: "INVALID", detail: "Message officiel d'invalidité détecté sur la page." };
    }
  }
  if (httpStatus === 401 || httpStatus === 403) {
    return { status: "ERROR", detail: `Accès refusé (HTTP ${httpStatus}). Vérification bloquée.` };
  }
  if (httpStatus === 429) {
    return { status: "ERROR", detail: "Limite de taux atteinte (HTTP 429). Réessayez plus tard." };
  }
  if (httpStatus >= 500) {
    return { status: "ERROR", detail: `Erreur serveur distant (HTTP ${httpStatus}).` };
  }
  if (httpStatus >= 400) {
    return { status: "ERROR", detail: `Réponse HTTP ${httpStatus}.` };
  }
  return {
    status: "UNKNOWN",
    detail: `Page accessible (HTTP ${httpStatus}). Aucune preuve explicite de validité ou d'invalidité.`,
  };
}

export function validDiscordWebhook(value: string): boolean {
  try {
    const parsed = new URL(value);
    const hostOk = parsed.hostname === "discord.com" || parsed.hostname === "discordapp.com";
    const pathOk =
      parsed.pathname.startsWith("/api/webhooks/") && parsed.pathname.split("/").length >= 5;
    return parsed.protocol === "https:" && hostOk && pathOk;
  } catch {
    return false;
  }
}

export interface NotifyPrefs {
  notify_on_invalid: boolean;
  notify_on_unknown: boolean;
  notify_on_error: boolean;
}

/** Whether a check result is worth a Discord message under the user's preferences. */
export function shouldNotify(status: LinkStatus, prefs: NotifyPrefs): boolean {
  if (status === "INVALID") return prefs.notify_on_invalid;
  if (status === "UNKNOWN") return prefs.notify_on_unknown;
  if (status === "ERROR") return prefs.notify_on_error;
  return true;
}

export function clampPageSize(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(10, Math.min(200, Math.trunc(value)));
}
