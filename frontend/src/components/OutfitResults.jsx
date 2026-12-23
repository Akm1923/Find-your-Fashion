import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Coins,
  RefreshCw,
  ScanLine,
  Search,
  Store,
} from 'lucide-react';

import ProductCard from './ProductCard.jsx';

function formatMs(value) {
  if (value === null || value === undefined) return '—';
  return value >= 1000 ? `${(value / 1000).toFixed(1)}s` : `${value} ms`;
}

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

function Readout({ label, value, tone = 'ink' }) {
  const valueTone = tone === 'india' ? 'text-india' : 'text-ink';
  return (
    <div className="px-4 py-3">
      <p className={`text-[20px] font-semibold leading-none tabular-nums ${valueTone}`}>
        {value}
      </p>
      <p className="mt-1.5 text-[11px] text-ink/50">{label}</p>
    </div>
  );
}

/** Read-only marketplace chips built from a group's own marketplace_counts. */
function ChipRow({ counts, total }) {
  const chips = useMemo(() => {
    const entries = Object.entries(counts || {});
    return [
      { key: 'all', label: 'All', count: total },
      ...entries.map(([key, count]) => ({ key, label: key, count })),
    ].filter((chip) => chip.count > 0);
  }, [counts, total]);

  if (chips.length <= 1) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-2 py-1 text-[11px] font-medium text-ink/65"
        >
          <Store size={11} className="text-ink/35" aria-hidden="true" />
          {chip.label}
          <span className="rounded bg-paper px-1 py-0.5 text-[10px] font-semibold tabular-nums text-ink/55">
            {chip.count}
          </span>
        </span>
      ))}
    </div>
  );
}

function GroupSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="overflow-hidden rounded-lg border border-line bg-white"
        >
          <div className="vf-skeleton aspect-square w-full" />
          <div className="flex flex-col gap-2 p-3">
            <div className="vf-skeleton h-3.5 w-20 rounded" />
            <div className="vf-skeleton h-3.5 w-full rounded" />
            <div className="vf-skeleton h-3.5 w-2/3 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

function GroupBody({ group, view, onRetry }) {
  if (group.status === 'error') {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-danger/20 bg-danger-tint p-4">
        <p className="flex items-start gap-2 text-[13px] text-danger">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          {group.error || 'The search for this item failed.'}
        </p>
        <button
          type="button"
          onClick={() => onRetry(group.id)}
          className="inline-flex items-center gap-2 rounded-md bg-danger px-3.5 py-2 text-[13px] font-semibold text-white transition hover:opacity-90"
        >
          <RefreshCw size={14} aria-hidden="true" /> Try this item again
        </button>
      </div>
    );
  }

  if (group.status === 'searching' || group.status === 'idle') {
    return <GroupSkeleton />;
  }

  const data = group.data;
  const products = data?.products || [];

  if (products.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-paper p-4">
        <p className="text-[13px] font-semibold">No listings matched this item</p>
        <p className="mt-1 text-[12px] leading-relaxed text-ink/55">
          Google Lens returned no products for this crop
          {data?.indian_results === 0 ? ', and none of them were Indian stores' : ''}. A
          different photo angle usually helps.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ChipRow counts={data.marketplace_counts} total={data.total_results} />
      <div
        className={
          view === 'list'
            ? 'flex flex-col gap-3'
            : 'grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3'
        }
      >
        {products.map((product, index) => (
          <div
            key={`${product.product_url}-${index}`}
            className={view === 'list' ? '' : 'vf-card-in'}
            style={{ '--vf-delay': `${Math.min(index, 8) * 55}ms` }}
          >
            <ProductCard product={product} view={view} />
          </div>
        ))}
      </div>
      {data.indian_results === 0 && (
        <p className="text-[12px] text-ink/50">
          <AlertTriangle size={13} className="mr-1 inline text-warn" aria-hidden="true" />
          No Indian listings for this item. Switch the search mode to All marketplaces to see
          where it is sold abroad.
        </p>
      )}
    </div>
  );
}

function statusText(group) {
  switch (group.status) {
    case 'done':
      return `${group.data?.total_results ?? 0} results · ${
        group.data?.indian_results ?? 0
      } Indian`;
    case 'searching':
      return 'Searching…';
    case 'error':
      return 'Search failed';
    case 'skipped':
      return 'Not searched · saves 1 credit';
    default:
      return 'Queued';
  }
}

/**
 * Results of an outfit detection run: the annotated photo plus one
 * independently searched, collapsible group per detected clothing item.
 * Items past the credit limit stay collapsed and unsearched until asked for.
 */
export default function OutfitResults({ outfit, view, onRetryGroup, onSearchSkipped, working }) {
  const [lightbox, setLightbox] = useState(false);
  const [collapsed, setCollapsed] = useState({});

  const detection = outfit.detection;
  const groups = outfit.groups || [];

  const totals = useMemo(() => {
    let listings = 0;
    let indian = 0;
    let searched = 0;
    let failed = 0;
    let skipped = 0;
    for (const group of groups) {
      if (group.status === 'done' && group.data) {
        searched += 1;
        listings += group.data.total_results || 0;
        indian += group.data.indian_results || 0;
      } else if (group.status === 'error') {
        failed += 1;
      } else if (group.status === 'skipped') {
        skipped += 1;
      }
    }
    return { listings, indian, searched, failed, skipped };
  }, [groups]);

  const pending = groups.some(
    (group) => group.status === 'idle' || group.status === 'searching'
  );

  return (
    <section className="flex flex-col gap-4">
      {/* Detection overview */}
      <div className="overflow-hidden rounded-lg border border-line bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink/70">
            <ScanLine size={15} className="text-signal" aria-hidden="true" />
            Detected in this photo
          </h2>
          <span className="rounded-md border border-line bg-paper px-2 py-1 text-[11px] font-medium text-ink/55">
            YOLO26 · {detection.device === 'cpu' ? 'CPU' : detection.device}
          </span>
        </div>

        <div className="flex flex-col gap-5 p-4 lg:flex-row">
          <button
            type="button"
            onClick={() => setLightbox(true)}
            className="group relative w-full shrink-0 overflow-hidden rounded-lg border border-line bg-[#fbfbfc] lg:w-72"
            title="Click to enlarge"
          >
            <img
              src={detection.annotated_image}
              alt="Detected outfit"
              className="max-h-72 w-full object-contain"
            />
            <FrameCorners />
            <span className="absolute bottom-2 right-2 rounded bg-ink/70 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
              Enlarge
            </span>
          </button>

          <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
            <div className="grid grid-cols-2 divide-x divide-y divide-line overflow-hidden rounded-lg border border-line sm:grid-cols-4 sm:divide-y-0">
              <Readout label="items found" value={detection.total_detections} />
              <Readout label="detection time" value={formatMs(detection.detection_ms)} />
              <Readout label="listings found" value={totals.listings} />
              <Readout label="Indian listings" value={totals.indian} tone="india" />
            </div>

            <div className="flex flex-wrap gap-2">
              {groups.map((group) => (
                <span
                  key={group.id}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${
                    group.status === 'done'
                      ? 'border-india/25 bg-india-tint text-india'
                      : group.status === 'error'
                        ? 'border-danger/20 bg-danger-tint text-danger'
                        : group.status === 'skipped'
                          ? 'border-line bg-paper text-ink/45'
                          : 'border-signal/30 bg-signal-tint text-signal-dark'
                  }`}
                >
                  {(group.status === 'searching' || group.status === 'idle') && (
                    <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-signal/30 border-t-signal" />
                  )}
                  <span className="max-w-[10rem] truncate">{group.class_name}</span>
                  {group.status === 'done' && (
                    <span className="font-semibold tabular-nums">
                      {group.data?.total_results ?? 0}
                    </span>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Credit control: skipped items stay unsearched until asked for */}
      {totals.skipped > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white px-4 py-3">
          <p className="flex items-start gap-2 text-[13px] text-ink/70">
            <Coins size={16} className="mt-0.5 shrink-0 text-signal" aria-hidden="true" />
            <span>
              Searched the {totals.searched} most confident{' '}
              {totals.searched === 1 ? 'item' : 'items'} to save credits.{' '}
              {totals.skipped} more {totals.skipped === 1 ? 'item was' : 'items were'} detected
              but left unsearched.
            </span>
          </p>
          <button
            type="button"
            onClick={onSearchSkipped}
            disabled={working}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-ink px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-ink/90 disabled:opacity-50"
          >
            <Search size={14} aria-hidden="true" />
            Search remaining {totals.skipped} ({totals.skipped}{' '}
            {totals.skipped === 1 ? 'credit' : 'credits'})
          </button>
        </div>
      )}

      {/* One independently searched group per detected item */}
      <div className="flex flex-col gap-3">
        {groups.map((group) => {
          const isCollapsed = Boolean(collapsed[group.id]);
          const conf = Math.round((group.confidence || 0) * 100);

          return (
            <div
              key={group.id}
              className="overflow-hidden rounded-lg border border-line bg-white"
            >
              <div className="flex items-center gap-3 px-4 py-3">
                <img
                  src={group.crop}
                  alt={group.class_name}
                  className="h-11 w-11 shrink-0 rounded-md border border-line object-cover"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[13px] font-semibold">{group.class_name}</p>
                    <span className="flex items-center gap-1.5">
                      <span className="h-1 w-14 overflow-hidden rounded-full bg-line">
                        <span
                          className="block h-full rounded-full bg-ink"
                          style={{ width: `${conf}%` }}
                        />
                      </span>
                      <span className="text-[11px] tabular-nums text-ink/50">{conf}%</span>
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-[12px] ${
                      group.status === 'done'
                        ? 'text-india'
                        : group.status === 'error'
                          ? 'text-danger'
                          : group.status === 'skipped'
                            ? 'text-ink/45'
                            : 'text-signal-dark'
                    }`}
                  >
                    {statusText(group)}
                  </p>
                </div>

                {(group.status === 'searching' || group.status === 'idle') && (
                  <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-signal/30 border-t-signal" />
                )}

                {group.status === 'skipped' && (
                  <button
                    type="button"
                    onClick={() => onRetryGroup(group.id)}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-md border border-line bg-white px-3 py-2 text-[12px] font-semibold text-ink transition hover:bg-ink hover:text-white"
                  >
                    Search · 1 credit
                  </button>
                )}

                {group.status === 'error' && (
                  <button
                    type="button"
                    onClick={() => onRetryGroup(group.id)}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-md border border-line bg-white px-3 py-2 text-[12px] font-semibold text-ink transition hover:bg-ink hover:text-white"
                  >
                    Retry
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setCollapsed((prev) => ({ ...prev, [group.id]: !isCollapsed }))
                  }
                  aria-expanded={!isCollapsed}
                  aria-label={`${isCollapsed ? 'Show' : 'Hide'} results for ${group.class_name}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-ink/40 transition hover:bg-paper hover:text-ink"
                >
                  <ChevronDown
                    size={17}
                    className={`transition ${isCollapsed ? '-rotate-90' : ''}`}
                  />
                </button>
              </div>

              {!isCollapsed && group.status !== 'skipped' && (
                <div className="vf-expand border-t border-line px-4 py-4">
                  <GroupBody group={group} view={view} onRetry={onRetryGroup} />
                </div>
              )}

              {!isCollapsed && group.status === 'skipped' && (
                <div className="vf-expand border-t border-line px-4 py-4">
                  <div className="rounded-lg border border-line bg-paper p-4">
                    <p className="text-[13px] font-semibold">Left unsearched to save credits</p>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink/55">
                      Searching this item sends one Lens request, which costs 1 credit. Press
                      Search above when you want it.
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!pending && totals.searched > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-line bg-white px-4 py-3 text-[13px] text-ink/70">
          <span className="font-semibold tabular-nums">{totals.searched}</span> of{' '}
          <span className="tabular-nums">{groups.length}</span> items searched ·{' '}
          <span className="font-semibold tabular-nums">{totals.listings}</span> listings ·{' '}
          <span className="font-semibold tabular-nums text-india">{totals.indian}</span> from
          Indian stores
          {totals.failed > 0 && <> · {totals.failed} failed</>}
        </p>
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4"
          onClick={() => setLightbox(false)}
          role="presentation"
        >
          <img
            src={detection.annotated_image}
            alt="Detected outfit"
            className="max-h-full max-w-full rounded-lg object-contain"
          />
          <button
            type="button"
            className="absolute right-4 top-4 rounded-md bg-white/15 px-3 py-2 text-white transition hover:bg-white/30"
            onClick={() => setLightbox(false)}
            aria-label="Close"
          >
            ✕
          </button>
        </div>
      )}
    </section>
  );
}
