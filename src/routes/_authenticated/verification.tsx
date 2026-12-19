import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { RouteError, RouteNotFound } from "@/components/route-fallbacks";
import { SignalChart } from "@/components/signal-chart";
import { errorMessage } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { CHECK_DELAY_MS, MAX_AUTO, referralUrl, type LinkStatus } from "@/lib/referral";
import { checkLink, getPendingIds } from "@/lib/yamii.functions";
import { refreshData, statsQuery } from "@/lib/yamii.queries";

export const Route = createFileRoute("/_authenticated/verification")({
  head: () =>
    pageHead(
      "Terminal",
      "Terminal ASCII des vérifications YAMII : résultats, progression et répartition des statuts.",
    ),
  loader: ({ context }) => context.queryClient.ensureQueryData(statsQuery),
  component: Verification,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

interface LogLine {
  key: number;
  code: string;
  status: LinkStatus;
  detail: string;
}

type Mode = "count" | "auto";
const RATE_LIMIT_PAUSE_MS = 30_000;
const IDLE_POLL_MS = 5_000;

function Verification() {
  const queryClient = useQueryClient();
  const { data: stats } = useSuspenseQuery(statsQuery);
  const pendingFn = useServerFn(getPendingIds);
  const checkFn = useServerFn(checkLink);
  const [mode, setMode] = useState<Mode>("count");
  const [count, setCount] = useState("10");
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [target, setTarget] = useState<number | null>(null);
  const [waiting, setWaiting] = useState("");
  const [log, setLog] = useState<LogLine[]>([]);
  const [empty, setEmpty] = useState(false);
  const stop = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      // Leaving the page ends the run.
      alive.current = false;
      stop.current = true;
    };
  }, []);

  /** Waits in short slices so Stop takes effect quickly. */
  async function pause(ms: number) {
    for (let waited = 0; waited < ms && !stop.current; waited += 250) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  async function run() {
    if (running) return;
    const limit =
      mode === "count"
        ? Math.max(1, Math.min(MAX_AUTO, Number.parseInt(count, 10) || 1))
        : Number.POSITIVE_INFINITY;
    stop.current = false;
    setRunning(true);
    setLog([]);
    setEmpty(false);
    setDone(0);
    setTarget(mode === "count" ? limit : null);
    let checked = 0;
    let cursor = 0;
    try {
      while (!stop.current && checked < limit) {
        const ids = await pendingFn({
          data: { afterId: cursor, limit: Math.min(MAX_AUTO, limit - checked) },
        });
        if (ids.length === 0) {
          if (mode === "count") {
            if (checked === 0) setEmpty(true);
            break;
          }
          // Continuous mode keeps watching for newly imported links.
          setWaiting("Waiting for new links…");
          await pause(IDLE_POLL_MS);
          setWaiting("");
          continue;
        }
        for (const id of ids) {
          if (stop.current || checked >= limit) break;
          if (checked > 0) await pause(CHECK_DELAY_MS);
          if (stop.current) break;
          const r = await checkFn({ data: { id } });
          cursor = Math.max(cursor, id);
          checked += 1;
          if (!alive.current) return;
          setDone(checked);
          setLog((prev) =>
            [{ key: checked, code: r.code, status: r.status, detail: r.detail }, ...prev].slice(
              0,
              200,
            ),
          );
          if (r.detail.includes("429")) {
            setWaiting("Rate limit reached, pausing 30 s…");
            await pause(RATE_LIMIT_PAUSE_MS);
            setWaiting("");
          }
        }
      }
      if (alive.current) toast(`Checked ${checked} link(s)`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      await refreshData(queryClient);
      if (alive.current) {
        setRunning(false);
        setWaiting("");
      }
    }
  }

  const percent =
    target !== null ? Math.max(running ? 5 : 0, Math.round((done / target) * 100)) : 100;

  return (
    <section className="section signal-screen">
      <div className="section-header">
        <p>[ YAMII_V4 / CONTROL ROOM ]</p>
        <h1>
          SIGNAL TERMINAL
          <span className="terminal-cursor" aria-hidden="true">
            _
          </span>
        </h1>
      </div>

      <SignalChart counts={stats} />

      <div className="panel signal-controls">
        <div className="panel-header">
          <span>Contrôle / vérification</span>
          <span role="status">
            {running ? `EN COURS · ${done}${target ? `/${target}` : ""}` : "PRÊT"}
          </span>
        </div>
        <div className="panel-body">
          <div
            className="filter-group"
            role="group"
            aria-label="Run mode"
            style={{ marginBottom: 16 }}
          >
            <button
              className={`filter-btn${mode === "count" ? " active" : ""}`}
              aria-pressed={mode === "count"}
              disabled={running}
              onClick={() => setMode("count")}
            >
              [ NOMBRE ]
            </button>
            <button
              className={`filter-btn${mode === "auto" ? " active" : ""}`}
              aria-pressed={mode === "auto"}
              disabled={running}
              onClick={() => setMode("auto")}
            >
              [ CONTINU ]
            </button>
          </div>

          {mode === "count" ? (
            <div className="form-row">
              <label className="label" htmlFor="auto-count">
                Liens à vérifier
              </label>
              <input
                className="input"
                id="auto-count"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_AUTO}
                value={count}
                disabled={running}
                onChange={(e) => setCount(e.target.value)}
                style={{ width: 140 }}
              />
            </div>
          ) : (
            <p className="note" style={{ marginTop: 0 }}>
              En continu jusqu’à Stop. Garde cette page ouverte.
            </p>
          )}

          <div className="form-actions">
            {running ? (
              <button className="btn btn-danger" onClick={() => (stop.current = true)}>
                ■ STOP
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => void run()}>
                ▶ DÉMARRER
              </button>
            )}
            <Link className="btn" to="/valid">
              Liens valides ↗
            </Link>
          </div>

          {(running || done > 0) && (
            <div className={`progress-bar${running && target === null ? " indeterminate" : ""}`}>
              <div className="fill" style={{ width: `${percent}%` }} />
            </div>
          )}
          {waiting && <div className="note">{waiting}</div>}

          <p className="note">
            Intervalle {CHECK_DELAY_MS / 1000} s · UNKNOWN ≠ VALID · arrêt en quittant la page.
          </p>
        </div>
      </div>

      <section className="panel signal-terminal" aria-labelledby="terminal-title">
        <h2 className="panel-header" id="terminal-title">
          <span>
            <span className={running ? "signal-VALID" : "terminal-prefix"} aria-hidden="true">
              ●{" "}
            </span>
            TERMINAL / OUTPUT
          </span>
          <span>{done.toString().padStart(3, "0")} RÉSULTAT(S)</span>
        </h2>
        <div
          className="terminal-body"
          role="log"
          aria-label="Résultats de vérification"
          tabIndex={0}
        >
          <div className="terminal-command">
            ~/yamii $ watch --checks
            <span className="terminal-cursor" aria-hidden="true">
              _
            </span>
          </div>
          {empty && <p className="terminal-message">&gt; Aucun lien en attente.</p>}
          {!empty && log.length === 0 && (
            <pre className="terminal-empty">
              {
                "┌──────────────────────────┐\n│  EN ATTENTE DE RÉSULTATS  │\n└──────────────────────────┘"
              }
            </pre>
          )}
          {log.map((line) => (
            <div className="terminal-line" key={line.key}>
              <span className="terminal-prefix" aria-hidden="true">
                &gt;
              </span>
              <a
                className="terminal-code"
                href={referralUrl(line.code)}
                target="_blank"
                rel="noopener noreferrer"
                title={referralUrl(line.code)}
              >
                {line.code} ↗
              </a>
              <span className={`terminal-status signal-${line.status}`}>{`{${line.status}}`}</span>
              <span className="terminal-detail">{line.detail}</span>
            </div>
          ))}
          {waiting && <p className="terminal-message">&gt; {waiting}</p>}
        </div>
        <footer className="terminal-footer">
          <span>{running ? "[ EN COURS ]" : "[ PRÊT ]"}</span>
          <span>YAMII / END OF TRANSMISSION</span>
        </footer>
      </section>
    </section>
  );
}
