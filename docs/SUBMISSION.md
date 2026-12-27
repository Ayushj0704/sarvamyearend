# AutoAd submission checklist

## Fill in before submitting

- [ ] **Project name:** AutoAd
- [ ] **Track:** Sarvam Year-End Hackathon, Open Initiative (confirm the exact track
      label in the submission form)
- [ ] **Live URL (HTTPS):** `_add after deploying the Docker image / FastAPI app_`
- [ ] **GitHub repository:** `_add repository URL_`
- [ ] **Demo video:** `_add recorded walkthrough URL_` (script: `docs/DEMO_SCRIPT.md`)
- [ ] **Team / builder name(s):** `_add_`
- [ ] **Contact email:** `_add_`

Do not commit `.env` or paste the Sarvam API key into slides, the README or the video.

## One-paragraph description

AutoAd helps homepreneurs, social sellers and solopreneurs turn an occasion into a
shareable ad in their own language.
A seller saves their business profile once, then types or speaks the occasion. AutoAd
checks that the request belongs to that project, returns three or more campaign ideas
with reasons, and writes a caption, WhatsApp message, video script and voiceover script
for the chosen idea. It generates a voiceover, draws a square image ad in one of three
browser templates from a product photo, and composes a short vertical MP4 with FFmpeg.
Sellers can edit copy directly, request changes by text or voice, reopen, duplicate or
delete saved ads, and share or download files using the Web Share API with a download
fallback. Projects and saved ad text live in browser storage, with no login and no
database.
Prompts use only the saved profile and recent ads, and never invent prices, discounts,
claims, urgency or sales promises.

## Why Sarvam

- **Saaras v4** turns a 30-second voice note or audio upload into an editable transcript
  for the occasion or change request.
- **Sarvam 105B** powers the project-aware ideas, ad copy and revision calls, using
  strict JSON schemas so the UI receives exactly the four content pieces or idea list.
- **Bulbul v4 Flash** creates the voiceover WAV in the project's chosen language.
- Eleven output languages are wired: English, Hindi, Bengali, Gujarati, Kannada,
  Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu.

## What to show in the submission video

Use `docs/DEMO_SCRIPT.md`. Minimum highlights:

1. Expressive landing page with centered-logo opening splash, product film and pinned scroll
   walkthrough (and mention reduced-motion support).
2. Project creation saved in browser storage.
3. Type/speak occasion → ideas (including optional idea notes) → chosen idea → four
   content pieces.
4. Voiceover playback and download.
5. Saved ad page: direct edits / change request, photo upload, three image templates,
   PNG download/share fallback.
6. Vertical video ad created with voiceover and downloaded/shared.
7. Hindi flow to demonstrate multilingual copy, voice and Noto canvas text.
8. History: reopen, duplicate, delete confirmation.

## Engineering and safety talking points

- **Truth guardrails:** prompts treat the profile and recent ads strictly as facts and
  forbid invented prices, discounts, product claims, urgency, guarantees, contact
  details, sales promises or engagement results. Optional idea notes are general
  creative prompts only.
- **Different-project guard:** the ideas call decides whether the occasion belongs to
  the saved business; if not, it returns `different_project: true`, no ideas, and a CTA
  to create a separate project.
- **Browser storage resilience:** versioned data, tolerant repair of damaged records,
  quota/full-storage handling, and friendly messages instead of crashes. Saved ads are
  text-only; large media stays in memory until download/share.
- **One request per action:** Sarvam calls use explicit timeouts and no automatic retry
  loops; errors such as rate limit, no credits, bad audio or truncated JSON surface as
  clear messages.
- **Production serving:** FastAPI serves the built React app, deep links work, unknown
  `/api/...` routes return JSON 404, and the Docker image installs FFmpeg and runs uvicorn
  behind TLS-terminating hosts.
- **Media pipeline:** browser canvas makes three 1080×1080 PNG templates and a
  transparent overlay for video; backend FFmpeg output is 720×1280, 25 fps, H.264,
  `yuv420p`, `+faststart`, optional AAC, with a slow zoom and 5–20 second voiceover
  clamp (8 seconds silent).

## Verified in the working tree

- Backend unittest suite: **40 passed**.
- Frontend Node tests: **68 passed**; `npm run lint` clean; `npm run build` succeeds.
- Headless browser end-to-end flow: landing/routes, mobile mic above the fold, saved-ad
  media studio, all three image templates, invalid-photo message, PNG download, Web
  Share image path, WAV/video share download fallback, real video ad with voiceover
  audio, Hindi canvas text, and no browser console errors.
- Live Sarvam smoke test (one request per action): English and Hindi ideas (English with
  optional idea notes), ad content, revision, voiceover and transcription; a
  different-project guard call; and a Bengali voiceover call.

## Known limitations / honest notes

- No public HTTPS deployment is included yet; deploy the Docker image or FastAPI build
  on an HTTPS host and add the URL above.
- Full live verification was done for English and Hindi; Bengali voiceover was smoke
  tested live. The other eight languages are configured in prompts, speech settings and
  Noto canvas fonts and covered by unit tests, but have not each had a full live run.
- FFmpeg video generation is CPU-bound (roughly several seconds for a 5–8 second clip
  on a local machine); the API has a 90-second timeout and returns a clear error if it
  is exceeded or FFmpeg is missing.
- Voice recordings have a 30-second limit; photos are JPG, PNG or WebP up to 8 MB.
- AutoAd does not post to social networks automatically. Sharing goes through the
  browser's Web Share API where supported, with download fallback.
- Web Share with files requires HTTPS in supported browsers; local `localhost` testing
  may use the download fallback.

## Submission-form fields (draft)

**Inspiration / problem:** Small sellers know what they want to promote but not what to
write or how to make a quick visual. Existing tools assume English, a blank prompt box,
and often hallucinate offers or make sellers learn design software.

**What it does:** AutoAd starts from the seller's saved business, takes an occasion by
voice or text, proposes campaign angles, writes the copy and voiceover, and turns one
photo into a square image ad and a short vertical video, with editing and sharing
built in.

**How it was built:** React + Vite + Tailwind frontend with browser canvas image ads;
FastAPI backend with Sarvam 105B, Saaras v4 and Bulbul v4 Flash, plus FFmpeg for the
video ad; browser localStorage for projects and saved ad text; Web Share API with
download fallback; optional keyword retrieval over static JSON idea notes (no vector
database).

**Challenges:** keeping all prompts truthful and project-scoped, stopping different-
project occasions before ideas are generated, preserving language across copy, voice
and canvas text, making FFmpeg on-demand video practical on CPU, and keeping mobile
flows usable with clear errors when AI, FFmpeg or browser storage fail.

**What's next:** deploy on HTTPS, complete live language QA for the remaining eight
languages, add more product-photo presets and polish demo fixtures, and gather seller
feedback on idea and voice quality.
