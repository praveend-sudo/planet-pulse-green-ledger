import { describe, expect, it } from "vitest";
import { canDownloadAllData, dataExportRows } from "@/lib/data-export";
import type { DataPoint, Entity, Kpi, Period } from "@/lib/pp";

const kpi: Kpi = { id: "k", code: "E01", name: "Electricity", pillar: "E", unit: "kWh", entry_level: "branch", segment_id: "s", framework_mapping: null, guidance_what: null, guidance_where: null, guidance_example: null, min_value: 0, max_value: null, variance_threshold_pct: 30, aggregation: "sum", active: true };
const entity: Entity = { id: "e", code: "CP01", name: "Kandy", type: "branch", region: null, active: true };
const periods: Period[] = [{ id: "p", label: "Q4 2026", start_date: "2026-10-01", end_date: "2026-12-31", due_date: null, status: "open" }];
const ref = { kpis: [kpi], entities: [entity], segments: [], profiles: [{ user_id: "owner", full_name: "Entry User" }, { user_id: "checker", full_name: "Approver" }] };
const point: DataPoint = { id: "d", kpi_id: "k", entity_id: "e", period_id: "p", value: 125, status: "draft", comment: "Meter reading", source: "manual", entered_by: "owner", entered_at: null, submitted_at: null, reviewed_by: "checker", reviewed_at: null, review_comment: null };

describe("ESG Head all-data download", () => {
  it("allows ESG Head to download all data, not Data Entry or Data Approver", () => {
    expect(canDownloadAllData(["esg_head"])).toBe(true);
    expect(canDownloadAllData(["data_owner"])).toBe(false);
    expect(canDownloadAllData(["checker"])).toBe(false);
  });
  it.each(["draft", "submitted", "approved", "rejected"] as const)("includes %s values with entry and review details", (status) => {
    const row = dataExportRows(ref, periods, [{ ...point, status }])[1];
    expect(row?.slice(3, 13)).toEqual(["CP01", "Kandy", "E01", "Electricity", "kWh", 125, status, "Meter reading", "manual", "Entry User"]);
    expect(row?.[15]).toBe("Approver");
  });
  it("includes missing slots and excludes other periods and retired KPIs", () => {
    const rows = dataExportRows({ ...ref, kpis: [kpi, { ...kpi, id: "retired", active: false }] }, periods, [{ ...point, period_id: "other" }]);
    expect(rows).toHaveLength(2);
    expect(rows[1]?.slice(8, 10)).toEqual([null, "missing"]);
  });
});