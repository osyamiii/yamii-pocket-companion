import { toast } from "sonner";

import { listActivity, listLinks } from "./yamii.functions";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
}

/**
 * Hands a prepared file to the visitor. Phones lose the tap's permission while the
 * file is being prepared, so there the file is offered behind a fresh "Save" tap.
 */
function offer(blob: Blob, filename: string) {
  if (matchMedia("(pointer: coarse)").matches) {
    toast(`${filename} is ready`, {
      duration: 20_000,
      action: { label: "Save", onClick: () => void deliverFile(blob, filename) },
    });
  } else {
    downloadBlob(blob, filename);
    toast(`Exported ${filename}`);
  }
}

const PAGE = 1000;

async function allLinks(status: string) {
  const rows: Awaited<ReturnType<typeof listLinks>> = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await listLinks({ data: { status, sort: "added_asc", offset, limit: PAGE } });
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export type ExportFormat = "csv" | "txt" | "json";

export async function exportLinks(format: ExportFormat, status = "ALL") {
  const rows = (await allLinks(status)).map((r) => ({
    code: r.code,
    url: r.url,
    status: r.status,
    detail: r.detail,
    added_at: r.added_at,
    checked_at: r.checked_at,
  }));
  if (format === "csv") {
    const lines = [
      "code,url,status,detail,added_at,checked_at",
      ...rows.map((r) =>
        [r.code, r.url, r.status, r.detail, r.added_at, r.checked_at ?? ""].map(csvCell).join(","),
      ),
    ];
    // The BOM lets spreadsheet apps read accents correctly.
    offer(
      new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }),
      "yamii-export.csv",
    );
  } else if (format === "txt") {
    const text = rows.map((r) => `${r.status}\t${r.code}\t${r.url}`).join("\n");
    offer(new Blob([text], { type: "text/plain;charset=utf-8" }), "yamii-export.txt");
  } else {
    offer(
      new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }),
      "yamii-export.json",
    );
  }
}

export async function exportActivity() {
  const rows: Awaited<ReturnType<typeof listActivity>> = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await listActivity({ data: { offset, limit: PAGE } });
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  rows.reverse();
  offer(
    new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }),
    "yamii-activity.json",
  );
}
