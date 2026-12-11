import { describe, it, expect } from "vitest";
import { expectedPoints, countStatuses, variancePct, exceedsThreshold, rag, type Kpi, type Entity, type Assignment, type DataPoint } from "@/lib/pp";

const ents: Entity[] = [
  { id: "ho", code: "HO01", name: "Head Office", type: "bank", region: null, active: true },
  { id: "b1", code: "CP01", name: "Kandy", type: "branch", region: null, active: true },
  { id: "b2", code: "SP01", name: "Galle", type: "branch", region: null, active: true },
  { id: "hr", code: "D-HR", name: "HR", type: "department", region: null, active: true },
];
const base = { pillar: "E", unit: "kWh", framework_mapping: null, guidance_what: null, guidance_where: null, guidance_example: null, min_value: null, max_value: null, variance_threshold_pct: 30, aggregation: "sum", active: true };
const kpis: Kpi[] = [
  { ...base, id: "k1", code: "E01", name: "Elec", entry_level: "branch", segment_id: "s1" },
  { ...base, id: "k2", code: "E03", name: "Fleet", entry_level: "bank", segment_id: "s1" },
  { ...base, id: "k3", code: "S01", name: "Emp", entry_level: "bank", segment_id: "s2" },
];

describe("expected data points", () => {
  it("is branch KPIs x branches plus bank KPIs once", () => {
    expect(expectedPoints(kpis, ents, { segmentId: "s1" })).toHaveLength(3);
  });
  it("a branch-assigned owner only gets their branch, not bank-level KPIs", () => {
    const a: Assignment[] = [{ id: "a", user_id: "u", segment_id: "s1", entity_id: "b1", role_in_segment: "data_owner" }];
    const e = expectedPoints(kpis, ents, { assignments: a });
    expect(e.map((x) => `${x.kpi.code}:${x.entity.code}`)).toEqual(["E01:CP01"]);
  });
  it("a department-assigned owner gets bank-level KPIs", () => {
    const a: Assignment[] = [{ id: "a", user_id: "u", segment_id: "s2", entity_id: "hr", role_in_segment: "data_owner" }];
    expect(expectedPoints(kpis, ents, { assignments: a })).toHaveLength(1);
  });
});

describe("status counts", () => {
  it("counts missing slots and approved %", () => {
    const exp = expectedPoints(kpis, ents, { segmentId: "s1" });
    const dp = (kpi: string, ent: string, status: DataPoint["status"]): DataPoint => ({ id: kpi + ent, kpi_id: kpi, entity_id: ent, period_id: "p", value: 1, status, comment: null, source: "manual", entered_by: null, entered_at: null, submitted_at: null, reviewed_by: null, reviewed_at: null, review_comment: null });
    const c = countStatuses(exp, [dp("k1", "b1", "approved"), dp("k1", "b2", "rejected")], "p");
    expect(c).toMatchObject({ expected: 3, approved: 1, rejected: 1, missing: 1, pct: 33 });
  });
});

describe("variance warning", () => {
  it("flags 40% above last quarter against a 30% threshold", () => {
    const v = variancePct(140, 100);
    expect(v).toBeCloseTo(40);
    expect(exceedsThreshold(v, 30)).toBe(true);
    expect(exceedsThreshold(variancePct(110, 100), 30)).toBe(false);
  });
});

describe("RAG", () => {
  it("green >= 90, amber 60-89, red below 60", () => {
    expect(rag(90)).toBe("green");
    expect(rag(89)).toBe("amber");
    expect(rag(60)).toBe("amber");
    expect(rag(59)).toBe("red");
  });
});
