import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type DemoUser = { name: string; role: "admin" | "esg_head" | "data_owner" | "checker"; segments: string[]; entity: string | null };

const DEMO: DemoUser[] = [
  { name: "Ruwan Jayasinghe", role: "admin", segments: [], entity: null },
  { name: "Nadeesha Perera", role: "esg_head", segments: [], entity: null },
  { name: "Malith Karunaratne", role: "data_owner", segments: ["Energy and emissions"], entity: null },
  { name: "Kasun Wijeratne", role: "data_owner", segments: ["Energy and emissions", "Resource use and waste"], entity: "CP01" },
  { name: "Shalini Rajapaksha", role: "data_owner", segments: ["People and diversity", "Health and safety"], entity: "D-HR" },
  { name: "Tharindu Silva", role: "data_owner", segments: ["Green finance", "Financial inclusion"], entity: "D-CR" },
  { name: "Iresha De Silva", role: "data_owner", segments: ["Governance and ethics", "Data privacy and security"], entity: "D-CMP" },
  { name: "Sajith Bandara", role: "data_owner", segments: ["Community"], entity: "D-CSR" },
  { name: "Dilani Fernando", role: "checker", segments: ["Energy and emissions", "Resource use and waste", "Community"], entity: null },
  { name: "Chaminda Herath", role: "checker", segments: ["People and diversity", "Health and safety", "Governance and ethics", "Data privacy and security", "Green finance", "Financial inclusion"], entity: null },
];

export const demoEmail = (name: string) => `${(name.split(" ")[0] ?? name).toLowerCase()}@planetpulse.demo`;

/** Idempotent setup of the fixed fictitious demo accounts. */
export const bootstrapDemo = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: existing } = await supabaseAdmin.from("profiles").select("user_id,email");
  // Only ever touches the fixed fictitious demo accounts; skips any that are already complete.
  const { data: segs } = await supabaseAdmin.from("segments").select("id,name");
  const { data: ents } = await supabaseAdmin.from("entities").select("id,code");
  let created = 0;
  for (const u of DEMO) {
    let id = (existing ?? []).find((p) => p.email === demoEmail(u.name))?.user_id;
    if (!id) {
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: demoEmail(u.name), password: "PlanetPulse@2026", email_confirm: true, user_metadata: { full_name: u.name },
      });
      if (error || !data.user) { console.error(error); continue; }
      id = data.user.id;
      created++;
    }
    await supabaseAdmin.from("profiles").upsert({ user_id: id, full_name: u.name, email: demoEmail(u.name) });
    await supabaseAdmin.from("user_roles").upsert({ user_id: id, role: u.role }, { onConflict: "user_id,role", ignoreDuplicates: true });
    const { count } = await supabaseAdmin.from("assignments").select("id", { count: "exact", head: true }).eq("user_id", id);
    if ((count ?? 0) > 0) continue;
    const entityId = u.entity ? (ents ?? []).find((e) => e.code === u.entity)?.id ?? null : null;
    const rows = u.segments.map((s) => ({
      user_id: id, segment_id: (segs ?? []).find((x) => x.name === s)?.id ?? "", entity_id: entityId,
      role_in_segment: u.role === "checker" ? "checker" : "data_owner",
    })).filter((r) => r.segment_id);
    if (rows.length) await supabaseAdmin.from("assignments").insert(rows);
  }
  return { created };
});

const inviteSchema = z.object({
  email: z.string().trim().email(),
  full_name: z.string().trim().min(1).max(120),
  role: z.enum(["admin", "esg_head", "data_owner", "checker"]),
});

/** Admin creates a user with a temporary password (sign-up is disabled). */
export const inviteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => inviteSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Only an Admin can invite users");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: res, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email, password: "PlanetPulse@2026", email_confirm: true, user_metadata: { full_name: data.full_name },
    });
    if (error || !res.user) throw new Error(error?.message ?? "Could not create user");
    await supabaseAdmin.from("profiles").upsert({ user_id: res.user.id, full_name: data.full_name, email: data.email });
    await supabaseAdmin.from("user_roles").insert({ user_id: res.user.id, role: data.role });
    return { id: res.user.id };
  });

/** Admin changes a user's role. */
export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ user_id: z.string().uuid(), role: z.enum(["admin", "esg_head", "data_owner", "checker"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Only an Admin can change roles");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.user_id);
    await supabaseAdmin.from("user_roles").insert({ user_id: data.user_id, role: data.role });
    return { ok: true };
  });
