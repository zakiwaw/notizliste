# Notizliste

Lager-PWA fürs Smartphone: Paletten-Etiketten scannen (TN + SSCC, bei fehlendem oberen Barcode AN/Reference per Texterkennung), SSCC pro TN sammeln, Optionen und Notizen festhalten, abhaken, exportieren, jede SSCC als scanbaren Barcode anzeigen. Alle Daten bleiben auf dem Gerät.

## Technik

React 18 + **TypeScript** (strict) + **Vite**, Tests mit **Vitest**. Läuft rein im Browser (Kamera, Offline per Service Worker), gehostet auf Vercel.

## Struktur

- `frontend/` – App-Quellcode
  - `src/components/Scanner.tsx` – Kamera, Barcode (zxing-wasm) + OCR (tesseract.js), live Etikett-Schablone, Taschenlampe
  - `src/components/BarcodeSheet.tsx` – SSCC als GS1-128 im Halbhöhen-Fenster (wie Klarna), Schließen per Wischen, Tippen daneben oder Esc
  - `src/lib/capture.ts` – Erfassungslogik (Abstimmung über Frames, SSCC-Prüfziffer, AN/Reference-OCR)
  - `src/lib/code128.ts` – GS1-128-Encoder für die Barcode-Anzeige
  - `src/lib/camera.ts` – hält die Kamera nach dem Scan 45 s bereit, damit der nächste Scan sofort startet
  - `src/lib/barcode.ts`, `ocr.ts`, `overlay.ts` – zxing, tesseract, Etikett-Schablone
  - `src/hooks/useNotes.ts` – Liste im `localStorage` (`notizliste.v1`, kompatibel zur alten App)
  - `src/types.ts` – gemeinsame Typen (`Note` usw.)
  - `public/sw.js` – Service Worker, cached App + Scanner-Dateien für Offline-Betrieb
  - `public/zxing`, `public/tess` – selbst gehostete WASM-/Sprachdateien (kein CDN nötig)
- `backend/` – minimaler FastAPI-Health-Endpoint (die App braucht keinen Server)
- Repo-Root (`index.html`, `assets/`, `sw.js`, `tess/`, `zxing/` …) – fertig gebautes Bundle, das Vercel statisch ausliefert (`vercel.json`)

## Entwicklung

```bash
cd frontend
yarn install
yarn dev          # Entwicklungsserver
yarn typecheck    # TypeScript-Prüfung
yarn test         # Vitest: Barcode-Rundlauf mit echter zxing-Erkennung, Erfassungslogik, Export
```

## Build und Veröffentlichung

```bash
cd frontend && yarn build   # tsc + Vite, Ergebnis in frontend/build (relative Pfade)
```

Danach den Inhalt von `frontend/build/` in den Repo-Root kopieren (alte `assets/`, `index.html` vorher entfernen), committen und pushen – Vercel veröffentlicht automatisch.
