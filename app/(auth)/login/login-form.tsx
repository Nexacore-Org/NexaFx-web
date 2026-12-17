"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { safeRedirect } from "@/lib/safe-redirect";
import { OTPInput } from "@/components/auth/otp-input";
import { useAttemptLimiter } from "@/hooks/use-attempt-limiter";

const NOTICE_MESSAGES: Record<string, string> = {
  "reset-email-sent":
    "If an account exists for that email, a password reset link has been sent.",
  "password-reset": "Your password has been reset. You can now sign in.",
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const notice = searchParams.get("notice");
  const noticeMessage = notice ? NOTICE_MESSAGES[notice] : undefined;
  const next = safeRedirect(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // #1392: set when the backend asks for a second factor.
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const limiter = useAttemptLimiter();

  async function submitCode(value: string) {
    if (!challengeToken || limiter.isLocked) return;
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login/two-factor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeToken, code: value }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        limiter.increment();
        setCode("");
        setError(data.message ?? "That code is not valid.");
        return;
      }
      limiter.reset();
      router.replace(next);
    } catch {
      setError("Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data.error === "two_factor_required" && data.challengeToken) {
          setChallengeToken(data.challengeToken);
          return;
        }
        setError(
          data.message ?? data.error ?? "Unable to sign in. Please try again.",
        );
        return;
      }

      router.replace(next);
    } catch {
      setError("Unable to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (challengeToken) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <form onSubmit={(e) => { e.preventDefault(); void submitCode(code); }} className="w-full max-w-sm space-y-4">
          <h1 className="text-2xl font-semibold">Two-factor authentication</h1>
          {error ? <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
          {limiter.isLocked ? <p role="status" className="text-sm">Too many attempts. Try again in {Math.ceil((limiter.timeRemaining ?? 0) / 1000)}s.</p> : null}
          {useBackup ? (
            <label className="block text-sm font-medium">Backup code
              <input value={code} onChange={(e) => setCode(e.target.value.trim())} autoComplete="one-time-code" className="mt-1 w-full rounded border p-2" />
            </label>
          ) : (
            <OTPInput value={code} onChange={setCode} disabled={loading || limiter.isLocked} onComplete={(v) => void submitCode(v)} />
          )}
          <button type="submit" disabled={loading || limiter.isLocked || !code} className="w-full rounded bg-blue-600 p-2 text-white disabled:opacity-50">
            {loading ? "Verifying…" : "Verify"}
          </button>
          <button type="button" onClick={() => { setUseBackup(!useBackup); setCode(""); }} className="text-sm text-blue-600 hover:underline">
            {useBackup ? "Use an authenticator code" : "Use a backup code"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4">
        <h1 className="text-2xl font-semibold">Sign in</h1>

        {noticeMessage ? (
          <p
            role="status"
            className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800"
          >
            {noticeMessage}
          </p>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {error}
          </p>
        ) : null}

        <div className="space-y-1">
          <label htmlFor="email" className="block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded border p-2"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="password" className="block text-sm font-medium">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded border p-2"
          />
          <Link
            href="/forgot-password"
            className="text-sm text-blue-600 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded bg-blue-600 p-2 text-white disabled:opacity-50"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
