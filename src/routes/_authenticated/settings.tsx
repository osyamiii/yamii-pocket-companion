import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { RouteError, RouteNotFound } from "@/components/route-fallbacks";
import { supabase } from "@/integrations/supabase/client";
import { exportLinks, type ExportFormat } from "@/lib/download";
import { errorMessage } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { clampPageSize } from "@/lib/referral";
import { clearLinks, resetAll, updateSettings } from "@/lib/yamii.functions";
import { refreshData, settingsQuery } from "@/lib/yamii.queries";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => pageHead("Settings", "Preferences, exports and data management."),
  loader: ({ context }) => context.queryClient.ensureQueryData(settingsQuery),
  component: Settings,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Settings() {
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();
  const { user } = Route.useRouteContext();
  const { data: s } = useSuspenseQuery(settingsQuery);
  const [pageSize, setPageSize] = useState(String(s.page_size));
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [exporting, setExporting] = useState(false);

  const updateFn = useServerFn(updateSettings);
  const clearFn = useServerFn(clearLinks);
  const resetFn = useServerFn(resetAll);

  const savePrefs = useMutation({
    mutationFn: (size: number) => updateFn({ data: { page_size: size } }),
    onSuccess: async (_r, size) => {
      setPageSize(String(size));
      toast("Preferences saved");
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const clear = useMutation({
    mutationFn: () => clearFn({ data: { confirm: "DELETE_ALL" } }),
    onSuccess: async () => {
      toast("All links deleted");
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const reset = useMutation({
    mutationFn: () => resetFn({ data: { confirm: "RESET_ALL" } }),
    onSuccess: async () => {
      toast("Database reset");
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  async function runExport(format: ExportFormat, status: string) {
    setExporting(true);
    try {
      await exportLinks(format, status);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <section className="section">
      <div className="section-header">
        <h1>Settings</h1>
        <p>Preferences and data management</p>
      </div>
      <div className="settings-grid">
        <div className="setting-block">
          <h3>Display</h3>
          <div className="form-row">
            <label className="label" htmlFor="page-size">
              Page size (links list)
            </label>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              id="page-size"
              min={10}
              max={200}
              value={pageSize}
              onChange={(e) => setPageSize(e.target.value)}
              style={{ width: 120 }}
            />
          </div>
          <button
            className="btn"
            disabled={savePrefs.isPending}
            onClick={() => savePrefs.mutate(clampPageSize(Number.parseInt(pageSize, 10)))}
          >
            Save preferences
          </button>
        </div>

        <div className="setting-block">
          <h3>Export</h3>
          <div className="form-actions">
            <button
              className="btn"
              disabled={exporting}
              onClick={() => void runExport("csv", "ALL")}
            >
              All CSV
            </button>
            <button
              className="btn"
              disabled={exporting}
              onClick={() => void runExport("json", "ALL")}
            >
              All JSON
            </button>
            <button
              className="btn"
              disabled={exporting}
              onClick={() => void runExport("csv", "VALID")}
            >
              Valid only
            </button>
            <button
              className="btn"
              disabled={exporting}
              onClick={() => void runExport("csv", "INVALID")}
            >
              Invalid only
            </button>
          </div>
        </div>

        <div className="setting-block">
          <h3>Account</h3>
          <p className="note" style={{ marginTop: 0, marginBottom: 16, wordBreak: "break-all" }}>
            Signed in as {user.email || "your account"}
          </p>
          <button className="btn" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>

        <div className="setting-block">
          <h3>Danger Zone</h3>
          <p style={{ fontSize: 13, color: "var(--text-dim)", marginBottom: 16 }}>
            These actions are irreversible.
          </p>
          <div className="form-actions">
            <button
              className="btn btn-danger"
              disabled={clear.isPending}
              onClick={() =>
                setConfirm({
                  title: "Delete ALL links?",
                  description: "Every link in your list is removed. This cannot be undone.",
                  confirmLabel: "Delete all",
                  onConfirm: () => clear.mutate(),
                })
              }
            >
              Delete all links
            </button>
            <button
              className="btn btn-danger"
              disabled={reset.isPending}
              onClick={() =>
                setConfirm({
                  title: "Reset all data?",
                  description:
                    "Every link and the whole activity log are removed. This cannot be undone.",
                  confirmLabel: "Reset everything",
                  onConfirm: () => reset.mutate(),
                })
              }
            >
              Reset database
            </button>
          </div>
        </div>
      </div>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </section>
  );
}
