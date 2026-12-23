# Find Your Fashion

**AI-powered visual product search for Indian e-commerce — snap a photo, see where it's sold.**

![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Vite 6](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind%20CSS-4-38B2AC?logo=tailwindcss&logoColor=white)
![Serper.dev](https://img.shields.io/badge/Serper.dev-Google%20Lens-e85d04)
![YOLO26](https://img.shields.io/badge/YOLO26-outfit%20detection-111827)
![Tests](https://img.shields.io/badge/tests-41%20passed-brightgreen)

<p align="center">
  <img src="docs/screenshots/01-landing.png" alt="Find Your Fashion — landing page" width="850">
</p>

---

## What it is

**Find Your Fashion** is a full-stack SaaS-style web app that answers one question:
*"I have a photo of a product (or an outfit) — where can I buy it in India?"*

Give it any photo — a file, a drag & drop, a camera capture, or a public image URL — and it
runs the image through the **Google Lens API** (via [Serper.dev](https://serper.dev)), then
cleans, normalizes and filters the matches into a shoppable grid with Indian-marketplace
labelling (Amazon India, Flipkart, Myntra, Meesho, AJIO, Tata CLiQ, Nykaa, …).

Two search modes:

| Mode | What it does |
| --- | --- |
| **Single product** | One photo → one live Lens search → up to 10 listings, deduped and marketplace-labelled |
| **Outfit detection** | Your own trained **YOLO26** model finds every garment in a photo, crops each one, and runs a **separate live search per item** with credit-saving controls |

**Real results only.** No mock products, no static dataset, no invented prices — every card in
the UI comes from the live provider response. Missing prices say *"Price not listed"* instead
of being guessed.

### Highlights

- 🔍 **True image-to-image search** — `POST https://google.serper.dev/lens` with `gl=in`, no text-search fallback
- 👗 **Custom YOLO26 outfit detection** — 46 clothing classes, decorative classes excluded, best-box-per-class crops, annotated photo, per-item result groups
- 🇮🇳 **India-first by default** — hostname-based marketplace detection, three modes (`indian_only`, `prioritize_india`, `all`), canonical-URL dedupe, news/blog/social/stock/category URLs excluded
- 💸 **Credit-conscious by design** — 10 results per search, outfit items searched by confidence, skipped items cost nothing until you press **Search**
- 📷 **Flexible input** — drag & drop, file picker, in-app camera (live preview + shutter), native camera fallback on phones, public URL
- 🧹 **Privacy-friendly pipeline** — EXIF/GPS stripped, image compressed, temporary Cloudinary hosting deleted right after each search
- 📱 **Responsive + animated** — mobile-first layout, scroll reveals, count-up stats, `prefers-reduced-motion` respected
- 🛡️ **Hardened** — SSRF protection on URLs, API keys server-side only, provider responses redacted

---

## Quick start

### Prerequisites

- **Python 3.11+** (tested on 3.13)
- **Node.js 18+**
- A **[Serper.dev](https://serper.dev)** API key (default provider)
- A **[Cloudinary](https://cloudinary.com)** account — only needed to search *uploaded* photos through Serper (Serper needs a public image URL)
- *Optional — outfit detection:* your trained model folder (`best.pt` + `models/yolo26.py`); `torch` and `ultralytics==8.4.231` are already in `requirements.txt`

### 1. Clone and configure

```bash
git clone <your-repo-url>
cd visual-product-search

# Windows
copy .env.example .env
# macOS / Linux
cp .env.example .env
```

Fill `.env` — at minimum `SERPER_API_KEY`. See [Configuration](#configuration) for every key.

### 2. Run the backend (port 8000)

```bash
cd backend

# Windows: install the CPU build of torch first (avoids the ~2 GB CUDA wheel)
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt

python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Verify: <http://127.0.0.1:8000/api/health> → `{"status":"ok", ...}`

### 3. Run the frontend (port 5173)

```bash
cd frontend
npm install
npm run dev
```

Open **<http://localhost:5173>** — Vite proxies `/api` to the backend automatically.

---

## How to use

### Step 1 — Landing page → **Test it now**

<p align="center"><img src="docs/screenshots/01-landing.png" alt="Landing page" width="850"></p>

The marketing page explains the features, how it works, security and credits. The
**Test it now** button takes you straight to the app at **`/app`**.

### Step 2 — Add a photo

<p align="center"><img src="docs/screenshots/02-app-upload.png" alt="Upload screen" width="850"></p>

Four ways to give it an image:

1. **Drag & drop** a photo anywhere in the capture panel
2. **Browse image** — pick a file (JPEG/PNG/WEBP/GIF/BMP, up to 10 MB)
3. **Capture photo** — in-app camera with live viewfinder and shutter (on `localhost`/HTTPS).
   Over plain HTTP on a phone the browser blocks live previews, so the app automatically
   opens your **device's native camera** instead — either way, you get the photo in
   one tap
4. **Paste a public image URL**

Pick a search mode (Single product / Outfit detection) and a region, then press
**Search this image**.

### Step 3 — Live results

<p align="center"><img src="docs/screenshots/03-results.png" alt="Search results" width="850"></p>

- Header shows **results count, Indian listings, search time** and the provider
- Marketplace **filter chips** (Amazon India, Flipkart, Meesho, Myntra, AJIO, …) with counts
- **Grid / list** views, **Raw response** inspector, and an **INDIA** badge on every Indian listing
- Each card links out via **Open product** — prices only appear when the provider sends them

### Step 4 — Outfit detection (optional)

<p align="center"><img src="docs/screenshots/04-outfit.png" alt="Outfit detection" width="850"></p>

Switch the uploader to **Outfit detection** and press **Detect and search outfit**:

- The **YOLO26** model draws boxes around every garment and returns an annotated photo +
  one crop per item (shown as chips with confidence)
- The **most confident items are searched automatically** — the rest stay
  *"Not searched · saves 1 credit"* until you press **Search** or **Search remaining (N credits)**
- Results are grouped per garment, each with its own confidence, marketplace chips and grid

**The model at work** — raw YOLO26 output on two sample photos: original vs detected,
followed by the extracted garment crops the app searches one by one:

<p align="center">
  <img src="docs/screenshots/05-model-detection-1.png" alt="YOLO26 detecting glasses (81%), top (90%) and pants (77%)" width="430">
  <img src="docs/screenshots/06-model-detection-2.png" alt="YOLO26 detecting jacket (66%), pants (70%) and shoe (29%)" width="430">
</p>

**Full run with every item searched** — 4 garments detected and searched live
(40 listings, 12 Indian), grouped per item:

<p align="center"><img src="docs/screenshots/07-outfit-full-run.png" alt="Outfit results grouped by garment — 40 listings, 12 Indian" width="850"></p>

---

## Architecture

```mermaid
flowchart TB
    subgraph CLIENT["Browser — React 18 + Vite + Tailwind"]
        L["Landing page /"]
        A["Search app /app<br/>ImageUploader · OutfitResults · ProductGrid"]
        L --> A
    end

    subgraph SERVER["FastAPI backend"]
        API["/api/search/image · /api/search/url<br/>/api/detect/image · /api/health"]
        PIPE["Pipeline<br/>Pillow validate → EXIF/GPS strip → compress → SHA-256"]
        CACHE[("10-minute cache<br/>image hash + mode + country")]
        NORM["Normalize · dedupe<br/>Indian marketplace filter · cap 10"]
        YOLO["YOLO26 detector<br/>conf 0.25 · imgsz 640 · CPU/GPU<br/>best box per class → crops"]
        ERR["Error mapping<br/>429 / 401 / timeout / SSRF / bad image"]
    end

    subgraph PROVIDERS["External services"]
        SER["Serper.dev<br/>Google Lens"]
        CLO["Cloudinary<br/>temp image hosting"]
        MOD[("Trained model<br/>best.pt + models/yolo26.py")]
    end

    A -->|"photo or URL"| API
    API --> PIPE
    PIPE --> CACHE
    CACHE -->|miss| CLO
    CLO --> SER
    SER --> NORM
    NORM --> CLO
    CLO -.->|"delete after search"| DISK[/"temp image removed"/]
    NORM --> A
    A -->|"outfit photo"| YOLO
    MOD -.-> YOLO
    YOLO -->|"crops (base64)"| A
    A -->|"1 live search per crop"| API
    API --> ERR
```

### Single-product search flow

```mermaid
sequenceDiagram
    participant U as User
    participant B as Browser
    participant A as FastAPI
    participant C as Cloudinary
    participant S as Serper (Google Lens)

    U->>B: photo (file / camera / URL)
    B->>A: POST /api/search/image
    A->>A: validate · strip EXIF/GPS · compress · SHA-256
    A->>A: cache lookup (10 min)
    alt cache hit
        A-->>B: cached results (free, cached: true)
    else cache miss
        A->>C: upload temporary image
        C-->>A: public secure_url
        A->>S: POST google.serper.dev/lens (gl=in, hl=en)
        S-->>A: visual matches
        A->>C: delete temporary image
        A->>A: normalize · drop non-listings · dedupe · order by mode · cap 10
        A-->>B: products[] + marketplace counts
    end
    B-->>U: labelled product grid
```

### Outfit detection flow

```mermaid
flowchart TD
    P["Outfit photo"] --> V["Pillow pipeline<br/>same validation + EXIF strip"]
    V --> Y["YOLO26 inference (lazy-loaded, worker thread)<br/>conf=0.25 · imgsz=640 · decorative classes excluded"]
    Y --> K["Best box per class → JPEG crops<br/>+ annotated overview image"]
    K --> F["Browser receives crops (base64)"]
    F --> S["Sort by confidence"]
    S -->|"top N (OUTFIT_MAX_ITEMS)"| R["1 credit each → full search pipeline<br/>sequential, rate-limit friendly"]
    S -->|the rest| SKIP["Not searched · saves 1 credit"]
    SKIP -->|user presses Search| R
    R --> G["Grouped result cards<br/>confidence badge + marketplace chips"]
```

---

## Project structure

```text
visual-product-search/
├── README.md
├── .env.example               # all supported keys (no secrets)
├── .gitignore                 # .env, node_modules, dist, __pycache__ …
├── docs/
│   └── screenshots/           # README images (committed)
├── backend/                   # FastAPI
│   ├── main.py                # endpoints · caching · CORS · error handling
│   ├── config.py              # env configuration (MAX_RESULTS, OUTFIT_MAX_ITEMS …)
│   ├── requirements.txt
│   ├── providers/
│   │   ├── serper.py          # POST https://google.serper.dev/lens
│   │   └── serpapi.py         # optional alternative provider
│   ├── services/
│   │   ├── image_processing.py  # Pillow validation, EXIF/GPS strip, compression, hashing
│   │   ├── image_upload.py      # temporary Cloudinary hosting + cleanup
│   │   ├── object_detection.py  # YOLO26 inference (crops, annotated image)
│   │   ├── product_filter.py    # normalization, marketplace detection, dedupe, modes
│   │   ├── url_safety.py        # SSRF protection
│   │   └── errors.py            # provider error mapping
│   └── tests/
│       ├── test_*.py          # 41 unit tests
│       ├── smoke_api.py       # 8 end-to-end smoke checks (servers running)
│       ├── live_*.py          # live-provider checks (spend credits)
│       └── assets/            # fixture photos
└── frontend/                  # React 18 + Vite 6 + Tailwind 4
    ├── index.html
    ├── vite.config.js         # /api proxy → :8000
    ├── package.json
    ├── public/outfit-demo.jpg
    └── src/
        ├── main.jsx           # root router: "/" landing, "/app" app
        ├── App.jsx            # the working search app
        ├── router.jsx         # minimal pathname router (no react-router)
        ├── api.js             # API client (VITE_API_BASE aware)
        ├── index.css          # design tokens + motion utilities
        ├── pages/Landing.jsx  # marketing page
        └── components/
            ├── ImageUploader.jsx    # drag & drop · file · camera · URL
            ├── CameraCapture.jsx    # in-app camera dialog + fallbacks
            ├── OutfitResults.jsx    # annotated photo + per-item groups
            ├── ProductGrid.jsx
            ├── ProductCard.jsx
            ├── MarketplaceFilter.jsx
            ├── Logo.jsx             # brand mark (SVG)
            └── Reveal.jsx           # scroll-reveal / count-up helpers
```

> The trained YOLO26 weights stay **outside the repo** (pointed to by `YOLO_MODEL_DIR`):
> the folder contains `best.pt` and `models/yolo26.py`. The model is loaded once on the
> first detection request and is never retrained.

---

## API

| Method | Path | Body | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | – | provider, config status, `object_detection` readiness |
| `POST` | `/api/search/image` | `multipart/form-data`: `image`, `mode`, `country`, `language` | search from a local photo |
| `POST` | `/api/search/url` | JSON: `{url, mode, country, language}` | search from a public image URL |
| `POST` | `/api/detect/image` | `multipart/form-data`: `image` | YOLO26 outfit detection → annotated image + crops |

`mode`: `indian_only` · `prioritize_india` (default) · `all`

Example response:

```json
{
  "success": true,
  "provider": "serper",
  "mode": "prioritize_india",
  "search_time_ms": 812,
  "total_results": 34,
  "indian_results": 11,
  "marketplace_counts": { "Amazon India": 5, "Flipkart": 4, "Myntra": 2 },
  "products": [
    {
      "title": "…",
      "source": "Flipkart",
      "product_url": "https://www.flipkart.com/…",
      "image_url": "…",
      "price": null,
      "currency": "INR",
      "in_stock": null,
      "is_indian_marketplace": true
    }
  ],
  "cached": false,
  "raw": { "…": "provider response with credentials redacted" }
}
```

Every count and timing is computed per request. Missing fields stay `null` — nothing is invented.

---

## Configuration

Copy `.env.example` → `.env` at the project root:

| Key | Default | What it does |
| --- | --- | --- |
| `SEARCH_PROVIDER` | `serper` | `serper` or `serpapi` |
| `SERPER_API_KEY` | – | [serper.dev](https://serper.dev) key (required for default setup) |
| `SERPAPI_KEY` | – | alternative provider |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | – | temporary hosting for local photos (Serper needs a URL) |
| `DEFAULT_COUNTRY` / `DEFAULT_LANGUAGE` | `in` / `en` | sent to the provider (`gl` / `hl`) |
| `MAX_RESULTS` | `10` | listings kept per search (credit cap) |
| `OUTFIT_MAX_ITEMS` | `6` | outfit items searched automatically; `0` = search all |
| `REQUEST_TIMEOUT` | `60` | provider timeout in seconds |
| `YOLO_MODEL_DIR` | – | folder with `best.pt` + `models/yolo26.py` |
| `YOLO_EXCLUDED_CLASSES` | decoration classes | comma-separated override of ignored classes |

**Minimum configuration**

| Goal | Required keys |
| --- | --- |
| Search a public image URL | `SERPER_API_KEY` |
| Search an uploaded / captured photo (Serper) | above + `CLOUDINARY_*` |
| Search an uploaded photo (SerpApi) | `SERPAPI_KEY` only |

Secrets are read server-side only — never sent to the browser, never logged, never returned
by an API response. `.env` is git-ignored; only `.env.example` is committed.

### Credit model

- **1 credit = 1 live Lens request** (cache hits are free)
- Each search returns at most **`MAX_RESULTS` (10)** listings
- An outfit photo costs **1 credit per searched item** — detection itself is local and free,
  and skipped items cost **0** until you press their Search button
- Repeats of the same photo + mode within **10 minutes** are served from cache at no cost
- Empty responses are *not* cached, so a transient blank result can be retried

---

## Testing

```bash
cd backend
python -m pytest tests -q          # unit tests
python tests/smoke_api.py          # needs both servers running

# live checks (spend Serper credits)
python tests/live_search_test.py
python tests/live_india_test.py
python tests/live_upload_test.py
python tests/live_detect_test.py

cd ../frontend
npm run build                      # production build check
```

| Check | Result |
| --- | --- |
| Unit tests (filter, dedupe, modes, SSRF, signatures, detection service, credit config) | **41 passed** |
| Smoke tests (health, frontend, search, validation, SSRF, unknown mode) | **8/8 passed** |
| Local photo end-to-end (Pillow → Cloudinary → Serper → cleanup) | pass, temp image deleted |
| Outfit detection (CPU) | ~120 ms warm, model loads once |
| Production build | clean (1588 modules) |

---

## Deployment

Everything lives in this one folder — push it as-is and deploy the two halves separately.

### Frontend (static)

```bash
cd frontend
npm run build          # → frontend/dist/
```

Deploy `dist/` to **Vercel · Netlify · Cloudflare Pages · GitHub Pages** and set the build-time
env var:

```env
VITE_API_BASE=https://your-api-domain.com/api
```

### Backend

Any Python host (**Render · Railway · Fly.io · PythonAnywhere · a VPS**):

```bash
cd backend
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port $PORT
```

- Put every `.env` value in the host's environment/secrets dashboard
- Health check endpoint: `GET /api/health`
- **Model folder:** the weights are not in the repo — mount them and set `YOLO_MODEL_DIR`.
  Without them search still works; `/api/health` reports `object_detection: missing_model`
- **CORS:** `backend/main.py` currently allows `*` for easy local dev — before going live,
  restrict `allow_origins` to your frontend origin
- **Camera:** live camera preview requires **HTTPS** (the platforms above provide it).
  On plain HTTP the app falls back to the phone's native camera automatically

### Publish to GitHub

```bash
git init
git add .
git commit -m "Find Your Fashion — AI visual product search"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

`.env` is ignored by git, so **your API keys never leave your machine**.

---

## Security & privacy

- **Keys stay server-side** — `.env` is git-ignored, and provider responses are redacted
  before they can reach a client or a log line
- **SSRF protection** — URL input accepts only public `http(s)` hosts; localhost and
  private ranges are rejected with `400` before any outbound request
- **Photos are ephemeral** — EXIF (including GPS) is stripped and the image is re-encoded
  before use; uploaded photos live in a private Cloudinary folder for the length of one
  search and are deleted immediately after
- **No accounts, no tracking, no stored photos** on the client side

## Known limitations

- **Serper Lens rarely returns prices** — the response schema carries title/source/link/
  image. Cards show *"Price not listed"* when absent; prices are never parsed from titles
- **Coverage varies by image** — Indian-marketplace counts depend on what Google Lens
  actually matches. A generic stock photo can legitimately return 0 Indian listings;
  nothing is padded to fill the grid
- **`gl=in` is a preference, not a guarantee** — the strict option is the
  *Indian marketplaces only* mode
- **Serper needs a public image URL**, hence the Cloudinary step for local photos
  (SerpApi accepts direct uploads instead)
- The SerpApi `type=products` endpoint is discontinued — this app uses `visual_matches` only

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18 · Vite 6 · Tailwind CSS 4 · lucide-react |
| Backend | FastAPI · Uvicorn · httpx · Pillow |
| Search provider | Serper.dev (Google Lens), optional SerpApi |
| Image hosting | Cloudinary (temporary, auto-deleted) |
| Detection | YOLO26 (your trained weights) · ultralytics 8.4.231 · torch (CPU/CUDA) |
| Tests | pytest (41) · smoke suite (8) · live provider checks |
