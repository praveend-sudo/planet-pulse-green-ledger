import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportDownload } from "@/components/pp/report-download";
import { deliverSpreadsheet, sheetsBlob } from "@/lib/xlsx";

vi.mock("@/lib/xlsx", () => ({ sheetsBlob: vi.fn(), deliverSpreadsheet: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
const props = { title: "Carbon footprint", label: "Q4 2026", organisation: "Demo Bank", completeness: 75, sheets: [{ name: "By scope", rows: [["Scope", "tCO2e"], ["Scope 1", 125]] }], loading: false };
beforeEach(() => { vi.resetAllMocks(); vi.mocked(sheetsBlob).mockResolvedValue(new Blob(["workbook"])); vi.mocked(deliverSpreadsheet).mockResolvedValue(); });
afterEach(cleanup);

describe("Report download preparation", () => {
  it("downloads the prepared selected report with its period and draft metadata", async () => {
    render(<ReportDownload {...props} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Download report (Excel)" })).toBeEnabled());
    expect(vi.mocked(sheetsBlob).mock.calls[0]?.[0]).toEqual([
      { name: "Report details", rows: [["Report", "Carbon footprint"], ["Organisation", "Demo Bank"], ["Period", "Q4 2026"], ["Status", "DRAFT"], ["Completeness %", 75]] }, ...props.sheets,
    ]);
    fireEvent.click(screen.getByRole("button"));
    expect(deliverSpreadsheet).toHaveBeenCalledWith(expect.any(Blob), "PlanetPulse Carbon footprint Q4 2026.xlsx");
  });
  it("does not offer incomplete report data while loading", () => {
    render(<ReportDownload {...props} loading />);
    expect(screen.getByRole("button")).toBeDisabled();
    expect(sheetsBlob).not.toHaveBeenCalled();
  });
  it("disables the previous workbook when the selected period changes", async () => {
    const { rerender } = render(<ReportDownload {...props} />);
    await waitFor(() => expect(screen.getByRole("button")).toBeEnabled());
    vi.mocked(sheetsBlob).mockImplementation(() => new Promise(() => {}));
    rerender(<ReportDownload {...props} label="FY 2026" />);
    expect(screen.getByRole("button")).toBeDisabled();
    fireEvent.click(screen.getByRole("button"));
    expect(deliverSpreadsheet).not.toHaveBeenCalled();
  });
  it("keeps failed preparation unavailable", async () => {
    vi.mocked(sheetsBlob).mockRejectedValue(new Error("failed"));
    render(<ReportDownload {...props} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Report download unavailable" })).toBeDisabled());
    expect(deliverSpreadsheet).not.toHaveBeenCalled();
  });
});