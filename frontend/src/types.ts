export type NoteType = "label" | "manual";

export interface Note {
  id: string;
  type: NoteType;
  completed: boolean;
  createdAt: number;
  /** Freitext bei manuellen Notizen, TN bei Etiketten */
  text?: string;
  /** Etikett: [TN, SSCC, SSCC, …] – die TN ist der „Vater“, jede SSCC ein „Kind“ */
  rawCodes: string[];
  /** Optionale AN-Nummer (D + 7 Ziffern) */
  an?: string;
  ssccNotes?: Record<string, string>;
  ssccOpts?: Record<string, string[]>;
  ssccDone?: Record<string, boolean>;
}

/** Ziel der Notizseite: welche SSCC welches Eintrags bearbeitet wird */
export interface NoteTarget {
  id: string;
  code: string;
}
