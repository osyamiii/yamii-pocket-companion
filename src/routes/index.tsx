import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { AsciiArt } from "@/components/ascii-art";
import { Logo } from "@/components/logo";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Referral Monitor",
      "Monitor, verify and organize Claude referral links with Swiss precision.",
    ),
  component: Index,
});

function Index() {
  const navigate = Route.useNavigate();
  const [signedIn, setSignedIn] = useState(false);

  // Sign-in with Google or Lovable returns here: carry a signed-in visitor on to the app.
  useEffect(() => {
    const go = (hasSession: boolean) => {
      setSignedIn(hasSession);
      if (hasSession) void navigate({ to: "/overview", replace: true });
    };
    void supabase.auth.getSession().then(({ data }) => go(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION") go(Boolean(session));
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  return (
    <main className="auth-wrap">
      <div className="auth-box" style={{ maxWidth: 520 }}>
        <Logo />
        <AsciiArt art="eye" label="An eye drawn in text characters" />
        <div className="hero-block" style={{ marginTop: 48 }}>
          <div className="eyebrow">YAMII / SYSTEM</div>
          <h1>
            REFERRAL
            <br />
            MONITOR
          </h1>
          <p className="sub">
            Monitor. Verify. Organize. Swiss precision for Claude referral links.
          </p>
        </div>
        <div className="form-actions">
          {signedIn ? (
            <Link className="btn btn-primary" to="/overview">
              Open dashboard
            </Link>
          ) : (
            <Link className="btn btn-primary" to="/auth">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
