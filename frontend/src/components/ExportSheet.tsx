import { Share2, Copy, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { toText, toCsv, shareText, copyText, shareCsv, type ShareResult } from "@/lib/exportList";
import type { Note } from "@/types";

const DONE: Record<ShareResult, string | null> = { shared: "Geteilt", copied: "In die Zwischenablage kopiert", downloaded: "CSV heruntergeladen", aborted: null };

interface Props {
  notes: Note[];
  onClose: () => void;
}

export const ExportSheet = ({ notes, onClose }: Props) => {
  const run = async (fn: () => Promise<ShareResult>) => {
    try {
      const res = await fn();
      const message = DONE[res];
      if (message) toast.success(message);
    } catch (e) {
      console.error(e);
      toast.error("Export fehlgeschlagen");
    }
    onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose} data-testid="export-sheet">
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <h2 className="sheet-title">Liste exportieren</h2>
        <p className="sheet-sub">{notes.length} {notes.length === 1 ? "Eintrag" : "Einträge"}</p>
        <button className="sheet-item" onClick={() => run(() => shareText(toText(notes)))} data-testid="export-share-text">
          <Share2 size={20} /> <span>Als Text teilen<small>WhatsApp, Mail, Nachrichten…</small></span>
        </button>
        <button className="sheet-item" onClick={() => run(() => copyText(toText(notes)))} data-testid="export-copy-text">
          <Copy size={20} /> <span>Text kopieren<small>In die Zwischenablage</small></span>
        </button>
        <button className="sheet-item" onClick={() => run(() => shareCsv(toCsv(notes)))} data-testid="export-csv">
          <FileSpreadsheet size={20} /> <span>CSV exportieren<small>Für Excel, eine Zeile pro SSCC</small></span>
        </button>
        <button className="btn ghost full" onClick={onClose} data-testid="export-cancel">Abbrechen</button>
      </div>
    </div>
  );
};
