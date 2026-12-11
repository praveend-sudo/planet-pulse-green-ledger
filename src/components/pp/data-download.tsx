import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Me, RefData } from "@/hooks/use-pp";
import type { DataPoint, Period } from "@/lib/pp";
import { canDownloadAllData, dataExportRows } from "@/lib/data-export";
import { deliverSpreadsheet, sheetsBlob } from "@/lib/xlsx";

export function DataDownload({ me, refData, periods, points, loading, label }: { me: Me; refData: RefData; periods: Period[]; points: DataPoint[]; loading: boolean; label: string }) {
  const allowed = canDownloadAllData(me.roles);
  const periodIds = periods.map((p) => p.id).join("|");
  const selectedPeriods = useMemo(() => refData.periods.filter((p) => periodIds.split("|").includes(p.id)), [refData.periods, periodIds]);
  const rows = useMemo(() => dataExportRows(refData, selectedPeriods, points), [refData, selectedPeriods, points]);
  const [prepared, setPrepared] = useState<{ rows: typeof rows; blob: Blob } | null>(null);
  const [failedRows, setFailedRows] = useState<typeof rows | null>(null);
  useEffect(() => {
    if (!allowed || loading || !periods.length) return;
    let cancelled = false;
    sheetsBlob([{ name: "All ESG data", rows }]).then((blob) => {
      if (!cancelled) setPrepared({ rows, blob });
    }).catch(() => {
      if (!cancelled) { setFailedRows(rows); toast.error("Could not prepare the data download. Please reload and try again."); }
    });
    return () => { cancelled = true; };
  }, [allowed, loading, periods.length, rows]);
  if (!allowed) return null;
  const ready = !loading && prepared?.rows === rows;
  return <Button variant="outline" disabled={!ready} title={`All values and statuses · ${label}`} onClick={() => {
    if (!ready || !prepared) return;
    void deliverSpreadsheet(prepared.blob, `PlanetPulse all data ${label}.xlsx`).catch(() => toast.error("Could not download the data. Please try again."));
  }}><Download className="h-4 w-4" />{ready ? "Download all data" : failedRows === rows ? "Download unavailable" : "Preparing data…"}</Button>;
}