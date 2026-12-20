import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Logo } from "@/components/logo";
import { supabase } from "@/integrations/supabase/client";
import { statsQuery } from "@/lib/yamii.queries";

// The session lives in the browser, so this whole area renders client-side only.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: { id: data.user.id, email: data.user.email ?? "" } };
  },
  component: AppShell,
});

const NAV = [
  { to: "/overview", idx: "01", label: "Overview", short: "Overview" },
  { to: "/referrals", idx: "02", label: "Referrals", short: "Referrals" },
  { to: "/verification", idx: "03", label: "Verification", short: "Verify" },
  { to: "/valid", idx: "04", label: "Valid links", short: "Valid" },
  { to: "/activity", idx: "05", label: "Activity", short: "Activity" },
  { to: "/discord", idx: "06", label: "Discord", short: "Discord" },
  { to: "/settings", idx: "07", label: "Settings", short: "Settings" },
] as const;

function Clock() {
  const [now, setNow] = useState("—");
  useEffect(() => {
    const tick = () =>
      setNow(
        new Date().toLocaleString(undefined, {
          weekday: "short",
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  return <span className="topbar-clock">{now}</span>;
}

function AppShell() {
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const stats = useQuery(statsQuery);
  const total = stats.data?.total ?? 0;
  const title = "YAMII / CONSOLE";

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <>
      <div className="app">
        <aside className="sidebar" aria-label="Main navigation">
          <div className="sidebar-logo">
            <Logo />
          </div>
          <nav className="nav">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to="/overview"
                hash={n.to.slice(1)}
                activeOptions={{ includeHash: true, includeSearch: false }}
                search={(prev) => ({ ...prev })}
                resetScroll={false}
                className="nav-item"
              >
                <span className="idx">{n.idx}</span> {n.label}
              </Link>
            ))}
          </nav>
          <div className="sidebar-footer">
            <div>
              <span className="status-dot" aria-hidden="true" />
              SYSTEM ONLINE
            </div>
            <button className="link-btn" style={{ marginTop: 12 }} onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </aside>

        <div className="main">
          <header className="topbar">
            <div className="topbar-title">{title}</div>
            <div className="topbar-right">
              <Clock />
              <span>
                {total} LINK{total !== 1 ? "S" : ""}
              </span>
            </div>
          </header>
          <main className="content">
            <Outlet />
          </main>
        </div>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <div className="mobile-nav-inner">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to="/overview"
              hash={n.to.slice(1)}
              activeOptions={{ includeHash: true, includeSearch: false }}
              search={(prev) => ({ ...prev })}
              resetScroll={false}
            >
              {n.short}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
