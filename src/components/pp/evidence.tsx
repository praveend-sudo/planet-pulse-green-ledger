import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Paperclip, Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const OK = ["application/pdf", "image/jpeg", "image/png", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];

export function useEvidence(target: { dataPointId?: string | undefined; greenLoanId?: string | undefined }) {
  const id = target.dataPointId ?? target.greenLoanId;
  return useQuery({
    queryKey: ["evidence", id],
    enabled: !!id,
    queryFn: async () => {
      const q = supabase.from("evidence_files").select("*").order("uploaded_at");
      const { data } = target.dataPointId ? await q.eq("data_point_id", target.dataPointId) : await q.eq("green_loan_id", target.greenLoanId!);
      return data ?? [];
    },
  });
}

export async function openEvidence(path: string) {
  const { data, error } = await supabase.storage.from("evidence").createSignedUrl(path, 300);
  if (error || !data) { toast.error("Could not open file"); return; }
  window.open(data.signedUrl, "_blank", "noopener");
}

export function EvidenceList({ dataPointId, greenLoanId }: { dataPointId?: string; greenLoanId?: string }) {
  const ev = useEvidence({ dataPointId, greenLoanId });
  if (!ev.data?.length) return <p className="text-sm text-muted-foreground">No evidence attached.</p>;
  return (
    <ul className="space-y-1">
      {ev.data.map((f) => (
        <li key={f.id} className="flex items-center justify-between gap-2 rounded border border-border px-2 py-1 text-sm">
          <span className="truncate">{f.file_name}</span>
          <Button size="sm" variant="ghost" onClick={() => openEvidence(f.storage_path)}><Download className="h-4 w-4" /></Button>
        </li>
      ))}
    </ul>
  );
}

export function EvidenceButton({ dataPointId, greenLoanId, canUpload, label }: { dataPointId?: string; greenLoanId?: string; canUpload: boolean; label?: string }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const ev = useEvidence({ dataPointId, greenLoanId });
  const id = dataPointId ?? greenLoanId;

  async function upload(files: FileList | null) {
    if (!files || !id) return;
    const { data: u } = await supabase.auth.getUser();
    for (const file of Array.from(files)) {
      if (!OK.includes(file.type)) { toast.error(`${file.name}: only PDF, JPG, PNG or XLSX`); continue; }
      if (file.size > 10 * 1024 * 1024) { toast.error(`${file.name} is over 10 MB`); continue; }
      const path = `${id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
      const up = await supabase.storage.from("evidence").upload(path, file);
      if (up.error) { toast.error(`Upload failed: ${file.name}`); continue; }
      await supabase.from("evidence_files").insert({ storage_path: path, file_name: file.name, uploaded_by: u.user?.id ?? null, ...(dataPointId ? { data_point_id: dataPointId } : { green_loan_id: greenLoanId! }) });
      toast.success(`Attached ${file.name}`);
    }
    qc.invalidateQueries({ queryKey: ["evidence", id] });
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" disabled={!id} aria-label={label ?? "Evidence"} title={id ? "Evidence" : "Save the value first to attach evidence"}>
          <Paperclip className="h-4 w-4" />{ev.data?.length ? <span className="text-xs">{ev.data.length}</span> : null}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Evidence</DialogTitle></DialogHeader>
        {canUpload && (
          <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
            className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-sm ${drag ? "border-primary bg-secondary" : "border-border"}`}>
            <Upload className="h-6 w-6 text-muted-foreground" />
            <p>Drag files here or</p>
            <Button size="sm" variant="outline" onClick={() => input.current?.click()}>Choose files</Button>
            <p className="text-xs text-muted-foreground">PDF, JPG, PNG or XLSX, up to 10 MB</p>
            <input ref={input} type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.xlsx" onChange={(e) => upload(e.target.files)} />
          </div>
        )}
        <EvidenceList {...(dataPointId ? { dataPointId } : {})} {...(greenLoanId ? { greenLoanId } : {})} />
      </DialogContent>
    </Dialog>
  );
}
