"use client";

import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { ErrorNote, Field, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { cleanPhone } from "@/lib/format";
import type { User } from "@/lib/types";
import { PASSWORD_HINT } from "./auth-card";

function Saved({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-green-50 p-3 text-sm font-semibold text-success" role="status">
      <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden /> {children}
    </p>
  );
}

export function ProfileForm() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    const cleaned = phone.trim() ? cleanPhone(phone) : null;
    if (phone.trim() && !cleaned) {
      setError("Enter a Bangladeshi mobile number like 01712345678.");
      setBusy(false);
      return;
    }
    try {
      const updated = await api<User>("/auth/me", { method: "PATCH", body: { full_name: name.trim(), phone: cleaned } });
      setUser(updated);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6" noValidate>
      <h2 className="text-lg font-extrabold text-aubergine-900">Your details</h2>
      <ErrorNote>{error}</ErrorNote>
      {saved ? <Saved>Saved.</Saved> : null}
      <Field label="Email" htmlFor="acc-email" hint="Your email can't be changed here.">
        <input id="acc-email" className="field" value={user?.email ?? ""} disabled readOnly />
      </Field>
      <Field label="Full name" htmlFor="acc-name">
        <input id="acc-name" className="field" autoComplete="name" required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Phone" htmlFor="acc-phone" hint="Used for delivery calls, e.g. 01712345678.">
        <input id="acc-phone" className="field" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={busy || name.trim().length < 2}>
        {busy ? <Spinner /> : null} Save changes
      </button>
    </form>
  );
}

export function ChangePasswordForm() {
  const { setUser } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      setUser(await api<User>("/auth/change-password", { method: "POST", body: { current_password: current, new_password: next } }));
      setCurrent("");
      setNext("");
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6" noValidate>
      <h2 className="text-lg font-extrabold text-aubergine-900">Change password</h2>
      <ErrorNote>{error}</ErrorNote>
      {saved ? <Saved>Password changed. Other devices were signed out.</Saved> : null}
      <Field label="Current password" htmlFor="cur-pw">
        <input id="cur-pw" className="field" type="password" autoComplete="current-password" required maxLength={128} value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" htmlFor="new-pw" hint={PASSWORD_HINT}>
        <input id="new-pw" className="field" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <button type="submit" className="btn btn-primary" disabled={busy || !current || next.length < 8}>
        {busy ? <Spinner /> : null} Update password
      </button>
    </form>
  );
}
