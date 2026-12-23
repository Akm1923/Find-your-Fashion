export const CHIP_ORDER = [
  'All',
  'Amazon India',
  'Flipkart',
  'Meesho',
  'Myntra',
  'AJIO',
  'Other Stores',
];

export function buildChips(marketplaceCounts, totalResults, indianResults) {
  const counts = { All: totalResults || 0 };
  for (const name of CHIP_ORDER) {
    if (name === 'All' || name === 'Other Stores') continue;
    counts[name] = marketplaceCounts?.[name] || 0;
  }
  counts['Other Stores'] = Math.max(0, (totalResults || 0) - (indianResults || 0));
  return CHIP_ORDER.map((name) => ({ name, count: counts[name] || 0 }));
}

export default function MarketplaceFilter({ chips, active, onSelect, disabled }) {
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Filter results by marketplace"
    >
      {chips.map((chip) => {
        const isActive = active === chip.name;
        const isEmpty = chip.count === 0;
        const isIndiaChip = chip.name === 'All' || chip.name === 'Other Stores';
        return (
          <button
            key={chip.name}
            type="button"
            disabled={disabled || (isEmpty && !isActive)}
            aria-pressed={isActive}
            onClick={() => onSelect(chip.name)}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 py-2 text-[12px] font-medium transition sm:px-2.5 sm:py-1.5 ${
              isActive
                ? 'border-ink bg-ink text-white'
                : isEmpty
                  ? 'cursor-not-allowed border-line bg-paper text-ink/30'
                  : 'border-line bg-white text-ink/70 hover:border-line-strong hover:text-ink'
            }`}
          >
            {chip.name}
            <span
              className={`rounded px-1 py-0.5 text-[10px] font-semibold tabular-nums ${
                isActive
                  ? 'bg-white/15 text-white'
                  : isEmpty
                    ? 'bg-line/60 text-ink/30'
                    : isIndiaChip
                      ? 'bg-paper text-ink/50'
                      : 'bg-india-tint text-india'
              }`}
            >
              {chip.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
