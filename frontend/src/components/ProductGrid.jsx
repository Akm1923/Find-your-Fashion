import ProductCard from './ProductCard.jsx';

function SkeletonCard({ view }) {
  if (view === 'list') {
    return (
      <div className="flex gap-4 rounded-lg border border-line bg-white p-3">
        <div className="vf-skeleton h-24 w-24 shrink-0 rounded-md" />
        <div className="flex flex-1 flex-col gap-3 py-1">
          <div className="vf-skeleton h-3.5 w-24 rounded" />
          <div className="vf-skeleton h-3.5 w-4/5 rounded" />
          <div className="vf-skeleton h-3.5 w-1/3 rounded" />
          <div className="vf-skeleton mt-auto h-7 w-28 rounded-md" />
        </div>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-white">
      <div className="vf-skeleton aspect-square w-full" />
      <div className="flex flex-col gap-2 p-3">
        <div className="vf-skeleton h-3.5 w-20 rounded" />
        <div className="vf-skeleton h-3.5 w-full rounded" />
        <div className="vf-skeleton h-3.5 w-2/3 rounded" />
        <div className="vf-skeleton mt-1 h-3.5 w-24 rounded" />
        <div className="vf-skeleton mt-1 h-7 w-28 rounded-md" />
      </div>
    </div>
  );
}

export default function ProductGrid({ products, loading, view, emptyMessage }) {
  if (loading) {
    return (
      <div
        className={
          view === 'list'
            ? 'flex flex-col gap-3'
            : 'grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4'
        }
      >
        {Array.from({ length: view === 'list' ? 5 : 8 }).map((_, index) => (
          <SkeletonCard key={index} view={view} />
        ))}
      </div>
    );
  }

  if (!products.length) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-line bg-white px-6 py-14 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-paper text-ink/40">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
        </div>
        <p className="max-w-md text-[13px] leading-relaxed text-ink/60">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div
      className={
        view === 'list'
          ? 'flex flex-col gap-3'
          : 'grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4'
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
  );
}
