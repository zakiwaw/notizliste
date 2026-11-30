import { useEffect, useRef, useState } from "react";
import { X, Zap, ZapOff, Keyboard } from "lucide-react";
import type { ReadResult } from "zxing-wasm/reader";
import { readBarcodesFast } from "@/lib/barcode";
import { loadOcr } from "@/lib/ocr";
import { createCapture, ssccGueltig } from "@/lib/capture";
import { anchor, refine, matrixFromAnchor, matrixFromPair, defaultMatrix, TN_OFFSET, type Matrix } from "@/lib/overlay";
import { LABEL_TYPE_1, LABEL_TYPE_2 } from "@/lib/overlaySvg";
import { buzz, beep } from "@/lib/feedback";

const FRAME = { w: 0.88, h: 0.62 };
const RE_SSCC = /^00\d{18}$/, RE_TN = /^\d{10}$/;
const clean = (t: unknown): string => String(t).replace(/[()\s]/g, "");
const isPair = (list: ReadResult[]): boolean => {
  const vals = list.map((c) => clean(c.text));
  return vals.some(ssccGueltig) && vals.some((t) => RE_TN.test(t));
};

const cameraError = (e: unknown): string => {
  const name = (e as { name?: string } | null | undefined)?.name;
  if (!navigator.mediaDevices?.getUserMedia) return "Kamera wird in diesem Browser nicht unterstützt (HTTPS erforderlich).";
  if (name === "NotAllowedError") return "Kamerazugriff wurde verweigert. Bitte in den Einstellungen erlauben.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Keine Kamera gefunden.";
  return "Kamera konnte nicht gestartet werden.";
};

interface Props {
  onClose: () => void;
  onLabel: (tn: string, sscc: string, an?: string) => void;
  isDuplicate: (pair: [string, string]) => boolean;
  onManual: () => void;
}

/** Schablone: Typ (1 = mit TN-Barcode, 2 = ohne), ob sie gerade schnell nachgeführt wird, und ihre Matrix */
interface Ar { t: 1 | 2; fast: boolean; m: Matrix }
/** Lage des Kamerabilds im Ausschnitt und auf dem Bildschirm */
interface Geo { ox: number; oy: number; sc: number; offx: number; offy: number; cw: number; ch: number; fw: number; fh: number }
interface Code { value: string; pts: { x: number; y: number }[] | null }
interface Found { ssC?: Code | null; tnC?: Code | null }
type Timer = ReturnType<typeof setTimeout>;
interface State {
  ignore: Map<string, number>;
  busy: boolean; done: boolean;
  mt: Timer | undefined; at: Timer | undefined;
  ssSince: number; ssLast: number; tnLast: number;
  arM: Matrix | null; arT: number; arAt: number;
  cur: Found | null; g: Geo | null; v: HTMLVideoElement | null; now: number;
  track: MediaStreamTrack | null;
}
type TorchCaps = MediaTrackCapabilities & { torch?: boolean };

export const Scanner = ({ onClose, onLabel, isDuplicate, onManual }: Props) => {
  const videoRef = useRef<HTMLVideoElement>(null), canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [torch, setTorch] = useState({ available: false, on: false });
  const [z, setZ] = useState({ tn: false, ss: false, ref: false, msg: "", alert: 0 });
  const [ar, setAr] = useState<Ar>(() => {
    const W = window.innerWidth, H = window.innerHeight;
    return { t: 1, fast: false, m: defaultMatrix(W, H, W * FRAME.w, H * FRAME.h) };
  });
  const st = useRef<State>({ ignore: new Map(), busy: false, done: false, mt: undefined, at: undefined, ssSince: 0, ssLast: 0, tnLast: 0, arM: null, arT: 0, arAt: 0, cur: null, g: null, v: null, now: 0, track: null });
  const cb = useRef({ onClose, onLabel, isDuplicate });
  cb.current = { onClose, onLabel, isDuplicate };

  useEffect(() => {
    const video = videoRef.current;
    let stream: MediaStream | undefined, timer: Timer | undefined, frame: number | undefined, stop = false;
    loadOcr().catch(() => {});

    const setArSmooth = (n: Ar) => setAr((p) => (p.t === n.t && p.fast === n.fast && p.m.every((q, i) => Math.abs(q - n.m[i]) < 0.01) ? p : n));
    const msg = (m: string, ms?: number) => {
      setZ((p) => ({ ...p, msg: m }));
      clearTimeout(st.current.mt);
      st.current.mt = setTimeout(() => setZ((p) => ({ ...p, msg: "" })), ms || 2500);
    };

    // Schablone anhand der erkannten Barcode-Positionen ausrichten
    const updateOverlay = (found: ReadResult[], g: Geo, v: HTMLVideoElement, now: number): Found => {
      const s = st.current;
      const codes: Code[] = found.map((c) => ({
        value: clean(c.text),
        pts: c.position ? [c.position.topLeft, c.position.topRight, c.position.bottomRight, c.position.bottomLeft] : null,
      }));
      const ssC = codes.find((c) => RE_SSCC.test(c.value)), tnC = codes.find((c) => RE_TN.test(c.value));
      if (tnC) s.tnLast = now;
      if (ssC) { s.ssSince = s.ssSince || now; s.ssLast = now; }
      else if (s.ssLast && now - s.ssLast > 800) { s.ssSince = 0; s.ssLast = 0; }
      // Schablone höchstens alle 180 ms neu ausrichten – die Berechnung ist teuer und bremst das Lesen
      if (ssC?.pts && s.arM && now - s.arAt < 180) return { ssC, tnC };
      let next: Ar | null = null;
      if (ssC?.pts) {
        s.arAt = now;
        const an = refine(v, anchor(ssC.pts, g.ox, g.oy));
        if (tnC?.pts) {
          const at = refine(v, anchor(tnC.pts, g.ox, g.oy));
          next = { t: 1, fast: true, m: matrixFromPair(an.c, at.c, TN_OFFSET, g.offx, g.offy, g.sc) };
        } else {
          next = { t: s.ssSince > 0 && now - s.ssSince >= 350 ? 2 : 1, fast: true, m: matrixFromAnchor(an, false, g.offx, g.offy, g.sc) };
        }
      }
      if (next) {
        const pm = s.arM;
        if (pm && s.arT === next.t && Math.hypot(next.m[4] - pm[4], next.m[5] - pm[5]) < 0.5 * Math.hypot(pm[0], pm[1]) * 1e3 && Math.hypot(next.m[0] - pm[0], next.m[1] - pm[1]) < 0.4 * Math.hypot(pm[0], pm[1])) {
          next.m = next.m.map((q, i) => pm[i] + (q - pm[i]) * 0.6) as Matrix;
        }
        s.arM = next.m; s.arT = next.t;
        setArSmooth(next);
      } else {
        s.arM = null; s.arT = 0;
        setArSmooth({ t: 1, fast: false, m: defaultMatrix(g.cw, g.ch, g.cw * g.fw, g.ch * g.fh) });
      }
      return { ssC, tnC };
    };

    const cap = createCapture({
      readBarcodes: async (img, opts) => {
        const s = st.current;
        const res = await readBarcodesFast(img, opts, isPair);
        const found = res.filter((c) => !((s.ignore.get(clean(c.text)) ?? 0) > Date.now()));
        // Beide Barcodes da -> Etikett ist fertig, Schablone nicht mehr berechnen
        if (!isPair(found)) s.cur = updateOverlay(found, s.g!, s.v!, s.now);
        return found;
      },
      ocr: async (bild) => (await loadOcr())(bild),
    });

    const finish = (fn: () => void) => {
      st.current.done = true;
      setDone(true);
      buzz(1);
      setTimeout(() => { fn(); cb.current.onClose(); }, 120);
    };

    const handle = async (img: ImageData, g: Geo, v: HTMLVideoElement, now: number) => {
      const s = st.current;
      s.g = g; s.v = v; s.now = now; s.cur = { ssC: null, tnC: null };
      const R = await cap.feed(img);
      if (stop || s.done) return;
      const ssC = s.cur!.ssC;
      if (R.fertig) {
        const tn = R.tn!, ssc = R.ssc!, pair: [string, string] = [tn, ssc];
        cap.reset();
        s.ssSince = 0;
        s.ignore.set(tn, now + 1500);
        s.ignore.set(ssc, now + 4000);
        setZ((p) => ({ ...p, tn: false, ss: false, ref: false }));
        if (cb.current.isDuplicate(pair)) {
          buzz(2); beep();
          setZ((p) => ({ ...p, alert: p.alert + 1 }));
          clearTimeout(s.at);
          s.at = setTimeout(() => setZ((p) => ({ ...p, alert: 0 })), 1400);
          msg("Diese SSCC ist schon in der Liste", 2200);
          return;
        }
        finish(() => cb.current.onLabel(tn, ssc, R.typ === 2 ? (R.an as string | undefined) : undefined));
        return;
      }
      const refPhase = !!ssC && now - s.tnLast > 1500 && s.ssSince > 0 && now - s.ssSince >= 350;
      setZ((p) => (p.tn === !!R.tn && p.ss === !!R.ssc && p.ref === refPhase ? p : { ...p, tn: !!R.tn, ss: !!R.ssc, ref: refPhase }));
      if (refPhase && (R.an || R.tn)) msg(`Kein oberer Barcode – lese AN und Reference… (AN ${R.an ? "✓" : "…"} · Reference ${R.tn ? "✓" : "…"})`, 3000);
    };

    const tick = async () => {
      const v = videoRef.current, c = canvasRef.current, s = st.current;
      if (!stop && !s.busy && !s.done && v && v.readyState >= 2 && v.videoWidth) {
        s.busy = true;
        try {
          const vw = v.videoWidth, vh = v.videoHeight, cw = v.clientWidth, ch = v.clientHeight;
          const sc = Math.max(cw / vw, ch / vh), w = Math.round((cw * FRAME.w) / sc), h = Math.round((ch * FRAME.h) / sc), x = (vw - w) / 2, y = (vh - h) / 2;
          if (c!.width !== w || c!.height !== h) { c!.width = w; c!.height = h; }
          const ctx = c!.getContext("2d", { willReadFrequently: true })!;
          ctx.drawImage(v, x, y, w, h, 0, 0, c!.width, c!.height);
          const img = ctx.getImageData(0, 0, c!.width, c!.height);
          if (!stop) await handle(img, { ox: x, oy: y, sc, offx: (cw - vw * sc) / 2, offy: (ch - vh * sc) / 2, cw, ch, fw: FRAME.w, fh: FRAME.h }, v, Date.now());
        } catch (ex) {
          console.error(ex);
          if ((ex as Error | undefined)?.message === "ocr-load") msg("Texterkennung konnte nicht geladen werden", 3000);
        }
        s.busy = false;
      }
      if (stop) return;
      // Direkt mit dem nächsten Kamerabild weitermachen statt fest 30 ms zu warten
      if (v?.requestVideoFrameCallback) frame = v.requestVideoFrameCallback(() => void tick());
      else timer = setTimeout(() => void tick(), 30);
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        const track = stream.getVideoTracks()[0];
        st.current.track = track;
        if ((track.getCapabilities?.() as TorchCaps | undefined)?.torch) setTorch({ available: true, on: false });
        videoRef.current!.srcObject = stream;
        await videoRef.current!.play();
        tick();
      } catch (ex) {
        setError(cameraError(ex));
      }
    })();

    return () => {
      stop = true;
      clearTimeout(timer);
      if (frame) video?.cancelVideoFrameCallback?.(frame);
      clearTimeout(st.current.mt);
      clearTimeout(st.current.at);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleTorch = async () => {
    const on = !torch.on;
    try {
      await st.current.track?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch((t) => ({ ...t, on }));
    } catch (e) {
      console.error(e);
    }
  };

  const found = (z.tn ? 1 : 0) + (z.ss ? 1 : 0);
  const hint = error ? null : done ? "Erkannt ✓" : z.msg || (z.ref ? "Kein oberer Barcode – lese AN und Reference…" : `TN (oben) und SSCC (unten) in den Rahmen halten (${found}/2)`);

  return (
    <div className="scanner" data-testid="scanner-modal">
      <video ref={videoRef} className="scanner-video" playsInline muted autoPlay />
      <canvas ref={canvasRef} hidden />
      <div className={`scan-frame ${done ? "is-done" : ""}`} style={{ width: `${FRAME.w * 100}%`, height: `${FRAME.h * 100}%` }} data-testid="scanner-frame" />
      <svg className="scan-ar" aria-hidden data-testid="scanner-overlay">
        <g
          className="scan-ar-g"
          data-type={ar.t}
          style={{ transform: `matrix(${ar.m.join(",")})`, transition: ar.fast ? "transform .09s linear" : "transform .35s ease-out" }}
          dangerouslySetInnerHTML={{ __html: ar.t === 2 ? LABEL_TYPE_2 : LABEL_TYPE_1 }}
        />
      </svg>
      {z.alert > 0 && <div key={z.alert} className="scan-alert" data-testid="scanner-alert" />}

      <div className="scanner-top">
        <div className="mode-switch" data-testid="scanner-mode-switch">
          <button className="active" tabIndex={-1}>Etikett · automatisch</button>
        </div>
        <div className="scanner-actions">
          {torch.available && (
            <button className="scanner-round" onClick={toggleTorch} aria-label="Taschenlampe" data-testid="scanner-torch-button">
              {torch.on ? <ZapOff size={20} /> : <Zap size={20} />}
            </button>
          )}
          <button className="scanner-round" onClick={onClose} aria-label="Schließen" data-testid="scanner-close-button">
            <X size={22} />
          </button>
        </div>
      </div>

      <div className="scanner-bottom">
        <div className="scanner-hint" data-testid="scanner-hint">
          {error ? <span className="scanner-error" data-testid="scanner-error">{error}</span> : hint}
        </div>
        <button className="scanner-manual" onClick={onManual} data-testid="scanner-manual-button">
          <Keyboard size={18} /> Manuell eingeben
        </button>
      </div>
    </div>
  );
};
