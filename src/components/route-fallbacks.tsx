import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className="panel">
      <div className="panel-header">Error</div>
      <div className="panel-body">
        <div className="empty-state">This section didn't load.</div>
        <div className="form-actions" style={{ justifyContent: "center" }}>
          <button
            className="btn btn-primary"
            onClick={() => {
              void router.invalidate();
              reset();
            }}
          >
            Try again
          </button>
        </div>
      </div>
    </div>
  );
}

export function RouteNotFound() {
  return (
    <div className="panel">
      <div className="panel-body">
        <div className="empty-state">Nothing here.</div>
        <div className="form-actions" style={{ justifyContent: "center" }}>
          <Link className="btn" to="/overview">
            Back to overview
          </Link>
        </div>
      </div>
    </div>
  );
}
