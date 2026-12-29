# AutoAd

> **Say the occasion. Get the ad.**  
> *An AI ad studio built on **Sarvam AI** for homepreneurs, social sellers, and solopreneurs across India.*

**Live App:** *(sarvamyearend.vercel.app )* · **Demo Video:** *([add demo link here](https://drive.google.com/drive/folders/1cbBKoePWFnqyLowuiRhAngtBOer1ex9h?usp=drive_link))* · **Track:** Sarvam Year-End Hackathon (Open Initiative)

---

## The Problem → The Spark

Most small sellers in India don't have a copywriter, designer, or voice artist. They have a WhatsApp catalog, a phone, and a festival coming up tomorrow.

**AutoAd** turns one plain sentence (typed or spoken in your language) into a complete, grounded campaign — **without inventing fake prices, discounts, or claims**:

```text
Speak / Type Occasion  ──▶  3 Grounded Ideas  ──▶  Creative Kit (IG · WA · Script · VO)
                                                            │
                                                            ▼
Share Real PNG / MP4   ◀──  Canva Handoff  ◀──  AI Poster + Voiceover + Beta Video
```

---

## Powered by Sarvam AI

Sarvam is the single intelligence behind AutoAd's thinking, listening, speaking, and regional language craft:

| Sarvam Model | Role in AutoAd |
|---|---|
| **Sarvam 105B** (`sarvam-105b`) | Grounded campaign ideas, Instagram captions, WhatsApp messages, video scripts, revisions, and poster creative direction (strict JSON, no hallucinations). |
| **Saaras v4** (`saaras:v4`) | Speech-to-text for up to 30s voice notes — speak your occasion instead of typing it. |
| **Bulbul v4 Flash** (`bulbul:v4-flash`) | Natural voiceover generation (WAV) in **11 Indian languages**, ready to download, share, or mix into the beta video. |

**12 Languages Supported for Generated Ads** (app UI stays clean in English):  
`en` English · `hi` हिन्दी · `bn` বাংলা · `gu` ગુજરાતી · `kn` ಕನ್ನಡ · `ml` മലയാളം · `mr` मराठी · `od` ଓଡ଼ିଆ · `pa` ਪੰਜਾਬੀ · `ta` தமிழ் · `te` తెలుగు · `mai` मैथिली *(text + Saaras voice input; Bulbul voiceover isn't available yet for Maithili).*

---

## What Judges Can Try in 60 Seconds

1. **Create a project** — business name, what you sell, real prices, tone, and ad language.
2. **Start a new ad** — type *or speak* an occasion (e.g., *"Weekend Diwali gift box launch"*).
3. **Pick an angle** — choose from 3 grounded campaign ideas tailored to your business.
4. **Get the Creative Kit** — Instagram caption, WhatsApp message, video script, and voiceover script, editable with text or voice change requests.
5. **Generate media** — natural **Sarvam Bulbul** voiceover, a 1:1 **AI poster** from Sarvam's direction (plus one-click preloaded prompts for ChatGPT, Claude, or Perplexity), and a vertical **9:16 beta video** (pre-release).
6. **Hand off honestly** — open directly in Canva when OAuth is configured, download PNG/MP4 + caption anytime, or share real media files via your device share sheet.

---

## Highlights & Guardrails

- **Grounded, never spammy:** Prompts include only your saved profile and last 3 ads; strict rules forbid invented offers, fake urgency, or fabricated prices.
- **Different-project guard:** Ask for an unrelated business's ad and AutoAd tells you to create a separate project instead of mixing brands.
- **Local-first + private cloud sync:** Instant `localStorage` + IndexedDB media cache, optionally mirrored to a private Postgres workspace via signed HttpOnly cookies.
- **One request per click:** No silent retries or surprise provider switching.
- **Honest beta boundaries:** Beta video is labeled pre-release; direct Canva editing and unattended social posting activate only with configured OAuth credentials.

---

## Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4
- **Backend:** Python 3.12, FastAPI, Pydantic, `sarvamai`, `httpx`, `ffmpeg`
- **AI & Media:** Sarvam AI (105B · Saaras v4 · Bulbul v4 Flash), Cloudflare Workers AI REST API (`@cf/black-forest-labs/flux-1-schnell`) for 1:1 poster visuals, optional Canva Connect PKCE OAuth

---

## Run Locally

```bash
# 1. Backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # Add SARVAM_API_KEY + optional Cloudflare/Canva keys
uvicorn main:app --reload

# 2. Frontend (second terminal)
cd frontend && npm install && npm run dev
```

Or run the production container (includes FFmpeg):

```bash
docker build -t autoad .
docker run --rm -p 8000:8000 --env-file .env autoad
```

**Core environment variables** (full list in [.env.example](.env.example)):

| Variable | Purpose |
|---|---|
| `SARVAM_API_KEY` | Required — powers ideas, copy, revisions, STT, and TTS |
| `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN` | AI poster generation via Workers AI (free daily tier, no Worker deploy needed) |
| `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET`, `CANVA_REDIRECT_URI`, `CANVA_TOKEN_SECRET` | Optional direct Canva Connect handoff (use your live HTTPS callback URL when deployed) |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `APP_SESSION_SECRET` | Optional private cloud sync & media storage |

---

## Tests

```bash
python -m unittest discover -s backend/tests
cd frontend && npm test && npm run lint && npm run build
```

---

## More Docs

- [Demo Script](docs/DEMO_SCRIPT.md)
- [Submission Checklist](docs/SUBMISSION.md)
