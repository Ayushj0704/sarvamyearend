# AutoAd

**Tell it what you sell and what's coming up. Get an ad you can share, in your language.**

Built for the Sarvam Year-End Hackathon (Open Initiative track), for homepreneurs,
social sellers and solopreneurs. AutoAd turns an occasion into campaign ideas, ready-to-share
ad copy, a Sarvam voiceover, an AI-generated poster by Treg, a basic beta video and a
complete social post, without inventing prices, discounts, claims or urgency.

## What works now

- **Editorial landing page** at `/` with a warm paper palette, Instrument Serif headings,
  an interactive phone hero, a product film, persona cards for homepreneurs, social
  sellers and solopreneurs, a visible Sarvam product story, a clear AI poster and private
  media explanation, and reduced-motion support. Visible landing copy stays plain and
  readable without brackets or braces. The calm internal app lives under `/projects`.
- **Editorial internal workspace** with warm paper surfaces, forest ink, coral and sun
  accents, wide page heroes, refined project cards, a two-column project intro and form,
  a two-column saved-ad workspace and a full-width media studio. All visible UI text is
  at least 14px.
- **Projects and private workspace sync**: business name, products, optional prices,
  tone, social links and one ad language are saved per project. The browser keeps an
  instant local cache in `localStorage`; the same workspace document mirrors to Supabase
  Postgres through a signed anonymous workspace cookie. If the database is unavailable,
  local work continues and clear local-only messaging appears.
- **Optional product and social context**: a public product link can be read through
  Treg with `Read with Treg`, filling editable product details. Links are validated
  against private and loopback hosts before fetching. Social links and manual social
  insights for Instagram, LinkedIn, X and TikTok stay owner-provided context, with
  source labels and a 7-day freshness reminder. Confirmed notes feed ideas, ad copy,
  revisions and poster prompts as context. The AutoAd interface stays in English; the ad
  language choice applies to generated ads, AI poster text, beta video text and
  voiceover only. This disclaimer is visible on project and form screens.
- **Occasion to ideas to ad**: type or record up to 30 seconds, edit the transcript,
  check an optional idea-notes playbook, get 3 to 5 campaign ideas with a short reason,
  pick one, and get four finished pieces: Instagram caption, WhatsApp message, video
  script and voiceover script, shown in a tabbed Creative Kit with platform previews,
  character counts and copy buttons.
- **Different-project guard**: an occasion for another business returns no ideas and
  asks the user to create a separate project.
- **Sarvam voiceover**: generate spoken audio in the project's ad language (11 languages
  supported by Sarvam Bulbul), play it, download or share the WAV, and optionally include
  it in the beta video. The audio is saved for the saved ad. Maithili is supported for ad
  text and recorded voice input through Saaras, while Maithili voiceover is disabled with
  a clear explanation.
- **Saved ads**: reopen, duplicate, delete with confirmation, direct-edit any text piece,
  or ask for changes by typing or voice. Unsaved direct edits must be saved or discarded
  before applying a change request. Changes are stored under the same ad ID and keep the
  saved language, dates, occasion and idea. A saved ad keeps its AI poster, voiceover,
  beta video and finalized post metadata.
- **AI poster by Treg**: Treg generates the finished poster directly from the grounded ad
  copy, business profile, product notes and social context. There is no local poster
  renderer, browser-drawn template or PPTX poster output in the user-facing flow.
  - One user click sends one Treg request with a cost cap and an idempotency key. There
    are no automatic retries.
  - The primary route is `reapi.image-gen.gemini-3-pro-image`. A failed attempt can be
    retried by the user with `replicate.image-gen.nano-banana-2-1` or
    `replicate.image-gen.flux-schnell`. The backend accepts only configured routes.
  - Each route has its own server-side cost ceiling. Defaults are `$0.05` for the
    primary route, `$0.15` for the Nano Banana 2 retry route, and `$0.05` for the FLUX
    Schnell retry route. Nano Banana 2 reserves more before running, so the retry
    ceiling can be raised independently without raising every route.
  - A local prompt copy and an optional open-ChatGPT-or-Gemini fallback are available for
    manual generation. AutoAd never silently switches providers.
  - An optional business logo can be uploaded while creating or editing a project. It is
    stored with the project profile, then attached to the poster request as a temporary
    private reference image for routes that accept one. The FLUX Schnell retry route does
    not accept a logo reference, and the UI says so honestly when that route is used.
  - Poster text is requested in the project's ad language. Review spelling and offer
    details before posting, especially for languages outside English. Live poster text
    quality in English, Hindi and Maithili still needs paid Treg validation before making
    quality claims; Maithili poster text must not be shipped or promoted as verified until
    that check passes.
  - Generated posters are uploaded to a private Supabase bucket and recorded with
    provenance. If private storage is unavailable, the poster stays inline in the response
    and the UI says so. Media is never stored in a public bucket.
- **Basic beta video**: the media studio composes a 9:16 MP4 from the AI poster (and its
  optional second frame), with optional Sarvam voiceover. It is clearly labelled
  `Beta · Pre-release` and remains a basic feature under development.
- **Complete post and real media sharing**: finalize the AI poster PNG or beta MP4, edit
  the caption, add project handles for Instagram, WhatsApp, X and Facebook, then copy the
  full post text or share the actual PNG or MP4. `Post on socials` uses the Web Share API
  with the real file attached when supported. Platform buttons also try real file sharing
  first; when that is unavailable they download the real file and open the platform with
  the caption and handles ready to attach, never as a text-only link. Unattended direct
  publishing requires authorized platform API credentials or a configured Postiz
  connection and is not configured.
- **Canva handoff**: poster and video preview before any Canva login. When Canva Connect
  is not configured or not connected, the buttons keep the honest download fallback:
  they download the real PNG or MP4 and copy the full post text, and never open the Canva
  homepage. When configured, `Connect Canva` starts official Canva OAuth with PKCE on
  the configured redirect URI origin so the sign-in cookie reaches the callback, and
  keeps tokens in encrypted HttpOnly cookies. Session cookies are only marked Secure on
  HTTPS requests, so plain HTTP loopback and LAN hosts keep working locally, and the
  status endpoint is served with no-store caching so a fresh connection shows at once.
  A `Refresh Canva status` button re-checks the connection without signing in again.
  `Open in Canva` opens the returned
  `edit_url` in a new tab. AI posters upload as the image layer in a new Canva design;
  editable text inside Canva requires configured Canva Brand Templates and is not
  recreated as local PPTX. Videos upload as a Canva asset. If Canva fails at any step,
  the browser downloads the real file and copies the caption instead.
- **Honest failure handling**: clear messages for missing API keys, Treg configuration or
  cost errors, missing private storage, oversized files, invalid links, rate limits,
  missing FFmpeg and unavailable cloud sync. Paid Treg and Sarvam actions make one
  request per user click and do not auto-retry.
- **Optional idea notes**: an opt-in switch on New ad adds a few general creative
  prompts from static JSON notes using simple keyword retrieval, with evergreen fallback.
  No vector database and no facts from other projects.

## Languages

Choose one output language per project; ideas, ad text, scripts, voiceover, AI poster
prompt text and beta video scripts follow it. The app interface stays in English. Fonts
load from Google Fonts (Noto Sans for Latin, plus Noto script families for Indian
languages) for the interface.

| Code | Language | Copy, voice and poster wiring |
|---|---|---|
| `en` | English | Configured; copy and voice live-tested. Poster text needs paid Treg validation |
| `hi` | हिन्दी | Configured; copy and voice live-tested. Poster text needs paid Treg validation |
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
English and Hindi were verified earlier for copy and voice flow. Bengali received a live
voiceover smoke test. The remaining languages are wired to the same single flow and
covered by unit tests; live quality checks for each voice and for AI poster rendering in
Indian scripts should be run before making specific quality claims.

## AI providers and storage

| Provider | Used for |
|---|---|
| **Sarvam 105B** (`sarvam-105b`) | Campaign ideas, ad content, revision and creative direction, with strict JSON schemas and no retries |
| **Sarvam Saaras v4** (`saaras:v4`) | Speech to text for recorded or uploaded audio; transcript is editable |
| **Sarvam Bulbul v4 Flash** (`bulbul:v4-flash`) | Voiceover generation as WAV |
| **Treg** (`https://treg.to`) | Optional public product-page context and AI poster image generation only |
| **Supabase Postgres** | Private workspace persistence |
| **Supabase Storage** | Private `autoad-media` bucket for generated posters and media records |

Sarvam remains the only provider for copy, creative direction, language and voice. Treg
handles product/public-page context and image generation only. All provider keys and
database credentials are backend-only and live in `.env`; they are never sent to the
browser. Never use direct Gemini billing or `GEMINI_API_KEY`; poster image generation
must go through Treg.

Treg requests use `POST https://treg.to/call/{endpoint_id}` with `X-Treg-Token`,
`X-Treg-Meta`, `X-Treg-Route-Max-Cost` and `Idempotency-Key`. The route max cost header
uses the configured ceiling for the selected image route. The `Idempotency-Key` is sent
only on the POST that creates the image job. Image tasks then poll with
`GET /call/reapi.tasks.get?id=...` without that key, because reusing the creation key on
the poll conflicts with the original request. The image download validates redirect targets and
rejects private, loopback, link-local, multicast, reserved and unspecified hosts.

Generated media is uploaded to the private `autoad-media` bucket with the backend secret
key. If an older public `media` bucket exists, keep it private or unused and set
`SUPABASE_MEDIA_BUCKET=autoad-media` so no generated poster is exposed publicly.

## Tech stack and structure

- `frontend/` - React 19, Vite, Tailwind CSS v4, plain CSS motion and small utility
  modules. No backend logic or provider keys in the frontend.
- `backend/` - Python, FastAPI, uvicorn, Pydantic, `sarvamai`, `cryptography`, `httpx`
  and `psycopg`. Serves API routes and the built React app from `frontend/dist` with SPA
  fallback and JSON 404s for unknown `/api/...` routes.
- `backend/services/treg.py` - Treg HTTP client, image task polling, page context
  extraction, cost cap handling and SSRF-safe image download.
- `backend/services/ai_poster.py` - grounded poster prompt builder, configured route
  validation and private upload orchestration.
- `backend/services/supabase_storage.py` - private Supabase Storage adapter with
  short-lived signed URL support and no public bucket use.
- `backend/services/db.py` - Supabase Postgres schema and workspace, ad, job, media,
  Treg call and Canva session persistence.
- `backend/services/workspace_auth.py` - signed anonymous workspace cookie helpers.
- `backend/services/video_ad.py` - basic beta MP4 builder.
- **FFmpeg + ffprobe** - used by the backend for beta video composition only (found on
  `PATH` by default, or set `FFMPEG_BIN` / `FFPROBE_BIN`).
- **Browser `localStorage`** - versioned local cache for projects and saved ad text
  (`autoad.data.v1`), per-project social handles (`autoad.socials.v1`) and finalized
  post metadata (`autoad.final-posts.v1`). Cloud sync mirrors the workspace when
  Supabase is configured and falls back to local-only when unavailable.
- **Browser IndexedDB** - database `autoad-media-v1`, store `media`, keyed by
  `projectId::adId::kind` for `ai-poster`, `voiceover`, `beta-video` and `final-image`.
  It stores media locally for instant reopen and offline use; the backend also records
  generated poster media in private Supabase storage.

### Data and context limits

- Prompts receive only the saved project profile and the most recent 3 finalized ads.
- Revision prompts receive the current saved ad plus at most 2 other recent ads for
  style reference only.
- Model rules forbid inventing prices, discounts, offers, dates, quantities, product
  claims, guarantees, contact details, urgency, sales promises or engagement results.
- Optional idea notes are general brainstorming prompts only and are never treated as
  business facts.
- AI poster prompts pass only the project details, chosen ad copy, palette/layout and
  confirmed notes the user already sees. Treg context extraction is optional and
  user-triggered.

## API routes

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/health` | Safe health check (reports whether provider keys are configured) |
| `POST` | `/api/generate` | Simple legacy ad-copy endpoint (not used by the main UI flow) |
| `POST` | `/api/ideas` | Different-project check and 3 to 5 ideas (optional `use_idea_notes`) |
| `POST` | `/api/ad-content` | Caption, WhatsApp message, video script, voiceover script and creative direction |
| `POST` | `/api/revise-ad` | Revise a saved ad and refresh creative direction from a text or voice change request |
| `POST` | `/api/link-preview` | Safely read public page metadata for an optional product link (SSRF-protected) |
| `POST` | `/api/social-preview` | Validate a social profile link, rate-limit previews and save manual fallback insights without scraping |
| `GET` | `/api/social-insights/status` | Report which manual social insight platforms are available |
| `POST` | `/api/transcribe` | Speech to text from an audio upload |
| `POST` | `/api/voiceover` | WAV voiceover from a script and language (11 languages; Maithili returns a clear 422) |
| `GET` | `/api/ai/status` | Report Treg, private storage, database and configured image routes |
| `POST` | `/api/ai-poster` | Generate one AI poster with Treg and store it privately |
| `POST` | `/api/context/link` | Read optional public product-page context with Treg |
| `POST` | `/api/beta-video` | Compose a basic beta 9:16 MP4 from the AI poster and optional voiceover |
| `POST` | `/api/video-ad` | Legacy photo-based MP4 endpoint kept for compatibility only (not used by the main UI) |
| `GET` | `/api/workspace` | Load the signed anonymous workspace or report local-only mode |
| `PUT` | `/api/workspace` | Save the workspace document with size limits and local fallback messaging |
| `GET` | `/api/canva/status` | Report Canva configuration, connection and video template readiness |
| `POST` | `/api/canva/oauth/start` | Start Canva Connect OAuth with PKCE (or GET for a redirect flow) |
| `GET` | `/api/canva/oauth/callback` | Finish Canva OAuth, store an encrypted HttpOnly session cookie and return to the app |
| `POST` | `/api/canva/disconnect` | Clear the Canva session cookies |
| `POST` | `/api/canva/import/poster` | Upload the AI poster PNG as a Canva image layer and return `edit_url` |
| `POST` | `/api/canva/import/video` | Upload an MP4 asset and optionally create a Brand Template autofill design |

## Run locally

### Requirements

- Python 3.10+ (Python 3.12 is used in the container image)
- Node.js LTS and npm
- A Sarvam API key from <https://indus.sarvam.ai/key-management>
- A Treg token for AI posters and optional product context
- Supabase project with Postgres and a private storage bucket named `autoad-media`
- FFmpeg and ffprobe on `PATH` for beta video composition (the rest of the app runs
  without FFmpeg and shows a clear message if video is requested)

### Setup

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env             # Windows: copy .env.example .env
# Fill .env on the backend only. Keep .env private; it is gitignored.
```

Required and optional backend settings live in `.env.example`:

- `SARVAM_API_KEY` for ideas, copy, revisions and speech.
- `TREG_TOKEN`, `TREG_API_BASE`, image model route names, per-route ceilings
  (`TREG_ROUTE_MAX_COST_USD`, `TREG_RETRY_MAX_COST_USD`,
  `TREG_RETRY_ALT_MAX_COST_USD`) and polling settings for Treg.
- `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_MEDIA_BUCKET=autoad-media` and
  `SUPABASE_SIGNED_URL_TTL_SECONDS` for private storage. Keep the bucket private.
- `DATABASE_URL` with a URL-encoded password and `sslmode=require`, plus
  `APP_SESSION_SECRET` for signed workspace cookies.
- Optional Canva Connect settings below. Never commit `.env` or print secrets.

Canva direct editing is optional. Leave its settings blank to keep the download
fallback. To enable it, register a Canva Connect app, set its redirect URI to
`https://your-domain/api/canva/oauth/callback`, and add `CANVA_CLIENT_ID`,
`CANVA_CLIENT_SECRET`, `CANVA_REDIRECT_URI` and a random `CANVA_TOKEN_SECRET` (16+
characters) to `.env` on the server only. For editable text inside video designs, also
set `CANVA_VIDEO_TEMPLATE_ID` and `CANVA_VIDEO_FIELD_MAP` to match your Canva Brand
Template field names. Keep `CANVA_COOKIE_SECURE=true` on HTTPS deployments.

For local HTTP testing, register and set a loopback callback such as
`http://localhost:8000/api/canva/oauth/callback` in both your Canva app and
`CANVA_REDIRECT_URI`. The OAuth flow starts on that callback origin so the sign-in
cookie is stored on the host that receives the callback. Plain HTTP loopback cookies
never receive the Secure flag, even when `CANVA_COOKIE_SECURE=true` is set.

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

- Backend: 97 unittest tests pass, including mocked Treg poster and context calls,
  route-specific cost caps, poll requests without the creation idempotency key, project
  logo reference upload and cleanup, private Supabase upload, workspace cookie and
  fallback behavior, beta video endpoints, Canva PNG image-layer handoff, Canva OAuth
  origin and cookie handling on HTTPS and plain HTTP hosts, video autofill paths,
  Sarvam fixtures, SSRF protection and validation flows.
- Frontend: 103 Node tests pass, including AI studio API payloads, single-request and
  no-retry behavior, status normalization, beta video upload handling, link context and
  project logo validation.
- `npm run lint` passes with three existing React state-in-effect warnings, and
  `npm run build` succeeds; run both after every frontend change.
- Earlier live Sarvam smoke checks covered one call per action for English and Hindi
  ideas, ad content, revision, voiceover and transcription, plus Bengali voiceover.
- Live Treg image generation, live Canva OAuth, real publishing and browser visual QA
  require explicit approval or working browser connections and are not claimed here.

## Demo and submission docs

- [Demo script](docs/DEMO_SCRIPT.md) - shot-by-shot walkthrough for a 2 to 3 minute video.
- [Submission checklist](docs/SUBMISSION.md) - fields and links to fill in before
  submitting, plus talking points and limitations.

Live link, demo video and team names are placeholders until deployment and recording.

## Needs credentials or product decisions

- **Live AI poster quality:** Treg image generation is implemented and mocked-tested,
  but a small paid live test is still needed to validate poster text rendering in
  English, Hindi and Maithili before claiming quality support. Do not ship broken
  Maithili poster text.
- **Cloudflare Workers AI image generation (evaluated, not configured):** the free tier
  includes 10,000 Neurons per day per Cloudflare account, resetting at 00:00 UTC. At
  current per-model rates that is roughly 80 to 96 one-megapixel FLUX.2 klein posters per
  day shared across everyone using that account, not unlimited free generation. It could
  be called from the Python backend over the Workers AI REST API with a backend-only
  Cloudflare token and account ID, with no deployed Worker needed. It is not wired in
  today because poster text and very small logo lettering still need live validation in
  English and Hindi, and because any Cloudflare route would have to be an explicit
  user-chosen option, never a silent fallback from Treg. Usage beyond the daily free
  allocation needs the Workers Paid plan at 5 USD per month plus per-neuron pricing.
- **Direct Canva editing:** requires Canva Connect API OAuth credentials, app review
  and verified design and video import endpoints. Editable poster or video text requires
  Canva Brand Templates and a suitable Canva plan. Without them the app downloads the
  real PNG or MP4 and copies the caption, clearly labeled as a manual Canva upload
  workflow.
- **Unattended social posting:** requires authorized platform API credentials,
  OAuth and account permissions for each network, or a configured Postiz connection,
  plus public media access rules where the platform requires it. Native file sharing and
  download-plus-intent handoffs work without credentials.
- **Private media storage:** keep the Supabase `autoad-media` bucket private. If an older
  public `media` bucket exists, make it private or stop using it and keep
  `SUPABASE_MEDIA_BUCKET=autoad-media` in the backend environment.
- **Full app-wide UI localization:** the interface remains English while the ad language
  applies to generated content. A full translation of every screen is a separate scope.
- **Maithili voiceover:** Sarvam Bulbul currently supports 11 languages and does not list
  Maithili. Maithili text ads and Saaras voice input work; voiceover is disabled clearly.

## Not included

Local poster rendering as a user-facing feature, PPTX poster generation, direct Gemini
billing or `GEMINI_API_KEY`, unattended automatic posting without authorized connections,
accounts with passwords or OAuth login, brand voice training from uploaded ads, and paid
analytics enrichment are intentionally not configured. AI posters come from Treg, beta
video is clearly basic and under development, and Canva or social handoffs keep the final
upload or publish step with the user unless credentials and templates are configured.
