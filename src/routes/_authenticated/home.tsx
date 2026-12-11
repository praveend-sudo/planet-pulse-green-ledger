import { createFileRoute, Link } from "@tanstack/react-router";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { useDataPoints, useEmissions, useMe, usePeriodCtx, useRefData } from "@/hooks/use-pp";
import { Bar, Empty, PageHeader, PPCard } from "@/components/pp/ui";
import { Button } from "@/components/ui/button";
import { DataDownload } from "@/components/pp/data-download";
import { countStatuses, expectedPoints, fmt, prevPeriod, rag } from "@/lib/pp";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({ meta: [{ title: "Home — PlanetPulse" }, { name: "description", content: "Your ESG tasks and progress." }, { property: "og:title", content: "Home — PlanetPulse" }, { property: "og:description", content: "Your ESG tasks and progress." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: HomePage,
});

const REPORT_LINKS = [["summary", "ESG performance summary"], ["carbon", "Carbon footprint"], ["gri", "GRI content index"], ["completion", "Data completion and status"]] as const;

function HomePage() {
  const me = useMe().data!;
  const ref = useRefData().data!;
  const { periodId } = usePeriodCtx();
  const period = ref.periods.find((p) => p.id === periodId);
  const prev = prevPeriod(ref.periods, period);
  const dps = useDataPoints(prev ? [periodId, prev.id] : [periodId]);
  const em = useEmissions(prev ? [periodId, prev.id] : [periodId]);
  const all = dps.data ?? [];
  const days = period?.due_date ? differenceInCalendarDays(parseISO(period.due_date), new Date()) : null;
  const dueTxt = period?.due_date ? `Due ${format(parseISO(period.due_date), "dd MMM yyyy")}${days !== null ? (days >= 0 ? ` · ${days} days left` : " · overdue") : ""}` : "";

  const isOwner = me.roles.includes("data_owner");
  const isChecker = me.roles.includes("checker");
  return (
    <div className="space-y-6">
      <PageHeader title={`Welcome, ${me.fullName.split(" ")[0]}`} sub={`${period?.label} · ${dueTxt}`} action={<DataDownload me={me} refData={ref} periods={period ? [period] : []} points={all} loading={dps.isFetching || dps.isError} label={period?.label ?? ""} />} />
      {isOwner && <OwnerTasks />}
      {isChecker && <CheckerPanel />}
      {me.isLead && <LeadDashboard />}
    </div>
  );

  function OwnerTasks() {
    const own = me.assignments.filter((a) => a.role_in_segment === "data_owner");
    const rejected = all.filter((d) => d.period_id === periodId && d.status === "rejected" && d.entered_by === me.userId);
    return (
      <>
        <PPCard title={`My tasks for ${period?.label}`}>
          {own.length === 0 ? <Empty>No assignments yet.</Empty> : <div className="grid gap-3 md:grid-cols-2">
            {own.map((a) => {
              const s = ref.segments.find((x) => x.id === a.segment_id);
              const c = countStatuses(expectedPoints(ref.kpis, ref.entities, { segmentId: a.segment_id, assignments: [a] }), all, periodId);
              return (
                <div key={a.id} className="rounded-lg border border-border p-4">
                  <p className="font-semibold">{s?.name}</p>
                  <p className="text-xs text-muted-foreground">{a.entity_id ? ref.entities.find((e) => e.id === a.entity_id)?.name : "All branches"} · {dueTxt}</p>
                  <div className="mt-3 flex items-center gap-2"><Bar pct={c.pct} /><span className="text-sm font-semibold">{c.pct}%</span></div>
                  <p className="mt-1 text-xs text-muted-foreground">{c.missing} missing · {c.draft} draft · {c.submitted} submitted · <span className={c.rejected ? "font-semibold text-status-rejected" : ""}>{c.rejected} rejected</span></p>
                  <Button asChild size="lg" className="mt-3 w-full"><Link to="/data-entry/$segmentId" params={{ segmentId: a.segment_id }} search={a.entity_id && ref.entities.find((e) => e.id === a.entity_id)?.type === "branch" ? { entity: a.entity_id } : {}}>Continue</Link></Button>
                </div>);
            })}
          </div>}
        </PPCard>
        <PPCard title="Recent rejections">
          {rejected.length === 0 ? <Empty>No rejections. Nice work.</Empty> : <ul className="space-y-2 text-sm">{rejected.slice(0, 8).map((d) => { const k = ref.kpis.find((x) => x.id === d.kpi_id); return <li key={d.id}><span className="font-mono text-xs">{k?.code}</span> {k?.name} · {ref.entities.find((e) => e.id === d.entity_id)?.name} — <span className="text-status-rejected">{d.review_comment}</span></li>; })}</ul>}
        </PPCard>
      </>
    );
  }

  function CheckerPanel() {
    const segs = me.assignments.filter((a) => a.role_in_segment === "checker").map((a) => a.segment_id);
    const pend = all.filter((d) => d.period_id === periodId && d.status === "submitted" && d.entered_by !== me.userId && segs.includes(ref.kpis.find((k) => k.id === d.kpi_id)?.segment_id ?? ""));
    const oldest = [...pend].sort((a, b) => (a.submitted_at ?? "").localeCompare(b.submitted_at ?? ""))[0];
    return (
      <PPCard title="Pending approvals" action={<Button asChild size="sm"><Link to="/approvals">Open inbox</Link></Button>}>
        <div className="grid gap-3 sm:grid-cols-3">
          {segs.map((s) => <div key={s} className="rounded border border-border p-3"><p className="text-xs text-muted-foreground">{ref.segments.find((x) => x.id === s)?.name}</p><p className="text-2xl font-bold">{pend.filter((d) => ref.kpis.find((k) => k.id === d.kpi_id)?.segment_id === s).length}</p></div>)}
        </div>
        {oldest && <p className="mt-3 text-sm text-muted-foreground">Oldest waiting: {ref.kpis.find((k) => k.id === oldest.kpi_id)?.name} · {ref.entities.find((e) => e.id === oldest.entity_id)?.name} · since {oldest.submitted_at ? format(parseISO(oldest.submitted_at), "dd MMM yyyy") : "—"}</p>}
      </PPCard>
    );
  }

  function LeadDashboard() {
    const exp = expectedPoints(ref.kpis, ref.entities);
    const c = countStatuses(exp, all, periodId);
    const bank = (code: string, pid: string | undefined) => { const k = ref.kpis.find((x) => x.code === code); if (!k || !pid) return null; const v = all.filter((d) => d.kpi_id === k.id && d.period_id === pid && d.status === "approved"); return v.length ? v.reduce((a, d) => a + Number(d.value), 0) : null; };
    const tco2 = (pid: string | undefined) => { const r = (em.data ?? []).filter((x) => x.period_id === pid && (x.scope === 1 || x.scope === 2)); return r.length ? r.reduce((a, x) => a + Number(x.tco2e), 0) : null; };
    const s03 = (pid: string | undefined) => bank("S03", pid);
    const tiles = [["Total tCO2e (Scope 1+2)", tco2(periodId), tco2(prev?.id), "tCO2e"], ["Electricity", bank("E01", periodId), bank("E01", prev?.id), "kWh"], ["Green loans outstanding", bank("E08", periodId), bank("E08", prev?.id), "LKR mn"], ["Total employees", bank("S01", periodId), bank("S01", prev?.id), ""], ["Female employees", bank("S02", periodId), bank("S02", prev?.id), "%"], ["Training hours per employee", s03(periodId), s03(prev?.id), "hours"]] as const;
    const R = 52, C = 2 * Math.PI * R;
    return (
      <>
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <PPCard title="Period progress">
            <div className="flex flex-col items-center">
              <svg viewBox="0 0 120 120" className="h-36 w-36" role="img" aria-label={`${c.pct}% approved`}><circle cx="60" cy="60" r={R} fill="none" stroke="var(--muted)" strokeWidth="12" /><circle cx="60" cy="60" r={R} fill="none" stroke="var(--primary)" strokeWidth="12" strokeDasharray={`${(C * c.pct) / 100} ${C}`} strokeLinecap="round" transform="rotate(-90 60 60)" /><text x="60" y="66" textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--foreground)">{c.pct}%</text></svg>
              <p className="text-sm text-muted-foreground">{c.approved} of {c.expected} approved</p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">{([["Missing", c.missing], ["Draft", c.draft], ["Submitted", c.submitted], ["Rejected", c.rejected]] as const).map(([l, n]) => <div key={l} className="rounded bg-muted py-2"><div className="text-lg font-bold">{n}</div>{l}</div>)}</div>
          </PPCard>
          <PPCard title="Progress by segment">
            <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Segment</th><th>Owner</th><th className="w-1/3">Approved</th><th>RAG</th></tr></thead>
              <tbody>{ref.segments.map((s) => { const sc = countStatuses(expectedPoints(ref.kpis, ref.entities, { segmentId: s.id }), all, periodId); const r = rag(sc.pct); return (
                <tr key={s.id} className="border-t border-border"><td className="py-2"><Link to="/data-entry/$segmentId" params={{ segmentId: s.id }} className="font-medium hover:text-primary">{s.name}</Link></td><td className="text-muted-foreground">{s.owner_department}</td><td><div className="flex items-center gap-2"><Bar pct={sc.pct} /><span className="w-10 text-right font-semibold">{sc.pct}%</span></div></td>
                  <td><span className={`inline-block h-3 w-3 rounded-full ${r === "green" ? "bg-status-approved" : r === "amber" ? "bg-warning" : "bg-status-rejected"}`} aria-label={r} /></td></tr>); })}</tbody></table>
          </PPCard>
        </div>
        <PPCard title="Headline numbers (approved data)">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{tiles.map(([l, v, p, u]) => { const ch = v !== null && p ? ((v - p) / Math.abs(p)) * 100 : null; return (
            <div key={l} className="rounded border border-border p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="text-xl font-bold">{u === "LKR mn" ? `LKR ${fmt(v)} mn` : `${fmt(v, 1)} ${u}`}</p><p className="text-xs text-muted-foreground">{ch === null ? "No comparable previous quarter" : `${ch > 0 ? "+" : ""}${fmt(ch, 1)}% vs last quarter`}</p></div>); })}</div>
        </PPCard>
        <PPCard title="Reports"><div className="flex flex-wrap gap-2">{REPORT_LINKS.map(([k, l]) => <Button key={k} asChild variant="outline"><Link to="/reports" search={{ r: k }}>{l}</Link></Button>)}</div></PPCard>
      </>
    );
  }
}
