import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AsciiArt } from "@/components/ascii-art";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/auth")({
  head: () => pageHead("Sign in", "Sign in to YAMII to manage your Claude referral links."),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

function GoogleLogo() {
  return (
    <svg
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      className="size-[18px]"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function AuthPage() {
  const navigate = Route.useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  // Already signed in: go straight to the app.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/overview", replace: true });
    });
  }, [navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await navigate({ to: "/overview", replace: true });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) await navigate({ to: "/overview", replace: true });
        else setNotice("Check your email to confirm your account, then sign in.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("If this email has an account, a reset link is on its way.");
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function oauth(provider: "google" | "lovable") {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw result.error;
      if (result.redirected) return;
      await navigate({ to: "/overview", replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const title =
    mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Reset password";

  return (
    <main className="auth-wrap">
      <div className="auth-box">
        <Link to="/" aria-label="YAMII home" style={{ textDecoration: "none" }}>
          <Logo />
        </Link>
        <AsciiArt art="eye" label="An eye drawn in text characters" />
        <div className="section-header" style={{ marginTop: 24 }}>
          <h1>{title}</h1>
          <p>Your links stay private to your account</p>
        </div>

        <form onSubmit={onSubmit}>
          <div className="form-row">
            <label className="label" htmlFor="auth-email">
              Email
            </label>
            <input
              className="input"
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {mode !== "forgot" && (
            <div className="form-row">
              <label className="label" htmlFor="auth-password">
                Password
              </label>
              <input
                className="input"
                id="auth-password"
                type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          )}
          <button
            className="btn btn-primary"
            type="submit"
            disabled={busy}
            style={{ width: "100%" }}
          >
            {mode === "signin"
              ? "Sign in"
              : mode === "signup"
                ? "Create account"
                : "Send reset link"}
          </button>
        </form>

        {notice && (
          <p className="note" role="status">
            {notice}
          </p>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16, gap: 12 }}>
          {mode === "signin" ? (
            <>
              <button className="link-btn" type="button" onClick={() => setMode("signup")}>
                Create account
              </button>
              <button className="link-btn" type="button" onClick={() => setMode("forgot")}>
                Forgot password
              </button>
            </>
          ) : (
            <button className="link-btn" type="button" onClick={() => setMode("signin")}>
              Back to sign in
            </button>
          )}
        </div>

        {mode !== "forgot" && (
          <>
            <div className="auth-divider">or</div>
            <div style={{ display: "grid", gap: 12 }}>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void oauth("google")}
                className="h-11 w-full gap-[10px] border-[#8E918F] bg-[#131314] px-3 text-sm font-medium text-[#E3E3E3] hover:bg-[#131314]/80 hover:text-[#E3E3E3]"
              >
                <GoogleLogo />
                Continue with Google
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void oauth("lovable")}
                className="h-11 w-full gap-[10px] px-3 text-sm font-medium"
              >
                <LovableMark className="size-[18px]" />
                Continue with Lovable
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
