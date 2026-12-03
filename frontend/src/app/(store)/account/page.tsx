import type { Metadata } from "next";
import { ChangePasswordForm, ProfileForm } from "@/components/auth/account-forms";
import { RequireAuth } from "@/components/auth/require-auth";
import { PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
      <PageTitle title="My account" />
      <RequireAuth>
        <div className="space-y-6">
          <ProfileForm />
          <ChangePasswordForm />
        </div>
      </RequireAuth>
    </div>
  );
}
