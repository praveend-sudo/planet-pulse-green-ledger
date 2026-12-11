import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Status } from "@/lib/pp";

export function Leaf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 font-bold tracking-tight", className)}>
      <Leaf className="h-6 w-6" /> <span className="text-xl">planetpulse</span>
    </div>
  );
}

export function PPCard({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("overflow-hidden rounded-lg border border-border bg-card print-area", className)}>
      {title !== undefined && (
        <header className="flex items-center justify-between gap-2 bg-strip px-4 py-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

const STATUS_CLS: Record<Status | "missing", string> = {
  draft: "bg-status-draft/15 text-status-draft",
  submitted: "bg-status-submitted/15 text-status-submitted",
  approved: "bg-status-approved/15 text-status-approved",
  rejected: "bg-status-rejected/15 text-status-rejected",
  missing: "bg-muted text-muted-foreground border border-dashed border-border",
};
export function StatusChip({ status }: { status: Status | "missing" }) {
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-semibold capitalize", STATUS_CLS[status])}>{status}</span>;
}

export function Bar({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

export function PillarTag({ pillar }: { pillar: string }) {
  return <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-secondary-foreground">{pillar}</span>;
}

export function PageHeader({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{children}</div>;
}
