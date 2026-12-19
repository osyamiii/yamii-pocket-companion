import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("New password", "Choose a new password for your YAMII account."),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = Route.useNavigate();
  const [password, setPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  // The link in the email opens this page with a recovery session.
  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast("Password updated");
      await navigate({ to: "/overview", replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-wrap">
      <div className="auth-box">
        <Logo />
        <div className="section-header" style={{ marginTop: 32 }}>
          <h1>New password</h1>
          <p>Choose a new password</p>
        </div>
        {ready ? (
          <form onSubmit={onSubmit}>
            <div className="form-row">
              <label className="label" htmlFor="new-password">
                New password
              </label>
              <input
                className="input"
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={busy}
              style={{ width: "100%" }}
            >
              Save password
            </button>
          </form>
        ) : (
          <p className="note">Open this page from the reset link sent to your email.</p>
        )}
      </div>
    </main>
  );
}
