interface SignalCounts {
  valid: number;
  invalid: number;
  unknown: number;
  pending: number;
  error: number;
}

/** A character-only chart of the account-wide aggregate, never a sample of list rows. */
export function SignalChart({ counts }: { counts: SignalCounts }) {
  const rows = [
    { status: "VALID", count: counts.valid },
    { status: "INVALID", count: counts.invalid },
    { status: "UNKNOWN", count: counts.unknown },
    { status: "PENDING", count: counts.pending },
    { status: "ERROR", count: counts.error },
  ];
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <figure className="panel signal-chart">
      <figcaption className="panel-header">
        <span>Répartition / ASCII</span>
        <span aria-hidden="true">[ ▥ ]</span>
      </figcaption>
      <div
        className="signal-histogram"
        role="img"
        aria-label={`Répartition : ${counts.valid} valides, ${counts.invalid} invalides, ${counts.unknown} indéterminés, ${counts.pending} en attente, ${counts.error} erreurs.`}
      >
        {rows.map(({ status, count }) => {
          const filled = Math.round((count / max) * 24);
          return (
            <div className={`signal-bar signal-${status}`} key={status} aria-hidden="true">
              <span>{status}</span>
              <span className="signal-bar-track">
                {"█".repeat(filled)}
                <span className="signal-bar-empty">{"·".repeat(24 - filled)}</span>
              </span>
              <strong>{count}</strong>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
