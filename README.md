# BolKeBecho

**Speak about a product. Get a ready-to-share ad.**

BolKeBecho is a small-business ad-copy helper for sellers on WhatsApp and Instagram.
Describe a product by voice or text in your own language and get an Instagram caption, a
WhatsApp promo message, a short voiceover script, and the voiceover audio.

Built for the **Sarvam Year-End Hackathon** using Sarvam AI.

> **Current status: working end to end in English and Hindi, with a mobile-first UI**
> - Text or voice description → ad copy in English or Hindi, powered by **Sarvam 105B**
> - Record/upload voice input → editable transcript, powered by **Saaras v4**
> - Voiceover script → playable and downloadable audio, powered by **Bulbul v4 Flash**
> - Polished studio UI: big mic button, live recording progress, styled Instagram/WhatsApp
>   cards, copy buttons, one-tap sample, and readable Devanagari typography

## What works now

- Mobile-first responsive UI built with **React + Vite + Tailwind CSS 4**, using
  Bricolage Grotesque for display type, DM Sans for body text, and Noto Sans Devanagari for
  Hindi so Devanagari stays readable everywhere (including inside result cards)
- Choose the ad language: **English** or **हिन्दी**
- Describe your product by voice, or type instead:
  - **Record** up to 30 seconds in the browser. The mic button becomes a recording panel with
    a live timer, animated waveform, progress bar, auto-stop at 30 seconds, and a clear
    **Stop** button.
  - **Upload** an audio clip of 30 seconds or less (supported formats include WAV, MP3, M4A/MP4,
    OGG/Opus, WebM, FLAC and AAC; file size limit 10 MB).
  - **Check and edit the transcript** in the description box before generating.
- Type a product or business description instead (up to 2,000 characters)
- A clearly labelled **Sample** button fills the description box with an example (one for
  English, one for Hindi) without making any API call
- A three-step progress rail tracks **Describe → Ad copy → Voiceover**
- Get three editable outputs, each in its own card:
  - **Instagram caption** card with the platform's gradient accent
  - **WhatsApp promo** card styled as a green chat bubble
  - **Voiceover script** card in a dark studio panel
- Each text result has a **Copy** button with "Copied!" / failure feedback
- **Create a voiceover** from the edited voiceover script in English or Hindi, then play/pause
  it, scrub through it, and **download it as a WAV file**. Editing the script clears the old
  audio so the on-screen player always matches what you see.
- Ad copy is instructed to use **only** facts from your description — no invented prices,
  discounts, offers, contact details, or product claims
- Clear error and progress messages for a missing/invalid API key, no credits, rate limits,
  timeouts, bad or oversized audio, and bad input
- Respects `prefers-reduced-motion` for waveform, scroll, and micro-animations

Voice recording uses the browser microphone. Browsers only allow microphone access on
`http://localhost` or HTTPS. If recording is unavailable, upload an audio file or type instead.

## Stack

- **Backend:** Python 3.10+, FastAPI, uvicorn, official `sarvamai` SDK 0.1.52,
  `python-dotenv`, `python-multipart`
- **Frontend:** React 19, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), inline SVG icons,
  Google Fonts (Bricolage Grotesque, DM Sans, Noto Sans Devanagari)
- **Sarvam models:** `sarvam-105b` (ad copy), `saaras:v4` (speech to text),
  `bulbul:v4-flash` (text to speech)
- No database, login, or task queue

## Project structure

```text
main.py                     FastAPI backend + /api/generate, /api/transcribe, /api/voiceover
requirements.txt            Pinned Python dependencies
.env.example                Template for environment variables
frontend/src/App.jsx        Studio UI + recording, transcription, generation, voiceover state
frontend/src/components/    AudioPlayer, CopyButton, inline icon set
frontend/src/lib/audio.js   Audio limits, duration reading, time formatting
frontend/src/index.css      Tailwind import, theme tokens, small custom styles
projectbrief.md             Product brief and roadmap
```

## Setup

### 1. Environment

Create `.env` in the project root (copy `.env.example`) and add your Sarvam API key:

```env
SARVAM_API_KEY=your_key_here
```

Never commit `.env`. It is ignored by Git.

### 2. Backend

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1    # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Health check: <http://127.0.0.1:8000/api/health>

### 3. Frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api` requests to FastAPI on port 8000.

### Run as a single app (production-style local build)

```powershell
cd frontend
npm run build
cd ..
uvicorn main:app
```

FastAPI serves the built React app at <http://127.0.0.1:8000>.

### Quick test

1. Open the app (use <http://localhost:5173> or <http://127.0.0.1:8000>, not a LAN IP).
2. Click the orange microphone button under **Say it out loud**, say a sentence about your
   product, and tap **Stop**. You can also upload a short clip, click
   **Sample → Try Home baker**, or type a description instead.
3. If you recorded or uploaded audio, click **Transcribe audio**, then check or edit the
   transcript in the description box. Click **Generate ad copy**.
4. The results scroll into view. Edit any field if you like, use the **Copy** buttons on the
   Instagram and WhatsApp cards, then click **Create voiceover**. Play or scrub the audio and
   use **Download audio (WAV)**.
5. Switch the ad language to **हिन्दी**, generate again, and create a Hindi voiceover.

## API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server status and whether `SARVAM_API_KEY` is configured |
| `POST` | `/api/generate` | Generate ad copy from a text description |
| `POST` | `/api/transcribe` | Transcribe an audio clip with Saaras v4 |
| `POST` | `/api/voiceover` | Create voiceover audio from a script with Bulbul v4 Flash |

### `POST /api/generate`

Request:

```json
{
  "text": "I run a home bakery in Pune. I make chocolate truffle cakes to order.",
  "language": "en"
}
```

`language` is `"en"` or `"hi"`. Response:

```json
{
  "instagram_caption": "...",
  "whatsapp_message": "...",
  "voiceover_script": "..."
}
```

### `POST /api/transcribe`

`multipart/form-data` with one file field named `file`. Clips must be 30 seconds or shorter
and at most 10 MB. The spoken language is detected automatically; the transcript stays in the
spoken language. Audio is forwarded to Sarvam in memory and is not saved to disk.

Response:

```json
{
  "transcript": "I sell handmade soy candles in jasmine and rose scents.",
  "language_code": "en-IN"
}
```

### `POST /api/voiceover`

Request:

```json
{
  "script": "Fresh homemade chocolate truffle cakes, baked to order. Message us to order yours.",
  "language": "en"
}
```

`script` is 1–2,500 characters; `language` is `"en"` or `"hi"`. Response is binary
`audio/wav` with a suggested download filename of `bolkebecho-voiceover.wav`. English uses
the Bulbul v4 Flash voice `simran_en_sales`; Hindi uses `aparna_hi_customer`. Both can be
changed in `VOICE_SETTINGS` in `main.py`.

## Roadmap

- [x] Step 1 — Text input → ad copy (Sarvam 105B)
- [x] Step 2 — Record/upload voice input → Saaras v4 transcript → editable description
- [x] Step 3 — Voiceover audio with Bulbul v4 Flash, play and download
- [ ] Step 4 — Brand voice from 2–3 past messages (prompt only, no training)
- [ ] Step 5 — Business type selector
- [ ] Step 6 — Product photo upload, shown in the post preview
- [x] Step 7 — UI polish: large mic button, styled result cards, copy buttons, sample,
  readable Hindi font (Tailwind CSS 4, mobile-first)
- [ ] Step 8 — Deployment, final README, demo video, submission
