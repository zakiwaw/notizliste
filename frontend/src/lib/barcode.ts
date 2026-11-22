import { prepareZXingModule, readBarcodes, type ReaderOptions, type ReadResult } from "zxing-wasm/reader";

// Die WASM-Datei liegt lokal unter zxing/ (offline-fähig) und wird relativ zur App geladen
prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `${import.meta.env.BASE_URL}zxing/${path}` : prefix + path),
  },
  fireImmediately: true,
});

let skipHard = false;

// Erst ein schneller Durchlauf; der gründliche nur, wenn noch etwas fehlt und er zuletzt mehr gefunden hat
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
  return [...hard, ...fast.filter((c) => !got.has(c.text))];
};

export { readBarcodes };
