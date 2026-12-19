import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { RouteError, RouteNotFound } from "@/components/route-fallbacks";
import { errorMessage, fmtDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { listLinks, markLink } from "@/lib/yamii.functions";
import { refreshData } from "@/lib/yamii.queries";

export const Route = createFileRoute("/_authenticated/valid")({
  head: () => pageHead("Valid links", "Every referral link you have confirmed as valid."),
  component: ValidLinks,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const validQuery = (status: string) => ({
  queryKey: ["links", "bucket", status],
  queryFn: () => listLinks({ data: { status, sort: "checked_desc", limit: 1000 } }),
});

async function copy(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast(`${label} copied`);
  } catch {
    toast.error("Copy failed");
  }
}

function ValidLinks() {
  const queryClient = useQueryClient();
  const valid = useQuery(validQuery("VALID"));
  const unknown = useQuery(validQuery("UNKNOWN"));
  const markFn = useServerFn(markLink);
  const mark = useMutation({
    mutationFn: (v: { id: number; valid: boolean }) => markFn({ data: v }),
    onSuccess: async (_r, v) => {
      toast(v.valid ? "Marked valid" : "Moved back to unknown");
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const validRows = valid.data ?? [];
  const unknownRows = unknown.data ?? [];

  return (
    <section className="section">
      <div className="section-header">
        <h1>Valid links</h1>
        <p>Confirmed valid · {validRows.length} link(s)</p>
      </div>

      <div className="toolbar">
        <button
          className="btn btn-sm"
          disabled={validRows.length === 0}
          onClick={() =>
            void copy(validRows.map((r) => r.url).join("\n"), `${validRows.length} URL(s)`)
          }
        >
          Copy all URLs
        </button>
        <button
          className="btn btn-sm"
          disabled={validRows.length === 0}
          onClick={() =>
            void copy(validRows.map((r) => r.code).join("\n"), `${validRows.length} code(s)`)
          }
        >
          Copy all codes
        </button>
      </div>

      <div className="panel">
        <div className="panel-header">Confirmed valid</div>
        <div className="panel-body">
          {valid.isPending ? (
            <div className="empty-state">Loading…</div>
          ) : validRows.length === 0 ? (
            <div className="empty-state">
              No confirmed link yet. Confirm one from the list below.
            </div>
          ) : (
            <ul className="activity-list">
              {validRows.map((l) => (
                <li className="link-row" key={l.id}>
                  <div className="link-row-main">
                    <span className="card-code">{l.code}</span>
                    <span className="card-url">{l.url}</span>
                    <span className="time">Checked {fmtDate(l.checked_at)}</span>
                  </div>
                  <div className="link-row-actions">
                    <button className="btn btn-sm" onClick={() => void copy(l.url, "URL")}>
                      URL
                    </button>
                    <button
                      className="btn btn-sm"
                      disabled={mark.isPending}
                      onClick={() => mark.mutate({ id: l.id, valid: false })}
                    >
                      Unconfirm
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <span>To confirm</span>
          <span>{unknownRows.length} unknown</span>
        </div>
        <div className="panel-body">
          <p className="note" style={{ marginTop: 0 }}>
            These pages loaded without the invalidity message. Open one, and mark it valid once you
            have checked it yourself.
          </p>
          {unknown.isPending ? (
            <div className="empty-state">Loading…</div>
          ) : unknownRows.length === 0 ? (
            <div className="empty-state">Nothing waiting for confirmation.</div>
          ) : (
            <ul className="activity-list">
              {unknownRows.map((l) => (
                <li className="link-row" key={l.id}>
                  <div className="link-row-main">
                    <span className="card-code">{l.code}</span>
                    <a className="card-url" href={l.url} target="_blank" rel="noreferrer noopener">
                      {l.url}
                    </a>
                  </div>
                  <div className="link-row-actions">
                    <button
                      className="btn btn-sm btn-primary"
                      disabled={mark.isPending}
                      onClick={() => mark.mutate({ id: l.id, valid: true })}
                    >
                      Mark valid
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
