import { assignmentCovers, expectedPoints, keyOf, type Assignment, type DataPoint, type Entity, type Kpi, type Segment } from "@/lib/pp";

export interface OverviewRow { key: string; source: string; kind: "branch" | "department"; segment: Segment | undefined; kpi: Kpi; entity: Entity; point: DataPoint | undefined; status: DataPoint["status"] | "missing" }

export function overviewRows(ref: { kpis: Kpi[]; entities: Entity[]; segments: Segment[]; assignments: Assignment[] }, points: DataPoint[], periodId: string, scope?: Assignment[]): OverviewRow[] {
  const map = new Map(points.filter((d) => d.period_id === periodId).map((d) => [keyOf(d.kpi_id, d.entity_id), d]));
  return expectedPoints(ref.kpis, ref.entities, scope ? { assignments: scope } : {}).map(({ kpi, entity }) => {
    const segment = ref.segments.find((s) => s.id === kpi.segment_id);
    const point = map.get(keyOf(kpi.id, entity.id));
    const departments = ref.assignments.filter((a) => a.role_in_segment === "data_owner" && assignmentCovers(a, kpi, entity, ref.entities)).map((a) => ref.entities.find((e) => e.id === a.entity_id)).filter((e): e is Entity => e?.type === "department");
    return {
      key: keyOf(kpi.id, entity.id), kpi, entity, segment, point,
      kind: entity.type === "branch" ? "branch" : "department",
      source: entity.type === "branch" ? `${entity.code} · ${entity.name}` : [...new Set(departments.map((e) => e.name))].join(", ") || segment?.owner_department || "Head Office",
      status: !point || point.value === null ? "missing" : point.status,
    };
  });
}