import { expectedPoints, keyOf, type DataPoint, type Entity, type Kpi, type Period, type Role, type Segment } from "@/lib/pp";

export const canDownloadAllData = (roles: Role[]) => roles.includes("esg_head");

/** Export the expected active KPI slots, including missing values and every workflow status. */
export function dataExportRows(ref: { kpis: Kpi[]; entities: Entity[]; segments: Segment[]; profiles: { user_id: string; full_name: string }[] }, periods: Period[], points: DataPoint[]): (string | number | null)[][] {
  const person = (id: string | null) => id ? ref.profiles.find((p) => p.user_id === id)?.full_name ?? id : "";
  const rows: (string | number | null)[][] = [["Period", "Segment", "Pillar", "Entity code", "Entity", "KPI code", "KPI", "Unit", "Value", "Status", "Comment", "Source", "Entered by", "Entered at", "Submitted at", "Reviewed by", "Reviewed at", "Review comment"]];
  const slots = expectedPoints(ref.kpis, ref.entities);
  for (const period of periods) {
    const bySlot = new Map(points.filter((d) => d.period_id === period.id).map((d) => [keyOf(d.kpi_id, d.entity_id), d]));
    const append = (kpi: Kpi, entity: Entity, d?: DataPoint) => rows.push([
      period.label, ref.segments.find((s) => s.id === kpi.segment_id)?.name ?? "", kpi.pillar,
      entity.code, entity.name, kpi.code, kpi.name, kpi.unit, d?.value ?? null, d?.status ?? "missing",
      d?.comment ?? "", d?.source ?? "", person(d?.entered_by ?? null), d?.entered_at ?? "",
      d?.submitted_at ?? "", person(d?.reviewed_by ?? null), d?.reviewed_at ?? "", d?.review_comment ?? "",
    ]);
    for (const { kpi, entity } of slots) {
      const key = keyOf(kpi.id, entity.id);
      append(kpi, entity, bySlot.get(key));
      bySlot.delete(key);
    }
    // Keep existing active-KPI records even if an entity is no longer an expected collection slot.
    for (const d of bySlot.values()) {
      const kpi = ref.kpis.find((k) => k.id === d.kpi_id && k.active);
      const entity = ref.entities.find((e) => e.id === d.entity_id);
      if (kpi && entity) append(kpi, entity, d);
    }
  }
  return rows;
}