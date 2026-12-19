import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { AsciiArt } from "@/components/ascii-art";
import { RouteError, RouteNotFound } from "@/components/route-fallbacks";
import { SignalChart } from "@/components/signal-chart";
import { fmtTime } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { activityQuery, statsQuery } from "@/lib/yamii.queries";

const recentActivity = activityQuery("ALL", 10);

export const Route = createFileRoute("/_authenticated/overview")({
  head: () =>
    pageHead(
      "Signal",
      "Tableau de suivi YAMII : répartition des statuts en ASCII et dernière activité.",
    ),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(statsQuery),
      context.queryClient.ensureQueryData(recentActivity),
    ]),
  component: Overview,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Overview() {
  const { data: s } = useSuspenseQuery(statsQuery);
  const { data: activity } = useSuspenseQuery(recentActivity);
  const acts = activity.slice(0, 8);

  return (
    <section className="section signal-screen">
      <div className="signal-heading">
        <div className="hero-block">
          <div className="eyebrow">[ YAMII_V4 / SYSTEM ]</div>
          <h1>
            READ
            <br />
            THE SIGNAL
          </h1>
        </div>
        <AsciiArt art="eye" label="Œil dessiné en caractères ASCII" />
      </div>

      <div className="stats-grid" aria-live="polite">
        <div className="stat-cell">
          <div className="label">Total</div>
          <div className="value">{s.total}</div>
        </div>
        <div className="stat-cell valid">
          <div className="label">Valid</div>
          <div className="value">{s.valid}</div>
        </div>
        <div className="stat-cell invalid">
          <div className="label">Invalid</div>
          <div className="value">{s.invalid}</div>
        </div>
        <div className="stat-cell unknown">
          <div className="label">Unknown</div>
          <div className="value">{s.unknown}</div>
        </div>
        <div className="stat-cell">
          <div className="label">Pending</div>
          <div className="value">{s.pending}</div>
        </div>
      </div>

      <SignalChart counts={s} />

      <div className="panel">
        <div className="panel-header">Recent Activity</div>
        <div className="panel-body">
          {acts.length === 0 ? (
            <div className="empty-state">No activity recorded.</div>
          ) : (
            <ul className="activity-list">
              {acts.map((a) => (
                <li className="activity-item" key={a.id}>
                  <span className="time">{fmtTime(a.created_at)}</span>
                  <span>
                    <span className="type">{a.event_type}</span>
                    {a.description}
                  </span>
                  <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{a.result ?? ""}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
