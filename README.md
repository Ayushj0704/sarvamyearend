# AutoAd

**Tell it what you sell and what's coming up. Get an ad you can share, in your language.**

Built for the Sarvam Year-End Hackathon (Open Initiative track), for homepreneurs,
social sellers and solopreneurs. AutoAd turns an occasion into campaign ideas, ready-to-
share ad copy, a voiceover, image ads and a short video, without inventing prices,
discounts, claims or urgency.

## What works now

- **Landing page** at `/` with a centered-logo opening splash, a product film,
  a pinned three-step scroll walkthrough, gentle parallax, reveal motion, a marquee,
  responsive layouts and `prefers-reduced-motion` support.
  The calm, mobile-first app lives under `/projects`.
- **Projects** saved in the browser: business name, products, optional prices, tone and
  one ad language. Create, edit, view, and keep each business separate. Optional product
  page and social links can be saved; reading a public product page fills editable product
  details, which are sent with the profile as grounded context for ideas, ad copy and
  creative direction. Social links stay user-provided context. Social insights for
  Instagram, LinkedIn, X and TikTok can be typed or saved as a safe manual fallback for a
  profile link, with source labels and a 7-day freshness reminder; confirmed notes feed
  ideas, ad copy, revisions and media direction as owner-provided context. The AutoAd
  interface stays in English; the ad language choice applies to generated ads, posters
  and video text.
- **Occasion → ideas → ad**: type or record up to 30 seconds, edit the transcript, check
  an optional idea-notes playbook, get 3–5 campaign ideas with a short reason, pick one,
  and get four finished pieces: Instagram caption, WhatsApp message, video script and
  voiceover script, shown in a tabbed Creative Kit with platform previews, character
  counts and copy buttons.
- **Different-project guard**: an occasion for another business returns no ideas and
  asks the user to create a separate project.
- **Voiceover**: generate spoken audio in the project's ad language (11 languages
  supported by Sarvam Bulbul), play it, download or share the WAV, and optionally include
  it in the video ad. The audio is saved in this browser for the saved ad. Maithili is
  supported for ad text and recorded voice input through Saaras, while Maithili voiceover
  is disabled with a clear explanation.
- **Saved ads** in project history: reopen, duplicate, delete with confirmation,
  direct-edit any text piece, or ask for changes by typing or voice. Unsaved direct
  edits must be saved or discarded before applying a change request. Changes are stored
  under the same ad ID and keep the saved language, dates, occasion and idea. A saved
  ad keeps its uploaded photo, voiceover, generated video and finalized post.
- **Photo ads** from one product photo:
  - The media studio shows the uploaded photo thumbnail, a canvas preview and a video
    preview or placeholder. Photos are resized and JPEG-compressed in the browser
    before video upload to fit the 4.5 MB Vercel request limit.
  - **Image ads**: three browser-drawn 1080×1080 PNG templates: *Bold poster*,
    *Warm frame* and *Colour split*. Sarvam returns a grounded creative direction
    (headline, supporting line, closing line, palette and suggested layout) with each
    generated ad, and the browser renders it with the full ad context.
  - **Video ads**: FFmpeg composes a fast-paced 9:16 MP4 (720×1280, 25 fps, H.264 +
    optional AAC) from the photo, up to four transparent text-scene overlays, alternating
    zoom motion and an optional voiceover. The selected voiceover is included by default
    when available. Silent videos default to 8 seconds; voiceover length is clamped to
    5 to 20 seconds.
- **Complete post**: finalize the current image or video, edit the caption, add project
  handles for Instagram, WhatsApp, X and Facebook, then copy the full post text,
  download or share the media, or open a platform handoff. Generic sharing, Instagram
  and Facebook prefer the device share sheet with the actual media File attached.
  WhatsApp and X download the real PNG or MP4 and copy the caption before opening their
  share links, so the post is never text-only. Unattended direct posting needs each
  platform's API credentials and OAuth and is not configured.
- **Canva handoff**: when Canva Connect is not configured or not connected, image and
  video buttons keep the **Download for Canva** fallback: they download the finalized PNG
  or MP4 and copy the complete post text. They never redirect to the Canva homepage. With
  Canva Connect configured on the backend, **Connect Canva** starts OAuth with PKCE and
  keeps tokens in encrypted HttpOnly cookies. **Open in Canva** then opens the returned
  `edit_url` in a new tab for direct editing; if Canva fails at any step, the browser
  downloads the file and copies the caption instead.
  - Posters import as a layered PPTX with editable text boxes and an embedded product
    photo first. If PPTX import is unavailable, AutoAd uploads the PNG as an asset and
    creates a custom 1080x1080 design from it.
  - Videos upload the MP4 as a Canva asset. If `CANVA_VIDEO_TEMPLATE_ID` and a matching
    field map are configured, AutoAd creates a design from that Brand Template with
    editable text fields; otherwise it reports the asset fallback and downloads the MP4
    plus caption. Brand Templates need a Canva Pro, Teams or Enterprise plan.
- **Optional external integrations**: official social OAuth analytics and paid enrichment
  providers are not enabled because they need platform or provider apps, credentials and
  approval. The stored insight shape and API already reserve `oauth` and `provider`
  provenance so those backends can be added without changing the saved profile format.
  Canva Brand Templates/Autofill is implemented behind backend settings and covered by
  mocked tests, not live-tested against a Canva account.
- **Browser persistence**: photos, voiceovers, generated videos and finalized images
  are stored in IndexedDB for each saved ad and restored when it is reopened. Deleting
  an ad clears its stored media and finalized post metadata.
- **Sharing**: Web Share API with files where supported, and browser download as the
  fallback. Cancelling the share sheet does not download. Image, finalized image, WAV
  and MP4 files can be downloaded.
- **Optional idea notes**: an opt-in switch on New ad adds a few general creative
  prompts from 41 static JSON notes using simple keyword retrieval (top 4 with evergreen
  fallback). No vector database, no facts from other projects.
- **Honest failure handling**: clear messages for missing API key, rate limits/no
  credits, bad audio, invalid photos, oversized files, missing FFmpeg, FFmpeg timeouts
  and missing, damaged or full browser storage. API actions make one request per user
  click; there are no automatic retry loops.

## Languages

Choose one output language per project; ideas, ad text, scripts, voiceover and canvas
text follow it. Fonts load from Google Fonts (Noto Sans for Latin, plus Noto script
families for Indian languages) and are used on the browser canvas too.

| Code | Language | Voice / speech wiring |
|---|---|---|
| `en` | English | Configured; full live flow verified |
| `hi` | हिन्दी | Configured; full live flow verified |
| `bn` | বাংলা | Configured; voiceover live smoke-tested |
| `gu` | ગુજરાતી | Configured in backend prompts and speech settings |
| `kn` | ಕನ್ನಡ | Configured in backend prompts and speech settings |
| `ml` | മലയാളം | Configured in backend prompts and speech settings |
| `mr` | मराठी | Configured in backend prompts and speech settings |
| `od` | ଓଡ଼ିଆ | Configured in backend prompts and speech settings |
| `pa` | ਪੰਜਾਬੀ | Configured in backend prompts and speech settings |
| `ta` | தமிழ் | Configured in backend prompts and speech settings |
| `te` | తెలుగు | Configured in backend prompts and speech settings |
| `mai` | मैथिली | Ad text and Saaras voice input only; Bulbul voiceover disabled with a clear 422 message |

Voice languages, BCP-47 codes and persona speakers live in `backend/config.py`.
English and Hindi were verified end-to-end first (ideas, content, revision, voiceover
and transcription). Bengali received a live voiceover smoke test. The remaining
languages are wired to the same single flow and covered by unit tests; live smoke tests
for each of their voices should be run before making specific quality claims.

## Sarvam products used

| Product / model | Used for |
|---|---|
| **Saaras v4** (`saaras:v4`) | Speech to text for recorded or uploaded audio; transcript is editable |
| **Sarvam 105B** (`sarvam-105b`) | Campaign ideas, ad content and change requests, with strict JSON schemas and no retries |
| **Bulbul v4 Flash** (`bulbul:v4-flash`) | Voiceover generation as WAV |

All Sarvam calls are backend-only. The API key is read from `SARVAM_API_KEY` in `.env`
and is never sent to the browser.

## Tech stack and structure

- `frontend/` · React 19, Vite, Tailwind CSS v4, plain CSS motion, browser canvas for
  image ads. No backend logic or API keys in the frontend.
- `backend/` · Python, FastAPI, uvicorn, Pydantic, `sarvamai`, `cryptography` and `python-pptx`. Serves API routes and the
  built React app from `frontend/dist` with SPA fallback and JSON 404s for unknown
  `/api/...` routes.
- **FFmpeg + ffprobe** · used by the backend for video ads only (found on `PATH` by
  default, or set `FFMPEG_BIN` / `FFPROBE_BIN`).
- **Browser `localStorage`** · versioned keys store projects and saved ad text
  (`autoad.data.v1`), per-project social handles (`autoad.socials.v1`) and finalized
  post metadata (`autoad.final-posts.v1`).
- **Browser IndexedDB** · database `autoad-media-v1`, store `media`, keyed by
  `projectId::adId::kind` for `photo`, `voiceover`, `video` and `final-image`. It stores
  the binary media locally in the browser. A photo is uploaded to the backend only when
  the user chooses **Create video ad**. There is no login and no database server.

### Data and context limits

- Prompts receive only the saved project profile and the most recent 3 finalised ads.
- Revision prompts receive the current saved ad plus at most 2 other recent ads for
  style reference only.
- Model rules forbid inventing prices, discounts, offers, dates, quantities, product
  claims, guarantees, contact details, urgency, sales promises or engagement results.
- Optional idea notes are general brainstorming prompts only and are never treated as
  business facts.

## API routes

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/health` | Safe health check (reports whether a key is configured) |
| `POST` | `/api/generate` | Simple legacy ad-copy endpoint (not used by the main UI flow) |
| `POST` | `/api/ideas` | Different-project check + 3–5 ideas (optional `use_idea_notes`) |
| `POST` | `/api/ad-content` | Caption, WhatsApp message, video script, voiceover script and creative direction |
| `POST` | `/api/revise-ad` | Revise a saved ad and refresh creative direction from a text/voice change request |
| `POST` | `/api/link-preview` | Safely read public page metadata for an optional product link (SSRF-protected) |
| `POST` | `/api/social-preview` | Validate a social profile link, rate-limit previews, and save manual fallback insights without scraping |
| `GET` | `/api/social-insights/status` | Report which manual social insight platforms are available |
| `POST` | `/api/transcribe` | Speech to text from an audio upload |
| `POST` | `/api/voiceover` | WAV voiceover from a script and language (11 languages; Maithili returns a clear 422) |
| `POST` | `/api/video-ad` | MP4 video ad from photo, optional overlay or up to four `overlays` PNGs, and optional audio |
| `GET` | `/api/canva/status` | Report Canva configuration, connection and video template readiness |
| `POST` | `/api/canva/oauth/start` | Start Canva Connect OAuth with PKCE (or GET for a redirect flow) |
| `GET` | `/api/canva/oauth/callback` | Finish Canva OAuth, store an encrypted HttpOnly session cookie and return to the app |
| `POST` | `/api/canva/disconnect` | Clear the Canva session cookies |
| `POST` | `/api/canva/import/poster` | Import a layered PPTX poster (PNG create-design fallback) and return `edit_url` |
| `POST` | `/api/canva/import/video` | Upload an MP4 asset and optionally create a Brand Template autofill design |

## Run locally

### Requirements

- Python 3.10+ (Python 3.12 is used in the container image)
- Node.js LTS and npm
- A Sarvam API key from <https://indus.sarvam.ai/key-management>
- FFmpeg and ffprobe on `PATH` (needed for video ads; the rest of the app runs without
  FFmpeg and shows a clear message if video is requested)

### Setup

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env             # Windows: copy .env.example .env
# Put SARVAM_API_KEY=... in .env. Keep .env private; it is gitignored.
```

Canva direct editing is optional. Leave its settings blank to keep the Download for Canva
fallback. To enable it, register a Canva Connect app, set its redirect URI to
`https://your-domain/api/canva/oauth/callback`, and add `CANVA_CLIENT_ID`,
`CANVA_CLIENT_SECRET`, `CANVA_REDIRECT_URI` and a random `CANVA_TOKEN_SECRET` (16+
characters) to `.env` on the server only. For editable text inside video designs, also
set `CANVA_VIDEO_TEMPLATE_ID` and `CANVA_VIDEO_FIELD_MAP` to match your Canva Brand
Template field names. Keep `CANVA_COOKIE_SECURE=true` on HTTPS deployments.

Start the API from the repository root:

```bash
uvicorn main:app --reload
```

Start the frontend dev server in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the address Vite prints. Its `/api` proxy points at `http://127.0.0.1:8000`.
For a quick backend check: `http://127.0.0.1:8000/api/health`.

### Production build (FastAPI serves the React build)

```bash
cd frontend
npm ci
npm run build
cd ..
uvicorn main:app --host 0.0.0.0 --port 8000 --proxy-headers
```

Open `http://127.0.0.1:8000/`. The FastAPI server serves the landing page at `/`, the
dashboard at `/projects`, deep links such as `/projects/<id>/ads/<adId>`, and returns
JSON 404 for unknown `/api/...` paths.

### Docker (production image with FFmpeg)

```bash
docker build -t autoad .
docker run --rm -p 8000:8000 --env-file .env autoad
```

The image builds the frontend in a Node stage, then runs FastAPI on `python:3.12-slim`
with `ffmpeg` installed. `.env` is not copied into the image; pass it at runtime. Deploy
the container on any HTTPS-capable host; the platform's TLS terminator handles HTTPS
while uvicorn gets `--proxy-headers`. A public live URL is not included in this
repository yet.

## Tests and checks

From the repository root:

```bash
.venv\Scripts\python.exe -m unittest discover -s backend/tests   # Windows
# source .venv/bin/activate && python -m unittest discover -s backend/tests  # macOS/Linux
```

From `frontend/`:

```bash
npm test
npm run lint
npm run build
```

Verified in this working tree:

- Backend: 49 tests pass (including real FFmpeg MP4 generation, multi-scene filter,
  Maithili 422 handling, SSRF-safe link previews, creative direction grounding, mocked
  error paths, optional idea notes, validation and revision flows).
- Frontend: 88 tests pass; lint and production build pass.
- Landing hero: right-side phone mockup loops through voice capture, three idea chips and
  a finished candle poster with headline, play button and WhatsApp button, with at least
  14px text, accessible scene controls and a static final scene under reduced motion.
- Headless browser end-to-end checks passed for: landing CTA and routes, mobile
  dashboard/project/new-ad screens with the mic visible without scrolling, saved-ad
  media studio, invalid photo error, all three image templates, PNG download, Web Share
  image path, WAV/video fallback downloads, real video ad with voiceover audio,
  client-side compression of a 6.1 MB photo to under the upload limit, photo/voiceover/
  video/finalized-post restore after refresh, Canva handoffs, complete post caption and
  handles persistence, generic and platform sharing fallbacks, template mismatch
  warnings, mobile and desktop horizontal overflow checks, Hindi ad rendering, and no
  console/runtime errors.
- Live Sarvam smoke check passed (one call per action): English and Hindi ideas (English
  with optional idea notes), ad content, revision, voiceover and transcription, plus a
  different-project guard call and one added-language (Bengali) voiceover.

## Demo and submission docs

- [Demo script](docs/DEMO_SCRIPT.md) · shot-by-shot walkthrough for a 2–3 minute video.
- [Submission checklist](docs/SUBMISSION.md) · fields and links to fill in before
  submitting, plus talking points and limitations.

Live link, demo video and team names are placeholders until deployment and recording.

## Needs credentials or product decisions

- **Direct Canva editing:** requires Canva Connect API OAuth credentials, app review and
  verified design/video import endpoints. Without them the app downloads the PNG/MP4 and
  copies the caption, clearly labeled as a manual Canva upload workflow.
- **Unattended social posting:** requires developer apps, OAuth and account permissions
  for each network, plus public media hosting for Instagram. Native file sharing and
  download-plus-intent handoffs work without credentials.
- **True AI-generated poster images or generative video:** the current Sarvam models
  provide text, speech and direction, not image/video generation. AutoAd renders the
  design locally from Sarvam creative direction and does not fake a generation claim.
- **Full app-wide UI localization:** the interface remains English while the ad language
  applies to generated content. A full translation of every screen is a separate scope.
- **Maithili voiceover:** Sarvam Bulbul currently supports 11 languages and does not list
  Maithili. Maithili text ads and Saaras voice input work; voiceover is disabled clearly.

## Not included

AI image generation beyond browser templates, viral video generation, direct Canva API
integration or unattended insertion, unattended automatic posting to social platforms,
accounts/sync, brand voice training from uploaded ads, and paid analytics are
intentionally not configured. Canva and social platform handoffs download the actual
file, copy the complete post text and open the destination; the final upload or paste
stays with the user.
