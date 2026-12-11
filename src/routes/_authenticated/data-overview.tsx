import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, ArrowUpRight } from "lucide-react";
import { nameOf, useDataPoints, useMe, usePeriodCtx, useRefData } from "@/hooks/use-pp";
import { Empty, PageHeader, StatusChip } from "@/components/pp/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataDownload } from "@/components/pp/data-download";
import { overviewRows } from "@/lib/data-overview";
import { fmt } from "@/lib/pp";

export const Route = createFileRoute("/_authenticated/data-overview")({
  head: () => ({ meta: [{ title: "Data Overview — PlanetPulse" }, { name: "description", content: "Received and missing ESG data by department and branch." }, { property: "og:title", content: "Data Overview — PlanetPulse" }, { property: "og:description", content: "Received and missing ESG data by department and branch." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: DataOverview,
});

function DataOverview() {
  const me = useMe().data;
  const ref = useRefData().data;
  const { periodId } = usePeriodCtx();
  const dps = useDataPoints([periodId]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [source, setSource] = useState("all");
  const [status, setStatus] = useState("all");
  const rows = useMemo(() => ref && me ? overviewRows(ref, dps.data ?? [], periodId, me.isLead ? undefined : me.assignments) : [], [ref, me, dps.data, periodId]);
  if (!me || !ref) return <Empty>Loading data overview…</Empty>;
  const period = ref.periods.find((p) => p.id === periodId);
  const sources = [...new Set(rows.filter((r) => kind === "all" || r.kind === kind).map((r) => r.source))].sort();
  const filtered = rows.filter((r) => (kind === "all" || r.kind === kind) && (source === "all" || r.source === source) && (status === "all" || (status === "received" ? r.status !== "missing" : r.status === status)) && `${r.source} ${r.segment?.name} ${r.kpi.code} ${r.kpi.name}`.toLowerCase().includes(query.toLowerCase()));
  const groups = new Map<string, typeof rows>();
  for (const row of filtered) groups.set(row.source, [...(groups.get(row.source) ?? []), row]);
  const missing = rows.filter((r) => r.status === "missing").length;
  return <div>
    <PageHeader title="Data Overview" sub={`${period?.label ?? ""} · ${me.isLead ? "All departments and branches" : "Your assigned departments and branches"}`} action={<DataDownload me={me} refData={ref} periods={period ? [period] : []} points={dps.data ?? []} loading={dps.isFetching || dps.isError} label={period?.label ?? ""} />} />
    {dps.isPending ? <Empty>Loading received and missing data…</Empty> : dps.isError ? <Empty>Could not load data. <Button variant="outline" onClick={() => void dps.refetch()}>Try again</Button></Empty> : <>
      <div className="mb-6 grid grid-cols-2 gap-4 border-y border-border py-4 lg:grid-cols-4">
        {[["Expected", rows.length], ["Received", rows.length - missing], ["Missing", missing], ["Approved", rows.filter((r) => r.status === "approved").length]].map(([label, count]) => <div key={label} className="min-w-0"><p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p><p className={`mt-1 text-3xl font-bold ${label === "Missing" ? "text-status-rejected" : "text-foreground"}`}>{count}</p></div>)}
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" aria-label="Search data" placeholder="Search branch, department or KPI" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        <Select value={kind} onValueChange={(v) => { setKind(v); setSource("all"); }}><SelectTrigger className="w-44" aria-label="Source type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All source types</SelectItem><SelectItem value="branch">Branches</SelectItem><SelectItem value="department">Departments</SelectItem></SelectContent></Select>
        <Select value={source} onValueChange={setSource}><SelectTrigger className="w-56" aria-label="Department or branch"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All departments / branches</SelectItem>{sources.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
        <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-44" aria-label="Data status"><SelectValue /></SelectTrigger><SelectContent>{[["all", "All data"], ["received", "Received"], ["missing", "Missing"], ["draft", "Draft"], ["submitted", "Submitted"], ["approved", "Approved"], ["rejected", "Rejected"]].map(([v, label]) => v && <SelectItem key={v} value={v}>{label}</SelectItem>)}</SelectContent></Select>
      </div>
      <p className="mb-3 text-sm text-muted-foreground">{filtered.length} of {rows.length} data items</p>
      {filtered.length === 0 ? <Empty>No data items match these filters.</Empty> : <div className="overflow-x-auto border border-border bg-card">
        <table className="w-full min-w-[720px] text-sm"><thead><tr className="bg-strip text-left text-xs uppercase"><th className="px-4 py-3">Segment / KPI</th><th className="px-3">Value</th><th className="px-3">Status</th><th className="px-3">Entered by</th><th className="px-3">Submitted</th><th className="w-12"><span className="sr-only">Open</span></th></tr></thead>
          {[...groups].map(([group, items]) => <tbody key={group}>
            <tr className="border-y border-border bg-muted"><th colSpan={6} className="px-4 py-3 text-left"><div className="flex flex-wrap items-center justify-between gap-2"><span>{group} <span className="ml-2 text-xs font-normal capitalize text-muted-foreground">{items[0]?.kind}</span></span><span className="text-xs font-normal">{items.filter((r) => r.status !== "missing").length} received · <span className="text-status-rejected">{items.filter((r) => r.status === "missing").length} missing</span></span></div></th></tr>
            {items.map((r) => <tr key={r.key} className="border-b border-border align-top hover:bg-muted/40"><td className="px-4 py-3"><p className="text-xs text-muted-foreground">{r.segment?.name}</p><p className="mt-1 font-medium"><span className="mr-2 font-mono text-xs">{r.kpi.code}</span>{r.kpi.name}</p></td><td className="px-3 py-3 whitespace-nowrap">{fmt(r.point?.value, 2)} <span className="text-xs text-muted-foreground">{r.kpi.unit}</span></td><td className="px-3 py-3"><StatusChip status={r.status} /></td><td className="px-3 py-3">{r.point?.entered_by ? nameOf(ref, r.point.entered_by) : "—"}</td><td className="px-3 py-3 whitespace-nowrap">{r.point?.submitted_at ? new Date(r.point.submitted_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—"}</td><td className="px-2 py-3"><Button asChild variant="ghost" size="icon" title={`Open ${r.kpi.code} for ${r.source}`}><Link to="/data-entry/$segmentId" params={{ segmentId: r.kpi.segment_id ?? "" }} search={{ entity: r.entity.id }} aria-label={`Open ${r.kpi.code} for ${r.source}`}><ArrowUpRight className="h-4 w-4" /></Link></Button></td></tr>)}
          </tbody>)}
        </table>
      </div>}
    </>}
  </div>;
}