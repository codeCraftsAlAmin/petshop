"use client";

import { MailCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useToast } from "@/components/toast";
import { ErrorNote, Field, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { cleanPhone } from "@/lib/format";
import type { User } from "@/lib/types";
import { PASSWORD_HINT } from "./auth-card";

export function RegisterForm() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { show } = useToast();
  const verifyParam = useSearchParams().get("verify");
  const [step, setStep] = useState<"form" | "verify">(verifyParam ? "verify" : "form");
  const [form, setForm] = useState({ full_name: "", email: verifyParam ?? "", phone: "", password: "" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function register(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const phone = form.phone ? cleanPhone(form.phone) : "";
    if (form.phone && !phone) return setError("Enter a mobile number like 01712345678, or leave it blank.");
    setBusy(true);
    setError("");
    try {
      await api("/auth/register", {
        method: "POST",
        body: { email: form.email, password: form.password, full_name: form.full_name, phone: phone || null },
      });
      setStep("verify");
      setCooldown(60);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const user = await api<User>("/auth/verify-otp", { method: "POST", body: { email: form.email, code } });
      setUser(user);
      show("Welcome! Your email is verified.");
      router.replace("/");
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  async function resend() {
    setError("");
    try {
      await api("/auth/resend-otp", { method: "POST", body: { email: form.email } });
      show("We sent a new code.");
      setCooldown(60);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (step === "verify") {
    return (
      <form onSubmit={verify} className="space-y-4" noValidate>
        <p className="flex items-start gap-3 rounded-2xl bg-aubergine-100 p-4 text-sm text-aubergine-800">
          <MailCheck size={20} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            We emailed a 6-digit code to <strong className="break-all">{form.email || "your email"}</strong>. It expires in a few minutes.
          </span>
        </p>
        <ErrorNote>{error}</ErrorNote>
        {!form.email ? (
          <Field label="Email" htmlFor="v-email">
            <input id="v-email" className="field" type="email" required value={form.email} onChange={set("email")} />
          </Field>
        ) : null}
        <Field label="Verification code" htmlFor="code">
          <input
            id="code"
            className="field text-center text-2xl font-extrabold tracking-[0.5em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="\d{6}"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        </Field>
        <button type="submit" className="btn btn-primary w-full" disabled={busy || code.length !== 6 || !form.email}>
          {busy ? <Spinner /> : null} Verify and continue
        </button>
        <button type="button" className="btn btn-ghost w-full" onClick={resend} disabled={cooldown > 0 || !form.email}>
          {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={register} className="space-y-4" noValidate>
      <ErrorNote>{error}</ErrorNote>
      <Field label="Full name" htmlFor="full_name">
        <input id="full_name" className="field" autoComplete="name" required minLength={2} maxLength={100} value={form.full_name} onChange={set("full_name")} />
      </Field>
      <Field label="Email" htmlFor="email">
        <input id="email" className="field" type="email" autoComplete="email" inputMode="email" required value={form.email} onChange={set("email")} />
      </Field>
      <Field label="Mobile (optional)" htmlFor="phone" hint="Used to prefill your delivery details.">
        <input id="phone" className="field" type="tel" autoComplete="tel" inputMode="tel" placeholder="01712345678" value={form.phone} onChange={set("phone")} />
      </Field>
      <Field label="Password" htmlFor="password" hint={PASSWORD_HINT}>
        <input id="password" className="field" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={form.password} onChange={set("password")} />
      </Field>
      <button type="submit" className="btn btn-primary w-full" disabled={busy || !form.email || !form.full_name || form.password.length < 8}>
        {busy ? <Spinner /> : null} Create account
      </button>
    </form>
  );
}
