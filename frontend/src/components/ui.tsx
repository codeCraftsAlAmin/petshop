import { CircleAlert, Loader2 } from "lucide-react";
import Link from "next/link";
import { discountPercent, money } from "@/lib/format";


export function Spinner({ size = 18 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin" aria-hidden />;
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-danger">
      <CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  htmlFor: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-bold text-aubergine-800">
        {label}
      </label>
      {children}
      {hint && !error ? <p className="text-xs text-ink-soft">{hint}</p> : null}
      {error ? <p className="text-xs font-semibold text-danger">{error}</p> : null}
    </div>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-aubergine-900 sm:text-4xl">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-2xl text-ink-soft">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <h2 className="text-xl font-extrabold text-aubergine-900">{title}</h2>
      {text ? <p className="max-w-md text-ink-soft">{text}</p> : null}
      {action}
    </div>
  );
}

export function Price({ price, compareAt, size = "md" }: { price: string; compareAt?: string | null; size?: "md" | "lg" }) {
  const off = discountPercent(price, compareAt ?? null);
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <span className={`font-extrabold text-aubergine-900 ${size === "lg" ? "text-3xl" : "text-lg"}`}>{money(price)}</span>
      {compareAt && off ? (
        <>
          <s className="text-sm text-ink-soft">{money(compareAt)}</s>
          <span className="badge bg-cyan-400 text-aubergine-950">-{off}%</span>
        </>
      ) : null}
    </span>
  );
}

export function Pagination({
  page,
  pages,
  href,
}: {
  page: number;
  pages: number;
  href: (page: number) => string;
}) {
  if (pages <= 1) return null;
  const nums = new Set([1, pages, page - 1, page, page + 1]);
  const list = [...nums].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return (
    <nav aria-label="Pages" className="mt-10 flex flex-wrap items-center justify-center gap-2">
      {page > 1 ? (
        <Link className="btn btn-outline btn-sm" href={href(page - 1)} rel="prev">
          Previous
        </Link>
      ) : null}
      {list.map((n, i) => (
        <span key={n} className="flex items-center gap-2">
          {i > 0 && n - list[i - 1]! > 1 ? <span aria-hidden>…</span> : null}
          <Link
            href={href(n)}
            aria-current={n === page ? "page" : undefined}
            className={`btn btn-sm btn-icon ${n === page ? "btn-primary" : "btn-ghost"}`}
          >
            {n}
          </Link>
        </span>
      ))}
      {page < pages ? (
        <Link className="btn btn-outline btn-sm" href={href(page + 1)} rel="next">
          Next
        </Link>
      ) : null}
    </nav>
  );
}
