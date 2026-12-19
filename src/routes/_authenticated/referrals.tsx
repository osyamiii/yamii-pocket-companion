import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { RouteError, RouteNotFound } from "@/components/route-fallbacks";
import { StatusBadge } from "@/components/status-badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { exportLinks, type ExportFormat } from "@/lib/download";
import { errorMessage, fmtDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { checkLink, deleteLink, importLinks, listLinks, markLink } from "@/lib/yamii.functions";
import { refreshData, settingsQuery } from "@/lib/yamii.queries";

const FILTERS = ["ALL", "PENDING", "VALID", "INVALID", "UNKNOWN", "ERROR"] as const;
const SORTS = [
  { value: "added_desc", label: "Newest" },
  { value: "added_asc", label: "Oldest" },
  { value: "checked_desc", label: "Last checked" },
  { value: "code_asc", label: "Code A–Z" },
  { value: "status", label: "Status" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

function asSort(value: string | undefined): Sort {
  return SORTS.find((s) => s.value === value)?.value ?? "added_desc";
}

export const Route = createFileRoute("/_authenticated/referrals")({
  validateSearch: (s: Record<string, unknown>): { status?: string; q?: string; sort?: string } => {
    const status = s["status"];
    const q = s["q"];
    const sort = s["sort"];
    return {
      ...(typeof status === "string" && status ? { status } : {}),
      ...(typeof q === "string" && q ? { q } : {}),
      ...(typeof sort === "string" && sort ? { sort } : {}),
    };
  },
  head: () => pageHead("Referrals", "Import, organize and manage your Claude referral codes."),
  loader: ({ context }) => context.queryClient.ensureQueryData(settingsQuery),
  component: Referrals,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

async function copy(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast(`${label} copied`);
  } catch {
    toast.error("Copy failed");
  }
}

function Referrals() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: settings } = useSuspenseQuery(settingsQuery);
  const pageSize = settings.page_size;

  const status = FILTERS.find((f) => f === (search.status ?? "").toUpperCase()) ?? "ALL";
  const sort = asSort(search.sort);
  const q = search.q ?? "";

  const [text, setText] = useState(q);
  const [importText, setImportText] = useState("");
  const [importResult, setImportResult] = useState("");
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [checkingId, setCheckingId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  // Typing updates the address bar after a short pause.
  useEffect(() => {
    const value = text.trim();
    if (value === q) return;
    const id = setTimeout(() => {
      void navigate({
        to: ".",
        replace: true,
        search: (prev) => ({ ...prev, q: value }),
      });
    }, 280);
    return () => clearTimeout(id);
  }, [text, q, navigate]);

  const links = useInfiniteQuery({
    queryKey: ["links", { status, q, sort, pageSize }],
    queryFn: ({ pageParam }) =>
      listLinks({ data: { status, q, sort, offset: pageParam, limit: pageSize } }),
    initialPageParam: 0,
    getNextPageParam: (last, all) =>
      last.length < pageSize ? undefined : all.reduce((n, p) => n + p.length, 0),
  });
  const rows = links.data?.pages.flat() ?? [];

  const importFn = useServerFn(importLinks);
  const deleteFn = useServerFn(deleteLink);
  const checkFn = useServerFn(checkLink);
  const markFn = useServerFn(markLink);

  const importMutation = useMutation({
    mutationFn: (value: string) => importFn({ data: { text: value } }),
    onSuccess: async (r) => {
      setImportResult(`Added ${r.added} · Duplicates ${r.duplicates}`);
      toast(`Imported ${r.added} link(s)`);
      setImportText("");
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteFn({ data: { id } }),
    onSuccess: async () => {
      toast("Link deleted");
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const checkMutation = useMutation({
    mutationFn: (id: number) => checkFn({ data: { id } }),
    onMutate: (id) => setCheckingId(id),
    onSuccess: async (r) => {
      toast(`${r.code} → ${r.status}`);
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setCheckingId(null),
  });

  const markMutation = useMutation({
    mutationFn: (v: { id: number; valid: boolean }) => markFn({ data: v }),
    onSuccess: async (_r, v) => {
      toast(v.valid ? "Marked valid" : "Moved back to unknown");
      await refreshData(queryClient);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  function askDelete(id: number, code: string) {
    setConfirm({
      title: "Delete this link?",
      description: `${code} will be removed from your list.`,
      confirmLabel: "Delete",
      onConfirm: () => deleteMutation.mutate(id),
    });
  }

  async function runExport(format: ExportFormat) {
    setExporting(true);
    try {
      await exportLinks(format, status);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  const busy = checkingId !== null;

  return (
    <section className="section">
      <div className="section-header">
        <h1>Referrals</h1>
        <p>Import, organize and manage referral codes</p>
      </div>

      <div className="panel" style={{ marginBottom: 24 }}>
        <div className="panel-header">Import</div>
        <div className="panel-body">
          <div className="form-row">
            <label className="label" htmlFor="import-text">
              Paste URLs or codes
            </label>
            <textarea
              className="textarea"
              id="import-text"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={
                "https://claude.ai/referral/XXXXXXXXXX?s=claude_ai\nor paste multiple lines / codes"
              }
            />
          </div>
          <div className="form-actions">
            <button
              className="btn btn-primary"
              disabled={importMutation.isPending}
              onClick={() => {
                if (!importText.trim()) toast("Paste URLs or codes first");
                else importMutation.mutate(importText);
              }}
            >
              Import
            </button>
            <button
              className="btn"
              onClick={() => {
                setImportText("");
                setImportResult("");
              }}
            >
              Clear
            </button>
          </div>
          {importResult && (
            <div className="note" role="status">
              {importResult}
            </div>
          )}
        </div>
      </div>

      <div className="toolbar">
        <div className="filter-group" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button
              key={f}
              className={`filter-btn${status === f ? " active" : ""}`}
              aria-pressed={status === f}
              onClick={() => void navigate({ to: ".", search: (prev) => ({ ...prev, status: f }) })}
            >
              {f === "ALL" ? "All" : f.charAt(0) + f.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <input
          className="input search-input"
          type="search"
          placeholder="Search code…"
          aria-label="Search"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="spacer" />
        <Select
          value={sort}
          onValueChange={(value) =>
            void navigate({ to: ".", search: (prev) => ({ ...prev, sort: value }) })
          }
        >
          <SelectTrigger
            aria-label="Sort"
            className="h-auto w-auto min-w-36 gap-3 bg-background px-3 py-2 font-mono text-[11px] uppercase tracking-wider max-md:min-h-11 max-md:w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((s) => (
              <SelectItem
                key={s.value}
                value={s.value}
                className="font-mono text-[11px] uppercase tracking-wider"
              >
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-sm" disabled={exporting} onClick={() => void runExport("csv")}>
            CSV
          </button>
          <button className="btn btn-sm" disabled={exporting} onClick={() => void runExport("txt")}>
            TXT
          </button>
          <button
            className="btn btn-sm"
            disabled={exporting}
            onClick={() => void runExport("json")}
          >
            JSON
          </button>
        </div>
      </div>

      {links.isPending ? (
        <div className="empty-state">Loading…</div>
      ) : links.isError ? (
        <div className="empty-state">Links could not be loaded.</div>
      ) : rows.length === 0 ? (
        <div className="empty-state">No links match the current filter.</div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>URL</th>
                  <th>Status</th>
                  <th>Added</th>
                  <th>Last Check</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id}>
                    <td className="code-cell">{l.code}</td>
                    <td className="url-cell" title={l.url}>
                      {l.url}
                    </td>
                    <td title={l.detail}>
                      <StatusBadge status={l.status} />
                    </td>
                    <td>{fmtDate(l.added_at)}</td>
                    <td>{fmtDate(l.checked_at)}</td>
                    <td>
                      <div className="actions-cell">
                        <button
                          className="icon-btn"
                          title="Copy code"
                          aria-label={`Copy code ${l.code}`}
                          onClick={() => void copy(l.code, "Code")}
                        >
                          C
                        </button>
                        <button
                          className="icon-btn"
                          title="Copy URL"
                          aria-label={`Copy URL ${l.code}`}
                          onClick={() => void copy(l.url, "URL")}
                        >
                          U
                        </button>
                        <button
                          className="icon-btn"
                          title="Check"
                          aria-label={`Check ${l.code}`}
                          disabled={busy}
                          onClick={() => checkMutation.mutate(l.id)}
                        >
                          ✓
                        </button>
                        {l.status === "UNKNOWN" && (
                          <button
                            className="icon-btn"
                            title="Mark valid"
                            aria-label={`Mark ${l.code} valid`}
                            onClick={() => markMutation.mutate({ id: l.id, valid: true })}
                          >
                            ★
                          </button>
                        )}
                        <button
                          className="icon-btn"
                          title="Delete"
                          aria-label={`Delete ${l.code}`}
                          onClick={() => askDelete(l.id, l.code)}
                        >
                          ×
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="cards">
            {rows.map((l) => (
              <div className="card" key={l.id}>
                <div className="card-top">
                  <span className="card-code">{l.code}</span>
                  <StatusBadge status={l.status} />
                </div>
                <div className="card-url">{l.url}</div>
                {l.detail && (
                  <div className="card-url" style={{ color: "var(--text-muted)" }}>
                    {l.detail}
                  </div>
                )}
                <div className="card-meta">
                  <span>Added {fmtDate(l.added_at)}</span>
                  <span>Checked {fmtDate(l.checked_at)}</span>
                </div>
                <div className="card-actions">
                  <button className="btn btn-sm" onClick={() => void copy(l.code, "Code")}>
                    Code
                  </button>
                  <button className="btn btn-sm" onClick={() => void copy(l.url, "URL")}>
                    URL
                  </button>
                  <button
                    className="btn btn-sm"
                    disabled={busy}
                    onClick={() => checkMutation.mutate(l.id)}
                  >
                    {checkingId === l.id ? "…" : "Check"}
                  </button>
                  {l.status === "UNKNOWN" && (
                    <button
                      className="btn btn-sm"
                      disabled={markMutation.isPending}
                      onClick={() => markMutation.mutate({ id: l.id, valid: true })}
                    >
                      Valid
                    </button>
                  )}
                  <button className="btn btn-sm btn-danger" onClick={() => askDelete(l.id, l.code)}>
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          {links.hasNextPage && (
            <div className="form-actions" style={{ justifyContent: "center" }}>
              <button
                className="btn"
                disabled={links.isFetchingNextPage}
                onClick={() => void links.fetchNextPage()}
              >
                {links.isFetchingNextPage ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </>
      )}

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </section>
  );
}
