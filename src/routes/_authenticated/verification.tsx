import { useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/status-badge";
import { errorMessage } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { CHECK_DELAY_MS, MAX_AUTO, type LinkStatus } from "@/lib/referral";
import { checkLink, getPendingIds } from "@/lib/yamii.functions";
import { refreshData } from "@/lib/yamii.queries";

export const Route = createFileRoute("/_authenticated/verification")({
  head: () =>
    pageHead(
      "Verification",
      "Automatic checks of referral links: a set number, or continuous until you press stop.",
    ),
  component: Verification,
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
    <section className="section">
      <div className="section-header">
        <h1>Verification</h1>
        <p>Automatic checks · explicit signals only</p>
      </div>

      <div className="panel">
        <div className="panel-header">
          <span>Auto Check</span>
          <span role="status">
            {running ? `Running · ${done}${target ? `/${target}` : ""}` : "Idle"}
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
              Set number
            </button>
            <button
              className={`filter-btn${mode === "auto" ? " active" : ""}`}
              aria-pressed={mode === "auto"}
              disabled={running}
              onClick={() => setMode("auto")}
            >
              Until I stop
            </button>
          </div>

          {mode === "count" ? (
            <div className="form-row">
              <label className="label" htmlFor="auto-count">
                Number of links to check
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
              Runs through every pending link, then keeps watching for new ones. It only stops when
              you press Stop (or leave this page).
            </p>
          )}

          <div className="form-actions">
            {running ? (
              <button className="btn btn-danger" onClick={() => (stop.current = true)}>
                Stop
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => void run()}>
                Start
              </button>
            )}
            <Link className="btn" to="/valid">
              Valid links
            </Link>
          </div>

          {(running || done > 0) && (
            <div className={`progress-bar${running && target === null ? " indeterminate" : ""}`}>
              <div className="fill" style={{ width: `${percent}%` }} />
            </div>
          )}
          {waiting && <div className="note">{waiting}</div>}

          <p className="note">
            One link at a time, {CHECK_DELAY_MS / 1000} s apart. A HTTP 200 alone never marks a link
            VALID: pages with no invalidity message stay UNKNOWN, and you confirm them from the
            Valid links page. Keep this page open during a run.
          </p>

          <div className="verify-log">
            {empty && (
              <div style={{ color: "var(--text-dim)" }}>No pending or error links to check.</div>
            )}
            {log.map((x) => (
              <div className="log-row" key={x.key}>
                <StatusBadge status={x.status} />
                <span>{x.code}</span>
                <span style={{ color: "var(--text-dim)" }}>{x.detail}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
