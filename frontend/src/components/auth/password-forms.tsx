"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ErrorNote, Field, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { PASSWORD_HINT } from "./auth-card";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/auth/forgot-password", { method: "POST", body: { email } });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p className="flex items-start gap-3 rounded-2xl bg-aubergine-100 p-4 text-aubergine-800" role="status">
        <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-success" aria-hidden />
        <span>If an account exists for that email, a reset link is on its way. It works once and expires soon.</span>
      </p>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <ErrorNote>{error}</ErrorNote>
      <Field label="Email" htmlFor="email">
        <input id="email" className="field" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <button type="submit" className="btn btn-primary w-full" disabled={busy || !email}>
        {busy ? <Spinner /> : null} Send reset link
      </button>
    </form>
  );
}

export function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, new_password: password } });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!token) return <ErrorNote>This reset link is incomplete. Please use the link from your email.</ErrorNote>;
  if (done) {
    return (
      <div className="space-y-4" role="status">
        <p className="flex items-start gap-3 rounded-2xl bg-green-50 p-4 text-success">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden />
          <span className="font-semibold">Password updated. You&apos;ve been signed out everywhere.</span>
        </p>
        <Link href="/login" className="btn btn-primary w-full">
          Sign in
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <ErrorNote>{error}</ErrorNote>
      <Field label="New password" htmlFor="new-password" hint={PASSWORD_HINT}>
        <input id="new-password" className="field" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <button type="submit" className="btn btn-primary w-full" disabled={busy || password.length < 8}>
        {busy ? <Spinner /> : null} Set new password
      </button>
    </form>
  );
}
