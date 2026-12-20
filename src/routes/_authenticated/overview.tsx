import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";

import { AsciiArt } from "@/components/ascii-art";
import { RouteError, RouteNotFound } from "@/components/route-fallbacks";
import { Verification } from "@/components/console-verification";
import { ValidLinks } from "@/components/console-valid";
import { Referrals } from "@/components/console-referrals";
import { Activity } from "@/components/console-activity";
import { Discord } from "@/components/console-discord";
import { Settings } from "@/components/console-settings";
import { pageHead } from "@/lib/head";
import { activityQuery, settingsQuery, statsQuery } from "@/lib/yamii.queries";

export const Route = createFileRoute("/_authenticated/overview")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { status?: string; q?: string; sort?: string; type?: string } => ({
    ...(typeof s["status"] === "string" && s["status"] ? { status: s["status"] } : {}),
    ...(typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}),
    ...(typeof s["sort"] === "string" && s["sort"] ? { sort: s["sort"] } : {}),
    ...(typeof s["type"] === "string" && s["type"] ? { type: s["type"] } : {}),
  }),
  head: () =>
    pageHead(
      "Console",
      "Console YAMII : terminal, graphique, liens, activité et réglages sur une seule page.",
    ),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(statsQuery),
      context.queryClient.ensureQueryData(settingsQuery),
      context.queryClient.ensureQueryData(activityQuery("ALL", 100)),
    ]),
  component: Overview,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Overview() {
  const { data: s } = useSuspenseQuery(statsQuery);

  return (
    <div className="single-console signal-screen">
      <section id="overview" className="section console-section" aria-label="Aperçu">
        <div className="signal-heading">
          <div className="hero-block">
            <div className="eyebrow">[ YAMII_V4 / SYSTEM ]</div>
            <h1>
              YAMII
              <br />
              CONSOLE_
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
      </section>
      <section id="verification" className="console-section" aria-label="Terminal">
        <Verification />
      </section>
      <section id="valid" className="console-section" aria-label="Liens valides">
        <ValidLinks />
      </section>
      <section id="referrals" className="console-section" aria-label="Tous les liens">
        <Referrals />
      </section>
      <section id="activity" className="console-section" aria-label="Activité">
        <Suspense fallback={<p role="status">Chargement de l’activité…</p>}>
          <Activity />
        </Suspense>
      </section>
      <section id="discord" className="console-section" aria-label="Discord">
        <Discord />
      </section>
      <section id="settings" className="console-section" aria-label="Réglages">
        <Settings />
      </section>
    </div>
  );
}
