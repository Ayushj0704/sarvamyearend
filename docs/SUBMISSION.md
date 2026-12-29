# AutoAd submission checklist

## Fill in before submitting

- [ ] **Project name:** AutoAd
- [ ] **Track:** Sarvam Year-End Hackathon, Open Initiative (confirm the exact track
      label in the submission form)
- [ ] **Live URL (HTTPS):** `_add after deploying the Docker image / FastAPI app_`
- [ ] **GitHub repository:** `_add repository URL_`
- [ ] **Demo video:** `_add recorded walkthrough URL_` (script: `docs/DEMO_SCRIPT.md`)
- [ ] **Team or builder name(s):** `_add_`
- [ ] **Contact email:** `_add_`

Do not commit `.env` or paste any provider key, token or connection string into slides,
the README, docs or the video.

## One-paragraph description

AutoAd helps homepreneurs, social sellers and solopreneurs turn an occasion into a
shareable ad in their own language. A seller saves a business profile once, then types
or speaks the occasion. AutoAd checks that the request belongs to that project, returns
three or more campaign ideas with reasons, and writes a caption, WhatsApp message, video
script and voiceover script for the chosen idea. Sarvam powers copy, direction, speech
input and voiceover. Treg generates a finished AI poster image from the grounded ad
context, replacing local poster templates, and AutoAd composes a clearly labelled basic
beta vertical video from that poster with optional voiceover. Sellers can edit copy
directly, request changes by text or voice, reopen, duplicate or delete saved ads,
preview before Canva login, hand off real PNG or MP4 files to Canva, and share actual
media through the device share sheet or download fallbacks. Workspaces sync to a private
Supabase Postgres workspace when configured with an instant local cache fallback, and
generated posters upload to a private Supabase bucket. Prompts use only the saved profile
and recent ads, and never invent prices, discounts, claims, urgency or sales promises.

## Why Sarvam

- **Saaras v4** turns a 30-second voice note or audio upload into an editable transcript
  for the occasion or change request.
- **Sarvam 105B** powers project-aware ideas, ad copy, revision and creative direction
  with strict JSON schemas so the UI receives exactly the four content pieces or idea
  list.
- **Bulbul v4 Flash** creates the voiceover WAV in the project's chosen language.
- Eleven output languages are wired: English, Hindi, Bengali, Gujarati, Kannada,
  Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. Maithili copy and recorded voice
  input work through Sarvam, while Maithili voiceover is disabled with a clear message.

Sarvam remains the only provider for copy, language, direction and voice. Treg is used
only for optional public product-page context and AI poster image generation. There is no
direct Gemini billing or `GEMINI_API_KEY` in the app.

## What to show in the submission video

Use `docs/DEMO_SCRIPT.md`. Minimum highlights:

1. Editorial landing page with warm paper palette, Instrument Serif headings, interactive
   phone hero, persona cards and visible Sarvam plus Treg story.
2. Project creation with optional product context read through Treg, manual social
   insights and visible ad-language disclaimer.
3. Type or speak occasion, get ideas, choose one and receive four content pieces.
4. Sarvam voiceover playback and download.
5. Saved ad workspace with direct edits, unsaved-edit blocking and revision flow.
6. Treg AI poster generation with one request per click, route retry and honest fallback.
7. Basic beta video clearly labelled `Beta · Pre-release`.
8. Canva preview before login, official OAuth when configured, returned `edit_url`, and
   honest file download fallback.
9. Finalize a post and share the actual PNG or MP4, not a text-only link.
10. Hindi flow to demonstrate multilingual copy and voice, with a note that AI poster
    text in non-English languages needs review and Maithili poster quality still needs
    paid live validation.

## Engineering and safety talking points

- **Truth guardrails:** prompts treat the profile and recent ads strictly as facts and
  forbid invented prices, discounts, product claims, urgency, guarantees, contact
  details, sales promises or engagement results. Optional idea notes are general
  creative prompts only.
- **Different-project guard:** the ideas call decides whether the occasion belongs to
  the saved business; if not, it returns `different_project: true`, no ideas, and a CTA
  to create a separate project.
- **One request per paid action:** Sarvam and Treg calls use explicit timeouts and no
  automatic retry loops. Treg poster calls carry a cost cap and idempotency key. Failures
  surface as clear messages, and retries are explicit user clicks on configured routes.
- **Private provider configuration:** `.env` is backend-only and gitignored. Provider
  keys, Supabase secrets and Postgres credentials never reach the browser.
- **Private media storage:** generated posters upload to the private Supabase
  `autoad-media` bucket with the backend secret key. The app does not use a public
  `media` bucket. Workspace persistence uses Supabase Postgres through a signed anonymous
  workspace cookie, with local fallback if the database is unavailable.
- **Safe fetching and downloads:** public product links and Treg image downloads validate
  targets and reject private, loopback, link-local, multicast, reserved and unspecified
  hosts. Optional social previews stay manual and rate-limited without scraping.
- **Editorial and accessible UI:** warm paper, forest ink and coral palette; Instrument
  Serif editorial headings; all visible UI text at least 14px; responsive layouts;
  reduced-motion support; no brackets or braces in visible landing copy; English UI with
  ad-language note visible.
- **Canva honesty:** poster preview is visible before login. Canva Connect uses official
  OAuth with PKCE and encrypted HttpOnly cookies, opens the returned `edit_url`, and never
  sends users to the Canva homepage. AI posters upload as an image layer; editable text
  requires Canva Brand Templates. The fallback downloads the real media and copies the
  caption.
- **Social sharing honesty:** `Post on socials` and platform buttons use the Web Share API
  with the actual PNG or MP4 file when supported. Fallback downloads the real media and
  opens the platform with caption and handles. Direct unattended publishing requires
  authorized platform API credentials or a configured Postiz connection and is not
  configured by default.
- **Production serving:** FastAPI serves the built React app, deep links work, unknown
  `/api/...` routes return JSON 404, and the Docker image installs FFmpeg and runs uvicorn
  behind TLS-terminating hosts.

## Known limitations to state clearly

- Live Treg poster text quality in English, Hindi and Maithili still needs a small paid
  live check before claiming support. Maithili poster text must not be shipped as verified
  until that check passes. Poster copy should always be reviewed before posting.
- Live Canva OAuth and real publishing have not been validated against a live Canva
  account in this environment. Canva editable text requires Brand Templates and a
  suitable plan.
- Direct unattended social posting is not configured because it needs platform apps,
  OAuth permissions and, for some platforms, public media hosting.
- Basic beta video is intentionally simple and still under development.
- The app interface remains English while the ad language applies to generated content.
