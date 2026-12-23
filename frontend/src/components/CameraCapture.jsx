import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, SwitchCamera, X } from 'lucide-react';

/**
 * Full-screen camera dialog: live webcam preview with viewfinder corners,
 * a shutter button, front/back camera switch, and graceful fallbacks when
 * permission is denied or no camera exists. Emits a JPEG File via onCapture.
 */
export default function CameraCapture({ onCapture, onFallback, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const attemptRef = useRef(0); // guards against late getUserMedia resolutions
  const [facing, setFacing] = useState('environment');
  const [status, setStatus] = useState('starting'); // starting | ready | error
  const [error, setError] = useState('');
  const [flash, setFlash] = useState(false);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const startStream = useCallback(
    async (mode, allowRetry = true) => {
      const attempt = ++attemptRef.current;
      setStatus('starting');
      setError('');
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          // Insecure origin (plain http on a LAN IP): browsers hide the API.
          throw Object.assign(new Error('insecure'), {
            name: window.isSecureContext ? 'UnsupportedError' : 'InsecureError',
          });
        }

        const mediaPromise = navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        // If this attempt is abandoned (timeout, switch, close) and the stream
        // arrives late, release it immediately instead of leaking the camera.
        mediaPromise.then(
          (late) => {
            if (attempt !== attemptRef.current || streamRef.current !== late) {
              late.getTracks().forEach((track) => track.stop());
            }
          },
          () => {}
        );
        // Never leave the user on an endless spinner if the permission prompt
        // is dismissed or the device never opens.
        let timer;
        const timeoutPromise = new Promise((_, reject) => {
          timer = window.setTimeout(
            () => reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })),
            12000
          );
        });

        let stream;
        try {
          stream = await Promise.race([mediaPromise, timeoutPromise]);
        } finally {
          window.clearTimeout(timer);
        }

        // A superseded attempt (switch/retry/close) must not leave a live stream.
        if (attempt !== attemptRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setStatus('ready');
      } catch (err) {
        if (attempt !== attemptRef.current) return;

        const name = err?.name || '';
        if (
          allowRetry &&
          (name === 'OverconstrainedError' ||
            name === 'NotFoundError' ||
            name === 'NotReadableError')
        ) {
          const other = mode === 'environment' ? 'user' : 'environment';
          setFacing(other);
          return startStream(other, false);
        }
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setError('Camera permission was denied. Allow camera access in your browser and try again.');
        } else if (name === 'UnsupportedError') {
          setError('This browser does not support camera capture.');
        } else if (name === 'InsecureError') {
          setError('Camera preview needs a secure connection (https or localhost).');
        } else if (name === 'TimeoutError') {
          setError('The camera did not start. Close other apps using the camera and try again.');
        } else {
          setError('Could not open the camera on this device.');
        }
        setStatus('error');
      }
    },
    []
  );

  useEffect(() => {
    void startStream('environment');
    return () => {
      attemptRef.current += 1; // invalidate any pending stream
      stopStream();
    };
  }, [startStream, stopStream]);

  // Esc closes the dialog
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const switchCamera = useCallback(() => {
    stopStream();
    const next = facing === 'environment' ? 'user' : 'environment';
    setFacing(next);
    void startStream(next);
  }, [facing, startStream, stopStream]);

  const capture = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    setFlash(true);
    window.setTimeout(() => setFlash(false), 220);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Could not capture the photo. Please try again.');
          setStatus('error');
          return;
        }
        onCapture(
          new File([blob], `capture-${Date.now()}.jpg`, { type: 'image/jpeg' })
        );
      },
      'image/jpeg',
      0.92
    );
  }, [onCapture]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Camera capture"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-white/15 bg-ink text-white shadow-2xl">
        {/* header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <p className="text-[13px] font-semibold">Capture photo</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="flex h-9 w-9 items-center justify-center rounded-md text-white/70 transition hover:bg-white/10 hover:text-white"
          >
            <X size={17} />
          </button>
        </div>

        {/* viewfinder */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-black">
          {status === 'error' ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
              <AlertTriangle size={26} className="text-amber-400" aria-hidden="true" />
              <p className="text-[13px] leading-relaxed text-white/75">{error}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void startStream(facing)}
                  className="inline-flex items-center gap-2 rounded-md bg-white/15 px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-white/25"
                >
                  <RefreshCw size={14} aria-hidden="true" /> Try again
                </button>
                <button
                  type="button"
                  onClick={onFallback}
                  className="inline-flex items-center gap-2 rounded-md bg-signal px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-signal-dark"
                >
                  Upload a file instead
                </button>
              </div>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`h-full w-full object-cover ${
                  facing === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
              {/* viewfinder corners */}
              <span className="pointer-events-none absolute left-3 top-3 h-5 w-5 border-l-2 border-t-2 border-signal" />
              <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 border-r-2 border-t-2 border-signal" />
              <span className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 border-b-2 border-l-2 border-signal" />
              <span className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 border-b-2 border-r-2 border-signal" />

              {status === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60">
                  <span className="h-7 w-7 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <p className="text-[12px] text-white/70">Starting camera…</p>
                </div>
              )}

              {/* shutter flash */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-200 ${
                  flash ? 'opacity-70' : 'opacity-0'
                }`}
              />
            </>
          )}
        </div>

        {/* controls */}
        {status !== 'error' && (
          <div className="flex items-center justify-between px-6 py-5">
            <button
              type="button"
              onClick={switchCamera}
              disabled={status !== 'ready'}
              aria-label="Switch camera"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 text-white/80 transition hover:bg-white/10 disabled:opacity-40"
            >
              <SwitchCamera size={19} />
            </button>

            <button
              type="button"
              onClick={capture}
              disabled={status !== 'ready'}
              aria-label="Take photo"
              className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white/50 bg-white transition active:scale-95 disabled:opacity-40"
            >
              <span className="h-12 w-12 rounded-full bg-signal" />
            </button>

            <span className="w-11 text-right text-[11px] leading-tight text-white/45">
              {facing === 'user' ? 'Front' : 'Back'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
