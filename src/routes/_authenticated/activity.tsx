import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { RouteError, RouteNotFound } from "@/components/route-fallbacks";
import { exportActivity } from "@/lib/download";
import { errorMessage, fmtDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { activityQuery } from "@/lib/yamii.queries";

const TYPES = ["ALL", "IMPORT", "CHECK", "MARK", "DELETE", "DISCORD"] as const;

function asType(value: string | undefined) {
  return TYPES.find((t) => t === (value ?? "").toUpperCase()) ?? "ALL";
}

export const Route = createFileRoute("/_authenticated/activity")({
  validateSearch: (s: Record<string, unknown>): { type?: string } => {
    const type = s["type"];
    return typeof type === "string" && type ? { type } : {};
  },
  loaderDeps: ({ search }) => ({ type: asType(search.type) }),
  head: () => pageHead("Activity", "Persistent event log of imports, checks and changes."),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(activityQuery(deps.type, 100)),
  component: Activity,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Activity() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const type = asType(search.type);
  const { data: acts } = useSuspenseQuery(activityQuery(type, 100));
  const [exporting, setExporting] = useState(false);

  async function runExport() {
    setExporting(true);
    try {
      await exportActivity();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="section">
      <div className="section-header">
        <h1>Activity</h1>
        <p>Persistent event log</p>
      </div>
      <div className="toolbar">
        <div className="filter-group" role="group" aria-label="Filter by event type">
          {TYPES.map((t) => (
            <button
              key={t}
              className={`filter-btn${type === t ? " active" : ""}`}
              aria-pressed={type === t}
              onClick={() => void navigate({ to: ".", search: { type: t } })}
            >
              {t === "ALL" ? "All" : t.charAt(0) + t.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <div className="spacer" />
        <button className="btn btn-sm" disabled={exporting} onClick={() => void runExport()}>
          Export JSON
        </button>
      </div>
      <div className="panel">
        <div className="panel-body">
          {acts.length === 0 ? (
            <div className="empty-state">No events yet.</div>
          ) : (
            <ul className="activity-list">
              {acts.map((a) => (
                <li className="activity-item" key={a.id}>
                  <span className="time">{fmtDate(a.created_at)}</span>
                  <span>
                    <span className="type">{a.event_type}</span>
                    {a.description}
                  </span>
                  <span
                    className="truncate"
                    style={{ color: "var(--text-muted)", fontSize: 11, maxWidth: 200 }}
                  >
                    {a.result ?? ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
