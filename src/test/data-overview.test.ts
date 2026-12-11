import { expect, it } from "vitest";
import { overviewRows } from "@/lib/data-overview";
import type { DataPoint, Entity, Kpi } from "@/lib/pp";
const base: Kpi = { id: "k", code: "E01", name: "Electricity", pillar: "E", unit: "kWh", entry_level: "branch", segment_id: "s", framework_mapping: null, guidance_what: null, guidance_where: null, guidance_example: null, min_value: null, max_value: null, variance_threshold_pct: 30, aggregation: "sum", active: true };
const entities: Entity[] = [{ id: "branch", code: "CP01", name: "Kandy", type: "branch", region: null, active: true }, { id: "ho", code: "HO01", name: "Head Office", type: "bank", region: null, active: true }, { id: "hr", code: "D-HR", name: "Human Resources", type: "department", region: null, active: true }];
const ref = { kpis: [base, { ...base, id: "bank", code: "S01", entry_level: "bank" }], entities, segments: [], assignments: [{ id: "a", user_id: "u", segment_id: "s", entity_id: "hr", role_in_segment: "data_owner" }] };
const point: DataPoint = { id: "d", kpi_id: "k", entity_id: "branch", period_id: "p", value: 0, status: "submitted", comment: null, source: "manual", entered_by: "u", entered_at: null, submitted_at: null, reviewed_by: null, reviewed_at: null, review_comment: null };
it("shows received branch data and missing department data together without duplicating bank slots", () => {
  const rows = overviewRows(ref, [point], "p");
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ source: "CP01 · Kandy", status: "submitted" });
  expect(rows[1]).toMatchObject({ source: "Human Resources", status: "missing", entity: { code: "HO01" } });
});
it("treats null or another period as missing, but zero as received", () => {
  expect(overviewRows(ref, [{ ...point, value: null }], "p")[0]?.status).toBe("missing");
  expect(overviewRows(ref, [point], "other")[0]?.status).toBe("missing");
  expect(overviewRows(ref, [point], "p")[0]?.point?.value).toBe(0);
});
it("limits non-head users to assigned data", () => {
  expect(overviewRows(ref, [point], "p", ref.assignments).map((r) => r.kpi.code)).toEqual(["S01"]);
});