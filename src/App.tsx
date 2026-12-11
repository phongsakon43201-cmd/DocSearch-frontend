import { useEffect, useMemo, useState } from "react";
import { AuthPage } from "./pages/AuthPage";
import { WorkspacePage } from "./pages/WorkspacePage";
import { createAuthRuntime } from "./lib/authGateway";
import type { AuthUser } from "./lib/apiClient";

export default function App() {
  const runtime = useMemo(() => createAuthRuntime(), []);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    runtime.gateway.setUnauthorizedHandler(() => {
      setUser(null);
      setSessionExpired(true);
      setError("");
    });
    if (!runtime.storage.getToken()) {
      setRestoring(false);
      return;
    }
    let active = true;
    runtime.gateway.me().then((currentUser) => {
      if (active) setUser({ user_id: currentUser.user_id, email: currentUser.email });
    }).catch((cause: unknown) => {
      if (!active) return;
      if (!(cause instanceof Error && "status" in cause && cause.status === 401)) {
        setError("We could not restore your session. Please try again.");
      }
    }).finally(() => {
      if (active) setRestoring(false);
    });
    return () => { active = false; };
  }, [runtime]);

  async function signIn(credentials: { email: string; password: string }) {
    setBusy(true);
    setError("");
    try {
      const result = await runtime.gateway.login(credentials);
      setUser(result.user);
      setSessionExpired(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signUp(credentials: { email: string; password: string }) {
    setBusy(true);
    setError("");
    try {
      const result = await runtime.gateway.signup(credentials);
      setUser(result.user);
      setSessionExpired(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Account creation failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    runtime.gateway.logout();
    setUser(null);
    setSessionExpired(false);
    setError("");
  }

  if (restoring) {
    return <main className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">Restoring your session…</main>;
  }

  if (!user) {
    return (
      <AuthPage
        busy={busy}
        error={error}
        isMock={runtime.isMock}
        onLogin={signIn}
        onSignup={signUp}
        sessionExpired={sessionExpired}
      />
    );
  }

  return <WorkspacePage gateway={runtime.gateway} isMock={runtime.isMock} onLogout={signOut} user={user} />;
}
