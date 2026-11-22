import { describe, expect, it } from "vitest";
import { toCsv, toText } from "@/lib/exportList";
import { ssccList, isSsccDone } from "@/lib/notes";
import type { Note } from "@/types";

const label: Note = {
  id: "1", type: "label", completed: false, createdAt: 1, text: "1234567890",
  rawCodes: ["1234567890", "00111111111111111111", "00222222222222222222"],
  an: "D1234567",
  ssccOpts: { "00111111111111111111": ["HRCM"] },
  ssccNotes: { "00111111111111111111": "Palette 3" },
  ssccDone: { "00222222222222222222": true },
};
const manual: Note = { id: "2", type: "manual", completed: true, createdAt: 2, text: "Anrufen", rawCodes: [] };

describe("Notizen", () => {
  it("TN ist der Vater, die übrigen Codes sind SSCC-Kinder", () => {
    expect(ssccList(label)).toEqual(["00111111111111111111", "00222222222222222222"]);
    expect(isSsccDone(label, "00222222222222222222")).toBe(true);
    expect(isSsccDone(label, "00111111111111111111")).toBe(false);
  });
});

describe("Export", () => {
  it("Text: Zähler, TN/AN, SSCC mit Optionen und Notiz", () => {
    const t = toText([label, manual]);
    expect(t).toContain("Offen: 1 · Erledigt: 1");
    expect(t).toContain("☐ TN 1234567890 · AN D1234567");
    expect(t).toContain("☐ SSCC 00111111111111111111 – HRCM · Palette 3");
    expect(t).toContain("☑ SSCC 00222222222222222222");
    expect(t).toContain("☑ Anrufen");
  });

  it("CSV: BOM, Semikolon, eine Zeile pro SSCC", () => {
    const rows = toCsv([label, manual]).replace("﻿", "").split("\r\n");
    expect(toCsv([label])).toMatch(/^﻿/);
    expect(rows[0]).toBe('"Typ";"TN";"AN";"SSCC";"Status";"Optionen";"Notiz"');
    expect(rows[1]).toBe('"Etikett";"1234567890";"D1234567";"00111111111111111111";"offen";"HRCM";"Palette 3"');
    expect(rows[2]).toContain('"erledigt"');
    expect(rows[3]).toBe('"Notiz";"";"";"";"erledigt";"";"Anrufen"');
  });

  it("CSV: Anführungszeichen werden verdoppelt", () => {
    expect(toCsv([{ ...manual, text: 'Er sagte "ja"' }])).toContain('"Er sagte ""ja"""');
  });
});
