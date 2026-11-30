// Kamera zwischen zwei Scans kurz offen halten: Das Starten der Kamera dauert auf dem iPhone
// oft 300–800 ms und fällt sonst bei jeder Palette an. Nach dem Schließen des Scanners bleibt
// der Stream IDLE_MS bereit, danach (oder sobald die App in den Hintergrund geht) wird er freigegeben.

export const IDLE_MS = 45_000;

const CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
};

let stream: MediaStream | null = null;
let pending: Promise<MediaStream> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let users = 0;

const isLive = (s: MediaStream | null): s is MediaStream => !!s && s.getVideoTracks().some((t) => t.readyState === "live");

const stopNow = () => {
  clearTimeout(idle);
  idle = undefined;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  pending = null;
};

/** Liefert den bereitgehaltenen Kamera-Stream oder startet die Kamera. Jeder erfolgreiche Aufruf braucht ein `releaseCamera()`. */
export const acquireCamera = async (): Promise<MediaStream> => {
  clearTimeout(idle);
  idle = undefined;
  users++;
  if (stream && !isLive(stream)) { stream = null; pending = null; }
  if (!pending) {
    pending = navigator.mediaDevices.getUserMedia(CONSTRAINTS).then(
      (s) => { stream = s; return s; },
      (e) => { pending = null; throw e; },
    );
  }
  try {
    return await pending;
  } catch (e) {
    users--;
    throw e;
  }
};

/** Gibt die Kamera frei; sie bleibt noch kurz bereit, damit der nächste Scan sofort startet. */
export const releaseCamera = (): void => {
  users = Math.max(0, users - 1);
  if (users > 0) return;
  // Taschenlampe nicht an der bereitgehaltenen Kamera angeschaltet lassen
  stream?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ torch: false } as MediaTrackConstraintSet] }).catch(() => {});
  clearTimeout(idle);
  idle = setTimeout(stopNow, IDLE_MS);
};

if (typeof document !== "undefined") {
  // App im Hintergrund: Kamera sofort freigeben (iOS beendet sie dort ohnehin)
  document.addEventListener("visibilitychange", () => { if (document.hidden && users === 0) stopNow(); });
}
