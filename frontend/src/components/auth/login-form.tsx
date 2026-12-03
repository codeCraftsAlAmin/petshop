"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { ErrorNote, Field, Spinner } from "@/components/ui";
import { ApiError, api, errorMessage } from "@/lib/api";
import { safeNext } from "@/lib/format";
import type { User } from "@/lib/types";

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"), "/");
  const { setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const user = await api<User>("/auth/login", { method: "POST", body: { email, password } });
      setUser(user);
      router.replace(next === "/" && user.role === "ADMIN" ? "/admin" : next);
    } catch (err) {
      if (err instanceof ApiError && err.code === "email_not_verified") {
        router.push(`/register?verify=${encodeURIComponent(email)}`);
        return;
      }
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <ErrorNote>{error}</ErrorNote>
      <Field label="Email" htmlFor="email">
        <input id="email" className="field" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password" htmlFor="password">
        <input id="password" className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <div className="text-right text-sm">
        <Link href="/forgot-password" className="font-bold text-cyan-700 underline underline-offset-2">
          Forgot password?
        </Link>
      </div>
      <button type="submit" className="btn btn-primary w-full" disabled={busy || !email || !password}>
        {busy ? <Spinner /> : null} Sign in
      </button>
    </form>
  );
}
