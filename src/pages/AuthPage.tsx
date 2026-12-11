import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Sparkles } from "lucide-react";
import type { AuthCredentials } from "../lib/apiClient";

type AuthMode = "login" | "signup";

interface AuthPageProps {
  onLogin: (credentials: AuthCredentials) => Promise<void> | void;
  onSignup: (credentials: AuthCredentials) => Promise<void> | void;
  busy?: boolean;
  error?: string;
  notice?: string;
  sessionExpired?: boolean;
  isMock?: boolean;
}

export function AuthPage({
  onLogin,
  onSignup,
  busy = false,
  error,
  notice,
  sessionExpired = false,
  isMock = false,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [validationMessage, setValidationMessage] = useState("");
  const isSignup = mode === "signup";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationMessage("");
    if (isSignup && password !== confirmPassword) {
      setValidationMessage("Passwords do not match.");
      return;
    }
    const credentials = { email: email.trim(), password };
    if (isSignup) await onSignup(credentials);
    else await onLogin(credentials);
  }

  return (
    <main className="auth-screen min-h-screen px-4 py-8 sm:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center justify-center">
        <section className="grid w-full overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_28px_90px_-40px_rgba(15,23,42,.28)] lg:grid-cols-[1.05fr_.95fr]">
          <div className="auth-intro relative hidden min-h-[650px] flex-col justify-between overflow-hidden bg-slate-950 p-10 text-white lg:flex xl:p-14">
            <div aria-hidden="true" className="auth-orb auth-orb-one" />
            <div aria-hidden="true" className="auth-orb auth-orb-two" />
            <div className="relative z-10 flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-2xl bg-blue-500 text-white shadow-lg shadow-blue-950/40">
                <Sparkles size={19} strokeWidth={2.2} />
              </span>
              <span className="text-[15px] font-semibold tracking-tight">DocSearch</span>
              <span className="rounded-md border border-white/15 px-2 py-1 text-[10px] font-semibold uppercase tracking-[.16em] text-slate-300">Enterprise</span>
            </div>
            <div className="relative z-10 max-w-lg pb-5">
              <p className="mb-5 text-xs font-semibold uppercase tracking-[.2em] text-blue-300">Knowledge, grounded</p>
              <h1 className="text-4xl font-semibold leading-[1.12] tracking-[-.04em] xl:text-[52px]">
                Answers you can trace back to your documents.
              </h1>
              <p className="mt-6 max-w-md text-sm leading-7 text-slate-300">
                Search your organization&apos;s knowledge with clear references, structured answers, and controls built for enterprise teams.
              </p>
              <div className="mt-10 flex items-center gap-3 text-xs text-slate-300">
                <span className="grid size-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-blue-200"><LockKeyhole size={16} /></span>
                <span>Private workspace<br /><span className="text-slate-500">Your documents stay under your organization&apos;s access rules.</span></span>
              </div>
            </div>
            <p className="relative z-10 text-[11px] text-slate-500">DocSearch v2 · Enterprise AI Knowledge Platform</p>
          </div>

          <div className="flex min-h-[620px] items-center justify-center px-6 py-10 sm:px-12 lg:px-10 xl:px-16">
            <div className="w-full max-w-[390px]">
              <div className="mb-8 flex items-center gap-3 lg:hidden">
                <span className="grid size-10 place-items-center rounded-2xl bg-blue-600 text-white"><Sparkles size={19} /></span>
                <span className="font-semibold tracking-tight text-slate-900">DocSearch</span>
              </div>
              <div className="mb-8">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.17em] text-blue-700">Workspace access</p>
                <h2 className="text-[28px] font-semibold tracking-[-.04em] text-slate-950">
                  {isSignup ? "Create your account" : "Welcome back"}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {isSignup ? "Start building a trusted knowledge workspace." : "Sign in to continue to your knowledge workspace."}
                </p>
              </div>

              {isMock && (
                <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
                  Demo mode is enabled. Sign in with any email and an eight-character password.
                </div>
              )}
              {sessionExpired && (
                <div role="status" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                  Your session expired. Please sign in again.
                  {notice ? <span className="mt-1 block">{notice}</span> : null}
                </div>
              )}
              {error ? <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">{error}</p> : null}
              {!sessionExpired && notice ? <p role="status" className="mb-5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-sm text-blue-900">{notice}</p> : null}

              <form className="space-y-4" onSubmit={handleSubmit}>
                <div>
                  <label className="form-label" htmlFor="auth-email">Email address</label>
                  <input
                    autoComplete="email"
                    className="form-input"
                    id="auth-email"
                    name="email"
                    onChange={(event) => setEmail(event.currentTarget.value)}
                    placeholder="name@company.com"
                    required
                    type="email"
                    value={email}
                  />
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="form-label mb-0" htmlFor="auth-password">Password</label>
                    {!isSignup ? <span className="text-[11px] text-slate-400">At least 8 characters</span> : null}
                  </div>
                  <div className="relative">
                    <input
                      autoComplete={isSignup ? "new-password" : "current-password"}
                      className="form-input pr-12"
                      id="auth-password"
                      minLength={8}
                      name="password"
                      onChange={(event) => setPassword(event.currentTarget.value)}
                      placeholder="Enter your password"
                      required
                      type={showPassword ? "text" : "password"}
                      value={password}
                    />
                    <button
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-400 hover:text-slate-700"
                      onClick={() => setShowPassword((current) => !current)}
                      type="button"
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                {isSignup ? (
                  <div>
                    <label className="form-label" htmlFor="auth-confirm-password">Confirm password</label>
                    <input
                      autoComplete="new-password"
                      className="form-input"
                      id="auth-confirm-password"
                      minLength={8}
                      onChange={(event) => setConfirmPassword(event.currentTarget.value)}
                      placeholder="Re-enter your password"
                      required
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                    />
                  </div>
                ) : null}

                {validationMessage ? <p role="alert" className="text-sm text-rose-700">{validationMessage}</p> : null}
                <button className="auth-submit" disabled={busy} type="submit">
                  <span>{busy ? "Please wait…" : isSignup ? "Create account" : "Sign in"}</span>
                  <ArrowRight aria-hidden="true" size={17} />
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-slate-500">
                {isSignup ? "Already have an account?" : "New to DocSearch?"}{" "}
                <button
                  className="font-semibold text-blue-700 underline-offset-4 hover:underline"
                  onClick={() => {
                    setMode(isSignup ? "login" : "signup");
                    setValidationMessage("");
                  }}
                  type="button"
                >
                  {isSignup ? "Sign in" : "Create account"}
                </button>
              </p>
              <p className="mt-9 text-center text-[11px] leading-5 text-slate-400">
                By continuing, you agree to your organization&apos;s acceptable-use and data-handling policies.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
