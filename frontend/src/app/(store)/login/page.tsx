import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage() {
  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to place orders and track them."
      footer={
        <>
          New here?{" "}
          <Link href="/register" className="font-bold text-cyan-700 underline underline-offset-2">
            Create an account
          </Link>
        </>
      }
    >
      <Suspense fallback={<div className="skeleton h-56" />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
