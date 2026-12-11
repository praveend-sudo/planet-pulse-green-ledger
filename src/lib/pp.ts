// Shared PlanetPulse domain helpers (client-safe, pure).
export type Role = "admin" | "esg_head" | "data_owner" | "checker";
export type Status = "draft" | "submitted" | "approved" | "rejected";

export interface Entity { id: string; code: string; name: string; type: string; region: string | null; active: boolean }
export interface Segment { id: string; name: string; pillar: string; owner_department: string | null; description: string | null; sort: number }
export interface Kpi { id: string; code: string; name: string; pillar: string; unit: string; entry_level: string; framework_mapping: string | null; segment_id: string | null; guidance_what: string | null; guidance_where: string | null; guidance_example: string | null; min_value: number | null; max_value: number | null; variance_threshold_pct: number; aggregation: string; active: boolean }
export interface Assignment { id: string; user_id: string; segment_id: string; entity_id: string | null; role_in_segment: string }
export interface Period { id: string; label: string; start_date: string; end_date: string; due_date: string | null; status: string }
export interface DataPoint { id: string; kpi_id: string; entity_id: string; period_id: string; value: number | null; status: Status; comment: string | null; source: string; entered_by: string | null; entered_at: string | null; submitted_at: string | null; reviewed_by: string | null; reviewed_at: string | null; review_comment: string | null }

export const keyOf = (kpiId: string, entityId: string) => `${kpiId}|${entityId}`;

/** Entities a KPI is collected for: every active branch for branch-level KPIs, Head Office for bank-level. */
export function entitiesForKpi(kpi: Kpi, entities: Entity[]): Entity[] {
  if (kpi.entry_level === "bank") return entities.filter((e) => e.code === "HO01");
  return entities.filter((e) => e.type === "branch" && e.active);
}

/** Mirrors the database is_assigned() rule. */
export function assignmentCovers(a: Assignment, kpi: Kpi, entity: Entity, entities: Entity[]): boolean {
  if (a.segment_id !== kpi.segment_id) return false;
  if (a.entity_id === null || a.entity_id === entity.id) return true;
  const ae = entities.find((e) => e.id === a.entity_id);
  return kpi.entry_level === "bank" && ae?.type === "department";
}

export interface Expected { kpi: Kpi; entity: Entity }

/** Every expected KPI x entity slot, optionally limited to what the given assignments cover. */
export function expectedPoints(kpis: Kpi[], entities: Entity[], opts: { segmentId?: string; assignments?: Assignment[]; entityId?: string } = {}): Expected[] {
  const out: Expected[] = [];
  for (const kpi of kpis) {
    if (!kpi.active) continue;
    if (opts.segmentId && kpi.segment_id !== opts.segmentId) continue;
    for (const entity of entitiesForKpi(kpi, entities)) {
      if (opts.entityId && entity.id !== opts.entityId) continue;
      if (opts.assignments && !opts.assignments.some((a) => assignmentCovers(a, kpi, entity, entities))) continue;
      out.push({ kpi, entity });
    }
  }
  return out;
}

export interface Counts { expected: number; approved: number; submitted: number; draft: number; rejected: number; missing: number; pct: number }
export function countStatuses(expected: Expected[], dps: DataPoint[], periodId: string): Counts {
  const map = new Map(dps.filter((d) => d.period_id === periodId).map((d) => [keyOf(d.kpi_id, d.entity_id), d]));
  const c: Counts = { expected: expected.length, approved: 0, submitted: 0, draft: 0, rejected: 0, missing: 0, pct: 0 };
  for (const e of expected) {
    const d = map.get(keyOf(e.kpi.id, e.entity.id));
    if (!d || d.value === null) c.missing++;
    else c[d.status]++;
  }
  c.pct = c.expected ? Math.round((c.approved / c.expected) * 100) : 0;
  return c;
}

/** Percent change vs last period; null when there is no comparable previous value. */
export function variancePct(current: number | null | undefined, previous: number | null | undefined): number | null {
  if (current === null || current === undefined || previous === null || previous === undefined || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}
export const exceedsThreshold = (v: number | null, threshold: number) => v !== null && Math.abs(v) > threshold;

export function rag(pct: number): "green" | "amber" | "red" {
  if (pct >= 90) return "green";
  if (pct >= 60) return "amber";
  return "red";
}

export const fmt = (n: number | null | undefined, digits = 0) =>
  n === null || n === undefined || Number.isNaN(n) ? "—" : n.toLocaleString("en-LK", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
export const fmtUnit = (n: number | null | undefined, unit: string, digits = 1) => {
  if (n === null || n === undefined) return "—";
  if (unit.startsWith("LKR")) return `LKR ${fmt(n, digits)}${unit.replace("LKR", "")}`;
  return `${fmt(n, digits)} ${unit}`;
};

export const ROLE_LABEL: Record<Role, string> = { admin: "Admin", esg_head: "ESG Head", data_owner: "Data Owner", checker: "Checker" };
export const PILLAR_LABEL: Record<string, string> = { E: "Environmental", S: "Social", G: "Governance" };
export const prevPeriod = (periods: Period[], p: Period | undefined) =>
  p ? [...periods].filter((x) => x.start_date < p.start_date).sort((a, b) => b.start_date.localeCompare(a.start_date))[0] : undefined;
