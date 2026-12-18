import { useEffect, useRef, useState } from "react";
import { Camera, Check, X } from "lucide-react";

type Shot = { file: File; url: string };

/**
 * A camera that stays open: snap bill after bill, then send them all to be read at once.
 * Falls back to the phone's own camera when the browser can't open one here.
 */
export function CameraBatch({ open, onClose, onDone, onFallback, doneLabel = "Read" }: {
  open: boolean; onClose: () => void; onDone: (files: File[]) => void; onFallback: () => void; doneLabel?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    const media = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!media?.getUserMedia) { setError("This browser can't open the camera here."); return; }
    media.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; void video.current.play().catch(() => undefined); }
      })
      .catch(() => setError("We couldn't open the camera. Allow camera access, or use your phone's camera instead."));
    return () => {
      cancelled = true;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, [open]);

  useEffect(() => () => shots.forEach((s) => URL.revokeObjectURL(s.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  function snap() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    // Keep photos sharp enough to read, but small enough to upload quickly.
    const scale = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `Bill photo ${shots.length + 1}.jpg`, { type: "image/jpeg" });
      setShots((c) => [...c, { file, url: URL.createObjectURL(blob) }]);
      setFlash(true);
      window.setTimeout(() => setFlash(false), 150);
    }, "image/jpeg", 0.85);
  }

  function finish(send: boolean) {
    const files = shots.map((s) => s.file);
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    setShots([]);
    if (send && files.length) onDone(files); else onClose();
  }

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label="Snap bills">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <button type="button" onClick={() => finish(false)} className="rounded-full p-2 hover:bg-white/10" aria-label="Close camera"><X className="h-6 w-6" /></button>
        <p className="text-sm font-medium">{shots.length ? `${shots.length} ${shots.length === 1 ? "bill" : "bills"} snapped` : "Tap to snap each bill"}</p>
        <span className="w-10" />
      </div>
      <div className="relative flex-1 overflow-hidden">
        {error ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
            <p>{error}</p>
            <button type="button" onClick={onFallback} className="rounded-md bg-white px-4 py-2.5 font-medium text-black">Use my phone's camera</button>
          </div>
        ) : (
          <video ref={video} playsInline muted autoPlay className="h-full w-full object-cover" />
        )}
        {flash && <div className="pointer-events-none absolute inset-0 bg-white/70" />}
      </div>
      {shots.length > 0 && (
        <div className="flex gap-2 overflow-x-auto px-4 pt-3">
          {shots.map((s, i) => (
            <div key={s.url} className="relative shrink-0">
              <img src={s.url} alt={`Bill ${i + 1}`} className="h-16 w-12 rounded-md object-cover ring-1 ring-white/30" />
              <button type="button" aria-label={`Remove bill ${i + 1}`} onClick={() => { URL.revokeObjectURL(s.url); setShots((c) => c.filter((x) => x !== s)); }}
                className="absolute -right-1.5 -top-1.5 rounded-full bg-black/80 p-0.5"><X className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-4 px-6 py-5">
        <span className="w-28" />
        <button type="button" onClick={snap} disabled={Boolean(error)} aria-label="Take photo"
          className="grid h-18 w-18 place-items-center rounded-full border-4 border-white bg-white/20 p-4 active:scale-90 disabled:opacity-40">
          <Camera className="h-7 w-7" aria-hidden />
        </button>
        <button type="button" onClick={() => finish(true)} disabled={!shots.length}
          className="inline-flex w-28 items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40">
          <Check className="h-4 w-4" aria-hidden /> {doneLabel} {shots.length || ""}
        </button>
      </div>
    </div>
  );
}
