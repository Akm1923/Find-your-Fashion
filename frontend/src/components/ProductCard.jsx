import { useState } from 'react';
import { ExternalLink, ImageOff, Store } from 'lucide-react';

function formatPrice(product) {
  if (product.price === null || product.price === undefined) return null;
  const currency = product.currency || '';
  const value = Number(product.price);
  if (Number.isNaN(value)) return null;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: currency ? 'currency' : 'decimal',
      currency: currency || undefined,
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency} ${value}`.trim();
  }
}

function stockLabel(product) {
  if (product.in_stock === true) return { text: 'In stock', tone: 'text-india bg-india-tint' };
  if (product.in_stock === false)
    return { text: 'Out of stock', tone: 'text-danger bg-danger-tint' };
  return null;
}

export default function ProductCard({ product, view }) {
  const [imageFailed, setImageFailed] = useState(false);
  const price = formatPrice(product);
  const stock = stockLabel(product);
  const thumbnail = product.thumbnail_url || product.image_url;
  const isIndian = product.is_indian_marketplace;
  const isList = view === 'list';

  const image = (
    <div
      className={`relative overflow-hidden bg-[#fafbfc] ${
        isList ? 'h-24 w-24 shrink-0' : 'aspect-square w-full'
      }`}
    >
      {!imageFailed && thumbnail ? (
        <img
          src={thumbnail}
          alt={product.title || 'Product'}
          loading="lazy"
          decoding="async"
          onError={() => setImageFailed(true)}
          className="h-full w-full object-contain p-1.5 transition-transform duration-200 hover:scale-105 sm:p-2"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-ink/30">
          <ImageOff size={20} />
          <span className="text-[11px]">No image</span>
        </div>
      )}
      {isIndian && (
        <span className="absolute left-2 top-2 rounded bg-india px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow-sm">
          India
        </span>
      )}
    </div>
  );

  const details = (
    <div className={`flex flex-1 flex-col gap-2 ${isList ? 'min-w-0' : ''}`}>
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink/45">
        <Store size={12} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{product.source || 'Unknown store'}</span>
        {isIndian && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-india" />}
      </span>

      <h3
        className={`line-clamp-2 text-[13px] font-medium leading-snug text-ink ${
          isList ? 'line-clamp-3' : ''
        }`}
        title={product.title}
      >
        {product.title || 'Untitled product'}
      </h3>

      <div className="mt-auto flex flex-wrap items-center gap-2">
        {price ? (
          <span className="text-[15px] font-semibold tabular-nums">{price}</span>
        ) : (
          <span className="text-[12px] text-ink/40">Price not listed</span>
        )}
        {stock && (
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${stock.tone}`}>
            {stock.text}
          </span>
        )}
      </div>

      <a
        href={product.product_url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="vf-press mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-line bg-white px-3 py-2 text-[12px] font-semibold text-ink transition hover:bg-ink hover:text-white sm:w-fit"
      >
        <ExternalLink size={13} aria-hidden="true" /> Open product
      </a>
    </div>
  );

  if (isList) {
    return (
      <article className="flex gap-4 rounded-lg border border-line bg-white p-3 transition hover:border-line-strong hover:shadow-sm">
        {image}
        {details}
      </article>
    );
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-line bg-white transition hover:border-line-strong hover:shadow-sm">
      {image}
      <div className="flex flex-1 flex-col gap-2 p-2.5 sm:p-3">{details}</div>
    </article>
  );
}
