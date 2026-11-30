import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDLE_MS, acquireCamera, releaseCamera } from "@/lib/camera";

const fakeStream = () => {
  const track = { readyState: "live", stop: vi.fn(function (this: { readyState: string }) { this.readyState = "ended"; }), applyConstraints: vi.fn(async () => {}) };
  return { track, stream: { getVideoTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream };
};

describe("Kamera bereithalten", () => {
  let getUserMedia: ReturnType<typeof vi.fn>;
  let made: ReturnType<typeof fakeStream>[];

  beforeEach(() => {
    vi.useFakeTimers();
    made = [];
    getUserMedia = vi.fn(async () => { const f = fakeStream(); made.push(f); return f.stream; });
    Object.defineProperty(globalThis.navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  });
  afterEach(async () => {
    await vi.advanceTimersByTimeAsync(IDLE_MS + 1); // Zustand zurücksetzen
    vi.useRealTimers();
  });

  it("zweiter Scan innerhalb der Wartezeit startet die Kamera nicht neu", async () => {
    const a = await acquireCamera();
    releaseCamera();
    await vi.advanceTimersByTimeAsync(IDLE_MS - 1000);
    const b = await acquireCamera();
    expect(b).toBe(a);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(made[0].track.stop).not.toHaveBeenCalled();
    releaseCamera();
  });

  it("nach der Wartezeit wird die Kamera freigegeben und beim nächsten Scan neu gestartet", async () => {
    await acquireCamera();
    releaseCamera();
    await vi.advanceTimersByTimeAsync(IDLE_MS + 1);
    expect(made[0].track.stop).toHaveBeenCalled();
    await acquireCamera();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    releaseCamera();
  });

  it("Taschenlampe wird beim Freigeben ausgeschaltet", async () => {
    await acquireCamera();
    releaseCamera();
    expect(made[0].track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: false }] });
  });

  it("beendeter Stream wird nicht wiederverwendet", async () => {
    await acquireCamera();
    releaseCamera();
    made[0].track.readyState = "ended";
    await acquireCamera();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    releaseCamera();
  });

  it("Fehler beim Start: nächster Versuch fragt die Kamera erneut an", async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException("nein", "NotAllowedError"));
    await expect(acquireCamera()).rejects.toThrow();
    await expect(acquireCamera()).resolves.toBeDefined();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    releaseCamera();
  });

  it("zwei gleichzeitige Aufrufe teilen sich einen Start", async () => {
    const [a, b] = await Promise.all([acquireCamera(), acquireCamera()]);
    expect(a).toBe(b);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    releaseCamera(); releaseCamera();
  });
});
