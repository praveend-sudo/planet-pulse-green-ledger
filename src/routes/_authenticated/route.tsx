import { createFileRoute, redirect, Outlet, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Home, ClipboardEdit, CheckSquare, FileBarChart, Settings, LogOut, ListChecks } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PeriodProvider, useMe, usePeriodCtx, useRefData } from "@/hooks/use-pp";
import { Wordmark } from "@/components/pp/ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABEL } from "@/lib/pp";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: Layout,
});

function Layout() {
  const ref = useRefData();
  if (!ref.data) return <div className="p-8"><Skeleton className="h-10 w-64" /></div>;
  return (
    <PeriodProvider periods={ref.data.periods}>
      <Shell />
    </PeriodProvider>
  );
}

function Shell() {
  const me = useMe();
  const ref = useRefData();
  const { periodId, setPeriodId } = usePeriodCtx();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const pending = useQuery({
    queryKey: ["pending-count", periodId, me.data?.userId],
    enabled: !!me.data && !!periodId,
    queryFn: async () => {
      const { data } = await supabase.from("data_points").select("id,entered_by,kpi_id").eq("status", "submitted").eq("period_id", periodId);
      const m = me.data!;
      const segs = new Set(m.assignments.filter((a) => a.role_in_segment === "checker").map((a) => a.segment_id));
      return (data ?? []).filter((d) => d.entered_by !== m.userId && (m.isLead || segs.has(ref.data?.kpis.find((k) => k.id === d.kpi_id)?.segment_id ?? ""))).length;
    },
  });
  const m = me.data;
  const isChecker = !!m && (m.isLead || m.roles.includes("checker"));

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const nav = [
    { to: "/home", label: "Home", icon: Home, show: true },
    { to: "/data-entry", label: "Data Entry", icon: ClipboardEdit, show: true },
    { to: "/data-overview", label: "Data Overview", icon: ListChecks, show: true },
    { to: "/approvals", label: "Approvals", icon: CheckSquare, show: isChecker, badge: pending.data },
    { to: "/reports", label: "Reports", icon: FileBarChart, show: true },
    { to: "/setup", label: "Setup", icon: Settings, show: !!m?.isLead },
  ] as const;

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="no-print sticky top-0 flex h-screen w-16 shrink-0 flex-col bg-sidebar-gradient text-sidebar-foreground sm:w-60">
        <div className="px-5 py-6"><Wordmark className="[&>span]:hidden sm:[&>span]:block" /></div>
        <nav className="flex-1 space-y-1 px-2 sm:px-3">
          {nav.filter((n) => n.show).map((n) => (
            <Link key={n.to} to={n.to} title={n.label} aria-label={n.label} className="flex items-center justify-center gap-3 rounded-full px-2 py-3 text-sm font-medium text-sidebar-foreground/90 hover:bg-sidebar-accent sm:justify-start sm:px-4 sm:py-2"
              activeProps={{ className: "!bg-sidebar-primary !text-sidebar-primary-foreground" }}>
              <n.icon className="h-4 w-4 shrink-0" /> <span className="hidden flex-1 sm:block">{n.label}</span>
              {"badge" in n && n.badge ? <span className="hidden rounded-full bg-status-rejected px-1.5 text-xs font-bold text-primary-foreground sm:block">{n.badge}</span> : null}
            </Link>
          ))}
        </nav>
        <button onClick={signOut} title="Sign out" aria-label="Sign out" className="m-2 flex items-center justify-center gap-3 rounded-full px-2 py-3 text-sm hover:bg-sidebar-accent sm:m-3 sm:justify-start sm:px-4 sm:py-2"><LogOut className="h-4 w-4 shrink-0" /> <span className="hidden sm:block">Sign out</span></button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card px-3 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Reporting period</span>
            <Select value={periodId} onValueChange={setPeriodId}>
              <SelectTrigger className="w-44" aria-label="Reporting period"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ref.data?.periods.map((p) => <SelectItem key={p.id} value={p.id}>{p.label} · {p.status === "open" ? "Open" : "Closed"}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="font-semibold">{m?.fullName}</span>
            {m?.roles.map((r) => <span key={r} className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">{ROLE_LABEL[r]}</span>)}
          </div>
        </header>
        <main className="min-w-0 flex-1 p-3 sm:p-6">{periodId && m ? <Outlet /> : <Skeleton className="h-40 w-full" />}</main>
      </div>
    </div>
  );
}
