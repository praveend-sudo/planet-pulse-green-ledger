import { createFileRoute, Link } from "@tanstack/react-router";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { useDataPoints, useMe, usePeriodCtx, useRefData } from "@/hooks/use-pp";
import { Bar, Empty, PageHeader, PillarTag, PPCard } from "@/components/pp/ui";
import { Button } from "@/components/ui/button";
import { countStatuses, expectedPoints } from "@/lib/pp";

export const Route = createFileRoute("/_authenticated/data-entry/")({
  head: () => ({ meta: [{ title: "Data Entry — PlanetPulse" }, { name: "description", content: "Enter quarterly ESG data by segment." }, { property: "og:title", content: "Data Entry — PlanetPulse" }, { property: "og:description", content: "Enter quarterly ESG data by segment." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: DataEntryHome,
});

function DataEntryHome() {
  const me = useMe().data!;
  const ref = useRefData().data!;
  const { periodId } = usePeriodCtx();
  const dps = useDataPoints([periodId]);
  const period = ref.periods.find((p) => p.id === periodId);
  const ownerAssign = me.assignments.filter((a) => a.role_in_segment === "data_owner");
  const segments = me.isLead ? ref.segments : ref.segments.filter((s) => me.assignments.some((a) => a.segment_id === s.id));
  const due = period?.due_date ? parseISO(period.due_date) : null;
  const days = due ? differenceInCalendarDays(due, new Date()) : null;

  return (
    <div>
      <PageHeader title="Data Entry" sub={<>{period?.label} · {period?.status === "open" ? "Open" : "Closed"}{due && <> · due {format(due, "dd MMM yyyy")} ({days !== null && days >= 0 ? `${days} days left` : <span className="text-status-overdue font-semibold">overdue</span>})</>}</>} />
      {segments.length === 0 ? <Empty>You are not assigned to any segment yet. Ask your ESG Head to assign you.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {segments.map((s) => {
            const scope = me.isLead ? undefined : (ownerAssign.some((a) => a.segment_id === s.id) ? ownerAssign : me.assignments);
            const exp = expectedPoints(ref.kpis, ref.entities, { segmentId: s.id, ...(scope ? { assignments: scope } : {}) });
            const c = countStatuses(exp, dps.data ?? [], periodId);
            return (
              <PPCard key={s.id} title={<span className="flex items-center gap-2"><PillarTag pillar={s.pillar} /> {s.name}</span>}>
                <p className="text-xs text-muted-foreground">Owner: {s.owner_department}</p>
                <div className="mt-3 flex items-center gap-3"><Bar pct={c.pct} /><span className="text-sm font-semibold">{c.pct}%</span></div>
                <p className="mt-1 text-xs text-muted-foreground">{c.approved} of {c.expected} approved</p>
                <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                  {([["Draft", c.draft, "text-status-draft"], ["Submitted", c.submitted, "text-status-submitted"], ["Rejected", c.rejected, "text-status-rejected"], ["Missing", c.missing, "text-muted-foreground"]] as const).map(([l, n, cls]) => (
                    <div key={l} className="rounded bg-muted py-1.5"><div className={`text-base font-bold ${cls}`}>{n}</div>{l}</div>
                  ))}
                </div>
                <Button asChild className="mt-4 w-full"><Link to="/data-entry/$segmentId" params={{ segmentId: s.id }}>Enter data</Link></Button>
              </PPCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
