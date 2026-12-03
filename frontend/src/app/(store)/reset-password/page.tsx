import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetForm } from "@/components/auth/password-forms";

// The token is in the URL, so don't send it anywhere as a referrer and keep the page out of search results.
export const metadata: Metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Choose a new password" subtitle="This link works once.">
      <Suspense fallback={<div className="skeleton h-40" />}>
        <ResetForm />
      </Suspense>
    </AuthCard>
  );
}
