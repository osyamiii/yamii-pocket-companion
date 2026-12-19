import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/status-badge";
import { errorMessage } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { CHECK_DELAY_MS, MAX_BATCH, type LinkStatus } from "@/lib/referral";
import { checkLink, getPendingIds } from "@/lib/yamii.functions";
import { refreshData } from "@/lib/yamii.queries";

export const Route = createFileRoute("/_authenticated/verification")({
  head: () =>
    pageHead(
      "Verification",
      "Controlled sequential checks of referral links, explicit signals only.",
    ),
  component: Verification,
});

interface LogLine {
  id: number;
  code: string;
  status: LinkStatus;
  detail: string;
}

function Verification() {
  const queryClient = useQueryClient();
  const pendingFn = useServerFn(getPendingIds);
  const checkFn = useServerFn(checkLink);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [empty, setEmpty] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function run() {
    if (running) return;
    setRunning(true);
    setLog([]);
    setEmpty(false);
    let done = 0;
    try {
      const ids = await pendingFn();
      if (!alive.current) return;
      if (!ids.length) {
        setEmpty(true);
        return;
      }
      setProgress({ done: 0, total: ids.length });
      for (const id of ids) {
        // One link at a time, with a pause between two checks.
        if (done > 0) await new Promise((r) => setTimeout(r, CHECK_DELAY_MS));
        if (!alive.current) return;
        const r = await checkFn({ data: { id } });
        done += 1;
        if (!alive.current) return;
        setLog((prev) => [...prev, { id: r.id, code: r.code, status: r.status, detail: r.detail }]);
        setProgress({ done, total: ids.length });
      }
      toast(`Checked ${done} link(s)`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      await refreshData(queryClient);
      if (alive.current) {
        setRunning(false);
        setTimeout(() => alive.current && setProgress(null), 800);
      }
    }
  }

  const percent = progress ? Math.max(5, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <section className="section">
      <div className="section-header">
        <h1>Verification</h1>
        <p>Controlled sequential checks · explicit signals only</p>
      </div>

      <div className="panel">
        <div className="panel-header">
          <span>Batch Check</span>
          <span role="status">
            {running
              ? progress
                ? `Running ${progress.done}/${progress.total}`
                : "Running…"
              : "Idle"}
          </span>
        </div>
        <div className="panel-body">
          <p style={{ fontSize: 13, color: "var(--text-dim)", marginBottom: 16, lineHeight: 1.6 }}>
            Checks run sequentially with a delay, up to {MAX_BATCH} links per run. A HTTP 200
            response alone never marks a link as VALID. Only an explicit invalidity message produces
            INVALID. Everything else remains UNKNOWN or ERROR. Keep this page open while a run is in
            progress.
          </p>
          <div className="form-actions">
            <button className="btn btn-primary" disabled={running} onClick={() => void run()}>
              Check Pending / Error
            </button>
          </div>
          {progress && (
            <div className="progress-bar">
              <div className="fill" style={{ width: `${percent}%` }} />
            </div>
          )}
          <div
            style={{
              marginTop: 16,
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              maxHeight: 320,
              overflowY: "auto",
            }}
          >
            {empty && (
              <div style={{ color: "var(--text-dim)" }}>No pending or error links to check.</div>
            )}
            {log.map((x) => (
              <div className="log-row" key={x.id}>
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
