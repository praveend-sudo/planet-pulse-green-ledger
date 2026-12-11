import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Assignment, DataPoint, Entity, Kpi, Period, Role, Segment } from "@/lib/pp";

export interface Me { userId: string; email: string; fullName: string; roles: Role[]; assignments: Assignment[]; isLead: boolean; isAdmin: boolean; isHead: boolean }

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async (): Promise<Me | null> => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const [p, r, a] = await Promise.all([
        supabase.from("profiles").select("full_name,email").eq("user_id", u.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.user.id),
        supabase.from("assignments").select("*").eq("user_id", u.user.id),
      ]);
      const roles = (r.data ?? []).map((x) => x.role as Role);
      return {
        userId: u.user.id, email: u.user.email ?? "", fullName: p.data?.full_name ?? u.user.email ?? "",
        roles, assignments: (a.data ?? []) as Assignment[],
        isAdmin: roles.includes("admin"), isHead: roles.includes("esg_head"),
        isLead: roles.includes("admin") || roles.includes("esg_head"),
      };
    },
  });
}

export interface RefData { org: { name: string; currency: string; timezone: string; id: string } | null; entities: Entity[]; segments: Segment[]; kpis: Kpi[]; periods: Period[]; profiles: { user_id: string; full_name: string; email: string | null; active: boolean }[]; assignments: Assignment[] }

export function useRefData() {
  return useQuery({
    queryKey: ["ref"],
    queryFn: async (): Promise<RefData> => {
      const [o, e, s, k, p, pr, a] = await Promise.all([
        supabase.from("organisations").select("*").limit(1).maybeSingle(),
        supabase.from("entities").select("*").order("code"),
        supabase.from("segments").select("*").order("sort"),
        supabase.from("kpis").select("*").order("code"),
        supabase.from("periods").select("*").order("start_date"),
        supabase.from("profiles").select("user_id,full_name,email,active").order("full_name"),
        supabase.from("assignments").select("*"),
      ]);
      return {
        org: o.data, entities: (e.data ?? []) as Entity[], segments: (s.data ?? []) as Segment[],
        kpis: (k.data ?? []) as Kpi[], periods: (p.data ?? []) as Period[], profiles: pr.data ?? [], assignments: (a.data ?? []) as Assignment[],
      };
    },
  });
}

export function useDataPoints(periodIds: string[]) {
  return useQuery({
    queryKey: ["dps", ...periodIds],
    enabled: periodIds.length > 0,
    queryFn: async (): Promise<DataPoint[]> => {
      const all: DataPoint[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("data_points").select("*").in("period_id", periodIds).range(from, from + 999);
        if (error) throw error;
        all.push(...((data ?? []) as DataPoint[]));
        if (!data || data.length < 1000) break;
      }
      return all;
    },
  });
}

const PeriodCtx = createContext<{ periodId: string; setPeriodId: (id: string) => void }>({ periodId: "", setPeriodId: () => {} });

export function PeriodProvider({ periods, children }: { periods: Period[]; children: ReactNode }) {
  const [periodId, setPeriodIdState] = useState("");
  useEffect(() => {
    const saved = localStorage.getItem("pp.period");
    const open = periods.find((p) => p.status === "open") ?? periods[periods.length - 1];
    setPeriodIdState(saved && periods.some((p) => p.id === saved) ? saved : open?.id ?? "");
  }, [periods]);
  const setPeriodId = (id: string) => { localStorage.setItem("pp.period", id); setPeriodIdState(id); };
  return <PeriodCtx.Provider value={{ periodId, setPeriodId }}>{children}</PeriodCtx.Provider>;
}
export const usePeriodCtx = () => useContext(PeriodCtx);

export function nameOf(ref: RefData | undefined, userId: string | null | undefined) {
  if (!userId) return "System";
  return ref?.profiles.find((p) => p.user_id === userId)?.full_name ?? "Unknown";
}

export function useEmissions(periodIds: string[]) {
  return useQuery({
    queryKey: ["emissions", ...periodIds],
    enabled: periodIds.length > 0,
    queryFn: async () => (await supabase.from("emissions").select("*").in("period_id", periodIds)).data ?? [],
  });
}
