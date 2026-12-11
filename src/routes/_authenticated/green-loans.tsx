import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Plus, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { nameOf, useMe, usePeriodCtx, useRefData } from "@/hooks/use-pp";
import { Empty, PageHeader, PPCard, StatusChip } from "@/components/pp/ui";
import { EvidenceButton } from "@/components/pp/evidence";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmt } from "@/lib/pp";
import { downloadSheets, readSheet } from "@/lib/xlsx";
import type { Database } from "@/integrations/supabase/types";

type Loan = Database["public"]["Tables"]["green_loans"]["Row"];

export const Route = createFileRoute("/_authenticated/green-loans")({
  head: () => ({ meta: [{ title: "Green Loans — PlanetPulse" }, { name: "description", content: "Green loan register tagged to the Sri Lanka Green Finance Taxonomy." }, { property: "og:title", content: "Green Loans — PlanetPulse" }, { property: "og:description", content: "Green loan register tagged to the Sri Lanka Green Finance Taxonomy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: GreenLoans,
});

const ELIG = { eligible: "Eligible", not_eligible: "Not eligible", needs_evidence: "Needs evidence" } as const;

function useLoans(periodId: string) {
  return useQuery({ queryKey: ["loans", periodId], queryFn: async () => ((await supabase.from("green_loans").select("*").eq("period_id", periodId).order("loan_ref")).data ?? []) as Loan[] });
}

function GreenLoans() {
  const me = useMe().data!;
  const ref = useRefData().data!;
  const qc = useQueryClient();
  const { periodId } = usePeriodCtx();
  const period = ref.periods.find((p) => p.id === periodId);
  const loans = useLoans(periodId);
  const cats = useQuery({ queryKey: ["taxonomy"], queryFn: async () => (await supabase.from("taxonomy_categories").select("name").order("name")).data?.map((c) => c.name) ?? [] });
  const gf = ref.segments.find((s) => s.name === "Green finance");
  const isOwner = me.isLead || me.assignments.some((a) => a.segment_id === gf?.id && a.role_in_segment === "data_owner");
  const isChecker = me.isLead || me.assignments.some((a) => a.segment_id === gf?.id && a.role_in_segment === "checker");
  const open = period?.status === "open";
  const [edit, setEdit] = useState<Partial<Loan> | null>(null);
  const [reject, setReject] = useState<Loan | null>(null);
  const [reason, setReason] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const list = loans.data ?? [];
  const elig = list.filter((l) => l.eligibility === "eligible");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["loans"] }); qc.invalidateQueries({ queryKey: ["dps"] }); };

  async function save() {
    if (!edit?.loan_ref || !edit.borrower) { toast.error("Loan ref and borrower are required"); return; }
    const row = { loan_ref: edit.loan_ref, borrower: edit.borrower, sector: edit.sector ?? null, purpose: edit.purpose ?? null, taxonomy_category: edit.taxonomy_category ?? null, eligibility: edit.eligibility ?? "needs_evidence", amount_granted_lkr_mn: Number(edit.amount_granted_lkr_mn ?? 0), outstanding_lkr_mn: Number(edit.outstanding_lkr_mn ?? 0), grant_date: edit.grant_date || null, period_id: periodId };
    const { error } = edit.id ? await supabase.from("green_loans").update({ ...row, status: "draft" }).eq("id", edit.id) : await supabase.from("green_loans").insert(row);
    if (error) { toast.error(error.message.includes("duplicate") ? "That loan ref already exists this quarter" : error.message); return; }
    toast.success("Loan saved as draft"); setEdit(null); refresh();
  }
  async function setStatus(ids: string[], status: "submitted" | "approved" | "rejected", review_comment?: string) {
    let ok = 0;
    for (const id of ids) { const { error } = await supabase.from("green_loans").update({ status, ...(review_comment ? { review_comment } : {}) }).eq("id", id); if (error) toast.error(error.message); else ok++; }
    if (ok) toast.success(`${ok} loan${ok > 1 ? "s" : ""} ${status}`);
    refresh();
  }
  async function upload(f: File | undefined) {
    if (!f) return;
    const rows = await readSheet(f);
    let ok = 0; const errs: string[] = [];
    for (const [i, r] of rows.entries()) {
      const cat = String(r["Taxonomy category"] ?? "");
      const el = String(r["Eligibility"] ?? "needs_evidence").toLowerCase().replace(/ /g, "_");
      if (!r["Loan ref"] || !r["Borrower"]) { errs.push(`Row ${i + 2}: missing ref or borrower`); continue; }
      if (cat && cat !== "none" && !cats.data?.includes(cat)) { errs.push(`Row ${i + 2}: unknown taxonomy category`); continue; }
      const { error } = await supabase.from("green_loans").insert({ loan_ref: String(r["Loan ref"]), borrower: String(r["Borrower"]), sector: r["Sector"] ? String(r["Sector"]) : null, purpose: r["Purpose"] ? String(r["Purpose"]) : null, taxonomy_category: cat || null, eligibility: (["eligible", "not_eligible", "needs_evidence"].includes(el) ? el : "needs_evidence") as Loan["eligibility"], amount_granted_lkr_mn: Number(r["Granted LKR mn"] ?? 0), outstanding_lkr_mn: Number(r["Outstanding LKR mn"] ?? 0), period_id: periodId });
      if (error) errs.push(`Row ${i + 2}: ${error.message}`); else ok++;
    }
    toast[errs.length ? "warning" : "success"](`Imported ${ok} loans${errs.length ? `; ${errs.length} rows skipped: ${errs.slice(0, 3).join("; ")}` : ""}`);
    if (file.current) file.current.value = "";
    refresh();
  }

  const drafts = list.filter((l) => l.status === "draft" || l.status === "rejected");
  const pending = list.filter((l) => l.status === "submitted" && l.tagged_by !== me.userId);

  return (
    <div>
      <PageHeader title="Green Loans" sub={`${period?.label} · Sri Lanka Green Finance Taxonomy (CBSL, 2022)`}
        action={<div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => downloadSheets("Green loans template.xlsx", [{ name: "Loans", rows: [["Loan ref", "Borrower", "Sector", "Purpose", "Granted LKR mn", "Outstanding LKR mn", "Taxonomy category", "Eligibility"]] }])}><Download className="h-4 w-4" /> Template</Button>
          {isOwner && open && <><Button variant="outline" size="sm" onClick={() => file.current?.click()}><Upload className="h-4 w-4" /> Upload Excel</Button>
            <input ref={file} type="file" accept=".xlsx" hidden onChange={(e) => upload(e.target.files?.[0])} />
            <Button size="sm" variant="outline" disabled={!drafts.length} onClick={() => setStatus(drafts.map((d) => d.id), "submitted")}>Submit {drafts.length} for approval</Button>
            <Button size="sm" onClick={() => setEdit({ eligibility: "eligible" })}><Plus className="h-4 w-4" /> Add loan</Button></>}
          {isChecker && pending.length > 0 && <Button size="sm" onClick={() => setStatus(pending.map((d) => d.id), "approved")}>Approve {pending.length}</Button>}
        </div>} />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[["Eligible granted this quarter", elig.length, elig.reduce((a, l) => a + Number(l.amount_granted_lkr_mn), 0)], ["Eligible outstanding at quarter end", elig.filter((l) => Number(l.outstanding_lkr_mn) > 0).length, elig.reduce((a, l) => a + Number(l.outstanding_lkr_mn), 0)]].map(([t, n, v]) => (
          <PPCard key={t as string} title={t as string}><p className="text-2xl font-bold">LKR {fmt(v as number)} mn</p><p className="text-sm text-muted-foreground">{n as number} loans</p></PPCard>))}
        <PPCard title="By taxonomy category" className="lg:col-span-2">
          <ul className="space-y-1 text-sm">{[...new Set(elig.map((l) => l.taxonomy_category))].map((c) => <li key={c} className="flex justify-between"><span>{c}</span><span className="font-semibold">LKR {fmt(elig.filter((l) => l.taxonomy_category === c).reduce((a, l) => a + Number(l.outstanding_lkr_mn), 0))} mn</span></li>)}</ul>
        </PPCard>
      </div>
      <PPCard title={`Register · ${list.length} loans`}>
        {list.length === 0 ? <Empty>No loans for this quarter yet. {isOwner && open ? "Add one or upload the Excel template." : ""}</Empty> :
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-wider text-muted-foreground"><th className="py-1">Ref</th><th>Borrower</th><th>Sector</th><th>Purpose</th><th className="text-right">Granted</th><th className="text-right">Outstanding</th><th>Category</th><th>Eligibility</th><th>Status</th><th></th></tr></thead>
            <tbody>{list.map((l) => (
              <tr key={l.id} className="border-t border-border">
                <td className="py-2 font-mono text-xs">{l.loan_ref}</td><td className="font-medium">{l.borrower}</td><td>{l.sector}</td><td className="max-w-48 truncate">{l.purpose}</td>
                <td className="text-right">{fmt(Number(l.amount_granted_lkr_mn))}</td><td className="text-right">{fmt(Number(l.outstanding_lkr_mn))}</td>
                <td>{l.taxonomy_category ?? "—"}</td><td>{ELIG[l.eligibility as keyof typeof ELIG]}</td>
                <td><StatusChip status={l.status as "draft"} />{l.status === "rejected" && l.review_comment && <p className="text-xs text-status-rejected">{l.review_comment}</p>}</td>
                <td className="whitespace-nowrap">
                  <EvidenceButton greenLoanId={l.id} canUpload={isOwner && open} />
                  {isOwner && open && (l.status === "draft" || l.status === "rejected") && <Button size="sm" variant="ghost" onClick={() => setEdit(l)}>Edit</Button>}
                  {isChecker && l.status === "submitted" && l.tagged_by !== me.userId && <><Button size="sm" variant="ghost" onClick={() => setStatus([l.id], "approved")}>Approve</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => setReject(l)}>Reject</Button></>}
                </td>
              </tr>))}</tbody></table>
            <p className="mt-2 text-xs text-muted-foreground">Amounts in LKR mn. When every loan this quarter is approved, KPIs E08 and E09 update automatically. Tagged by: {[...new Set(list.map((l) => nameOf(ref, l.tagged_by)))].join(", ")}</p>
          </div>}
      </PPCard>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.id ? "Edit loan" : "Add green loan"}</DialogTitle></DialogHeader>
          {edit && <div className="grid grid-cols-2 gap-3">
            {([["loan_ref", "Loan ref"], ["borrower", "Borrower"], ["sector", "Sector"], ["purpose", "Purpose"], ["amount_granted_lkr_mn", "Granted (LKR mn)"], ["outstanding_lkr_mn", "Outstanding (LKR mn)"], ["grant_date", "Grant date"]] as const).map(([f, l]) => (
              <div key={f} className="space-y-1"><Label htmlFor={f}>{l}</Label><Input id={f} type={f === "grant_date" ? "date" : f.includes("lkr") ? "number" : "text"} value={String(edit[f] ?? "")} onChange={(e) => setEdit({ ...edit, [f]: e.target.value })} /></div>))}
            <div className="space-y-1"><Label>Taxonomy category</Label><Select value={edit.taxonomy_category ?? ""} onValueChange={(v) => setEdit({ ...edit, taxonomy_category: v })}><SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger><SelectContent>{cats.data?.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}<SelectItem value="none">none</SelectItem></SelectContent></Select></div>
            <div className="space-y-1"><Label>Eligibility</Label><Select value={edit.eligibility ?? "needs_evidence"} onValueChange={(v) => setEdit({ ...edit, eligibility: v as Loan["eligibility"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(ELIG).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
          </div>}
          <DialogFooter><Button onClick={save}>Save draft</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!reject} onOpenChange={(o) => !o && setReject(null)}>
        <DialogContent><DialogHeader><DialogTitle>Reject {reject?.loan_ref}</DialogTitle></DialogHeader>
          <Textarea placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter><Button variant="destructive" onClick={() => { if (!reason.trim()) { toast.error("A reason is required"); return; } setStatus([reject!.id], "rejected", reason.trim()); setReject(null); setReason(""); }}>Reject</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
