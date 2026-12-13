"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import PasswordInput from "./PasswordInput";

type ResetResponse = {
  data?: {
    message?: string;
    resendAfterSeconds?: number;
  };
  error?: {
    code?: string;
    message?: string;
  };
};

type PasswordResetFormProps = {
  next: string;
};

function getErrorMessage(result: ResetResponse) {
  if (result.error?.code === "EMAIL_DELIVERY_NOT_CONFIGURED") {
    return "Password reset email delivery is not configured yet. Please contact the Barko team.";
  }
  if (result.error?.code === "EMAIL_DELIVERY_FAILED" || result.error?.code === "RESET_SERVICE_UNAVAILABLE") {
    return "We could not send or verify the reset code right now. Please try again shortly.";
  }
  return result.error?.message || "Password reset could not be completed. Please try again.";
}

export default function PasswordResetForm({ next }: PasswordResetFormProps) {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [stage, setStage] = useState<"request" | "reset" | "complete">("request");
  const [resendCountdown, setResendCountdown] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (stage !== "reset" || resendCountdown === 0) return;
    const timer = setTimeout(() => setResendCountdown((current) => Math.max(0, current - 1)), 1000);
    return () => clearTimeout(timer);
  }, [stage, resendCountdown]);

  async function requestCode() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const result = await response.json() as ResetResponse;
      if (!response.ok || !result.data) {
        setError(getErrorMessage(result));
        return;
      }
      setMessage(result.data.message || "If an account exists for that email, a reset code has been sent.");
      setResendCountdown(result.data.resendAfterSeconds ?? 60);
      setStage("reset");
    } catch {
      setError("Password reset service is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await requestCode();
  }

  async function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("newPassword") || "");
    const confirmPassword = String(formData.get("confirmPassword") || "");
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      setBusy(false);
      return;
    }

    try {
      const response = await fetch("/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp, password })
      });
      const result = await response.json() as ResetResponse;
      if (!response.ok || !result.data) {
        setError(getErrorMessage(result));
        return;
      }
      setMessage(result.data.message || "Password updated. You can now sign in.");
      setStage("complete");
    } catch {
      setError("Password reset service is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="password-reset-form">
      {message && <p className="auth-success" role="status">{message}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {stage === "request" && (
        <form className="auth-form" onSubmit={handleRequest}>
          <label>Email address
            <input
              autoComplete="email"
              maxLength={254}
              name="email"
              onChange={(event) => setEmail(event.currentTarget.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <p className="auth-helper">If an account exists, we’ll email a six-digit code. It expires in one minute; you can request another code after one minute.</p>
          <button className="button primary auth-submit" disabled={busy} type="submit">
            {busy ? "Sending code…" : "Send reset code"}
          </button>
        </form>
      )}
      {stage === "reset" && (
        <>
          <form className="auth-form" onSubmit={handleReset}>
            <label>Six-digit code
              <input
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                name="otp"
                onChange={(event) => setOtp(event.currentTarget.value.replace(/\D/g, "").slice(0, 6))}
                pattern="[0-9]{6}"
                required
                type="text"
                value={otp}
              />
            </label>
            <PasswordInput autoComplete="new-password" label="New password" maxLength={128} minLength={12} name="newPassword" required />
            <PasswordInput autoComplete="new-password" label="Confirm new password" maxLength={128} minLength={12} name="confirmPassword" required />
            <p className="auth-helper">The code expires in one minute. You can request another in {resendCountdown} seconds.</p>
            <button className="button primary auth-submit" disabled={busy} type="submit">
              {busy ? "Updating password…" : "Reset password"}
            </button>
          </form>
          <div className="auth-resend-row">
            <button className="auth-text-button" disabled={busy || resendCountdown > 0} onClick={requestCode} type="button">
              Resend code{resendCountdown > 0 ? ` in ${resendCountdown}s` : ""}
            </button>
            <button className="auth-text-button" disabled={busy} onClick={() => {
              setStage("request");
              setOtp("");
              setError("");
              setMessage("");
              setResendCountdown(0);
            }} type="button">
              Change email
            </button>
          </div>
        </>
      )}
      {stage === "complete" && (
        <div className="auth-recovery-note">
          <strong>Password updated</strong>
          <p>You can now sign in with your new password.</p>
          <Link className="button primary" href={`/signin?next=${encodeURIComponent(next)}`}>Back to sign in</Link>
        </div>
      )}
    </div>
  );
}
