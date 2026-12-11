import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { nameOf, useDataPoints, useMe, usePeriodCtx, useRefData } from "@/hooks/use-pp";
import { Empty, PageHeader, PPCard, StatusChip } from "@/components/pp/ui";
import { EvidenceList, useEvidence } from "@/components/pp/evidence";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { exceedsThreshold, fmt, keyOf, prevPeriod, variancePct, type DataPoint } from "@/lib/pp";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({ meta: [{ title: "Approvals — PlanetPulse" }, { name: "description", content: "Review and approve submitted ESG data." }, { property: "og:title", content: "Approvals — PlanetPulse" }, { property: "og:description", content: "Review and approve submitted ESG data." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Approvals,
});

const dt = (s: string | null) => (s ? format(parseISO(s), "dd MMM yyyy HH:mm") : "—");

function Approvals() {
  const me = useMe().data!;
  const ref = useRefData().data!;
  const qc = useQueryClient();
  const { periodId } = usePeriodCtx();
  const period = ref.periods.find((p) => p.id === periodId);
  const prev = prevPeriod(ref.periods, period);
  const dps = useDataPoints(prev ? [periodId, prev.id] : [periodId]);
  const checkerSegs = new Set(me.assignments.filter((a) => a.role_in_segment === "checker").map((a) => a.segment_id));
  const kpi = (id: string) => ref.kpis.find((k) => k.id === id);
  const mine = (d: DataPoint) => me.isLead || checkerSegs.has(kpi(d.kpi_id)?.segment_id ?? "");
  const cur = (dps.data ?? []).filter((d) => d.period_id === periodId && mine(d));
  const last = new Map((dps.data ?? []).filter((d) => d.period_id === prev?.id).map((d) => [keyOf(d.kpi_id, d.entity_id), d]));
  const pending = cur.filter((d) => d.status === "submitted");
  const approved = cur.filter((d) => d.status === "approved");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<DataPoint | null>(null);

  const variance = (d: DataPoint) => variancePct(d.value, last.get(keyOf(d.kpi_id, d.entity_id))?.value);
  const warn = (d: DataPoint) => exceedsThreshold(variance(d), kpi(d.kpi_id)?.variance_threshold_pct ?? 30);
  const canReview = (d: DataPoint) => d.entered_by !== me.userId;

  async function review(ids: string[], status: "approved" | "rejected", reason?: string) {
    let fail = 0;
    for (const id of ids) {
      const { error } = await supabase.from("data_points").update({ status, review_comment: reason ?? null }).eq("id", id);
      if (error) { fail++; toast.error(error.message); }
    }
    if (ids.length - fail > 0) toast.success(`${ids.length - fail} ${status}`);
    setSel(new Set()); setOpen(null);
    qc.invalidateQueries({ queryKey: ["dps"] }); qc.invalidateQueries({ queryKey: ["pending-count"] });
  }

  const grouped = useMemo(() => {
    const g = new Map<string, DataPoint[]>();
    for (const d of pending) { const s = kpi(d.kpi_id)?.segment_id ?? ""; g.set(s, [...(g.get(s) ?? []), d]); }
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending.length, dps.data]);
  const bulkable = pending.filter((d) => sel.has(d.id) && !warn(d) && canReview(d));

  return (
    <div>
      <PageHeader title="Approvals" sub={`${period?.label} · ${pending.length} waiting for review`}
        action={<Button disabled={!bulkable.length} onClick={() => review(bulkable.map((d) => d.id), "approved")}>Bulk approve {bulkable.length || ""}</Button>} />
      <Tabs defaultValue="pending">
        <TabsList className="mb-4"><TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger><TabsTrigger value="approved">Approved ({approved.length})</TabsTrigger></TabsList>
        <TabsContent value="pending" className="space-y-4">
          {pending.length === 0 && <Empty>Nothing waiting. Submitted values from your segments will appear here.</Empty>}
          {[...grouped.entries()].map(([segId, list]) => (
            <PPCard key={segId} title={ref.segments.find((s) => s.id === segId)?.name}>
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-left text-xs uppercase tracking-wider text-muted-foreground"><th className="w-8"></th><th className="py-1">KPI</th><th>Entity</th><th className="text-right">Value</th><th className="text-right">Last period</th><th className="text-right">Variance</th><th>Entered by</th><th>Submitted</th><th>Comment</th></tr></thead>
                <tbody>{list.sort((a, b) => (a.entity_id + a.kpi_id).localeCompare(b.entity_id + b.kpi_id)).map((d) => {
                  const k = kpi(d.kpi_id); const v = variance(d);
                  return (
                    <tr key={d.id} className="cursor-pointer border-t border-border hover:bg-muted/50" onClick={() => setOpen(d)}>
                      <td onClick={(e) => e.stopPropagation()}><Checkbox aria-label={`Select ${k?.code}`} disabled={!canReview(d)} checked={sel.has(d.id)} onCheckedChange={(c) => setSel((s) => { const n = new Set(s); if (c) n.add(d.id); else n.delete(d.id); return n; })} /></td>
                      <td className="py-2"><span className="font-mono text-xs">{k?.code}</span> {k?.name}</td>
                      <td>{ref.entities.find((e) => e.id === d.entity_id)?.name}</td>
                      <td className="text-right font-semibold">{fmt(d.value, 2)} <span className="text-xs font-normal text-muted-foreground">{k?.unit}</span></td>
                      <td className="text-right text-muted-foreground">{fmt(last.get(keyOf(d.kpi_id, d.entity_id))?.value, 2)}</td>
                      <td className={`text-right ${warn(d) ? "font-semibold text-status-overdue" : ""}`}>{warn(d) && <AlertTriangle className="mr-1 inline h-3 w-3" />}{v === null ? "—" : `${fmt(v, 1)}%`}</td>
                      <td>{nameOf(ref, d.entered_by)}{!canReview(d) && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}</td>
                      <td className="text-xs">{dt(d.submitted_at)}</td>
                      <td className="max-w-48 truncate text-xs text-muted-foreground">{d.comment}</td>
                    </tr>);
                })}</tbody></table></div>
            </PPCard>
          ))}
        </TabsContent>
        <TabsContent value="approved">
          <PPCard title="Approved this period">
            {approved.length === 0 ? <Empty>No approved values yet.</Empty> :
              <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">KPI</th><th>Entity</th><th className="text-right">Value</th><th>Approved by</th></tr></thead>
                <tbody>{approved.slice(0, 300).map((d) => <tr key={d.id} className="cursor-pointer border-t border-border hover:bg-muted/50" onClick={() => setOpen(d)}><td className="py-1"><span className="font-mono text-xs">{kpi(d.kpi_id)?.code}</span> {kpi(d.kpi_id)?.name}</td><td>{ref.entities.find((e) => e.id === d.entity_id)?.name}</td><td className="text-right">{fmt(d.value, 2)}</td><td>{nameOf(ref, d.reviewed_by)}</td></tr>)}</tbody></table>}
          </PPCard>
        </TabsContent>
      </Tabs>
      <ReviewDrawer d={open} onClose={() => setOpen(null)} canReview={!!open && canReview(open)} isHead={me.isHead} onReview={review} />
    </div>
  );
}

function ReviewDrawer({ d, onClose, canReview, isHead, onReview }: { d: DataPoint | null; onClose: () => void; canReview: boolean; isHead: boolean; onReview: (ids: string[], s: "approved" | "rejected", reason?: string) => void }) {
  const ref = useRefData().data!;
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const k = ref.kpis.find((x) => x.id === d?.kpi_id);
  const history = useQuery({
    queryKey: ["history", d?.kpi_id, d?.entity_id],
    enabled: !!d,
    queryFn: async () => (await supabase.from("data_points").select("period_id,value,status").eq("kpi_id", d!.kpi_id).eq("entity_id", d!.entity_id)).data ?? [],
  });
  const audit = useQuery({
    queryKey: ["audit", d?.id], enabled: !!d,
    queryFn: async () => (await supabase.from("audit_log").select("*").eq("record_id", d!.id).order("created_at", { ascending: false })).data ?? [],
  });
  useEvidence({ dataPointId: d?.id });
  const chart = ref.periods.slice(-4).map((p) => ({ period: p.label, value: history.data?.find((h) => h.period_id === p.id)?.value ?? null }));

  async function reopen() {
    if (!d || reason.trim().length < 3) { toast.error("Give a reason to reopen"); return; }
    const { error } = await supabase.from("data_points").update({ status: "draft", review_comment: `Reopened: ${reason}` }).eq("id", d.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Reopened as draft"); setReason(""); onClose(); qc.invalidateQueries({ queryKey: ["dps"] });
  }

  return (
    <Sheet open={!!d} onOpenChange={(o) => !o && (setReason(""), onClose())}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {d && k && <>
          <SheetHeader><SheetTitle>{k.code} · {k.name}</SheetTitle></SheetHeader>
          <div className="space-y-5 px-4 pb-6 text-sm">
            <div className="flex items-center justify-between"><div><p className="text-3xl font-bold">{fmt(d.value, 2)} <span className="text-base font-medium text-muted-foreground">{k.unit}</span></p><p className="text-muted-foreground">{ref.entities.find((e) => e.id === d.entity_id)?.name} · {ref.periods.find((p) => p.id === d.period_id)?.label}</p></div><StatusChip status={d.status} /></div>
            <div className="h-40"><ResponsiveContainer><LineChart data={chart}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="period" fontSize={11} /><YAxis fontSize={11} width={60} /><Tooltip /><Line dataKey="value" stroke="var(--primary)" strokeWidth={2} /></LineChart></ResponsiveContainer></div>
            <div><p className="text-xs font-bold uppercase text-muted-foreground">Maker comment</p><p>{d.comment || "—"}</p></div>
            <div><p className="mb-1 text-xs font-bold uppercase text-muted-foreground">Evidence</p><EvidenceList dataPointId={d.id} /></div>
            <div><p className="text-xs font-bold uppercase text-muted-foreground">People</p><p>Entered by {nameOf(ref, d.entered_by)} · {dt(d.entered_at)}</p>{d.reviewed_by && <p>Reviewed by {nameOf(ref, d.reviewed_by)} · {dt(d.reviewed_at)}</p>}{d.review_comment && <p className="text-status-rejected">{d.review_comment}</p>}</div>
            {d.status === "submitted" && (canReview ? (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <Textarea placeholder="Reason (required to reject)" value={reason} onChange={(e) => setReason(e.target.value)} />
                <div className="flex gap-2"><Button onClick={() => onReview([d.id], "approved")}>Approve</Button>
                  <Button variant="destructive" onClick={() => reason.trim() ? (onReview([d.id], "rejected", reason.trim()), setReason("")) : toast.error("A reason is required to reject")}>Reject</Button></div>
              </div>) : <p className="rounded bg-muted p-2 text-muted-foreground">You entered this value, so another approver must review it.</p>)}
            {d.status === "approved" && isHead && d.source !== "green_register" && (
              <div className="space-y-2 rounded-lg border border-border p-3"><Textarea placeholder="Reason to reopen" value={reason} onChange={(e) => setReason(e.target.value)} /><Button variant="outline" onClick={reopen}>Reopen as draft</Button></div>)}
            <div><p className="mb-1 text-xs font-bold uppercase text-muted-foreground">Audit trail</p>
              <ul className="space-y-1">{audit.data?.map((a) => { const nv = a.new_value as { status?: string; value?: number } | null; return <li key={a.id} className="text-xs"><span className="text-muted-foreground">{dt(a.created_at)}</span> · {nameOf(ref, a.user_id)} · {a.action === "INSERT" ? "created" : "updated"} {nv?.status && <>→ <b>{nv.status}</b></>} {nv?.value !== undefined && <>({fmt(nv.value, 2)})</>}</li>; })}
                {!audit.data?.length && <li className="text-xs text-muted-foreground">No changes recorded.</li>}</ul></div>
          </div></>}
      </SheetContent>
    </Sheet>
  );
}
