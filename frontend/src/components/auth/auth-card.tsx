import { PawPrint } from "lucide-react";

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
      <div className="card p-6 sm:p-8">
        <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-aubergine-800 text-cyan-400">
          <PawPrint size={24} aria-hidden />
        </span>
        <h1 className="text-2xl font-extrabold tracking-tight text-aubergine-900">{title}</h1>
        {subtitle ? <p className="mt-1 text-ink-soft">{subtitle}</p> : null}
        <div className="mt-6">{children}</div>
      </div>
      {footer ? <p className="mt-5 text-center text-sm text-ink-soft">{footer}</p> : null}
    </div>
  );
}

export const PASSWORD_HINT = "At least 8 characters, with a letter and a number.";
