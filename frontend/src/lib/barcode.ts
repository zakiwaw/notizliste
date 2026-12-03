import { prepareZXingModule, readBarcodes, type ReaderOptions, type ReadResult } from "zxing-wasm/reader";

// Die WASM-Datei liegt lokal unter zxing/ (offline-fähig) und wird relativ zur App geladen
prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `${import.meta.env.BASE_URL}zxing/${path}` : prefix + path),
  },
  fireImmediately: true,
});

let skipHard = false;
let frameNo = 0;

// Dichte oder leicht unscharfe Barcodes (z. B. SSCC auf manchen Etiketten) liest zxing bei ca. 2–3 Pixeln pro Modul
// nicht, nach dem Hochrechnen auf das Doppelte aber zuverlässig. Nur ein Zusatzdurchlauf, wenn noch etwas fehlt.
const UP = 2;
let upSrc: HTMLCanvasElement | undefined, upDst: HTMLCanvasElement | undefined;
const upscale = (img: ImageData): ImageData | null => {
  if (typeof document === "undefined") return null;
  upSrc ??= document.createElement("canvas");
  upDst ??= document.createElement("canvas");
  upSrc.width = img.width; upSrc.height = img.height;
  upDst.width = img.width * UP; upDst.height = img.height * UP;
  const a = upSrc.getContext("2d")!, b = upDst.getContext("2d", { willReadFrequently: true })!;
  a.putImageData(img, 0, 0);
  b.imageSmoothingEnabled = true;
  b.imageSmoothingQuality = "high";
  b.drawImage(upSrc, 0, 0, upDst.width, upDst.height);
  return b.getImageData(0, 0, upDst.width, upDst.height);
};

const scaleBack = (c: ReadResult): ReadResult => {
  const q = (p: { x: number; y: number }) => ({ x: p.x / UP, y: p.y / UP });
  const { topLeft, topRight, bottomRight, bottomLeft } = c.position;
  return { ...c, position: { topLeft: q(topLeft), topRight: q(topRight), bottomRight: q(bottomRight), bottomLeft: q(bottomLeft) } };
};

// Erst ein schneller Durchlauf; der gründliche nur, wenn noch etwas fehlt und er zuletzt mehr gefunden hat;
// danach (jedes zweite Bild) noch einer auf dem hochgerechneten Bild
export const readBarcodesFast = async (
  img: ImageData,
  opts: ReaderOptions,
  complete: (found: ReadResult[]) => boolean,
): Promise<ReadResult[]> => {
  const fast = await readBarcodes(img, { ...opts, tryHarder: false, tryDownscale: false });
  if (complete(fast)) return fast;
  if (fast.length && skipHard) {
    skipHard = false;
    return fast;
  }
  const hard = await readBarcodes(img, opts);
  const seen = new Set(fast.map((c) => c.text));
  skipHard = !hard.some((c) => !seen.has(c.text));
  const got = new Set(hard.map((c) => c.text));
  let merged = [...hard, ...fast.filter((c) => !got.has(c.text))];
  if (!complete(merged) && ++frameNo % 2 === 0) {
    const big = upscale(img);
    if (big) {
      const have = new Set(merged.map((c) => c.text));
      const extra = (await readBarcodes(big, opts)).filter((c) => !have.has(c.text)).map(scaleBack);
      if (extra.length) { merged = [...merged, ...extra]; skipHard = false; }
    }
  }
  return merged;
};

export { readBarcodes };
