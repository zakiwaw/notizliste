import { beforeAll, describe, expect, it } from "vitest";
import { createCapture, ssccGueltig } from "@/lib/capture";
import { gs1128Widths } from "@/lib/code128";
import { asImageData, code128cWidths, loadZxing, makeSscc, raster, readBarcodes, stack } from "@/test-utils";

const SSCC = makeSscc("34012345000000001");
const TN = "1234567890";

const label = (tn: string | null, sscc: string) => {
  const parts = [];
  if (tn) parts.push(raster(code128cWidths(tn), 3, 100)); // TN oben (Code 128)
  parts.push(raster(gs1128Widths(sscc), 3, 100)); // SSCC unten (GS1-128)
  return asImageData(stack(parts));
};

describe("ssccGueltig", () => {
  it("prüft Länge, Präfix 00 und GS1-Prüfziffer", () => {
    expect(ssccGueltig(SSCC)).toBe(true);
    expect(ssccGueltig(SSCC.slice(0, 19) + ((+SSCC[19] + 1) % 10))).toBe(false); // falsche Prüfziffer
    expect(ssccGueltig("12" + SSCC.slice(2))).toBe(false); // fängt nicht mit 00 an
    expect(ssccGueltig(SSCC.slice(0, 19))).toBe(false); // zu kurz
    expect(ssccGueltig("")).toBe(false);
  });
});

describe("createCapture mit echter zxing-Erkennung", () => {
  beforeAll(loadZxing);

  it("Etikett Typ 1: TN oben + SSCC unten -> fertig", async () => {
    const cap = createCapture({ readBarcodes });
    const r = await cap.feed(label(TN, SSCC));
    expect(r).toMatchObject({ fertig: true, typ: 1, tn: TN, ssc: SSCC, an: null });
    expect(r.konfidenz).toBeGreaterThan(0);
  });

  it("reset() beginnt für das nächste Etikett von vorn", async () => {
    const cap = createCapture({ readBarcodes });
    await cap.feed(label(TN, SSCC));
    cap.reset();
    const r = await cap.feed(label(null, makeSscc("11111111111111111")));
    expect(r.fertig).toBe(false);
    expect(r.tn).toBeNull();
    expect(r.ssc).toBe(makeSscc("11111111111111111"));
  });

  it("nur SSCC ohne TN und ohne OCR -> noch nicht fertig", async () => {
    const cap = createCapture({ readBarcodes });
    const r = await cap.feed(label(null, SSCC));
    expect(r).toMatchObject({ fertig: false, typ: null, ssc: SSCC, tn: null });
  });

  it("SSCC mit falscher Prüfziffer wird nie übernommen", async () => {
    const bad = SSCC.slice(0, 19) + ((+SSCC[19] + 1) % 10);
    const cap = createCapture({ readBarcodes });
    const r = await cap.feed(label(TN, bad));
    expect(r.fertig).toBe(false);
    expect(r.ssc).toBeNull();
  });

  it("Klammern und Leerzeichen im Lesetext stören nicht (Zeichenmodus 'Plain' wie im Scanner)", async () => {
    const cap = createCapture({ readBarcodes: async (img, opts) => (await readBarcodes(img, opts)).map((c) => ({ ...c, text: `(${c.text.slice(0, 2)}) ${c.text.slice(2)}` })) });
    const r = await cap.feed(label(TN, SSCC));
    expect(r.fertig).toBe(true);
  });
});
