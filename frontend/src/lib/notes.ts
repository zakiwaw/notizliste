import { ssccGueltig } from "@/lib/capture";
import type { Note } from "@/types";

export const RE_TN = /^\d{10}$/;
export const RE_AN = /^D\d{7}$/;
export const isValidSscc = ssccGueltig;

export const OPTIONS = ["XRY + EDD", "XRY + ETD", "Unsicher machen", "Nicht eingelagert", "HRCM", "EBR anfordern", "Enthaftung anfordern"];

export const uid = (): string => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const ssccList = (note: Note): string[] => (note.rawCodes || []).slice(1);
export const isSsccDone = (note: Note, code: string): boolean => !!(note.ssccDone || {})[code];
