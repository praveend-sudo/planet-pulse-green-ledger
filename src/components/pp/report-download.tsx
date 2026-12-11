import { useEffect, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deliverSpreadsheet, sheetsBlob } from "@/lib/xlsx";

export type ReportSheets = { name: string; rows: (string | number | null)[][] }[];

export function ReportDownload({ title, label, organisation, completeness, sheets, loading }: {
  title: string; label: string; organisation: string; completeness: number; sheets: ReportSheets; loading: boolean;
}) {
  const [prepared, setPrepared] = useState<{ key: string; blob: Blob } | null>(null);
  const [failed, setFailed] = useState("");
  const key = JSON.stringify({ title, label, organisation, completeness, sheets });
  useEffect(() => {
    if (loading || !label || !sheets.length) return;
    let cancelled = false;
    const metadata = { name: "Report details", rows: [
      ["Report", title], ["Organisation", organisation], ["Period", label],
      ["Status", completeness < 100 ? "DRAFT" : "All feeding data approved"],
      ["Completeness %", completeness],
    ] };
    void sheetsBlob([metadata, ...sheets]).then((blob) => {
      if (!cancelled) setPrepared({ key, blob });
    }).catch(() => {
      if (!cancelled) { setFailed(key); toast.error("Could not prepare the report. Please reload and try again."); }
    });
    return () => { cancelled = true; };
  }, [key, loading]); // The key covers every workbook input.
  const ready = !loading && sheets.length > 0 && prepared?.key === key;
  return <Button variant="outline" size="sm" disabled={!ready} onClick={() => {
    if (!ready || !prepared) return;
    void deliverSpreadsheet(prepared.blob, `PlanetPulse ${title} ${label}.xlsx`).catch(() => toast.error("Could not download the report. Please try again."));
  }}><FileSpreadsheet className="h-4 w-4" />{ready ? "Download report (Excel)" : failed === key ? "Report download unavailable" : "Preparing report…"}</Button>;
}