import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default function RegisterPage() {
  return (
    <AuthCard
      title="Create your account"
      subtitle="We'll email you a code to confirm it's you."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-bold text-cyan-700 underline underline-offset-2">
            Sign in
          </Link>
        </>
      }
    >
      <Suspense fallback={<div className="skeleton h-72" />}>
        <RegisterForm />
      </Suspense>
    </AuthCard>
  );
}
