import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { toast } from "sonner";
import { z } from "zod";
import { Printer, FileSpreadsheet, BadgeCheck } from "lucide-react";
import { BarChart, Bar as RBar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { nameOf, useDataPoints, useEmissions, useMe, usePeriodCtx, useRefData, type RefData } from "@/hooks/use-pp";
import { Bar, PPCard, StatusChip, Empty, Wordmark } from "@/components/pp/ui";
import { EvidenceList } from "@/components/pp/evidence";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { countStatuses, expectedPoints, fmt, keyOf, PILLAR_LABEL, prevPeriod, type DataPoint, type Kpi, type Period } from "@/lib/pp";
import { downloadSheets } from "@/lib/xlsx";

const REPORTS = { summary: "ESG performance summary", carbon: "Carbon footprint", cbsl: "CBSL sustainable-finance return", gri: "GRI content index", completion: "Data completion and status" } as const;
type ReportKey = keyof typeof REPORTS;

export const Route = createFileRoute("/_authenticated/reports")({
  validateSearch: z.object({ r: z.string().optional(), scope: z.string().optional() }),
  head: () => ({ meta: [{ title: "Reports — PlanetPulse" }, { name: "description", content: "Core ESG reports built from approved data." }, { property: "og:title", content: "Reports — PlanetPulse" }, { property: "og:description", content: "Core ESG reports built from approved data." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Reports,
});

const CHART = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

/** Bank-level value of a KPI over periods, from approved data points only. */
function kpiValue(k: Kpi, periods: Period[], dps: DataPoint[]): { value: number | null; points: DataPoint[] } {
  const pts = dps.filter((d) => d.kpi_id === k.id && d.status === "approved" && d.value !== null && periods.some((p) => p.id === d.period_id));
  if (!pts.length) return { value: null, points: [] };
  const perPeriod = periods.map((p) => pts.filter((d) => d.period_id === p.id).reduce((a, d) => a + Number(d.value), 0)).filter((_, i) => pts.some((d) => d.period_id === periods[i]?.id));
  let value: number;
  if (k.aggregation === "avg") value = perPeriod.reduce((a, b) => a + b, 0) / perPeriod.length;
  else if (k.aggregation === "last") value = perPeriod[perPeriod.length - 1] ?? 0;
  else value = perPeriod.reduce((a, b) => a + b, 0);
  return { value, points: pts };
}

function Reports() {
  const me = useMe().data!;
  const ref = useRefData().data!;
  const { periodId } = usePeriodCtx();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const report = (search.r && search.r in REPORTS ? search.r : "summary") as ReportKey;
  const scope = search.scope ?? "quarter";
  const period = ref.periods.find((p) => p.id === periodId);
  const year = period?.start_date.slice(0, 4) ?? "";
  const periods = scope === "year" ? ref.periods.filter((p) => p.start_date.startsWith(year)) : period ? [period] : [];
  const prev = scope === "year" ? [] : [prevPeriod(ref.periods, period)].filter((p): p is Period => !!p);
  const dps = useDataPoints([...periods, ...prev].map((p) => p.id));
  const label = scope === "year" ? `FY ${year}` : period?.label ?? "";
  const [drill, setDrill] = useState<{ title: string; points: DataPoint[] } | null>(null);

  const all = dps.data ?? [];
  const exp = expectedPoints(ref.kpis, ref.entities);
  const completeness = (kpiFilter: (k: Kpi) => boolean) => {
    const e = exp.filter((x) => kpiFilter(x.kpi));
    const cs = periods.map((p) => countStatuses(e, all, p.id));
    const expd = cs.reduce((a, c) => a + c.expected, 0); const appr = cs.reduce((a, c) => a + c.approved, 0);
    return expd ? Math.round((appr / expd) * 100) : 0;
  };
  const feeds: Record<ReportKey, (k: Kpi) => boolean> = {
    summary: () => true, carbon: (k) => ["E01", "E02", "E03", "E05", "E06"].includes(k.code), cbsl: (k) => ["E08", "E09"].includes(k.code),
    gri: (k) => !!k.framework_mapping?.includes("GRI"), completion: () => true,
  };
  const pct = completeness(feeds[report]);
  const ctx: Ctx = { ref, periods, prev, dps: all, label, open: (title, points) => setDrill({ title, points }) };
  const [sheets, setSheets] = useState<{ name: string; rows: (string | number | null)[][] }[]>([]);

  async function markFinal() {
    const { error } = await supabase.from("report_runs").insert({ report_name: REPORTS[report], period_label: label, generated_by: me.userId, data: { sheets } });
    if (error) { toast.error(error.message); return; }
    toast.success(`${REPORTS[report]} for ${label} marked final`);
  }

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={report} onValueChange={(v) => navigate({ search: (s) => ({ ...s, r: v }) })}>
          <TabsList className="h-auto flex-wrap">{Object.entries(REPORTS).map(([k, v]) => <TabsTrigger key={k} value={k}>{v}</TabsTrigger>)}</TabsList>
        </Tabs>
        <div className="flex items-center gap-2">
          <Select value={scope} onValueChange={(v) => navigate({ search: (s) => ({ ...s, scope: v }) })}>
            <SelectTrigger className="w-40" aria-label="Report scope"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="quarter">{period?.label}</SelectItem><SelectItem value="year">Full year {year}</SelectItem></SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => downloadSheets(`${REPORTS[report]} ${label}.xlsx`, sheets)}><FileSpreadsheet className="h-4 w-4" /> Export Excel</Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print / Save as PDF</Button>
          {me.isHead && <Button size="sm" disabled={pct < 100} onClick={markFinal} title={pct < 100 ? "All feeding data must be approved first" : ""}><BadgeCheck className="h-4 w-4" /> Mark final</Button>}
        </div>
      </div>
      <div className="relative rounded-lg border border-border bg-card p-6 print-area">
        {pct < 100 && <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"><span className="-rotate-12 select-none text-[9rem] font-black tracking-widest text-foreground/5">DRAFT</span></div>}
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div><Wordmark className="text-primary" /><h1 className="mt-3 text-2xl font-bold">{REPORTS[report]}</h1><p className="text-sm text-muted-foreground">{ref.org?.name} · {label} · prepared by {me.fullName} · generated {format(new Date(), "dd MMM yyyy")}</p></div>
          <div className="w-56"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Completeness</p><div className="mt-1 flex items-center gap-2"><Bar pct={pct} /><span className="text-sm font-bold">{pct}%</span></div><p className="mt-1 text-xs text-muted-foreground">{pct < 100 ? "DRAFT until all feeding data is approved" : "All feeding data approved"}</p></div>
        </div>
        {report === "summary" && <Summary ctx={ctx} onSheets={setSheets} />}
        {report === "carbon" && <Carbon ctx={ctx} onSheets={setSheets} />}
        {report === "cbsl" && <Cbsl ctx={ctx} onSheets={setSheets} />}
        {report === "gri" && <Gri ctx={ctx} onSheets={setSheets} />}
        {report === "completion" && <Completion ctx={ctx} onSheets={setSheets} />}
        <p className="mt-6 border-t border-border pt-3 text-xs text-muted-foreground">Built from approved data only. Approved by: {[...new Set(all.filter((d) => d.status === "approved" && d.reviewed_by).map((d) => nameOf(ref, d.reviewed_by)))].join(", ") || "—"}</p>
      </div>
      <Dialog open={!!drill} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{drill?.title}</DialogTitle></DialogHeader>
          {drill && (drill.points.length === 0 ? <Empty>No approved data points behind this number.</Empty> :
            <div className="space-y-3">{drill.points.map((d) => (
              <div key={d.id} className="rounded border border-border p-3 text-sm">
                <div className="flex justify-between"><span className="font-semibold">{ref.entities.find((e) => e.id === d.entity_id)?.name} · {ref.periods.find((p) => p.id === d.period_id)?.label}</span><span className="font-bold">{fmt(d.value, 2)} {ref.kpis.find((k) => k.id === d.kpi_id)?.unit}</span></div>
                <p className="text-xs text-muted-foreground">Entered by {nameOf(ref, d.entered_by)} · approved by {nameOf(ref, d.reviewed_by)}{d.reviewed_at ? ` on ${format(parseISO(d.reviewed_at), "dd MMM yyyy")}` : ""}{d.source === "green_register" ? " · from green loan register" : ""}</p>
                <div className="mt-2"><EvidenceList dataPointId={d.id} /></div>
              </div>))}</div>)}
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface Ctx { ref: RefData; periods: Period[]; prev: Period[]; dps: DataPoint[]; label: string; open: (title: string, points: DataPoint[]) => void }
type SheetsCb = (s: { name: string; rows: (string | number | null)[][] }[]) => void;

function Num({ v, unit, onClick, d = 1 }: { v: number | null; unit?: string; onClick: () => void; d?: number }) {
  return <button className="font-semibold underline decoration-dotted underline-offset-2 hover:text-primary" onClick={onClick}>{fmt(v, d)}{unit ? <span className="ml-1 text-xs font-normal text-muted-foreground">{unit}</span> : null}</button>;
}
function useSheets(cb: SheetsCb, sheets: { name: string; rows: (string | number | null)[][] }[]) {
  const key = JSON.stringify(sheets);
  useMemo(() => setTimeout(() => cb(sheets), 0), [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
const Section = ({ title, children }: { title: string; children: ReactNode }) => <div className="mb-8 break-inside-avoid"><h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-primary">{title}</h2>{children}</div>;

const HEADLINE: Record<string, string[]> = { E: ["E01", "E08", "E09", "E05"], S: ["S01", "S02", "S03", "S07"], G: ["G01", "G03", "G04", "G02"] };

function Summary({ ctx, onSheets }: { ctx: Ctx; onSheets: SheetsCb }) {
  const rows = ctx.ref.kpis.map((k) => { const c = kpiValue(k, ctx.periods, ctx.dps); const p = ctx.prev.length ? kpiValue(k, ctx.prev, ctx.dps).value : null; return { k, c, p, ch: c.value !== null && p ? ((c.value - p) / Math.abs(p)) * 100 : null }; });
  useSheets(onSheets, ["E", "S", "G"].map((pl) => ({ name: PILLAR_LABEL[pl] ?? pl, rows: [["Code", "KPI", "Value", "Previous", "Change %", "Unit", "Framework"], ...rows.filter((r) => r.k.pillar === pl).map((r) => [r.k.code, r.k.name, r.c.value, r.p, r.ch === null ? null : Math.round(r.ch * 10) / 10, r.k.unit, r.k.framework_mapping])] })));
  return <>{["E", "S", "G"].map((pl) => (
    <Section key={pl} title={PILLAR_LABEL[pl] ?? pl}>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(HEADLINE[pl] ?? []).map((code) => { const r = rows.find((x) => x.k.code === code); if (!r) return null; return (
          <div key={code} className="rounded border border-border p-3"><p className="text-xs text-muted-foreground">{r.k.name}</p><p className="text-lg"><Num v={r.c.value} unit={r.k.unit} onClick={() => ctx.open(r.k.name, r.c.points)} /></p>
            {r.ch !== null && <p className={`text-xs ${r.ch < 0 ? "text-status-approved" : "text-muted-foreground"}`}>{r.ch > 0 ? "+" : ""}{fmt(r.ch, 1)}% vs previous</p>}</div>); })}
      </div>
      {ctx.prev.length > 0 && <div className="mb-4 h-48"><ResponsiveContainer><BarChart data={(HEADLINE[pl] ?? []).map((c) => { const r = rows.find((x) => x.k.code === c); return { name: c, current: r?.c.value ?? 0, previous: r?.p ?? 0 }; })}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="name" fontSize={11} /><YAxis fontSize={11} width={70} /><Tooltip /><RBar dataKey="previous" fill="var(--chart-2)" /><RBar dataKey="current" fill="var(--chart-1)" /></BarChart></ResponsiveContainer></div>}
      <table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs uppercase text-muted-foreground"><th className="py-1">Code</th><th>KPI</th><th className="text-right">Value</th><th className="text-right">Previous</th><th className="text-right">Change</th><th className="pl-4">Framework</th></tr></thead>
        <tbody>{rows.filter((r) => r.k.pillar === pl).map((r) => <tr key={r.k.id} className="border-b border-border/50"><td className="py-1 font-mono text-xs">{r.k.code}</td><td>{r.k.name}</td><td className="text-right"><Num v={r.c.value} unit={r.k.unit} onClick={() => ctx.open(r.k.name, r.c.points)} /></td><td className="text-right text-muted-foreground">{fmt(r.p, 1)}</td><td className="text-right">{r.ch === null ? "—" : `${r.ch > 0 ? "+" : ""}${fmt(r.ch, 1)}%`}</td><td className="pl-4 text-xs text-muted-foreground">{r.k.framework_mapping}</td></tr>)}</tbody></table>
    </Section>))}</>;
}

function Carbon({ ctx, onSheets }: { ctx: Ctx; onSheets: SheetsCb }) {
  const em = useEmissions(ctx.periods.map((p) => p.id));
  const factors = useQuery({ queryKey: ["factors"], queryFn: async () => (await supabase.from("emission_factors").select("*").order("scope")).data ?? [] });
  const rows = em.data ?? [];
  const scopes = [1, 2, 3].map((s) => ({ name: `Scope ${s}`, value: rows.filter((r) => r.scope === s).reduce((a, r) => a + Number(r.tco2e), 0) }));
  const total = scopes.reduce((a, s) => a + s.value, 0);
  const branches = ctx.ref.entities.filter((e) => e.type === "branch").map((e) => ({ name: e.name, value: rows.filter((r) => r.entity_id === e.id).reduce((a, r) => a + Number(r.tco2e), 0) })).sort((a, b) => b.value - a.value).slice(0, 10);
  const s01 = ctx.ref.kpis.find((k) => k.code === "S01");
  const emp = s01 ? kpiValue(s01, ctx.periods, ctx.dps).value : null;
  const pts = (pred: (r: (typeof rows)[number]) => boolean) => ctx.dps.filter((d) => rows.some((r) => pred(r) && r.entity_id === d.entity_id && r.period_id === d.period_id && ctx.ref.kpis.find((k) => k.id === d.kpi_id)?.code === r.kpi_code) && d.status === "approved");
  useSheets(onSheets, [{ name: "By scope", rows: [["Scope", "tCO2e"], ...scopes.map((s) => [s.name, Math.round(s.value * 100) / 100]), ["Total", Math.round(total * 100) / 100], ["tCO2e per employee", emp ? Math.round((total / emp) * 1000) / 1000 : null]] },
    { name: "By branch", rows: [["Branch", "tCO2e"], ...branches.map((b) => [b.name, Math.round(b.value * 100) / 100])] },
    { name: "Factors", rows: [["Factor", "Unit", "kgCO2e per unit", "Scope", "Source", "Year"], ...(factors.data ?? []).map((f) => [f.name, f.unit, Number(f.kgco2e_per_unit), f.scope, f.source, f.year])] }]);
  return <>
    <Section title="Emissions by scope">
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="grid gap-3 sm:grid-cols-2">
          {scopes.map((s, i) => <div key={s.name} className="rounded border border-border p-3"><p className="text-xs text-muted-foreground">{s.name}</p><p className="text-xl"><Num v={s.value} unit="tCO2e" onClick={() => ctx.open(s.name, pts((r) => r.scope === i + 1))} /></p></div>)}
          <div className="rounded border border-border bg-secondary p-3"><p className="text-xs">Total · per employee</p><p className="text-xl font-bold">{fmt(total, 1)} tCO2e</p><p className="text-sm">{emp ? `${fmt(total / emp, 3)} tCO2e per employee` : "Employee count not approved"}</p></div>
        </div>
        <div className="h-56"><ResponsiveContainer><PieChart><Pie data={scopes} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85}>{scopes.map((_, i) => <Cell key={i} fill={CHART[i]} />)}</Pie><Tooltip formatter={(v: number) => `${fmt(v, 1)} tCO2e`} /></PieChart></ResponsiveContainer></div>
      </div>
    </Section>
    <Section title="Top 10 branches (Scope 1, 2 and 3)"><div className="h-64"><ResponsiveContainer><BarChart data={branches} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis type="number" fontSize={11} /><YAxis type="category" dataKey="name" fontSize={11} width={90} /><Tooltip formatter={(v: number) => `${fmt(v, 2)} tCO2e`} /><RBar dataKey="value" fill="var(--chart-1)" /></BarChart></ResponsiveContainer></div></Section>
    <Section title="Emission factors used">
      <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th>Factor</th><th>Unit</th><th className="text-right">kgCO2e / unit</th><th>Scope</th><th>Source</th><th>Year</th></tr></thead>
        <tbody>{factors.data?.map((f) => <tr key={f.id} className="border-t border-border"><td className="py-1">{f.name}</td><td>{f.unit}</td><td className="text-right">{Number(f.kgco2e_per_unit)}</td><td>{f.scope}</td><td>{f.source}</td><td>{f.year}</td></tr>)}</tbody></table>
      <p className="mt-3 text-xs text-muted-foreground">Methodology: tCO2e = approved activity data × emission factor ÷ 1,000. Scope 1: generator diesel (E02) and fleet fuel (E03, assumed petrol for the MVP). Scope 2: grid electricity (E01). Scope 3 (basic): paper (E05) and short-haul business air travel (E06). Factors are indicative; replace with the latest official Sri Lankan values before real use.</p>
    </Section>
  </>;
}

function Cbsl({ ctx, onSheets }: { ctx: Ctx; onSheets: SheetsCb }) {
  const loans = useQuery({ queryKey: ["loans-approved", ...ctx.periods.map((p) => p.id)], queryFn: async () => (await supabase.from("green_loans").select("*").in("period_id", ctx.periods.map((p) => p.id)).eq("status", "approved").eq("eligibility", "eligible")).data ?? [] });
  const l = loans.data ?? [];
  const group = (key: "taxonomy_category" | "sector") => [...new Set(l.map((x) => x[key] ?? "—"))].map((g) => { const s = l.filter((x) => (x[key] ?? "—") === g); return { g, n: s.length, gr: s.reduce((a, x) => a + Number(x.amount_granted_lkr_mn), 0), no: s.filter((x) => Number(x.outstanding_lkr_mn) > 0).length, o: s.reduce((a, x) => a + Number(x.outstanding_lkr_mn), 0) }; });
  const head = ["Number granted", "Value granted (LKR mn)", "Number outstanding", "Value outstanding (LKR mn)"];
  const tbl = (rows: ReturnType<typeof group>) => [...rows.map((r) => [r.g, r.n, r.gr, r.no, r.o]), ["Total", rows.reduce((a, r) => a + r.n, 0), rows.reduce((a, r) => a + r.gr, 0), rows.reduce((a, r) => a + r.no, 0), rows.reduce((a, r) => a + r.o, 0)]];
  const cat = group("taxonomy_category"); const sec = group("sector");
  const meta = [["Bank", ctx.ref.org?.name ?? ""], ["Reporting quarter", ctx.label], ["Return", "CBSL Banking Act Direction No. 05 of 2022, Annex I"], [""]];
  useSheets(onSheets, [{ name: "By taxonomy category", rows: [...meta, ["Taxonomy category", ...head], ...tbl(cat)] }, { name: "By sector", rows: [...meta, ["Sector", ...head], ...tbl(sec)] }]);
  const T = ({ first, rows }: { first: string; rows: ReturnType<typeof group> }) => (
    <table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs uppercase text-muted-foreground"><th className="py-1">{first}</th>{head.map((h) => <th key={h} className="text-right">{h}</th>)}</tr></thead>
      <tbody>{tbl(rows).map((r, i) => <tr key={i} className={`border-b border-border/50 ${i === rows.length ? "font-bold" : ""}`}>{r.map((c, j) => <td key={j} className={`py-1 ${j ? "text-right" : ""}`}>{typeof c === "number" ? fmt(c) : c}</td>)}</tr>)}</tbody></table>);
  if (!l.length) return <Empty>No approved eligible green loans for {ctx.label} yet. Approve the register in Green Loans.</Empty>;
  return <>
    <p className="mb-6 text-sm">Sustainable-finance return under CBSL Banking Act Direction No. 05 of 2022 (Annex I style), using loans tagged to the Sri Lanka Green Finance Taxonomy (CBSL, 2022).</p>
    <Section title="Table 1 · By taxonomy category"><T first="Taxonomy category" rows={cat} /></Section>
    <Section title="Table 2 · By sector"><T first="Sector" rows={sec} /></Section>
    <p className="text-xs text-muted-foreground">Format to be aligned with the current CBSL template before submission.</p>
  </>;
}

function Gri({ ctx, onSheets }: { ctx: Ctx; onSheets: SheetsCb }) {
  const TITLES: Record<string, string> = { "2-7": "Employees", "2-9": "Governance structure and composition", "201-1": "Direct economic value generated and distributed", "301-1": "Materials used by weight or volume", "302-1": "Energy consumption within the organization", "303-5": "Water consumption", "305-1": "Direct (Scope 1) GHG emissions", "305-2": "Energy indirect (Scope 2) GHG emissions", "305-3": "Other indirect (Scope 3) GHG emissions", "306-4": "Waste diverted from disposal", "401-1": "New employee hires and employee turnover", "403-9": "Work-related injuries", "404-1": "Average hours of training per year per employee", "405-1": "Diversity of governance bodies and employees", "405-2": "Ratio of basic salary and remuneration of women to men", "205-2": "Communication and training about anti-corruption", "205-3": "Confirmed incidents of corruption and actions taken", "418-1": "Substantiated complaints concerning breaches of customer privacy" };
  const map = new Map<string, Kpi[]>();
  for (const k of ctx.ref.kpis) for (const m of k.framework_mapping?.matchAll(/GRI (\d+-\d+)/g) ?? []) { const c = m[1]!; map.set(c, [...(map.get(c) ?? []), k]); }
  if (!map.has("305-2")) map.set("305-2", ctx.ref.kpis.filter((k) => k.code === "E01"));
  const rows = [...map.entries()].sort(([a], [b]) => { const [a1, a2] = a.split("-").map(Number); const [b1, b2] = b.split("-").map(Number); return (a1 ?? 0) - (b1 ?? 0) || (a2 ?? 0) - (b2 ?? 0); }).map(([code, kpis]) => {
    const vals = kpis.map((k) => ({ k, ...kpiValue(k, ctx.periods, ctx.dps) }));
    const reported = vals.filter((v) => v.value !== null).length;
    return { code, kpis, vals, status: reported === 0 ? "Not reported" : reported < vals.length ? "Partially reported" : "Reported" };
  });
  useSheets(onSheets, [{ name: "GRI index", rows: [["Disclosure", "Title", "Reported value", "Status", "KPI codes"], ...rows.map((r) => [`GRI ${r.code}`, TITLES[r.code] ?? "", r.vals.map((v) => `${v.k.code}: ${fmt(v.value, 1)} ${v.k.unit}`).join("; "), r.status, r.kpis.map((k) => k.code).join(", ")])] }]);
  return <table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs uppercase text-muted-foreground"><th className="py-1">Disclosure</th><th>Title</th><th>Reported value</th><th>Status</th><th>KPIs</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.code} className="border-b border-border/50 align-top"><td className="py-1.5 font-semibold">GRI {r.code}</td><td>{TITLES[r.code]}</td>
      <td>{r.vals.map((v) => <div key={v.k.id}><Num v={v.value} unit={v.k.unit} onClick={() => ctx.open(`${v.k.code} ${v.k.name}`, v.points)} /></div>)}</td>
      <td><span className={r.status === "Reported" ? "text-status-approved" : r.status === "Not reported" ? "text-status-rejected" : "text-status-overdue"}>{r.status}</span></td><td className="font-mono text-xs">{r.kpis.map((k) => k.code).join(", ")}</td></tr>)}</tbody></table>;
}

function Completion({ ctx, onSheets }: { ctx: Ctx; onSheets: SheetsCb }) {
  const p = ctx.periods[ctx.periods.length - 1];
  const exp = expectedPoints(ctx.ref.kpis, ctx.ref.entities);
  const ents = [...new Map(exp.map((e) => [e.entity.id, e.entity])).values()];
  const map = new Map(ctx.dps.filter((d) => d.period_id === p?.id).map((d) => [keyOf(d.kpi_id, d.entity_id), d]));
  const missing = exp.filter((e) => { const d = map.get(keyOf(e.kpi.id, e.entity.id)); return !d || d.value === null; });
  const who = (segId: string | null, entityId: string, role: string) => ctx.ref.assignments.filter((a) => a.segment_id === segId && a.role_in_segment === role && (a.entity_id === null || a.entity_id === entityId || ctx.ref.entities.find((x) => x.id === a.entity_id)?.type === "department")).map((a) => nameOf(ctx.ref, a.user_id)).join(", ") || "Unassigned";
  const days = p?.due_date ? differenceInCalendarDays(parseISO(p.due_date), new Date()) : null;
  const matrix = ctx.ref.segments.map((s) => ({ s, cells: ents.map((e) => { const sub = exp.filter((x) => x.kpi.segment_id === s.id && x.entity.id === e.id); return sub.length ? countStatuses(sub, ctx.dps, p?.id ?? "") : null; }) }));
  useSheets(onSheets, [
    { name: "Matrix", rows: [["Segment", ...ents.map((e) => e.code)], ...matrix.map((m) => [m.s.name, ...m.cells.map((c) => (c ? `${c.pct}% (M${c.missing} D${c.draft} S${c.submitted} R${c.rejected})` : ""))])] },
    { name: "Missing", rows: [["Segment", "Entity", "KPI code", "KPI", "Data Owner", "Checker", "Days to due"], ...missing.map((m) => { const seg = ctx.ref.segments.find((s) => s.id === m.kpi.segment_id); return [seg?.name ?? "", m.entity.name, m.kpi.code, m.kpi.name, who(m.kpi.segment_id, m.entity.id, "data_owner"), who(m.kpi.segment_id, m.entity.id, "checker"), days]; })] }]);
  return <>
    <p className="mb-4 text-sm">{p?.label} · due {p?.due_date ? format(parseISO(p.due_date), "dd MMM yyyy") : "—"} · {days === null ? "" : days >= 0 ? `${days} days to due date` : `${-days} days overdue`}</p>
    <Section title="Segment × entity (% approved)">
      <div className="overflow-x-auto"><table className="text-xs"><thead><tr><th className="py-1 pr-3 text-left">Segment</th>{ents.map((e) => <th key={e.id} className="px-1.5 font-mono">{e.code}</th>)}</tr></thead>
        <tbody>{matrix.map((m) => <tr key={m.s.id} className="border-t border-border"><td className="py-1 pr-3 font-medium">{m.s.name}</td>{m.cells.map((c, i) => <td key={i} className="px-1 py-1 text-center">{c ? <span title={`Missing ${c.missing}, Draft ${c.draft}, Submitted ${c.submitted}, Rejected ${c.rejected}`} className={`inline-block min-w-10 rounded px-1 py-0.5 font-semibold ${c.pct >= 90 ? "bg-status-approved/20" : c.pct >= 60 ? "bg-warning/30" : "bg-status-rejected/20"}`}>{c.pct}%</span> : ""}</td>)}</tr>)}</tbody></table></div>
    </Section>
    <Section title={`Missing data points (${missing.length})`}>
      {missing.length === 0 ? <Empty>Nothing missing.</Empty> : <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Segment</th><th>Entity</th><th>KPI</th><th>Data Owner</th><th>Checker</th><th>Status</th></tr></thead>
        <tbody>{missing.map((m) => <tr key={m.kpi.id + m.entity.id} className="border-t border-border"><td className="py-1">{ctx.ref.segments.find((s) => s.id === m.kpi.segment_id)?.name}</td><td>{m.entity.name}</td><td><span className="font-mono text-xs">{m.kpi.code}</span> {m.kpi.name}</td><td>{who(m.kpi.segment_id, m.entity.id, "data_owner")}</td><td>{who(m.kpi.segment_id, m.entity.id, "checker")}</td><td><StatusChip status="missing" /></td></tr>)}</tbody></table>}
    </Section>
  </>;
}
