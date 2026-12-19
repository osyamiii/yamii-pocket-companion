import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { AsciiArt } from "@/components/ascii-art";
import { RouteError, RouteNotFound } from "@/components/route-fallbacks";
import { fmtDate, fmtTime } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { activityQuery, statsQuery } from "@/lib/yamii.queries";

const recentActivity = activityQuery("ALL", 10);

export const Route = createFileRoute("/_authenticated/overview")({
  head: () => pageHead("Overview", "Live statistics and recent activity for your referral links."),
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
    <section className="section">
      <div className="hero-block">
        <div className="eyebrow">YAMII / SYSTEM</div>
        <h1>
          REFERRAL
          <br />
          MONITOR
        </h1>
        <p className="sub">Monitor. Verify. Organize. Swiss precision for Claude referral links.</p>
      </div>

      <AsciiArt art="hands" label="Two hands reaching toward each other, in dots" />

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

      <div className="panel">
        <div className="panel-header">
          <span>System Overview</span>
          <span>Last check {s.last_check ? fmtDate(s.last_check) : "—"}</span>
        </div>
        <div className="panel-body">
          {s.total === 0 ? (
            <div className="empty-state">No data yet. Import referral links to begin.</div>
          ) : (
            <div className="summary-grid">
              <div>
                Registered links <strong>{s.total}</strong>
              </div>
              <div>
                Verified valid <strong className="text-valid">{s.valid}</strong>
              </div>
              <div>
                Confirmed invalid <strong className="text-invalid">{s.invalid}</strong>
              </div>
              <div>
                Indeterminate <strong className="text-unknown">{s.unknown}</strong>
              </div>
              <div>
                Pending / Error <strong>{s.pending + s.error}</strong>
              </div>
              <div>
                Activity events <strong>{s.activity_count}</strong>
              </div>
            </div>
          )}
        </div>
      </div>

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
