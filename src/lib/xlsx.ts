// Browser-only Excel helpers; import dynamically from event handlers.
export async function downloadSheets(filename: string, sheets: { name: string; rows: (string | number | null)[][] }[]) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    ws["!cols"] = (s.rows[0] ?? []).map(() => ({ wch: 22 }));
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename);
}

export async function readSheet(file: File): Promise<Record<string, unknown>[]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer());
  const first = wb.SheetNames[0];
  if (!first) return [];
  const ws = wb.Sheets[first];
  return ws ? XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: null }) : [];
}
