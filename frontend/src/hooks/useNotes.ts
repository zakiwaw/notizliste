import { useEffect, useState } from "react";
import { ssccList, uid } from "@/lib/notes";
import type { Note } from "@/types";

const KEY = "notizliste.v1";

const load = (): Note[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") || [];
  } catch {
    return [];
  }
};

const pick = <T,>(obj: Record<string, T> | undefined, keep: string[]) =>
  obj ? Object.fromEntries(Object.entries(obj).filter(([k]) => keep.includes(k))) : obj;

export const useNotes = () => {
  const [notes, setNotes] = useState<Note[]>(load);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(notes));
  }, [notes]);

  const update = (id: string, fn: (n: Note) => Note) => setNotes((prev) => prev.map((n) => (n.id === id ? fn(n) : n)));

  const add = (note: Partial<Note>) =>
    setNotes((prev) => [{ id: uid(), completed: false, rawCodes: [], type: "manual", createdAt: Date.now(), ...note }, ...prev]);

  const toggle = (id: string) =>
    update(id, (n) => ({
      ...n,
      completed: !n.completed,
      ...(n.type === "label" ? { ssccDone: n.completed ? {} : Object.fromEntries(ssccList(n).map((c) => [c, true])) } : {}),
    }));

  const remove = (id: string) => setNotes((prev) => prev.filter((n) => n.id !== id));

  const clearCompleted = () =>
    setNotes((prev) =>
      prev
        .filter((n) => !n.completed)
        .map((n) => {
          const done = n.ssccDone;
          if (n.type !== "label" || !done) return n;
          const keep = ssccList(n).filter((c) => !done[c]);
          if (keep.length === n.rawCodes.length - 1) return n;
          return { ...n, rawCodes: [n.rawCodes[0], ...keep], ssccNotes: pick(n.ssccNotes, keep), ssccOpts: pick(n.ssccOpts, keep), ssccDone: {} };
        })
    );

  const hasCodes = ([tn, sscc]: [string, string]) => notes.some((n) => n.type === "label" && n.rawCodes?.[0] === tn && ssccList(n).includes(sscc));

  const findByTn = (tn: string) => notes.find((n) => n.type === "label" && n.rawCodes?.[0] === tn);

  const addSscc = (tn: string, sscc: string, an?: string) =>
    setNotes((prev) =>
      prev.map((n) =>
        n.type === "label" && n.rawCodes?.[0] === tn && !n.rawCodes.includes(sscc)
          ? { ...n, rawCodes: [...n.rawCodes, sscc], completed: false, ...(an && !n.an ? { an } : {}) }
          : n
      )
    );

  const setSsccNote = (id: string, code: string, text: string) =>
    update(id, (n) => {
      const ssccNotes = { ...(n.ssccNotes || {}) };
      if (text) ssccNotes[code] = text; else delete ssccNotes[code];
      return { ...n, ssccNotes };
    });

  const setSsccOpts = (id: string, code: string, opts: string[]) =>
    update(id, (n) => {
      const ssccOpts = { ...(n.ssccOpts || {}) };
      if (opts?.length) ssccOpts[code] = opts; else delete ssccOpts[code];
      return { ...n, ssccOpts };
    });

  const toggleSscc = (id: string, code: string) =>
    update(id, (n) => {
      const ssccDone = { ...(n.ssccDone || {}) };
      if (ssccDone[code]) delete ssccDone[code]; else ssccDone[code] = true;
      return { ...n, ssccDone, completed: ssccList(n).every((c) => ssccDone[c]) };
    });

  const replaceAll = (list: Note[]) => setNotes(list);

  return { notes, add, toggle, remove, clearCompleted, hasCodes, findByTn, addSscc, setSsccNote, setSsccOpts, toggleSscc, replaceAll };
};
