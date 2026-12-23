import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Braces,
  Database,
  Globe2,
  LayoutGrid,
  List,
  RefreshCw,
  ScanSearch,
} from 'lucide-react';

import ImageUploader from './components/ImageUploader.jsx';
import LogoMark from './components/Logo.jsx';
import MarketplaceFilter, { buildChips } from './components/MarketplaceFilter.jsx';
import OutfitResults from './components/OutfitResults.jsx';
import ProductGrid from './components/ProductGrid.jsx';
import { Link } from './router.jsx';
import { checkDetectHealth, checkHealth, dataUrlToFile, detectByImage, searchByImage, searchByUrl } from './api.js';

const MODES = [
  { value: 'indian_only', label: 'Indian marketplaces only' },
  { value: 'prioritize_india', label: 'Prioritise India' },
  { value: 'all', label: 'All marketplaces' },
];

const REGIONS = [
  { value: 'in', label: 'India' },
  { value: 'us', label: 'United States' },
  { value: 'uk', label: 'United Kingdom' },
  { value: 'ae', label: 'UAE' },
  { value: 'sg', label: 'Singapore' },
  { value: 'au', label: 'Australia' },
];

const MODE_EMPTY_MESSAGES = {
  indian_only: 'No matching products found on the selected Indian marketplaces.',
  prioritize_india: 'No products found for this image. Try another photo.',
  all: 'No products found for this image. Try another photo.',
};

// Matches the backend default when /api/health has not answered yet.
const DEFAULT_OUTFIT_LIMIT = 6;

function Readout({ label, value, tone = 'ink' }) {
  const valueTone =
    tone === 'india'
      ? 'text-india'
      : tone === 'signal'
        ? 'text-signal'
        : 'text-ink';
  return (
    <div className="flex items-baseline gap-1.5">
      <span className={`text-[17px] font-semibold tabular-nums ${valueTone}`}>{value}</span>
      <span className="text-[12px] text-ink/50">{label}</span>
    </div>
  );
}

export default function App() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [mode, setMode] = useState('prioritize_india');
  const [region, setRegion] = useState('in');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [activeChip, setActiveChip] = useState('All');
  const [view, setView] = useState('grid');
  const [showRaw, setShowRaw] = useState(false);
  const [health, setHealth] = useState(null);
  // Health of the separate detection service (Render); null = still checking.
  const [detectHealth, setDetectHealth] = useState(null);
  const [searchType, setSearchType] = useState('product');
  const [outfit, setOutfit] = useState(null);
  const [outfitLoading, setOutfitLoading] = useState(false);
  const lastRequest = useRef(null);
  const inFlight = useRef(false);
  const outfitInFlight = useRef(false);
  const resultsRef = useRef(null);

  // On phones the capture panel sits above the results, so jump the user
  // down to the results column as soon as a search starts.
  const scrollToResults = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(max-width: 1023px)').matches) {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  useEffect(() => {
    checkHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    checkDetectHealth()
      .then(setDetectHealth)
      .catch(() => setDetectHealth({ object_detection: 'unreachable' }));
  }, []);

  const handleFile = useCallback((nextFile) => {
    setFile(nextFile);
    setUrlInput('');
    setError('');
    setOutfit(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(nextFile));
  }, [previewUrl]);

  const handleUrl = useCallback(
    (value) => {
      setUrlInput(value);
      if (value) {
        setFile(null);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(value);
      } else if (!file) {
        setPreviewUrl('');
      }
      setError('');
    },
    [file, previewUrl]
  );

  const handleRemove = useCallback(() => {
    setFile(null);
    setUrlInput('');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setResult(null);
    setOutfit(null);
    setActiveChip('All');
    setError('');
  }, [previewUrl]);

  const runSearch = useCallback(
    async (overrides = {}) => {
      const nextMode = overrides.mode || mode;
      const nextRegion = overrides.region || region;
      const nextFile = overrides.file !== undefined ? overrides.file : file;
      const nextUrl = overrides.url !== undefined ? overrides.url : urlInput;

      if (inFlight.current) return;

      if (!nextFile && !nextUrl.trim()) {
        setError('Add a photo or paste an image URL to start searching.');
        return;
      }

      inFlight.current = true;
      setLoading(true);
      setError('');
      setShowRaw(false);
      scrollToResults();

      try {
        const payload = nextFile
          ? await searchByImage(nextFile, { mode: nextMode, country: nextRegion })
          : await searchByUrl(nextUrl.trim(), { mode: nextMode, country: nextRegion });

        setResult(payload);
        setActiveChip('All');
        lastRequest.current = { mode: nextMode, region: nextRegion };
      } catch (err) {
        setError(err.message || 'The search failed. Please retry.');
        setResult(null);
      } finally {
        setLoading(false);
        inFlight.current = false;
      }
    },
    [file, mode, region, urlInput, scrollToResults]
  );

  const handleRetry = useCallback(() => {
    if (lastRequest.current) {
      runSearch({
        mode: lastRequest.current.mode,
        region: lastRequest.current.region,
      });
    } else {
      runSearch();
    }
  }, [runSearch]);

  /* ---------------- Outfit detection flow ---------------- */

  const updateOutfitGroup = useCallback((groupId, patch) => {
    setOutfit((prev) =>
      prev
        ? {
            ...prev,
            groups: prev.groups.map((group) =>
              group.id === groupId ? { ...group, ...patch } : group
            ),
          }
        : prev
    );
  }, []);

  // One crop = one normal image search. Sequential on purpose: it keeps the
  // provider rate-limit friendly and lets each card update as it finishes.
  const searchOutfitGroup = useCallback(
    async (group, nextMode, nextRegion) => {
      updateOutfitGroup(group.id, { status: 'searching', error: '' });
      try {
        const cropFile = await dataUrlToFile(group.crop, `${group.id}.jpg`);
        const data = await searchByImage(cropFile, {
          mode: nextMode,
          country: nextRegion,
        });
        updateOutfitGroup(group.id, { status: 'done', data });
      } catch (err) {
        updateOutfitGroup(group.id, {
          status: 'error',
          error: err.message || 'The search for this item failed.',
        });
      }
    },
    [updateOutfitGroup]
  );

  // Detection availability comes from the detection service's own health check.
  const detectionReady = detectHealth?.object_detection === 'ready';
  const detectionDown = Boolean(detectHealth) && !detectionReady;

  const runOutfit = useCallback(async () => {
    if (outfitInFlight.current) return;
    if (!file) {
      setError('Add a photo of an outfit to start detection.');
      return;
    }
    if (detectionDown) {
      setError(
        'The outfit detection service is not reachable right now. Give it a minute and retry, or use single-product search.'
      );
      return;
    }

    outfitInFlight.current = true;
    setOutfitLoading(true);
    setError('');
    setOutfit(null);
    scrollToResults();

    try {
      const detection = await detectByImage(file);

      if (!detection.detections?.length) {
        setError(
          'No clothing items were detected in this photo. Try a clearer, well-lit photo of a person wearing clothes.'
        );
        return;
      }

      // Credit control: only the most confident items are searched right away.
      // Detections arrive sorted by confidence, so the first N are kept.
      const limit = health?.outfit_max_items ?? DEFAULT_OUTFIT_LIMIT;
      const groups = detection.detections.map((item, index) => ({
        ...item,
        status: limit > 0 && index >= limit ? 'skipped' : 'idle',
        data: null,
        error: '',
      }));
      setOutfit({ detection, groups });

      for (const group of groups) {
        if (group.status === 'idle') {
          await searchOutfitGroup(group, mode, region);
        }
      }
    } catch (err) {
      setError(err.message || 'Detection failed. Please retry.');
      setOutfit(null);
    } finally {
      setOutfitLoading(false);
      outfitInFlight.current = false;
    }
  }, [file, mode, region, health, detectionDown, searchOutfitGroup, scrollToResults]);

  const retryOutfitGroup = useCallback(
    (groupId) => {
      const group = outfit?.groups.find((item) => item.id === groupId);
      if (!group) return;
      void searchOutfitGroup(group, mode, region);
    },
    [outfit, mode, region, searchOutfitGroup]
  );

  // Searches every item that was skipped to save credits (1 credit each).
  const searchSkippedGroups = useCallback(async () => {
    if (!outfit || outfitInFlight.current) return;
    const skipped = outfit.groups.filter((group) => group.status === 'skipped');
    if (!skipped.length) return;

    outfitInFlight.current = true;
    setOutfitLoading(true);
    try {
      for (const group of skipped) {
        await searchOutfitGroup(group, mode, region);
      }
    } finally {
      setOutfitLoading(false);
      outfitInFlight.current = false;
    }
  }, [outfit, mode, region, searchOutfitGroup]);

  const handleSearch = useCallback(() => {
    if (searchType === 'outfit') {
      void runOutfit();
    } else {
      runSearch();
    }
  }, [searchType, runOutfit, runSearch]);

  const handleRetryCurrent = useCallback(() => {
    if (searchType === 'outfit') {
      void runOutfit();
    } else {
      handleRetry();
    }
  }, [searchType, runOutfit, handleRetry]);

  const products = result?.products || [];

  const chips = useMemo(
    () => buildChips(result?.marketplace_counts, result?.total_results, result?.indian_results),
    [result]
  );

  const filteredProducts = useMemo(() => {
    if (activeChip === 'All') return products;
    if (activeChip === 'Other Stores') {
      return products.filter((p) => !p.is_indian_marketplace);
    }
    return products.filter((p) => p.source === activeChip);
  }, [products, activeChip]);

  const emptyMessage = useMemo(() => {
    if (!result) {
      return 'Add a photo or paste an image URL in the capture panel, then press Search this image.';
    }
    if (activeChip !== 'All' && filteredProducts.length === 0) {
      return MODE_EMPTY_MESSAGES.indian_only;
    }
    if (result.total_results === 0) return MODE_EMPTY_MESSAGES[mode];
    return 'No products found in this filter. Choose another marketplace.';
  }, [activeChip, filteredProducts.length, mode, result]);

  const searchDisabled = loading || outfitLoading;
  const isOutfit = searchType === 'outfit';
  const backendUp = Boolean(health);

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* App bar */}
      <header className="sticky top-0 z-30 border-b border-black/50 bg-ink text-white">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to="/"
            title="Back to the home page"
            className="flex min-w-0 items-center gap-2.5"
          >
            <LogoMark size={22} className="shrink-0 text-white" />
            <div className="flex min-w-0 items-baseline gap-3">
              <span className="text-[15px] font-bold tracking-tight">Find Your Fashion</span>
              <span className="hidden truncate text-[11px] text-white/45 md:inline">
                Visual product search for Indian marketplaces
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] sm:inline-flex ${
                backendUp
                  ? 'border-white/15 bg-white/5 text-white/70'
                  : 'border-white/20 bg-white/10 text-amber-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendUp ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {backendUp ? 'Backend connected' : 'Backend unreachable'}
            </span>

            <label className="flex items-center gap-2 text-[12px] text-white/50">
              <Globe2 size={14} className="hidden sm:block" aria-hidden="true" />
              <span className="hidden sm:inline">Region</span>
              <select
                value={region}
                onChange={(event) => setRegion(event.target.value)}
                aria-label="Search region"
                className="rounded-md border border-white/15 bg-white/10 px-2 py-1.5 text-[13px] font-medium text-white outline-none transition hover:bg-white/15 focus-visible:outline-signal"
              >
                {REGIONS.map((item) => (
                  <option key={item.value} value={item.value} className="text-ink">
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        <div className="grid items-start gap-5 lg:grid-cols-[356px_minmax(0,1fr)]">
          {/* Capture rail */}
          <div className="flex flex-col gap-4">
            <ImageUploader
              file={file}
              previewUrl={previewUrl}
              urlInput={urlInput}
              searchType={searchType}
              onSearchType={setSearchType}
              onUrlInput={handleUrl}
              onFile={handleFile}
              onRemove={handleRemove}
              onSearch={handleSearch}
              loading={searchDisabled}
              maxResults={health?.max_results ?? null}
              outfitUnavailable={detectionDown}
            />

            <section className="rounded-lg border border-line bg-white p-4">
              <h2 className="mb-2.5 text-[13px] font-semibold text-ink/70">Search mode</h2>
              <div className="flex flex-col gap-1.5">
                {MODES.map((item) => {
                  const active = mode === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setMode(item.value)}
                      aria-pressed={active}
                      className={`flex min-h-[44px] items-center gap-2.5 rounded-md border px-3 py-2.5 text-left text-[13px] transition ${
                        active
                          ? 'border-ink bg-ink font-semibold text-white'
                          : 'border-line bg-white text-ink/70 hover:border-line-strong'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          active ? 'bg-signal' : 'bg-line-strong'
                        }`}
                      />
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-ink/45">
                India-first ordering is a preference, not a guarantee that every result is an
                Indian listing.
              </p>
            </section>

            {health && !health.image_hosting_configured && (
              <div className="flex gap-2 rounded-lg border border-warn/20 bg-warn-tint px-3 py-2.5 text-[12px] leading-relaxed text-warn">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  Image hosting (Cloudinary) is not configured, so local photo search will fail
                  until <code className="font-semibold">CLOUDINARY_*</code> keys are set. You can
                  still search with a public image URL.
                </span>
              </div>
            )}

            {health && !health.credentials_configured && (
              <div className="flex gap-2 rounded-lg border border-danger/20 bg-danger-tint px-3 py-2.5 text-[12px] leading-relaxed text-danger">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  No search API key configured. Add it to <code className="font-semibold">.env</code>{' '}
                  and restart the backend.
                </span>
              </div>
            )}

            {isOutfit && !detectionReady && (
              <div className="flex gap-2 rounded-lg border border-warn/20 bg-warn-tint px-3 py-2.5 text-[12px] leading-relaxed text-warn">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  {detectHealth === null ? (
                    <>
                      Checking the outfit-detection service — it can take about a minute to wake
                      up on first use. Single-product search works right away.
                    </>
                  ) : detectionDown && detectHealth.object_detection !== 'unreachable' ? (
                    <>
                      Outfit detection is unavailable ({detectHealth.object_detection}) on the
                      detection service. Single-product search works here.
                    </>
                  ) : (
                    <>
                      The outfit-detection service is unreachable right now. Single-product search
                      works here — try the outfit tab again in a minute.
                    </>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Results column */}
          <div ref={resultsRef} className="flex min-w-0 flex-col gap-4 scroll-mt-16">
            {(isOutfit ? outfit || outfitLoading : result || loading) && (
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  {isOutfit ? (
                    <>
                      <Readout
                        label="items detected"
                        value={outfit?.detection?.total_detections ?? 0}
                      />
                      <Readout
                        label="detection time"
                        value={
                          outfit ? `${outfit.detection.detection_ms} ms` : 'running…'
                        }
                      />
                      <Readout
                        label="listings"
                        value={outfit ? outfit.groups.reduce(
                          (sum, group) => sum + (group.data?.total_results || 0),
                          0
                        ) : 0}
                      />
                    </>
                  ) : (
                    <>
                      <Readout label="results" value={result?.total_results ?? 0} />
                      <Readout
                        label="Indian listings"
                        value={result?.indian_results ?? 0}
                        tone="india"
                      />
                      <Readout
                        label="search time"
                        value={result ? `${result.search_time_ms} ms` : 'searching…'}
                      />
                      {result?.provider && (
                        <span className="text-[12px] text-ink/50">
                          via {result.provider}
                          {result.cached ? ' · served from cache' : ''}
                        </span>
                      )}
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {!isOutfit && (
                    <button
                      type="button"
                      onClick={() => setShowRaw((value) => !value)}
                      disabled={!result}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-line bg-white px-3 py-2 text-[12px] font-medium text-ink/70 transition hover:border-line-strong disabled:opacity-40 sm:px-2.5 sm:py-1.5"
                    >
                      <Braces size={14} aria-hidden="true" />
                      {showRaw ? 'Hide response' : 'Raw response'}
                    </button>
                  )}
                  <div className="flex overflow-hidden rounded-md border border-line bg-white">
                    <button
                      type="button"
                      aria-label="Grid view"
                      aria-pressed={view === 'grid'}
                      onClick={() => setView('grid')}
                      className={`min-h-[40px] px-3 py-2.5 transition sm:py-1.5 ${
                        view === 'grid' ? 'bg-ink text-white' : 'text-ink/60 hover:bg-paper'
                      }`}
                    >
                      <LayoutGrid size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label="List view"
                      aria-pressed={view === 'list'}
                      onClick={() => setView('list')}
                      className={`min-h-[40px] px-3 py-2.5 transition sm:py-1.5 ${
                        view === 'list' ? 'bg-ink text-white' : 'text-ink/60 hover:bg-paper'
                      }`}
                    >
                      <List size={15} />
                    </button>
                  </div>
                </div>
              </section>
            )}

            {showRaw && result && !isOutfit && (
              <section className="overflow-hidden rounded-lg border border-line bg-ink">
                <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2 text-[11px] text-white/50">
                  <Database size={13} aria-hidden="true" />
                  Raw provider response, credentials redacted
                </div>
                <pre className="max-h-80 overflow-auto px-4 py-3 text-[11px] leading-relaxed text-emerald-300">
                  {JSON.stringify(result.raw, null, 2)}
                </pre>
              </section>
            )}

            {result && !isOutfit && (
              <MarketplaceFilter
                chips={chips}
                active={activeChip}
                onSelect={setActiveChip}
                disabled={loading}
              />
            )}

            {error && (
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger/20 bg-danger-tint px-4 py-3">
                <p className="flex items-start gap-2 text-[13px] text-danger">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  {error}
                </p>
                <button
                  type="button"
                  onClick={handleRetryCurrent}
                  className="inline-flex items-center gap-2 rounded-md bg-danger px-3.5 py-2 text-[13px] font-semibold text-white transition hover:opacity-90"
                >
                  <RefreshCw size={14} aria-hidden="true" /> Try again
                </button>
              </section>
            )}

            {isOutfit ? (
              outfit ? (
                <OutfitResults
                  outfit={outfit}
                  view={view}
                  onRetryGroup={retryOutfitGroup}
                  onSearchSkipped={searchSkippedGroups}
                  working={outfitLoading}
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-line bg-white px-6 py-14 text-center">
                  {outfitLoading ? (
                    <>
                      <span className="h-7 w-7 animate-spin rounded-full border-2 border-line-strong border-t-signal" />
                      <p className="text-sm font-semibold">Running detection on your photo</p>
                      <p className="text-[12px] text-ink/50">
                        The first request also loads the model, which takes a few seconds.
                      </p>
                    </>
                  ) : (
                    <>
                      <ScanSearch size={28} className="text-line-strong" aria-hidden="true" />
                      <p className="text-sm font-semibold">
                        Upload a photo of an outfit, then press Detect and search outfit.
                      </p>
                      <p className="max-w-md text-[12px] leading-relaxed text-ink/50">
                        Every clothing item is cropped automatically and searched live on Google
                        Lens. Only the most confident items are searched first to keep credits
                        low.
                      </p>
                    </>
                  )}
                </div>
              )
            ) : (
              <ProductGrid
                products={filteredProducts}
                loading={loading}
                view={view}
                emptyMessage={emptyMessage}
              />
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-line bg-white py-5 text-center text-[11px] text-ink/45">
        Every listing on this page comes from a live Google Lens response — nothing is invented.
      </footer>
    </div>
  );
}
