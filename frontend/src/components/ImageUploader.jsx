import { useCallback, useRef, useState } from 'react';
import {
  Camera,
  Clipboard,
  Image as ImageIcon,
  Link2,
  PackageSearch,
  Replace,
  ScanSearch,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import CameraCapture from './CameraCapture';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'];

const SEARCH_TYPES = [
  { value: 'product', label: 'Single product', icon: PackageSearch },
  { value: 'outfit', label: 'Outfit detection', icon: UserRound },
];

/** Corner ticks turn the upload area into a camera viewfinder. */
function FrameCorners() {
  return (
    <>
      <span className="pointer-events-none absolute left-2 top-2 h-4 w-4 border-l-2 border-t-2 border-signal" />
      <span className="pointer-events-none absolute right-2 top-2 h-4 w-4 border-r-2 border-t-2 border-signal" />
      <span className="pointer-events-none absolute bottom-2 left-2 h-4 w-4 border-b-2 border-l-2 border-signal" />
      <span className="pointer-events-none absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-signal" />
    </>
  );
}

export default function ImageUploader({
  file,
  previewUrl,
  urlInput,
  onUrlInput,
  onFile,
  onRemove,
  onSearch,
  onSearchType,
  searchType = 'product',
  loading,
  maxResults = null,
  outfitUnavailable = false,
}) {
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraInfo, setCameraInfo] = useState('');
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const isOutfit = searchType === 'outfit';

  const validate = useCallback((candidate) => {
    if (!candidate) return false;
    if (!ACCEPTED.includes(candidate.type)) {
      setLocalError('That file type is not supported. Use JPEG, PNG, WEBP, GIF or BMP.');
      return false;
    }
    if (candidate.size > MAX_FILE_BYTES) {
      setLocalError('That image is larger than 10 MB. Pick a smaller photo.');
      return false;
    }
    setLocalError('');
    return true;
  }, []);

  const handleFiles = useCallback(
    (files) => {
      const candidate = files && files[0];
      if (validate(candidate)) {
        setCameraInfo('');
        onFile(candidate);
      }
    },
    [onFile, validate]
  );

  /**
   * Open the camera in the best way this context allows:
   * - secure context (localhost / https) → in-app live preview dialog;
   * - insecure origin (http://<lan-ip>)  → browsers hide getUserMedia, so hand
   *   off to the native camera input, which still works over plain HTTP.
   */
  const openCamera = useCallback(() => {
    const canLivePreview =
      window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);
    if (canLivePreview) {
      setCameraOpen(true);
      return;
    }
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    setCameraInfo(
      isMobile
        ? 'Live preview needs a secure connection, so we opened your device camera instead.'
        : 'Live preview needs https or localhost here — opening your file picker instead.'
    );
    cameraInputRef.current?.click();
  }, []);

  const handleDrop = useCallback(
    (event) => {
      event.preventDefault();
      setDragging(false);
      handleFiles(event.dataTransfer.files);
    },
    [handleFiles]
  );

  /** Shutter result from the in-app camera dialog. */
  const handleCapture = useCallback(
    (captured) => {
      setCameraOpen(false);
      if (validate(captured)) onFile(captured);
    },
    [onFile, validate]
  );

  const canSearch = isOutfit ? Boolean(file) : Boolean(file || urlInput.trim());

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="text-[13px] font-semibold text-ink/70">
          {isOutfit ? 'Outfit detection' : 'Search by image'}
        </h2>
        <div className="flex rounded-md border border-line bg-paper p-0.5 text-[11px] font-medium">
          {SEARCH_TYPES.map((item) => {
            const Icon = item.icon;
            const active = searchType === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => onSearchType?.(item.value)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 transition ${
                  active ? 'bg-white text-ink shadow-sm' : 'text-ink/50 hover:text-ink/80'
                }`}
              >
                <Icon size={13} aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4">
        {!previewUrl ? (
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`relative flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-lg border px-5 text-center transition-colors ${
              dragging
                ? 'border-signal bg-signal-tint'
                : 'border-line bg-[#fbfbfc] hover:border-line-strong'
            }`}
          >
            <FrameCorners />
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-signal-tint text-signal">
              <ImageIcon size={20} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold">
                {isOutfit ? 'Drop a photo of an outfit' : 'Drop a product photo here'}
              </p>
              <p className="mt-1 text-[12px] text-ink/50">
                {isOutfit
                  ? 'A photo of a person wearing clothes works best.'
                  : 'One clear product per photo gives the best matches.'}
              </p>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="vf-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md bg-ink px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-ink/90 sm:flex-none sm:px-3.5 sm:py-2 sm:text-[13px]"
              >
                <ImageIcon size={15} aria-hidden="true" /> Browse image
              </button>
              <button
                type="button"
                onClick={openCamera}
                className="vf-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md border border-line bg-white px-4 py-2.5 text-[14px] font-medium text-ink/80 transition hover:border-line-strong sm:flex-none sm:px-3.5 sm:py-2 sm:text-[13px]"
              >
                <Camera size={15} aria-hidden="true" /> Capture photo
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="relative overflow-hidden rounded-lg border border-line bg-[#fbfbfc]">
              <div className="flex aspect-[4/3] items-center justify-center p-2">
                <img
                  src={previewUrl}
                  alt="Selected"
                  className="max-h-full max-w-full rounded object-contain"
                />
              </div>
              <FrameCorners />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium">
                  {file ? file.name : 'Public image URL'}
                </p>
                <p className="line-clamp-1 break-all text-[11px] text-ink/45">
                  {file
                    ? `${Math.max(1, Math.round(file.size / 1024))} KB · ready to search`
                    : previewUrl}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-2.5 py-1.5 text-[12px] font-medium text-ink/70 transition hover:border-line-strong"
                >
                  <Replace size={14} aria-hidden="true" /> Replace
                </button>
                <button
                  type="button"
                  onClick={onRemove}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-2.5 py-1.5 text-[12px] font-medium text-ink/70 transition hover:border-line-strong"
                >
                  <Trash2 size={14} aria-hidden="true" /> Remove
                </button>
              </div>
            </div>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = '';
          }}
        />

        {!isOutfit && (
          <div className="relative mt-3">
            <Link2
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/35"
              aria-hidden="true"
            />
            <input
              type="url"
              inputMode="url"
              value={urlInput}
              onChange={(event) => onUrlInput(event.target.value)}
              placeholder="…or paste a public image URL"
              aria-label="Public image URL"
              className="w-full rounded-md border border-line bg-white py-3 pl-9 pr-9 text-[16px] outline-none transition placeholder:text-ink/35 hover:border-line-strong focus-visible:border-signal sm:py-2.5 sm:text-[13px]"
            />
            {urlInput && (
              <button
                type="button"
                aria-label="Clear URL"
                onClick={() => onUrlInput('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink/40 hover:text-ink/70"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        {isOutfit && (
          <p className="mt-3 rounded-md bg-paper px-3 py-2 text-[11px] leading-relaxed text-ink/55">
            The model finds every clothing item, then each item is searched separately. The most
            confident items are searched first so credits stay low.
          </p>
        )}

        <button
          type="button"
          onClick={onSearch}
          disabled={!canSearch || loading || (isOutfit && outfitUnavailable)}
          className="vf-press mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-signal px-4 py-3.5 text-[15px] font-semibold text-white shadow-sm transition hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-45 sm:py-2.5 sm:text-[14px]"
        >
          {loading ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              {isOutfit ? 'Detecting outfit…' : 'Searching…'}
            </>
          ) : isOutfit ? (
            <>
              <ScanSearch size={16} aria-hidden="true" /> Detect and search outfit
            </>
          ) : (
            <>
              <Search size={16} aria-hidden="true" /> Search this image
            </>
          )}
        </button>

        <p className="mt-2.5 text-[11px] leading-relaxed text-ink/45">
          One search sends one Lens request, which costs 1 credit
          {maxResults ? ` and returns up to ${maxResults} listings` : ''}. Repeats within 10
          minutes are served from cache at no cost.
        </p>

        {cameraInfo && (
          <p className="mt-3 rounded-md bg-signal-tint px-3 py-2 text-[12px] leading-relaxed text-signal">
            {cameraInfo}
          </p>
        )}

        {localError && (
          <p className="mt-3 rounded-md bg-danger-tint px-3 py-2 text-[12px] text-danger">
            {localError}
          </p>
        )}

        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-ink/40">
          <Clipboard size={13} aria-hidden="true" />
          Photos are stripped of metadata and compressed before use.
        </p>
      </div>

      {cameraOpen && (
        <CameraCapture
          onCapture={handleCapture}
          onFallback={() => {
            setCameraOpen(false);
            fileInputRef.current?.click();
          }}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </div>
  );
}
