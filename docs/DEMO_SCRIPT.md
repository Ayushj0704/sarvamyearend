# AutoAd demo script (2 to 3 minutes)

A concise recording plan showing the full seller flow. Keep it truthful: AutoAd does
not promise sales, does not guarantee poster text accuracy, and does not post
automatically.

## Before recording

- Python `.venv` active, `SARVAM_API_KEY` and `TREG_TOKEN` in `.env`, and
  `uvicorn main:app` running.
- Frontend built with `npm run build` and opened at `http://127.0.0.1:8000/`, or use
  the Vite dev server with both processes running.
- FFmpeg and ffprobe installed and on `PATH` for the beta video chapter.
- Optional Supabase settings configured so workspace sync and private poster storage
  are visible. Without them the app clearly falls back to local work and inline media.
- Use a clean browser profile so the dashboard starts empty. Never show `.env`, keys,
  tokens or connection strings on screen.
- Network available for live Sarvam calls and, only if paid testing was approved, a
  Treg poster call. Small pauses are normal while audio or images are generated.
- A public product page and optional social handles or manual insights ready if you
  want to demonstrate Treg product context and project context.

## Shot list

### 1. Editorial landing page (0:00 to 0:25)

- Open `/`. Show the warm paper editorial layout, Instrument Serif headline and the
  interactive phone hero cycling through voice input, three idea angles and a finished
  ad preview.
- Point out the persona cards for homepreneurs, social sellers and solopreneurs.
- Scroll past the visible Sarvam product story and the plain-language note that AI
  posters use Treg, beta video is basic and still under development, and media sharing
  uses real files.
- Mention the visible language note: ad language applies to generated ads only and the
  app interface stays in English.

Talk track: *AutoAd is for homepreneurs, social sellers and solopreneurs. It starts
from a saved project, uses Sarvam for ideas, copy and voice, and uses Treg for the
finished poster image. Nothing is posted automatically.*

### 2. Create a project (0:25 to 0:45)

- Click **Create a project**.
- Fill in business details: `Meera Candles`, products
  `Hand-poured soy candles in jasmine and sandalwood.`, optional prices
  `Gift set 899; single candle 349`, tone `Festive & lively`, output language `English`.
- Optional: upload the business logo under **Business basics**. It is stored with the
  project and attached to AI poster requests as the brand mark.
- Optional: paste a public product link and click **Read with Treg** to fill editable
  product details, then review the fields before saving. Mention that social links and
  manual social insights stay owner-provided context.
- Save. Show the editorial project page with the saved profile and context notes.

Talk track: *The project details and optional context are saved once. The workspace
syncs to private cloud storage when configured, with an instant local cache if the
network or database is unavailable.*

### 3. Occasion, ideas and Creative Kit (0:45 to 1:15)

- Click **New ad**.
- Point out the mic button is visible without scrolling on mobile width. Record a short
  voice note or type `Diwali gifting for my candle shop`.
- Show the optional **Use idea notes** switch and explain it adds general prompts, never
  facts. Click **Get ideas**.
- Show three or more idea cards with reasons and pick one. Show the four Creative Kit
  pieces: caption, WhatsApp message, video script and voiceover script, with character
  counts and copy buttons.
- Optional beat: show direct-edit an ad on the saved ad page, then its unsaved-edit
  save or discard guard before applying a revision.

Talk track: *Sarvam 105B checks that the occasion belongs to this business, suggests
several grounded angles and writes copy without inventing prices, claims or urgency.*

### 4. Voiceover and saved ad workspace (1:15 to 1:35)

- Generate a voiceover in the project language and play it. Download or share the WAV.
- Open the saved ad workspace. Point out the wider editorial layout: Creative Kit and
  revision area, optional voiceover, and the full-width AI media studio below.
- Briefly mention Maithili: ad text and recorded voice input work, while voiceover is
  disabled with a clear explanation because Bulbul does not list Maithili.

### 5. AI poster by Treg and basic beta video (1:35 to 2:10)

- In the AI media studio, show the Treg AI poster control. Click **Generate AI poster**
  once. Explain that one click sends one paid request with a cost cap, an idempotency
  key and no automatic retries.
- Show the generated poster preview and the review reminder. If a request fails, show
  the explicit user-triggered retry options for alternate configured Treg routes, or the
  manual prompt copy and open-ChatGPT-or-Gemini escape hatch.
- Point out that generated posters save to private Supabase storage when configured and
  otherwise stay inline with an honest message. There is no local poster renderer. When
  the project has a business logo, the poster request attaches it as a private reference
  image on routes that support one.
- Click **Create beta video** to compose a basic 9:16 MP4 from the AI poster with the
  optional voiceover. Point out the `Beta · Pre-release` label and explain it is still
  under development.

Talk track: *Sarvam writes the copy and directs the ad. Treg turns that grounded
context into the final poster image directly. We review poster text before posting,
especially in non-English languages.*

### 6. Canva handoff and real media sharing (2:10 to 2:35)

- Show the Canva section: the poster preview is visible before any Canva login.
- If Canva Connect is configured, click **Connect Canva** to show official OAuth, then
  **Open in Canva** and show the returned design `edit_url`. Explain that the AI poster
  is uploaded as an image layer and editable Canva text requires Brand Templates.
- If Canva is not configured, show the honest fallback: it downloads the real PNG or MP4
  and copies the complete caption, and never redirects to the Canva homepage.
- Finalize the poster as the post image, add handles, and click **Post on socials** to
  show the device share sheet with the actual PNG attached. Otherwise show the platform
  buttons downloading the real PNG and opening the platform with caption and handles.
- Mention that unattended direct posting needs authorized platform credentials or a
  configured Postiz connection and is not enabled by default.

Talk track: *The share and Canva handoffs always work with the real PNG or MP4 file.
Canva editing and direct social publishing only claim what is actually connected.*

### 7. Closing (2:35 to 2:45)

- Return to the project history and mention reopen, duplicate and delete confirmation.
- End with the language and privacy note: the app interface stays English, ad language
  applies to generated ads, `.env` stays backend-only, and generated media stays in
  private storage.
