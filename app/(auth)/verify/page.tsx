"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAttemptLimiter } from "@/hooks/use-attempt-limiter";
import { OTPInput } from "@/components/auth/otp-input";

export default function VerifyPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get("email") ?? "";
  const {
    failedAttempts,
    isLocked,
    timeRemaining,
    increment,
    reset,
    getDelay,
  } = useAttemptLimiter();
  const [status, setStatus] = useState<
    "idle" | "verifying" | "success" | "error"
  >("idle");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");

  const handleSubmit = async (code: string) => {
    if (status === "verifying" || isLocked) return;
    setStatus("verifying");
    setMessage("");

    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
        credentials: "include",
      });

      if (res.status === 429) {
        const retryAfter = res.headers.get("Retry-After");
        const waitTime = retryAfter
          ? parseInt(retryAfter, 10) * 1000
          : getDelay(failedAttempts + 1);
        increment();
        setStatus("error");
        setMessage(
          `Too many failed attempts. Please wait ${Math.round(waitTime / 1000)}s before trying again.`,
        );
        return;
      }

      if (!res.ok) {
        increment();
        setStatus("error");
        setMessage("Invalid or expired code. Please try again.");
        return;
      }

      setStatus("success");
      reset();
      router.replace("/dashboard");
    } catch {
      increment();
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  };

  const handleResend = async () => {
    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        credentials: "include",
      });

      if (res.status === 429) {
        const retryAfter = res.headers.get("Retry-After");
        const seconds = Number.parseInt(retryAfter ?? "", 10);
        const waitSeconds =
          Number.isFinite(seconds) && seconds > 0 ? seconds : 30;
        setStatus("error");
        setMessage(
          `Too many requests. Please wait ${waitSeconds}s before requesting another code.`,
        );
        return;
      }

      if (!res.ok) return;
      setCode("");
      reset();
    } catch {
      // ignore
    }
  };

  if (isLocked) {
    return (
      <div>
        <h1>Account Locked</h1>
        <p>
          Too many failed attempts. Please wait{" "}
          <strong>{Math.round((timeRemaining ?? 0) / 1000)}</strong>s before
          trying again.
        </p>
        <OTPInput value="" onChange={() => {}} disabled />
      </div>
    );
  }

  return (
    <div>
      <h1>Verify Your Code</h1>
      <OTPInput
        value={code}
        onChange={setCode}
        length={6}
        onComplete={handleSubmit}
        onResend={handleResend}
        disabled={status === "verifying"}
      />
      {status === "error" && (
        <p role="alert" style={{ color: "red" }}>
          {message}
        </p>
      )}
      {status === "success" && <p>Verification successful!</p>}
    </div>
  );
}
