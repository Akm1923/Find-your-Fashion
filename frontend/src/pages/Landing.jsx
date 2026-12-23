import { useState } from 'react';
import {
  ArrowRight,
  Braces,
  Camera,
  Check,
  CloudUpload,
  Cpu,
  Database,
  Globe2,
  Layers,
  Lock,
  Menu,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  X,
  Zap,
} from 'lucide-react';

import Reveal, { CountUp } from '../components/Reveal.jsx';
import LogoMark from '../components/Logo.jsx';
import { Link } from '../router.jsx';

const NAV_LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#how', label: 'How it works' },
  { href: '#security', label: 'Security' },
  { href: '#about', label: 'About' },
];

const MARKETPLACES = [
  'Amazon India',
  'Flipkart',
  'Myntra',
  'Meesho',
  'AJIO',
  'IndiaMART',
  'JioMart',
  'Nykaa',
];

const STATS = [
  { count: 41, label: 'automated tests passing' },
  { count: 10, label: 'listings per search' },
  { value: '~150 ms', label: 'outfit detection, warm' },
  { value: '1 credit', label: 'per live search · cache free' },
];

const FEATURES = [
  {
    icon: ScanSearch,
    title: 'Image-to-image search',
    body: 'Every photo goes straight to Google Lens. Upload, drag-and-drop, use the camera, or paste a public URL — four ways in, one live result set.',
  },
  {
    icon: Layers,
    title: 'Outfit detection (YOLO26)',
    body: 'A custom-trained YOLO26 model finds each garment in a photo, crops the best box per class, and searches every item separately — jacket, pants, shoes and all.',
  },
  {
    icon: Globe2,
    title: 'India-first results',
    body: 'Hostname-aware marketplace detection labels Amazon India, Flipkart, Myntra, Meesho and AJIO listings, with three modes from Indian-only to all marketplaces.',
  },
  {
    icon: Sparkles,
    title: 'Real results only',
    body: 'No mock data, no text-search fallback, no invented prices or stock. Every card on screen maps to a live provider response you can expand and inspect.',
  },
  {
    icon: Zap,
    title: 'Credit-smart by design',
    body: 'Ten listings per search, a 10-minute cache for free repeats, and outfit items you choose to search — skipped items cost nothing until you press the button.',
  },
  {
    icon: Braces,
    title: 'Transparent by default',
    body: 'Search time, marketplace counts, cache status and the redacted raw provider payload are all one click away. Nothing is hidden behind the UI.',
  },
];

const STEPS = [
  {
    n: '01',
    icon: Camera,
    title: 'Add a photo',
    body: 'Drop a product shot, capture one with the camera, or paste an image URL. Photos are stripped of EXIF/GPS and compressed first.',
  },
  {
    n: '02',
    icon: Cpu,
    title: 'Detect the outfit',
    body: 'In outfit mode the YOLO26 model boxes every clothing item locally on your machine and crops each one — free, no credits used.',
  },
  {
    n: '03',
    icon: Store,
    title: 'Search live',
    body: 'Each crop is sent to Google Lens. Results are filtered, deduped and labelled by Indian marketplace — one credit per item searched.',
  },
  {
    n: '04',
    icon: ArrowRight,
    title: 'Open on the store',
    body: 'Click straight through to the real listing on Flipkart, Myntra, Amazon India or wherever it is sold. Find Your Fashion never handles checkout.',
  },
];

const SECURITY = [
  {
    icon: Lock,
    title: 'Keys never leave the server',
    body: 'Serper and Cloudinary credentials live only in a git-ignored .env. They are never sent to the browser, never logged, and are redacted from every raw response.',
  },
  {
    icon: Trash2,
    title: 'Photos are cleaned and deleted',
    body: 'EXIF metadata including GPS is stripped, images are compressed, then hosted temporarily on Cloudinary — and destroyed automatically right after the search.',
  },
  {
    icon: ShieldCheck,
    title: 'SSRF and input hardening',
    body: 'Local and private-network URLs are blocked, files are validated with Pillow, oversized uploads are rejected, and search modes are strictly allow-listed.',
  },
  {
    icon: Database,
    title: 'Least data, least trust',
    body: 'No accounts, no tracking, no stored photos. Responses keep only the normalized product schema; provider payloads are redacted before they reach the client.',
  },
];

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

function SectionHeading({ eyebrow, title, body }) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-signal">{eyebrow}</p>
      <h2 className="mt-3 text-[26px] font-bold leading-tight tracking-tight sm:text-[34px]">
        {title}
      </h2>
      {body && <p className="mt-3 text-[15px] leading-relaxed text-ink/60">{body}</p>}
    </Reveal>
  );
}

function HeroMock() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_24px_60px_-32px_rgba(20,22,26,0.35)]">
      {/* browser chrome */}
      <div className="flex items-center gap-2 border-b border-line bg-[#fbfbfc] px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
        <span className="ml-2 truncate rounded bg-paper px-3 py-1 text-[11px] text-ink/50">
          findyourfashion.app / outfit detection
        </span>
      </div>

      <div className="grid gap-4 p-4 sm:grid-cols-[150px_minmax(0,1fr)]">
        {/* input photo with viewfinder corners */}
        <div className="relative overflow-hidden rounded-lg border border-line bg-[#fbfbfc]">
          <img
            src="/outfit-demo.jpg"
            alt="Outfit photo being analysed"
            className="h-40 w-full object-cover object-top sm:h-full"
          />
          <FrameCorners />
          <span className="absolute bottom-2 left-2 rounded bg-ink/75 px-2 py-0.5 text-[10px] font-semibold text-white">
            4 items detected
          </span>
        </div>

        {/* detection + results mock */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { name: 'jacket', conf: 66 },
              { name: 'pants', conf: 56 },
              { name: 'top', conf: 40 },
              { name: 'shoe', conf: 28 },
            ].map((item) => (
              <span
                key={item.name}
                className="rounded border border-line bg-white px-2 py-1 text-[11px] font-medium text-ink/70"
              >
                {item.name} <span className="tabular-nums text-ink/40">{item.conf}%</span>
              </span>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="overflow-hidden rounded-md border border-line bg-white"
              >
                <div className="vf-skeleton aspect-square w-full" />
                <div className="flex flex-col gap-1 p-2">
                  <div className="vf-skeleton h-2.5 w-12 rounded" />
                  <div className="vf-skeleton h-2.5 w-full rounded" />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-auto flex items-center justify-between gap-2 rounded-md border border-line bg-[#fbfbfc] px-3 py-2 text-[11px]">
            <span className="flex items-center gap-1.5 text-ink/55">
              <span className="h-1.5 w-1.5 rounded-full bg-india" />
              Amazon India · Flipkart · Myntra
            </span>
            <span className="font-semibold tabular-nums text-ink">10 results</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* ── Nav ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <a href="/" className="flex items-center gap-2.5">
            <LogoMark size={26} className="text-ink" />
            <span className="text-[16px] font-bold tracking-tight">Find Your Fashion</span>
          </a>

          <nav className="hidden items-center gap-7 text-[13px] font-medium text-ink/60 md:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="transition hover:text-ink"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/app"
              className="vf-press inline-flex items-center gap-1.5 rounded-md bg-signal px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-signal-dark"
            >
              Test it now <ArrowRight size={14} aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              className="vf-press inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-white text-ink/70 md:hidden"
            >
              {menuOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <nav className="border-t border-line bg-paper px-5 pb-4 pt-2 md:hidden">
            {NAV_LINKS.map((link, index) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                style={{ '--vf-delay': `${index * 50}ms` }}
                className="vf-enter block rounded-md px-3 py-3 text-[14px] font-medium text-ink/70 transition hover:bg-white hover:text-ink"
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      {/* ── Hero ────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-14 sm:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p
              className="vf-enter inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-medium text-ink/60"
            >
              <span className="vf-pulse h-1.5 w-1.5 rounded-full bg-signal" />
              Google Lens · YOLO26 outfit detection · Indian marketplaces
            </p>

            <h1
              style={{ '--vf-delay': '80ms' }}
              className="vf-enter mt-5 text-[34px] font-bold leading-[1.05] tracking-tight sm:text-[54px]"
            >
              Snap a photo.
              <br />
              Find where it&rsquo;s{' '}
              <span className="text-signal">sold in India</span>.
            </h1>

            <p
              style={{ '--vf-delay': '160ms' }}
              className="vf-enter mt-5 max-w-xl text-[15px] leading-relaxed text-ink/60 sm:text-[16px]"
            >
              Find Your Fashion runs your photo through Google Lens, detects every garment in an
              outfit with a custom YOLO26 model, and surfaces live listings from Amazon India,
              Flipkart, Myntra, Meesho and AJIO. Real results only — nothing is invented.
            </p>

            <div
              style={{ '--vf-delay': '240ms' }}
              className="vf-enter mt-7 flex flex-wrap items-center gap-3"
            >
              <Link
                to="/app"
                className="vf-press group inline-flex items-center gap-2 rounded-md bg-signal px-6 py-3.5 text-[15px] font-semibold text-white shadow-sm transition hover:bg-signal-dark"
              >
                Test it now
                <ArrowRight
                  size={16}
                  aria-hidden="true"
                  className="transition-transform group-hover:translate-x-1"
                />
              </Link>
              <a
                href="#how"
                className="vf-press inline-flex items-center gap-2 rounded-md border border-line bg-white px-6 py-3.5 text-[15px] font-medium text-ink transition hover:border-line-strong"
              >
                How it works
              </a>
            </div>

            <p
              style={{ '--vf-delay': '320ms' }}
              className="vf-enter mt-4 text-[12px] leading-relaxed text-ink/45"
            >
              No account, no tracking, no stored photos · every search = 1 credit · repeats
              within 10 minutes are cached and free
            </p>
          </div>

          <div style={{ '--vf-delay': '200ms' }} className="vf-enter">
            <HeroMock />
          </div>
        </div>
      </section>

      {/* ── Marketplace strip ───────────────────────────── */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-5 py-5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/40">
            Results labelled from
          </span>
          {MARKETPLACES.map((name) => (
            <span key={name} className="text-[13px] font-semibold text-ink/55">
              {name}
            </span>
          ))}
        </div>
      </section>

      {/* ── Stats ───────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
          {STATS.map((stat) => (
            <Reveal
              key={stat.label}
              className="bg-white px-5 py-6 text-center"
              delay={STATS.indexOf(stat) * 90}
            >
              <p className="text-[26px] font-bold tabular-nums tracking-tight">
                {stat.count !== undefined ? <CountUp value={stat.count} /> : stat.value}
              </p>
              <p className="mt-1 text-[12px] text-ink/50">{stat.label}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── Features ────────────────────────────────────── */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-14">
        <SectionHeading
          eyebrow="Features"
          title="Everything a visual search product should be"
          body="Built as a complete SaaS app — four capture modes, live provider results, and controls that respect your credits."
        />

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <Reveal
                key={feature.title}
                delay={(index % 3) * 90}
                className="vf-lift flex flex-col gap-3 rounded-xl border border-line bg-white p-5 hover:border-line-strong"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-signal-tint text-signal">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <h3 className="text-[15px] font-semibold">{feature.title}</h3>
                <p className="text-[13px] leading-relaxed text-ink/60">{feature.body}</p>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* ── How it works ────────────────────────────────── */}
      <section id="how" className="scroll-mt-20 border-y border-line bg-white py-14">
        <div className="mx-auto max-w-6xl px-5">
          <SectionHeading
            eyebrow="How it works"
            title="Four steps from photo to product page"
            body="One flow, end to end — detection runs locally, searching runs live."
          />

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <Reveal
                  key={step.n}
                  delay={index * 90}
                  className="flex flex-col gap-3 rounded-xl border border-line bg-paper p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold tabular-nums text-signal">{step.n}</span>
                    <Icon size={18} className="text-ink/35" aria-hidden="true" />
                  </div>
                  <h3 className="text-[15px] font-semibold">{step.title}</h3>
                  <p className="text-[13px] leading-relaxed text-ink/60">{step.body}</p>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Security ────────────────────────────────────── */}
      <section id="security" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-14">
        <SectionHeading
          eyebrow="Security"
          title="Secure by default, private by design"
          body="A search app only works if you can trust it with your photos and your keys. Here is exactly how Find Your Fashion earns that."
        />

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {SECURITY.map((item, index) => {
            const Icon = item.icon;
            return (
              <Reveal
                key={item.title}
                delay={(index % 2) * 90}
                className="flex gap-4 rounded-xl border border-line bg-white p-5"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-india-tint text-india">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold">{item.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink/60">{item.body}</p>
                </div>
              </Reveal>
            );
          })}
        </div>

        <ul className="mx-auto mt-8 grid max-w-4xl gap-2.5 sm:grid-cols-2">
          {[
            'No mock data, no text-search fallback',
            'Prices and stock are never invented',
            'News, blog, social and stock-photo URLs excluded',
            'Temporary uploads destroyed after every search',
            'Raw provider payloads redacted before display',
            'Unit, smoke and live end-to-end tests in CI-ready scripts',
          ].map((point) => (
            <li key={point} className="flex items-start gap-2 text-[13px] text-ink/65">
              <Check size={15} className="mt-0.5 shrink-0 text-india" aria-hidden="true" />
              {point}
            </li>
          ))}
        </ul>
      </section>

      {/* ── About ───────────────────────────────────────── */}
      <section id="about" className="scroll-mt-20 border-y border-line bg-white py-14">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[1fr_1.1fr]">
          <Reveal>
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-signal">
              About
            </p>
            <h2 className="mt-3 text-[28px] font-bold leading-tight tracking-tight">
              What Find Your Fashion is
            </h2>
            <p className="mt-4 text-[14px] leading-relaxed text-ink/60">
              Find Your Fashion is an open, end-to-end visual product search app built for Indian
              e-commerce. Point it at any photo — a product shot or a full outfit — and it
              tells you where the same thing is actually sold, on which marketplace, at what
              listed price when the store publishes one.
            </p>
            <p className="mt-3 text-[14px] leading-relaxed text-ink/60">
              It was built the way a real SaaS product is: normalized data, strict input
              validation, credential hygiene, predictable credit usage, and a test suite
              (41 unit tests + 8 smoke checks + live end-to-end scripts) that has to pass
              before anything ships.
            </p>
          </Reveal>

          <Reveal delay={120} className="rounded-xl border border-line bg-paper p-5">
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-ink/45">
              Built with
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                ['Frontend', 'React · Vite · Tailwind CSS'],
                ['Backend', 'FastAPI · Python 3.13'],
                ['Search', 'Serper.dev Google Lens (SerpApi optional)'],
                ['Hosting', 'Cloudinary signed uploads, auto-destroy'],
                ['Detection', 'Custom YOLO26 · ultralytics · torch CPU'],
                ['Tests', 'pytest · smoke · live scripts'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-line bg-white px-3.5 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink/40">
                    {label}
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-ink/75">{value}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 flex items-start gap-2 text-[12px] leading-relaxed text-ink/50">
              <CloudUpload size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              Local photos never persist: EXIF stripped, compressed, hosted temporarily and
              deleted right after the search completes.
            </p>
          </Reveal>
        </div>
      </section>

      {/* ── CTA ─────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <Reveal className="overflow-hidden rounded-2xl bg-ink px-6 py-12 text-center text-white sm:px-10">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-signal">
            Ready?
          </p>
          <h2 className="mx-auto mt-3 max-w-2xl text-[26px] font-bold leading-tight tracking-tight sm:text-[38px]">
            Test it now with a photo of your own
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-[14px] leading-relaxed text-white/60">
            One search costs one credit and returns up to 10 live listings. Repeat searches
            within 10 minutes hit the cache and cost nothing.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/app"
              className="vf-press group inline-flex items-center gap-2 rounded-md bg-signal px-7 py-3.5 text-[15px] font-semibold text-white transition hover:bg-signal-dark"
            >
              Test it now
              <ArrowRight
                size={16}
                aria-hidden="true"
                className="transition-transform group-hover:translate-x-1"
              />
            </Link>
            <a
              href="#features"
              className="vf-press inline-flex items-center gap-2 rounded-md border border-white/20 px-7 py-3.5 text-[15px] font-medium text-white/85 transition hover:bg-white/10"
            >
              Explore features
            </a>
          </div>
        </Reveal>
      </section>

      {/* ── Footer ──────────────────────────────────────── */}
      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 sm:flex-row">
          <div className="flex items-center gap-2.5">
            <LogoMark size={22} className="text-ink" />
            <span className="text-[14px] font-bold">Find Your Fashion</span>
            <span className="hidden text-[12px] text-ink/40 sm:inline">
              · visual product search for Indian e-commerce
            </span>
          </div>

          <nav className="flex items-center gap-5 text-[12px] font-medium text-ink/55">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="transition hover:text-ink">
                {link.label}
              </a>
            ))}
            <Link to="/app" className="font-semibold text-signal transition hover:text-signal-dark">
              Test it now
            </Link>
          </nav>

          <p className="text-[11px] text-ink/40">
            Not affiliated with any marketplace · © 2026 Find Your Fashion
          </p>
        </div>
      </footer>
    </div>
  );
}
