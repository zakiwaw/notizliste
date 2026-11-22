import { beforeAll, describe, expect, it } from "vitest";
import { PATTERNS, gs1128Widths } from "@/lib/code128";
import { asImageData, loadZxing, makeSscc, raster, readBarcodes } from "@/test-utils";

describe("Code-128-Muster", () => {
  it("hat 107 Symbole, jedes 11 Module breit (Stopp 13)", () => {
    expect(PATTERNS).toHaveLength(107);
    PATTERNS.forEach((p, i) => {
      const sum = [...p].reduce((a, c) => a + +c, 0);
      expect(sum, `Symbol ${i}`).toBe(i === 106 ? 13 : 11);
    });
  });

  it("GS1-128 einer SSCC: Start + FNC1 + 10 Paare + Prüfzeichen = 156 Module", () => {
    const widths = gs1128Widths(makeSscc("34012345000000001"));
    expect([...widths].reduce((a, c) => a + +c, 0)).toBe(156);
  });

  it("lehnt ungerade Ziffernzahl und Buchstaben ab", () => {
    expect(() => gs1128Widths("123")).toThrow();
    expect(() => gs1128Widths("12ab")).toThrow();
  });
});

describe("Rundlauf: erzeugen, rastern, mit zxing wieder lesen", () => {
  beforeAll(loadZxing);

  const codes = [makeSscc("34012345000000001"), makeSscc("12345678901234567"), makeSscc("00000000000000000"), makeSscc("99999999999999999")];

  for (const code of codes) {
    for (const mod of [2, 3, 5]) {
      it(`${code} bei ${mod} px pro Modul`, async () => {
        const [r] = await readBarcodes(asImageData(raster(gs1128Widths(code), mod, 120)), { formats: ["Code128"], tryHarder: false });
        expect(r.isValid).toBe(true);
        expect(r.symbologyIdentifier).toBe("]C1"); // als GS1-128 erkannt, wie auf den Etiketten
        expect(r.text.replace(/[()\s]/g, "")).toBe(code);
      });
    }
  }
});
