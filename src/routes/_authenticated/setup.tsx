import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useMe, useRefData } from "@/hooks/use-pp";
import { Empty, PageHeader, PillarTag, PPCard } from "@/components/pp/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { inviteUser, setUserRole } from "@/lib/admin.functions";
import { ROLE_LABEL, type Kpi, type Role } from "@/lib/pp";

export const Route = createFileRoute("/_authenticated/setup")({
  validateSearch: z.object({ tab: z.string().optional() }),
  head: () => ({ meta: [{ title: "Setup — PlanetPulse" }, { name: "description", content: "Organisation, users, segments and KPIs." }, { property: "og:title", content: "Setup — PlanetPulse" }, { property: "og:description", content: "Organisation, users, segments and KPIs." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Setup,
});

function Setup() {
  const me = useMe().data!;
  const tab = Route.useSearch().tab ?? "org";
  const navigate = Route.useNavigate();
  if (!me.isLead) return <Empty>Only the ESG Head can open Setup.</Empty>;
  return (
    <div>
      <PageHeader title="Setup" />
      <Tabs value={tab} onValueChange={(v) => navigate({ search: { tab: v } })}>
        <TabsList className="mb-4 h-auto flex-wrap">{([["org", "Organisation"], ["entities", "Branches and departments"], ["users", "Users"], ["segments", "Segments and assignments"], ["kpis", "KPI library"], ["periods", "Periods"], ["factors", "Emission factors"]] as const).map(([k, l]) => <TabsTrigger key={k} value={k}>{l}</TabsTrigger>)}</TabsList>
        <TabsContent value="org"><Org /></TabsContent>
        <TabsContent value="entities"><Entities /></TabsContent>
        <TabsContent value="users"><Users /></TabsContent>
        <TabsContent value="segments"><Segments /></TabsContent>
        <TabsContent value="kpis"><Kpis /></TabsContent>
        <TabsContent value="periods"><Periods /></TabsContent>
        <TabsContent value="factors"><Factors /></TabsContent>
      </Tabs>
    </div>
  );
}

const useInv = () => { const qc = useQueryClient(); return () => qc.invalidateQueries(); };
const done = (error: { message: string } | null, msg: string) => (error ? toast.error(error.message) : toast.success(msg));

function Org() {
  const ref = useRefData().data!; const inv = useInv();
  const [o, setO] = useState(ref.org);
  if (!o) return <Empty>No organisation.</Empty>;
  return <PPCard title="Organisation" className="max-w-xl"><div className="space-y-3">
    {(["name", "currency", "timezone"] as const).map((f) => <div key={f} className="space-y-1"><Label htmlFor={`org-${f}`} className="capitalize">{f}</Label><Input id={`org-${f}`} value={o[f]} onChange={(e) => setO({ ...o, [f]: e.target.value })} /></div>)}
    <Button onClick={async () => { const { error } = await supabase.from("organisations").update({ name: o.name, currency: o.currency, timezone: o.timezone }).eq("id", o.id); done(error, "Saved"); inv(); }}>Save</Button>
  </div></PPCard>;
}

function Entities() {
  const ref = useRefData().data!; const inv = useInv();
  const [e, setE] = useState<{ id?: string; code: string; name: string; type: string; region: string } | null>(null);
  async function save() {
    if (!e?.code || !e.name) { toast.error("Code and name are required"); return; }
    const row = { code: e.code, name: e.name, type: e.type, region: e.region || null };
    const { error } = e.id ? await supabase.from("entities").update(row).eq("id", e.id) : await supabase.from("entities").insert(row);
    done(error, "Saved"); if (!error) { setE(null); inv(); }
  }
  return <PPCard title="Branches and departments" action={<Button size="sm" onClick={() => setE({ code: "", name: "", type: "branch", region: "" })}>Add</Button>}>
    <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Code</th><th>Name</th><th>Type</th><th>Region</th><th>Status</th><th></th></tr></thead>
      <tbody>{ref.entities.map((x) => <tr key={x.id} className="border-t border-border"><td className="py-1.5 font-mono text-xs">{x.code}</td><td>{x.name}</td><td className="capitalize">{x.type}</td><td>{x.region}</td><td>{x.active ? "Active" : <span className="text-muted-foreground">Inactive</span>}</td>
        <td className="text-right"><Button size="sm" variant="ghost" onClick={() => setE({ id: x.id, code: x.code, name: x.name, type: x.type, region: x.region ?? "" })}>Edit</Button>
          <Button size="sm" variant="ghost" onClick={async () => { const { error } = await supabase.from("entities").update({ active: !x.active }).eq("id", x.id); done(error, x.active ? "Deactivated" : "Activated"); inv(); }}>{x.active ? "Deactivate" : "Activate"}</Button></td></tr>)}</tbody></table>
    <Dialog open={!!e} onOpenChange={(o) => !o && setE(null)}><DialogContent><DialogHeader><DialogTitle>{e?.id ? "Edit" : "Add"} entity</DialogTitle></DialogHeader>
      {e && <div className="grid gap-3">{(["code", "name", "region"] as const).map((f) => <div key={f} className="space-y-1"><Label htmlFor={`e-${f}`} className="capitalize">{f}</Label><Input id={`e-${f}`} value={e[f]} onChange={(ev) => setE({ ...e, [f]: ev.target.value })} /></div>)}
        <div className="space-y-1"><Label>Type</Label><Select value={e.type} onValueChange={(v) => setE({ ...e, type: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="branch">Branch</SelectItem><SelectItem value="department">Department</SelectItem><SelectItem value="bank">Bank-wide</SelectItem></SelectContent></Select></div></div>}
      <DialogFooter><Button onClick={save}>Save</Button></DialogFooter></DialogContent></Dialog>
  </PPCard>;
}

function Users() {
  const ref = useRefData().data!; const me = useMe().data!; const inv = useInv();
  const roles = useQuery({ queryKey: ["all-roles"], queryFn: async () => (await supabase.from("user_roles").select("user_id,role")).data ?? [] });
  const invite = useServerFn(inviteUser); const setRole = useServerFn(setUserRole);
  const [f, setF] = useState<{ email: string; full_name: string; role: Role } | null>(null);
  return <PPCard title="Users" action={me.isAdmin && <Button size="sm" onClick={() => setF({ email: "", full_name: "", role: "data_owner" })}>Invite user</Button>}>
    <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
      <tbody>{ref.profiles.map((p) => { const r = roles.data?.find((x) => x.user_id === p.user_id)?.role as Role | undefined; return (
        <tr key={p.user_id} className="border-t border-border"><td className="py-1.5 font-medium">{p.full_name}</td><td>{p.email}</td>
          <td>{me.isAdmin ? <Select value={r ?? ""} onValueChange={async (v) => { try { await setRole({ data: { user_id: p.user_id, role: v as Role } }); toast.success("Role updated"); roles.refetch(); } catch (e) { toast.error((e as Error).message); } }}><SelectTrigger className="h-8 w-36"><SelectValue placeholder="No role" /></SelectTrigger><SelectContent>{Object.entries(ROLE_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select> : r ? ROLE_LABEL[r] : "—"}</td>
          <td>{p.active ? "Active" : "Inactive"}</td>
          <td className="text-right">{me.isAdmin && p.user_id !== me.userId && <Button size="sm" variant="ghost" onClick={async () => { const { error } = await supabase.from("profiles").update({ active: !p.active }).eq("user_id", p.user_id); done(error, "Updated"); inv(); }}>{p.active ? "Deactivate" : "Activate"}</Button>}</td></tr>); })}</tbody></table>
    <Dialog open={!!f} onOpenChange={(o) => !o && setF(null)}><DialogContent><DialogHeader><DialogTitle>Invite user</DialogTitle></DialogHeader>
      {f && <div className="grid gap-3">
        <div className="space-y-1"><Label htmlFor="inv-name">Full name</Label><Input id="inv-name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="inv-email">Email</Label><Input id="inv-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="space-y-1"><Label>Role</Label><Select value={f.role} onValueChange={(v) => setF({ ...f, role: v as Role })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(ROLE_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></div>
        <p className="text-xs text-muted-foreground">The user signs in with the demo password PlanetPulse@2026.</p></div>}
      <DialogFooter><Button onClick={async () => { try { await invite({ data: f! }); toast.success("User created"); setF(null); inv(); roles.refetch(); } catch (e) { toast.error((e as Error).message); } }}>Create user</Button></DialogFooter></DialogContent></Dialog>
  </PPCard>;
}

function Segments() {
  const ref = useRefData().data!; const inv = useInv();
  const [segId, setSegId] = useState(ref.segments[0]?.id ?? "");
  const seg = ref.segments.find((s) => s.id === segId);
  const [add, setAdd] = useState<{ user_id: string; entity_id: string; role: string }>({ user_id: "", entity_id: "all", role: "data_owner" });
  const list = ref.assignments.filter((a) => a.segment_id === segId);
  const eligibleEntities = ref.entities.filter((e) => e.type !== "bank");
  return <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
    <PPCard title="Segments"><ul className="space-y-1">{ref.segments.map((s) => <li key={s.id}><button onClick={() => setSegId(s.id)} className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm ${s.id === segId ? "bg-secondary font-semibold" : "hover:bg-muted"}`}><PillarTag pillar={s.pillar} />{s.name}</button></li>)}</ul></PPCard>
    {seg && <PPCard title={seg.name}>
      <p className="text-sm text-muted-foreground">Owner department: {seg.owner_department}. KPIs: {ref.kpis.filter((k) => k.segment_id === seg.id).map((k) => k.code).join(", ")}</p>
      <h3 className="mt-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">Assignment matrix</h3>
      <table className="mt-2 w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Person</th><th>Role</th><th>Entity</th><th></th></tr></thead>
        <tbody>{list.length === 0 && <tr><td colSpan={4} className="py-3 text-muted-foreground">No one assigned yet. Add a Data Entry user and a Data Approver below.</td></tr>}
          {list.map((a) => <tr key={a.id} className="border-t border-border"><td className="py-1.5">{ref.profiles.find((p) => p.user_id === a.user_id)?.full_name}</td><td>{a.role_in_segment === "checker" ? "Data Approver" : "Data Entry"}</td><td>{a.entity_id ? ref.entities.find((e) => e.id === a.entity_id)?.name : "All entities"}</td>
            <td className="text-right"><Button size="sm" variant="ghost" onClick={async () => { const { error } = await supabase.from("assignments").delete().eq("id", a.id); done(error, "Removed"); inv(); }}>Remove</Button></td></tr>)}</tbody></table>
      <div className="mt-4 grid gap-2 sm:grid-cols-4">
        <Select value={add.user_id} onValueChange={(v) => setAdd({ ...add, user_id: v })}><SelectTrigger aria-label="Person"><SelectValue placeholder="Person" /></SelectTrigger><SelectContent>{ref.profiles.map((p) => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>)}</SelectContent></Select>
        <Select value={add.role} onValueChange={(v) => setAdd({ ...add, role: v })}><SelectTrigger aria-label="Role in segment"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="data_owner">Data Entry</SelectItem><SelectItem value="checker">Data Approver</SelectItem></SelectContent></Select>
        <Select value={add.entity_id} onValueChange={(v) => setAdd({ ...add, entity_id: v })}><SelectTrigger aria-label="Entity"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All entities</SelectItem>{eligibleEntities.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent></Select>
        <Button disabled={!add.user_id} onClick={async () => { const { error } = await supabase.from("assignments").insert({ user_id: add.user_id, segment_id: segId, entity_id: add.entity_id === "all" ? null : add.entity_id, role_in_segment: add.role }); done(error, "Assigned"); inv(); }}>Assign</Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Assign a department to give someone the bank-wide KPIs of this segment; assign a branch for branch KPIs.</p>
    </PPCard>}
  </div>;
}

function Kpis() {
  const ref = useRefData().data!; const inv = useInv();
  const [pillar, setPillar] = useState("all"); const [seg, setSeg] = useState("all");
  const [k, setK] = useState<Kpi | null>(null);
  const list = ref.kpis.filter((x) => (pillar === "all" || x.pillar === pillar) && (seg === "all" || x.segment_id === seg));
  async function save() {
    if (!k) return;
    const { error } = await supabase.from("kpis").update({ name: k.name, unit: k.unit, guidance_what: k.guidance_what, guidance_where: k.guidance_where, guidance_example: k.guidance_example, min_value: k.min_value, max_value: k.max_value, variance_threshold_pct: k.variance_threshold_pct, framework_mapping: k.framework_mapping, active: k.active }).eq("id", k.id);
    done(error, "KPI saved"); if (!error) { setK(null); inv(); }
  }
  const num = (v: string) => (v === "" ? null : Number(v));
  return <PPCard title="KPI library" action={<div className="flex gap-2">
    <Select value={pillar} onValueChange={setPillar}><SelectTrigger className="h-8 w-32" aria-label="Pillar"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All pillars</SelectItem><SelectItem value="E">E</SelectItem><SelectItem value="S">S</SelectItem><SelectItem value="G">G</SelectItem></SelectContent></Select>
    <Select value={seg} onValueChange={setSeg}><SelectTrigger className="h-8 w-48" aria-label="Segment"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All segments</SelectItem>{ref.segments.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>}>
    <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Code</th><th>Name</th><th>Pillar</th><th>Unit</th><th>Level</th><th>Segment</th><th>Framework</th><th></th></tr></thead>
      <tbody>{list.map((x) => <tr key={x.id} className="border-t border-border"><td className="py-1.5 font-mono text-xs">{x.code}</td><td>{x.name}</td><td><PillarTag pillar={x.pillar} /></td><td>{x.unit}</td><td className="capitalize">{x.entry_level}</td><td>{ref.segments.find((s) => s.id === x.segment_id)?.name}</td><td className="text-xs text-muted-foreground">{x.framework_mapping}</td><td><Button size="sm" variant="ghost" onClick={() => setK(x)}>Edit</Button></td></tr>)}</tbody></table>
    <Dialog open={!!k} onOpenChange={(o) => !o && setK(null)}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>{k?.code} · edit KPI</DialogTitle></DialogHeader>
      {k && <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 space-y-1"><Label htmlFor="k-name">Name</Label><Input id="k-name" value={k.name} onChange={(e) => setK({ ...k, name: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="k-unit">Unit</Label><Input id="k-unit" value={k.unit} onChange={(e) => setK({ ...k, unit: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="k-fw">Framework mapping</Label><Input id="k-fw" value={k.framework_mapping ?? ""} onChange={(e) => setK({ ...k, framework_mapping: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="k-min">Min</Label><Input id="k-min" type="number" value={k.min_value ?? ""} onChange={(e) => setK({ ...k, min_value: num(e.target.value) })} /></div>
        <div className="space-y-1"><Label htmlFor="k-max">Max</Label><Input id="k-max" type="number" value={k.max_value ?? ""} onChange={(e) => setK({ ...k, max_value: num(e.target.value) })} /></div>
        <div className="space-y-1"><Label htmlFor="k-var">Variance warning (%)</Label><Input id="k-var" type="number" value={k.variance_threshold_pct} onChange={(e) => setK({ ...k, variance_threshold_pct: Number(e.target.value) })} /></div>
        {(["guidance_what", "guidance_where", "guidance_example"] as const).map((f) => <div key={f} className="col-span-2 space-y-1"><Label htmlFor={f}>{f === "guidance_what" ? "What to enter" : f === "guidance_where" ? "Where to find it" : "Example"}</Label><Textarea id={f} value={k[f] ?? ""} onChange={(e) => setK({ ...k, [f]: e.target.value })} /></div>)}
      </div>}
      <DialogFooter><Button onClick={save}>Save</Button></DialogFooter></DialogContent></Dialog>
  </PPCard>;
}

function Periods() {
  const ref = useRefData().data!; const inv = useInv();
  const [n, setN] = useState({ label: "", start_date: "", end_date: "", due_date: "" });
  const [close, setClose] = useState<string | null>(null);
  async function toggle(id: string, status: string) { const { error } = await supabase.from("periods").update({ status }).eq("id", id); done(error, status === "open" ? "Period opened" : "Period closed"); inv(); }
  return <PPCard title="Reporting periods">
    <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Quarter</th><th>Start</th><th>End</th><th>Due</th><th>Status</th><th></th></tr></thead>
      <tbody>{ref.periods.map((p) => <tr key={p.id} className="border-t border-border"><td className="py-1.5 font-semibold">{p.label}</td><td>{format(parseISO(p.start_date), "dd MMM yyyy")}</td><td>{format(parseISO(p.end_date), "dd MMM yyyy")}</td><td>{p.due_date ? format(parseISO(p.due_date), "dd MMM yyyy") : "—"}</td><td className="capitalize">{p.status}</td>
        <td className="text-right">{p.status === "open" ? <Button size="sm" variant="outline" onClick={() => setClose(p.id)}>Close period</Button> : <Button size="sm" variant="ghost" onClick={() => toggle(p.id, "open")}>Reopen</Button>}</td></tr>)}</tbody></table>
    <div className="mt-4 grid gap-2 sm:grid-cols-5">
      <Input placeholder="Label, e.g. Q1 2027" aria-label="Label" value={n.label} onChange={(e) => setN({ ...n, label: e.target.value })} />
      <Input type="date" aria-label="Start date" value={n.start_date} onChange={(e) => setN({ ...n, start_date: e.target.value })} />
      <Input type="date" aria-label="End date" value={n.end_date} onChange={(e) => setN({ ...n, end_date: e.target.value })} />
      <Input type="date" aria-label="Due date" value={n.due_date} onChange={(e) => setN({ ...n, due_date: e.target.value })} />
      <Button disabled={!n.label || !n.start_date || !n.end_date} onClick={async () => { const { error } = await supabase.from("periods").insert({ ...n, due_date: n.due_date || null, status: "open" }); done(error, "Period created"); inv(); }}>Create quarter</Button>
    </div>
    <AlertDialog open={!!close} onOpenChange={(o) => !o && setClose(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Close this period?</AlertDialogTitle><AlertDialogDescription>No one will be able to enter or change data for this quarter until it is reopened.</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => close && toggle(close, "closed")}>Close period</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </PPCard>;
}

function Factors() {
  const qc = useQueryClient();
  const f = useQuery({ queryKey: ["factors"], queryFn: async () => (await supabase.from("emission_factors").select("*").order("scope")).data ?? [] });
  const [edits, setEdits] = useState<Record<string, { kgco2e_per_unit?: string; source?: string; year?: string }>>({});
  return <PPCard title="Emission factors">
    <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="py-1">Factor</th><th>Unit</th><th>Scope</th><th>kgCO2e / unit</th><th>Source</th><th>Year</th><th></th></tr></thead>
      <tbody>{f.data?.map((x) => { const e = edits[x.id] ?? {}; return <tr key={x.id} className="border-t border-border"><td className="py-1.5">{x.name}</td><td>{x.unit}</td><td>{x.scope}</td>
        <td><Input className="h-8 w-24" aria-label={`${x.name} factor`} value={e.kgco2e_per_unit ?? String(x.kgco2e_per_unit)} onChange={(ev) => setEdits({ ...edits, [x.id]: { ...e, kgco2e_per_unit: ev.target.value } })} /></td>
        <td><Input className="h-8 w-32" aria-label={`${x.name} source`} value={e.source ?? x.source ?? ""} onChange={(ev) => setEdits({ ...edits, [x.id]: { ...e, source: ev.target.value } })} /></td>
        <td><Input className="h-8 w-20" aria-label={`${x.name} year`} value={e.year ?? String(x.year ?? "")} onChange={(ev) => setEdits({ ...edits, [x.id]: { ...e, year: ev.target.value } })} /></td>
        <td><Button size="sm" variant="ghost" disabled={!edits[x.id]} onClick={async () => { const { error } = await supabase.from("emission_factors").update({ kgco2e_per_unit: Number(e.kgco2e_per_unit ?? x.kgco2e_per_unit), source: e.source ?? x.source, year: Number(e.year ?? x.year) }).eq("id", x.id); done(error, "Factor saved"); qc.invalidateQueries(); }}>Save</Button></td></tr>; })}</tbody></table>
    <p className="mt-2 text-xs text-muted-foreground">Indicative values. Replace with the latest official Sri Lankan factors before real use.</p>
  </PPCard>;
}
