import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, Info, MessageSquare, AlertTriangle, Download, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useDataPoints, useEmissions, useMe, usePeriodCtx, useRefData } from "@/hooks/use-pp";
import { PageHeader, PillarTag, PPCard, StatusChip, Empty } from "@/components/pp/ui";
import { EvidenceButton } from "@/components/pp/evidence";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { assignmentCovers, exceedsThreshold, expectedPoints, fmt, keyOf, prevPeriod, variancePct, type DataPoint, type Kpi } from "@/lib/pp";
import { downloadSheets, readSheet } from "@/lib/xlsx";

export const Route = createFileRoute("/_authenticated/data-entry/$segmentId")({
  validateSearch: z.object({ entity: z.string().optional() }),
  head: () => ({ meta: [{ title: "Segment entry — PlanetPulse" }, { name: "description", content: "Enter KPI values for a segment." }, { property: "og:title", content: "Segment entry — PlanetPulse" }, { property: "og:description", content: "Enter KPI values for a segment." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: SegmentEntry,
});

type RowState = { value: string; comment: string };

function SegmentEntry() {
  const { segmentId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const me = useMe().data!;
  const ref = useRefData().data!;
  const qc = useQueryClient();
  const { periodId } = usePeriodCtx();
  const period = ref.periods.find((p) => p.id === periodId);
  const prev = prevPeriod(ref.periods, period);
  const dps = useDataPoints(prev ? [periodId, prev.id] : [periodId]);
  const segment = ref.segments.find((s) => s.id === segmentId);

  const scope = me.isLead ? undefined : me.assignments;
  const exp = useMemo(() => expectedPoints(ref.kpis, ref.entities, { segmentId, ...(scope ? { assignments: scope } : {}) }), [ref, segmentId, scope]);
  const entities = useMemo(() => [...new Map(exp.map((e) => [e.entity.id, e.entity])).values()], [exp]);
  const entityId = search.entity && entities.some((e) => e.id === search.entity) ? search.entity : entities[0]?.id;
  const entity = entities.find((e) => e.id === entityId);
  const rows = exp.filter((e) => e.entity.id === entityId).map((e) => e.kpi);

  const cur = useMemo(() => new Map((dps.data ?? []).filter((d) => d.period_id === periodId).map((d) => [keyOf(d.kpi_id, d.entity_id), d])), [dps.data, periodId]);
  const last = useMemo(() => new Map((dps.data ?? []).filter((d) => d.period_id === prev?.id).map((d) => [keyOf(d.kpi_id, d.entity_id), d])), [dps.data, prev]);

  const [state, setState] = useState<Record<string, RowState>>({});
  useEffect(() => {
    if (!entityId) return;
    const s: Record<string, RowState> = {};
    for (const k of rows) { const d = cur.get(keyOf(k.id, entityId)); s[k.id] = { value: d?.value?.toString() ?? "", comment: d?.comment ?? "" }; }
    setState(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityId, cur]);

  const [guide, setGuide] = useState<Kpi | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!segment) return <Empty>Segment not found.</Empty>;
  const isOwner = (k: Kpi) => me.isLead || me.assignments.some((a) => a.role_in_segment === "data_owner" && entity && assignmentCovers(a, k, entity, ref.entities));
  const editable = (k: Kpi) => {
    const d = entityId ? cur.get(keyOf(k.id, entityId)) : undefined;
    return !dps.isPending && !dps.isError && period?.status === "open" && isOwner(k) && (!d || d.status === "draft" || d.status === "rejected") && d?.source !== "green_register";
  };

  function check(k: Kpi): { error?: string; warn?: string; v?: number } {
    const s = state[k.id];
    if (!s || s.value.trim() === "") return { error: "Required" };
    const n = Number(s.value.replace(/,/g, ""));
    if (!Number.isFinite(n)) return { error: "Enter a number" };
    if (k.min_value !== null && n < k.min_value) return { error: `Minimum ${fmt(k.min_value)}` };
    if (k.max_value !== null && n > k.max_value) return { error: `Maximum ${fmt(k.max_value)}` };
    const lv = entityId ? last.get(keyOf(k.id, entityId))?.value : undefined;
    const v = variancePct(n, lv);
    if (exceedsThreshold(v, k.variance_threshold_pct)) {
      if (s.comment.trim().length < 5) return { v: n, error: `${fmt(v, 0)}% vs last period — add a short explanation`, warn: "x" };
      return { v: n, warn: `${fmt(v, 0)}% vs last period` };
    }
    return { v: n };
  }

  async function save(submit: boolean) {
    if (!entityId) return;
    const payload: { kpi_id: string; entity_id: string; period_id: string; value: number; comment: string | null; status: "draft" | "submitted" }[] = [];
    let skipped = 0;
    for (const k of rows) {
      if (!editable(k)) continue;
      const s = state[k.id];
      if (!s || s.value.trim() === "") continue;
      const r = check(k);
      if (r.v === undefined || (submit && r.error)) { skipped++; continue; }
      payload.push({ kpi_id: k.id, entity_id: entityId, period_id: periodId, value: r.v, comment: s.comment.trim() || null, status: submit ? "submitted" : "draft" });
    }
    if (!payload.length) { toast.error(skipped ? "Fix the highlighted rows first" : "Nothing to save"); return; }
    setBusy(true);
    const { error } = await supabase.from("data_points").upsert(payload, { onConflict: "kpi_id,entity_id,period_id" });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${payload.length} value${payload.length > 1 ? "s" : ""} ${submit ? "submitted for approval" : "saved as draft"}${skipped ? `, ${skipped} need fixing` : ""}`);
    qc.invalidateQueries({ queryKey: ["dps"] });
  }

  const set = (id: string, patch: Partial<RowState>) => setState((s) => ({ ...s, [id]: { value: s[id]?.value ?? "", comment: s[id]?.comment ?? "", ...patch } }));

  return (
    <div>
      <Link to="/data-entry" className="no-print mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> All segments</Link>
      <PageHeader title={segment.name} sub={<span className="flex items-center gap-2"><PillarTag pillar={segment.pillar} /> Owner: {segment.owner_department} · {period?.label} {period?.status === "closed" && <span className="font-semibold text-status-overdue">(closed — read only)</span>}</span>}
        action={entities.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Entity</span>
            <Select value={entityId ?? ""} onValueChange={(v) => navigate({ search: { entity: v } })}>
              <SelectTrigger className="w-56" aria-label="Entity"><SelectValue /></SelectTrigger>
              <SelectContent>{entities.map((e) => <SelectItem key={e.id} value={e.id}>{e.code} · {e.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        )} />
      <Tabs defaultValue="entry">
        {segment.name === "Energy and emissions" && <TabsList className="mb-4"><TabsTrigger value="entry">Entry</TabsTrigger><TabsTrigger value="emissions">Emissions</TabsTrigger></TabsList>}
        <TabsContent value="entry">
          {rows.length === 0 ? <Empty>No KPIs are expected from you in this segment.</Empty> : (
            <PPCard title={`${entity?.name ?? ""} · ${rows.length} KPIs`} action={<BulkExcel segmentName={segment.name} exp={exp.filter((e) => isOwner(e.kpi))} periodId={periodId} periodLabel={period?.label ?? ""} cur={cur} open={period?.status === "open"} />}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="py-2 pr-2">Code</th><th className="pr-2">KPI</th><th className="pr-2">Unit</th><th className="pr-2 w-44">Value</th><th className="pr-2 text-right">Last period</th><th className="pr-2 text-right">Variance</th><th className="pr-2">Status</th><th></th>
                  </tr></thead>
                  <tbody>
                    {rows.map((k) => {
                      const d = entityId ? cur.get(keyOf(k.id, entityId)) : undefined;
                      const lv = entityId ? last.get(keyOf(k.id, entityId))?.value : undefined;
                      const s = state[k.id];
                      const ed = editable(k);
                      const r = s && s.value.trim() !== "" ? check(k) : {};
                      const v = r.v !== undefined ? variancePct(r.v, lv) : variancePct(d?.value, lv);
                      return (
                        <tr key={k.id} className="border-b border-border/60 align-top">
                          <td className="py-2 pr-2 font-mono text-xs">{k.code}</td>
                          <td className="pr-2 py-2">
                            <button className="inline-flex items-center gap-1 text-left font-medium hover:text-primary" onClick={() => setGuide(k)}>{k.name} <Info className="h-3.5 w-3.5 text-muted-foreground" /></button>
                            {d?.status === "rejected" && d.review_comment && <p className="mt-1 text-xs font-medium text-status-rejected">Rejected: {d.review_comment}</p>}
                            {d?.source === "green_register" && <p className="mt-1 text-xs text-muted-foreground">Filled automatically from the green loan register</p>}
                          </td>
                          <td className="pr-2 py-2 text-muted-foreground">{k.unit}</td>
                          <td className="pr-2 py-1.5">
                            <Input aria-label={`${k.code} value`} inputMode="decimal" value={s?.value ?? ""} disabled={!ed}
                              onChange={(e) => set(k.id, { value: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(false); } }}
                              className={r.error && !r.warn ? "border-destructive" : r.warn ? "border-warning" : ""} />
                            {r.error && <p className={`mt-1 text-xs ${r.warn ? "text-status-overdue" : "text-destructive"}`}>{r.error}</p>}
                            {!r.error && r.warn && <p className="mt-1 flex items-center gap-1 text-xs text-status-overdue"><AlertTriangle className="h-3 w-3" />{r.warn}</p>}
                          </td>
                          <td className="pr-2 py-2 text-right text-muted-foreground">{fmt(lv, 2)}</td>
                          <td className={`pr-2 py-2 text-right ${exceedsThreshold(v, k.variance_threshold_pct) ? "font-semibold text-status-overdue" : "text-muted-foreground"}`}>{v === null ? "—" : `${v > 0 ? "+" : ""}${fmt(v, 1)}%`}</td>
                          <td className="pr-2 py-2"><StatusChip status={d && d.value !== null ? d.status : "missing"} /></td>
                          <td className="py-1 whitespace-nowrap">
                            <EvidenceButton {...(d ? { dataPointId: d.id } : {})} canUpload={ed || (!!d && isOwner(k) && d.status === "submitted")} label={`${k.code} evidence`} />
                            <Popover>
                              <PopoverTrigger asChild><Button size="sm" variant="ghost" aria-label={`${k.code} comment`}><MessageSquare className={`h-4 w-4 ${s?.comment ? "text-primary" : ""}`} /></Button></PopoverTrigger>
                              <PopoverContent className="w-72"><p className="mb-2 text-xs font-semibold">Comment</p>
                                <Textarea value={s?.comment ?? ""} disabled={!ed} onChange={(e) => set(k.id, { comment: e.target.value })} placeholder="Explain anything unusual" /></PopoverContent>
                            </Popover>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {period?.status === "open" && rows.some(editable) && (
                <div className="mt-4 flex justify-end gap-2">
                  <Button variant="outline" disabled={busy} onClick={() => save(false)}>Save draft</Button>
                  <Button disabled={busy} onClick={() => setConfirm(true)}>Submit for approval</Button>
                </div>
              )}
            </PPCard>
          )}
        </TabsContent>
        {segment.name === "Energy and emissions" && <TabsContent value="emissions"><EmissionsTab periodId={periodId} /></TabsContent>}
      </Tabs>

      <Sheet open={!!guide} onOpenChange={(o) => !o && setGuide(null)}>
        <SheetContent>
          {guide && <><SheetHeader><SheetTitle>{guide.code} · {guide.name}</SheetTitle></SheetHeader>
            <div className="mt-4 space-y-4 px-4 text-sm">
              <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">What to enter</p><p className="mt-1">{guide.guidance_what}</p></div>
              <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Where to find it</p><p className="mt-1">{guide.guidance_where}</p></div>
              <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Example</p><p className="mt-1">{guide.guidance_example}</p></div>
              <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Framework</p><p className="mt-1">{guide.framework_mapping}</p></div>
              <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Unit and limits</p><p className="mt-1">{guide.unit}{guide.min_value !== null ? `, min ${fmt(guide.min_value)}` : ""}{guide.max_value !== null ? `, max ${fmt(guide.max_value)}` : ""}. A warning shows when the value moves more than {guide.variance_threshold_pct}% from last period.</p></div>
            </div></>}
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Submit for approval?</AlertDialogTitle><AlertDialogDescription>All valid values for {entity?.name} will be sent to the approver. You can't edit them unless they are rejected.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => save(true)}>Submit</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function BulkExcel({ segmentName, exp, periodId, periodLabel, cur, open }: { segmentName: string; exp: { kpi: Kpi; entity: { id: string; code: string; name: string } }[]; periodId: string; periodLabel: string; cur: Map<string, DataPoint>; open: boolean }) {
  const qc = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ row: number; entity: string; kpi: string; value: unknown; comment: string; error?: string; ok?: { kpi_id: string; entity_id: string } }[] | null>(null);

  function template() {
    downloadSheets(`${segmentName} ${periodLabel} template.xlsx`, [{ name: "Data", rows: [["Entity code", "KPI code", "KPI name", "Unit", "Value", "Comment"], ...exp.map((e) => [e.entity.code, e.kpi.code, e.kpi.name, e.kpi.unit, cur.get(keyOf(e.kpi.id, e.entity.id))?.value ?? null, ""])] }]);
  }

  async function parse(f: File | undefined) {
    if (!f) return;
    const data = await readSheet(f);
    setPreview(data.map((r, i) => {
      const entity = String(r["Entity code"] ?? "").trim(); const kpi = String(r["KPI code"] ?? "").trim();
      const row = { row: i + 2, entity, kpi, value: r["Value"], comment: String(r["Comment"] ?? "") };
      const match = exp.find((e) => e.entity.code === entity && e.kpi.code === kpi);
      if (!match) return { ...row, error: exp.some((e) => e.kpi.code === kpi) || exp.some((e) => e.entity.code === entity) ? "Not assigned to you" : "Unknown entity or KPI code" };
      if (row.value === null || row.value === "") return { ...row, error: "No value" };
      const n = Number(String(row.value).replace(/,/g, ""));
      if (!Number.isFinite(n)) return { ...row, error: "Not a number" };
      if ((match.kpi.min_value !== null && n < match.kpi.min_value) || (match.kpi.max_value !== null && n > match.kpi.max_value)) return { ...row, error: "Out of range" };
      const d = cur.get(keyOf(match.kpi.id, match.entity.id));
      if (d && d.status !== "draft" && d.status !== "rejected") return { ...row, error: `Already ${d.status}` };
      return { ...row, value: n, ok: { kpi_id: match.kpi.id, entity_id: match.entity.id } };
    }));
    if (file.current) file.current.value = "";
  }

  async function importRows() {
    const ok = (preview ?? []).filter((r) => r.ok);
    const { error } = await supabase.from("data_points").upsert(ok.map((r) => ({ ...r.ok!, period_id: periodId, value: Number(r.value), comment: r.comment || null, status: "draft" as const })), { onConflict: "kpi_id,entity_id,period_id" });
    if (error) { toast.error(error.message); return; }
    toast.success(`Imported ${ok.length} rows as draft`);
    setPreview(null);
    qc.invalidateQueries({ queryKey: ["dps"] });
  }

  return (
    <div className="flex gap-1">
      <Button size="sm" variant="ghost" onClick={template}><Download className="h-4 w-4" /> Template</Button>
      {open && <Button size="sm" variant="ghost" onClick={() => file.current?.click()}><Upload className="h-4 w-4" /> Upload Excel</Button>}
      <input ref={file} type="file" accept=".xlsx" hidden onChange={(e) => parse(e.target.files?.[0])} />
      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>Upload preview</DialogTitle></DialogHeader>
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th>Row</th><th>Entity</th><th>KPI</th><th>Value</th><th>Result</th></tr></thead>
              <tbody>{preview?.map((r) => <tr key={r.row} className="border-t border-border"><td className="py-1">{r.row}</td><td>{r.entity}</td><td>{r.kpi}</td><td>{String(r.value ?? "")}</td><td className={r.error ? "text-destructive" : "text-status-approved"}>{r.error ?? "OK"}</td></tr>)}</tbody></table>
          </div>
          <DialogFooter><span className="mr-auto text-sm text-muted-foreground">{preview?.filter((r) => r.ok).length} valid · {preview?.filter((r) => r.error).length} with errors</span>
            <Button disabled={!preview?.some((r) => r.ok)} onClick={importRows}>Import valid rows as draft</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EmissionsTab({ periodId }: { periodId: string }) {
  const ref = useRefData().data!;
  const em = useEmissions([periodId]);
  const rows = em.data ?? [];
  const byScope = [1, 2, 3].map((s) => rows.filter((r) => r.scope === s).reduce((a, r) => a + Number(r.tco2e ?? 0), 0));
  const byEntity = [...new Set(rows.map((r) => r.entity_id))].map((id) => ({ e: ref.entities.find((x) => x.id === id), t: [1, 2, 3].map((s) => rows.filter((r) => r.entity_id === id && r.scope === s).reduce((a, r) => a + Number(r.tco2e ?? 0), 0)) }));
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">{byScope.map((t, i) => <PPCard key={i} title={`Scope ${i + 1}`}><p className="text-2xl font-bold">{fmt(t, 1)} <span className="text-sm font-medium text-muted-foreground">tCO2e</span></p></PPCard>)}</div>
      <PPCard title="By entity (approved data only)">
        {byEntity.length === 0 ? <Empty>No approved activity data yet for this period.</Empty> :
          <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Entity</th><th className="text-right">Scope 1</th><th className="text-right">Scope 2</th><th className="text-right">Scope 3</th></tr></thead>
            <tbody>{byEntity.map((r) => <tr key={r.e?.id} className="border-t border-border"><td className="py-1">{r.e?.name}</td>{r.t.map((t, i) => <td key={i} className="text-right">{fmt(t, 2)}</td>)}</tr>)}</tbody></table>}
        <p className="mt-3 text-xs text-muted-foreground">tCO2e = approved activity × emission factor ÷ 1,000. Fleet fuel is assumed to be petrol for the MVP. Factors are editable in Setup.</p>
      </PPCard>
    </div>
  );
}
