"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [linkExpired, setLinkExpired] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!code) {
      setError("Invalid or expired code");
      return;
    }

    setPending(true);

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      setPending(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: code, password: newPassword }),
        credentials: "include",
      });

      const data = await res.json().catch(() => null);

      if (
        (res.status === 400 && data?.code === "INVALID_TOKEN") ||
        res.status === 401
      ) {
        setLinkExpired(true);
        return;
      }

      if (!res.ok) {
        setError(
          typeof data?.message === "string"
            ? data.message
            : "Failed to reset password",
        );
        return;
      }

      router.push("/login?notice=password-reset");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  };

  if (!code || linkExpired) {
    return (
      <div className="max-w-md p-6" data-testid="invalid-or-expired">
        <h2>Reset Password</h2>
        <p className="mt-4 text-sm text-gray-700">
          This password reset link is invalid or has expired.
        </p>
        <Link
          href="/forgot-password"
          className="mt-4 inline-block rounded bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
        >
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-md p-6">
      <h2>Reset Password</h2>
      {error && <p style={{ color: "red" }}>{error}</p>}
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label
            className="mb-2 block text-sm font-medium"
            htmlFor="new-password"
          >
            New Password
          </label>
          <input
            id="new-password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={pending}
            required
            minLength={8}
            className="w-full appearance-none rounded border border-gray-400 px-3 py-2 leading-tight text-gray-700 shadow focus:border-transparent focus:ring-2 focus:ring-blue-500 focus:outline-none"
            placeholder="enter new password"
          />
          <p className="text-xs text-gray-500">
            Minimum 8 characters, at least one letter and one number
          </p>
        </div>

        <div>
          <label
            className="mb-2 block text-sm font-medium"
            htmlFor="confirm-password"
          >
            Confirm Password
          </label>
          <input
            id="confirm-password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={pending}
            required
            className="w-full appearance-none rounded border border-gray-400 px-3 py-2 leading-tight text-gray-700 shadow focus:border-transparent focus:ring-2 focus:ring-blue-500 focus:outline-none"
            placeholder="confirm password"
          />
        </div>

        <button
          type="submit"
          disabled={pending}
          className="rounded bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
        >
          {pending ? "Setting..." : "Reset Password"}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md p-6">
          <h2>Reset Password</h2>
          <p className="text-sm text-gray-500">Loading…</p>
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
