import { createWorker, PSM, type WorkerOptions } from "tesseract.js";
import type { OcrImage } from "@/lib/capture";

export type OcrFn = (bild: OcrImage) => Promise<string>;

// Alle Pfade relativ zur App (document.baseURI + Vite-Basis), damit sie auch in Unterordnern stimmen
const abs = (p: string): string => new URL(p, new URL(import.meta.env.BASE_URL, document.baseURI)).href;

// Browser-Adapter für tesseract.js 5: ein Worker, nur Ziffern + D, eine Textzeile.
export async function createTesseractOcr(options?: Partial<WorkerOptions>): Promise<OcrFn> {
  const worker = await createWorker("eng", 1, options);
  await worker.setParameters({ tessedit_char_whitelist: "0123456789D", tessedit_pageseg_mode: PSM.SINGLE_LINE });
  const c = document.createElement("canvas");
  return async (bild) => {
    c.width = bild.width;
    c.height = bild.height;
    c.getContext("2d")!.putImageData(new ImageData(bild.data as Uint8ClampedArray<ArrayBuffer>, bild.width, bild.height), 0, 0);
    return (await worker.recognize(c)).data.text;
  };
}

let pending: Promise<OcrFn> | null = null;

// Lädt die Texterkennung einmalig; alle Dateien liegen lokal (offline-fähig)
export const loadOcr = (): Promise<OcrFn> => {
  if (pending) return pending;
  pending = createTesseractOcr({ workerPath: abs("tess/worker.min.js"), corePath: abs("tess/core"), langPath: abs("tess") }).catch((e) => {
    pending = null;
    console.error(e);
    throw new Error("ocr-load");
  });
  return pending;
};
