# AutoAd demo script (2–3 minutes)

A concise recording plan showing the full seller flow. Keep it truthful: AutoAd does
not promise sales and does not post automatically.

## Before recording

- Python `.venv` active, `SARVAM_API_KEY` in `.env`, and `uvicorn main:app` running.
- Frontend built (`npm run build`) and opened at `http://127.0.0.1:8000/` (or use the
  Vite dev server with both processes running).
- FFmpeg + ffprobe installed and on `PATH` for the video chapter.
- A product photo ready (JPG, PNG or WebP, under 8 MB), for example a candle photo.
- Use a clean browser profile or clear `autoad.data.v1` in `localStorage` so the
  dashboard starts empty. Never show `.env` or the API key on screen.
- Keep network available for live Sarvam calls. Small pauses are normal while audio or
  video is generated.

## Shot list

### 1. Landing page (0:00–0:25)

- Open `/`. Watch the centered-logo opening splash, pause on the headline **“Say the occasion.
  Get the ad.”** and the live storefront hero. Click **Watch the film** to show the
  product video.
- Scroll slowly through **How it works**. Point out that the screen stays pinned while
  the three steps change:
  1. Tell us the occasion, type or speak.
  2. Pick one of three campaign ideas.
  3. Get the words, the voice and the visuals.
- Briefly scroll past the feature grid and the 11-language panel.

Talk track: *“AutoAd is for homepreneurs, social sellers and solopreneurs. It starts
from a saved project, so every ad uses only the details the seller actually entered.”*

### 2. Create a project (0:25–0:45)

- Click **Create a project**.
- Fill in:
  - Business name: `Meera Candles`
  - Products: `Hand-poured soy candles in jasmine and sandalwood.`
  - Prices (optional): `Gift set ₹899; single candle ₹349`
  - Tone: `Festive & lively`
  - Output language: `English`
- Click **Create project**. Show the project dashboard with the saved profile and tone.

Talk track: *“Business details are saved once in this browser. There is no login and no
database. Projects and saved ad text live in localStorage.”*

### 3. Occasion → ideas (0:45–1:10)

- Click **New ad**.
- Point out the mic button is visible without scrolling on mobile width; optionally
  record a short voice note or type:
  `Diwali gifting for my candle shop`
- Show the optional **Use idea notes** switch (leave it unchecked, or check it and
  mention it adds a few general creative prompts, never facts).
- Click **Get ideas**. Show the three or more idea cards with reasons.
- Optional quick beat if time allows: mention that an occasion about a different
  business (for example silver jewellery in a candle project) returns no ideas and asks
  for a separate project.

### 4. Pick one idea → ad copy + voiceover (1:10–1:35)

- Select an idea and click **Create ad with this idea**.
- Show the four finished pieces: Instagram caption, WhatsApp message, video script and
  voiceover script.
- Click **Create voiceover**, then play the audio. Show **Download WAV**.
- Click **Save to history**, then **Open saved ad**.

Talk track: *“One output language drives the ideas, the text, the script and the
voiceover. The prompts forbid inventing prices, discounts, claims, urgency or sales
promises.”*

### 5. Saved ad: edits, photo ads and sharing (1:35–2:15)

- On the saved ad page, show **Ask for changes**. Type:
  `Make the caption warmer and less salesy, keep the prices the same.`
  Click **Apply changes** and show the updated ad. Explain that unsaved direct edits
  must be saved or discarded first. Click **Save changes** if needed.
- Under **Photo ads**, click **Choose photo** and pick the product photo.
- Show the canvas preview and switch between the three templates:
  - **Bold poster**
  - **Warm frame**
  - **Colour split**
- Click **Download PNG**. Click **Share image** to show the share sheet or automatic
  download fallback.
- In **Video ad**, show the voiceover checkbox (checked by default when audio exists).
  Click **Create video ad**. While it generates, mention that FFmpeg makes a 9:16 MP4
  from the photo with a slow zoom, text overlay and optional voiceover.
- When ready, play the video preview, then click **Download MP4**. Show **Share video**
  (share sheet or download fallback).

Talk track: *“Sharing uses the phone's share menu when the browser supports files and
falls back to a normal download otherwise. Nothing posts automatically.”*

### 6. Hindi + history (2:15–2:45)

- Go back to the project, click **Edit profile**, change output language to `हिन्दी`,
  and save.
- Open **New ad**, enter an occasion such as `दिवाली गिफ्टिंग` (or use the mic), get
  ideas, create an ad and voiceover. Show Devanagari text and Noto font rendering in the
  copy and on the image-ad preview.
- Return to the project dashboard/history and briefly show **Reopen**, **Duplicate** and
  **Delete** (with confirmation) on saved ads.

Closing line: *“English and Hindi are verified end-to-end. Ten Indian languages are
wired to the same flow, with Noto fonts for canvas text and a single project language
for ideas, copy, script and voiceover.”*

## Fallback plan if the network is slow

- Do not fake API results. Wait or keep a pre-recorded short clip of a successful live
  run as a backup.
- If FFmpeg is unavailable, show the clear error message and explain the rest of the
  app still works.
- Record at 1080p or 720p landscape; if possible, include a 390 px mobile viewport shot
  of New ad to show the mic above the fold.
