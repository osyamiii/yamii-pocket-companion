import { describe, expect, it } from "vitest";

import {
  clampPageSize,
  classifyResponse,
  extractFromText,
  shouldNotify,
  validDiscordWebhook,
} from "@/lib/referral";

describe("extractFromText", () => {
  it("reads codes from full URLs and normalises the address", () => {
    expect(extractFromText("see https://www.claude.ai/referral/AbCd123456?s=x now")).toEqual([
      { code: "AbCd123456", url: "https://claude.ai/referral/AbCd123456?s=claude_ai" },
    ]);
  });

  it("reads standalone codes separated by spaces, commas or lines, once each", () => {
    const codes = extractFromText("AAAAAAAA1 BBBBBBBB2,CCCCCCCC3\nAAAAAAAA1").map((p) => p.code);
    expect(codes).toEqual(["AAAAAAAA1", "BBBBBBBB2", "CCCCCCCC3"]);
  });

  it("rejects codes shorter than 8 or longer than 12 characters", () => {
    expect(extractFromText("abc1234 abcdefghijklm")).toEqual([]);
  });
});

describe("classifyResponse", () => {
  it("never marks a link VALID on HTTP 200 alone", () => {
    expect(classifyResponse(200, "<html>Welcome</html>").status).toBe("UNKNOWN");
  });

  it("marks INVALID only when the official message is on the page", () => {
    expect(classifyResponse(200, "Ce lien de parrainage\n n'est plus valide.").status).toBe(
      "INVALID",
    );
    expect(classifyResponse(200, "This referral link is no longer valid").status).toBe("INVALID");
  });

  it("reports blocked, rate-limited and failing responses as ERROR", () => {
    for (const code of [401, 403, 404, 429, 500, 503]) {
      expect(classifyResponse(code, "").status).toBe("ERROR");
    }
  });
});

describe("validDiscordWebhook", () => {
  it("accepts only official https Discord webhook addresses", () => {
    expect(validDiscordWebhook("https://discord.com/api/webhooks/123/abc")).toBe(true);
    expect(validDiscordWebhook("https://discordapp.com/api/webhooks/123/abc")).toBe(true);
    expect(validDiscordWebhook("http://discord.com/api/webhooks/123/abc")).toBe(false);
    expect(validDiscordWebhook("https://evil.com/api/webhooks/123/abc")).toBe(false);
    expect(validDiscordWebhook("https://discord.com/api/webhooks/123")).toBe(false);
    expect(validDiscordWebhook("not a url")).toBe(false);
  });
});

describe("shouldNotify", () => {
  const prefs = { notify_on_invalid: true, notify_on_unknown: false, notify_on_error: true };
  it("follows the notification preferences per status", () => {
    expect(shouldNotify("INVALID", prefs)).toBe(true);
    expect(shouldNotify("UNKNOWN", prefs)).toBe(false);
    expect(shouldNotify("ERROR", prefs)).toBe(true);
  });
});

describe("clampPageSize", () => {
  it("keeps the page size between 10 and 200", () => {
    expect(clampPageSize(5)).toBe(10);
    expect(clampPageSize(50)).toBe(50);
    expect(clampPageSize(999)).toBe(200);
  });
});
