// Hilfsfunktionen nur für Tests: Barcodes als Bild rastern und echte zxing-Erkennung in Node starten
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { PATTERNS, START_C, STOP } from "@/lib/code128";

export const loadZxing = () =>
  prepareZXingModule({
    overrides: { wasmBinary: readFileSync(resolve("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm")) as unknown as ArrayBuffer },
    fireImmediately: true,
  });

export { readBarcodes };

/** SSCC aus 17 Ziffern + GS1-Prüfziffer (Modulo 10) */
export const makeSscc = (digits17: string): string => {
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += +digits17[i] * (i % 2 === 0 ? 3 : 1);
  return `00${digits17}${(10 - (sum % 10)) % 10}`;
};

/** Gewöhnlicher Code 128 (Zeichensatz C, ohne FNC1) – so ist die TN auf den Etiketten kodiert */
export const code128cWidths = (digits: string): string => {
  const codes = [START_C];
  for (let i = 0; i < digits.length; i += 2) codes.push(+digits.slice(i, i + 2));
  let sum = codes[0];
  for (let i = 1; i < codes.length; i++) sum += codes[i] * i;
  codes.push(sum % 103, STOP);
  return codes.map((c) => PATTERNS[c]).join("");
};

export interface Raster {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export const raster = (widths: string, mod: number, h: number, quiet = 10): Raster => {
  const w = [...widths].map(Number), total = (w.reduce((a, b) => a + b, 0) + 2 * quiet) * mod;
  const data = new Uint8ClampedArray(total * h * 4).fill(255);
  let x = quiet * mod;
  w.forEach((n, i) => {
    if (i % 2 === 0) for (let px = x; px < x + n * mod; px++) for (let y = 0; y < h; y++) data.fill(0, (y * total + px) * 4, (y * total + px) * 4 + 3);
    x += n * mod;
  });
  return { data, width: total, height: h };
};

/** Bilder untereinander setzen (mit weißem Abstand), links ausgerichtet */
export const stack = (images: Raster[], gap = 40): Raster => {
  const width = Math.max(...images.map((i) => i.width));
  const height = images.reduce((s, i) => s + i.height, 0) + gap * (images.length + 1);
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  let y0 = gap;
  for (const im of images) {
    for (let y = 0; y < im.height; y++) data.set(im.data.subarray(y * im.width * 4, (y + 1) * im.width * 4), ((y0 + y) * width) * 4);
    y0 += im.height + gap;
  }
  return { data, width, height };
};

export const asImageData = (r: Raster) => r as unknown as ImageData;
