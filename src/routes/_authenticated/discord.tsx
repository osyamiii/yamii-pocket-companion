import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { RouteError, RouteNotFound } from "@/components/route-fallbacks";
import { errorMessage } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { setDiscord, testDiscord } from "@/lib/yamii.functions";
import { refreshData, settingsQuery } from "@/lib/yamii.queries";

export const Route = createFileRoute("/_authenticated/discord")({
  head: () => pageHead("Discord", "Optional Discord webhook notifications for link checks."),
  loader: ({ context }) => context.queryClient.ensureQueryData(settingsQuery),
  component: Discord,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

interface DiscordInput {
  webhook?: string;
  enabled?: boolean;
  clear?: boolean;
  notify_on_invalid?: boolean;
  notify_on_unknown?: boolean;
  notify_on_error?: boolean;
}

function Toggle({
  label,
  on,
  disabled,
  onChange,
}: {
  label: string;
  on: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="toggle-row">
      <span>{label}</span>
      <button
        className={`toggle${on ? " on" : ""}`}
        aria-pressed={on}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!on)}
      />
    </div>
  );
}

function Discord() {
  const queryClient = useQueryClient();
  const { data: s } = useSuspenseQuery(settingsQuery);
  const [webhook, setWebhook] = useState("");
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const saveFn = useServerFn(setDiscord);
  const testFn = useServerFn(testDiscord);

  const save = useMutation({
    mutationFn: (input: { data: DiscordInput; message?: string }) => saveFn({ data: input.data }),
    onSuccess: async (_r, input) => {
      if (input.message) toast(input.message);
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const test = useMutation({
    mutationFn: () => testFn(),
    onSuccess: async () => {
      toast("Test sent");
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const status = s.discord_configured
    ? s.discord_enabled
      ? "Webhook configured · notifications ON"
      : "Webhook configured · notifications OFF"
    : "No webhook configured";

  return (
    <section className="section">
      <div className="section-header">
        <h1>Discord</h1>
        <p>Optional webhook notifications</p>
      </div>
      <div className="settings-grid">
        <div className="setting-block">
          <h3>Webhook</h3>
          <div className="form-row">
            <label className="label" htmlFor="discord-webhook">
              Webhook URL
            </label>
            <input
              className="input"
              type="password"
              id="discord-webhook"
              placeholder="https://discord.com/api/webhooks/…"
              autoComplete="off"
              value={webhook}
              onChange={(e) => setWebhook(e.target.value)}
            />
          </div>
          <div className="form-actions">
            <button
              className="btn btn-primary"
              disabled={save.isPending}
              onClick={() => {
                const value = webhook.trim();
                if (!value) {
                  toast("Paste a webhook URL first");
                  return;
                }
                save.mutate(
                  { data: { webhook: value, enabled: true }, message: "Webhook saved" },
                  { onSuccess: () => setWebhook("") },
                );
              }}
            >
              Save
            </button>
            <button className="btn" disabled={test.isPending} onClick={() => test.mutate()}>
              Test
            </button>
            <button
              className="btn btn-danger"
              onClick={() =>
                setConfirm({
                  title: "Remove the stored webhook?",
                  description: "Discord notifications will stop until you add a new one.",
                  confirmLabel: "Remove",
                  onConfirm: () =>
                    save.mutate({ data: { clear: true }, message: "Webhook cleared" }),
                })
              }
            >
              Clear
            </button>
          </div>
          <div className="note" role="status">
            {status}
          </div>
        </div>
        <div className="setting-block">
          <h3>Notifications</h3>
          <Toggle
            label="Enable notifications"
            on={s.discord_enabled}
            disabled={save.isPending}
            onChange={(enabled) =>
              save.mutate({
                data: { enabled },
                message: enabled ? "Notifications enabled" : "Notifications disabled",
              })
            }
          />
          <Toggle
            label="Notify on INVALID"
            on={s.notify_on_invalid}
            disabled={save.isPending}
            onChange={(v) => save.mutate({ data: { notify_on_invalid: v } })}
          />
          <Toggle
            label="Notify on UNKNOWN"
            on={s.notify_on_unknown}
            disabled={save.isPending}
            onChange={(v) => save.mutate({ data: { notify_on_unknown: v } })}
          />
          <Toggle
            label="Notify on ERROR"
            on={s.notify_on_error}
            disabled={save.isPending}
            onChange={(v) => save.mutate({ data: { notify_on_error: v } })}
          />
        </div>
      </div>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </section>
  );
}
