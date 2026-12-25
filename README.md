# BolKeBecho

**Speak about a product. Get a ready-to-share ad.**

BolKeBecho is a small-business ad-copy helper for sellers on WhatsApp and Instagram.
Describe a product in your own language and get an Instagram caption, a WhatsApp
promo message, and a short voiceover script.

Built for the **Sarvam Year-End Hackathon** using Sarvam AI.

> **Current status: Step 1 (MVP)**
> Text description → ad copy in English or Hindi, powered by **Sarvam 105B**.
> Voice input (Saaras) and voiceover audio (Bulbul) are the next steps.

## What works now

- Choose the ad language: **English** or **हिन्दी**
- Type a product or business description (up to 2,000 characters)
- Get three editable outputs:
  - Instagram caption
  - WhatsApp promo message
  - Voiceover script
- Copy is instructed to use **only** facts from your description — no invented
  prices, discounts, offers, contact details, or product claims
- Clear error messages for a missing/invalid API key, no credits, rate limits,
  timeouts, and bad input

## Stack

- **Backend:** Python 3.10+, FastAPI, uvicorn, official `sarvamai` SDK
- **Frontend:** React, Vite
- No database, login, or task queue

## Project structure

```text
main.py                 FastAPI backend + /api/generate
requirements.txt        Pinned Python dependencies
.env.example            Template for environment variables
frontend/               React + Vite app (proxies /api to FastAPI)
projectbrief.md         Product brief and roadmap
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

## API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server status and whether `SARVAM_API_KEY` is configured |
| `POST` | `/api/generate` | Generate ad copy from a text description |

`POST /api/generate` request:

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

## Roadmap

- [x] Step 1 — Text input → ad copy (Sarvam 105B)
- [ ] Step 2 — Record/upload voice input → Saaras transcript → ad copy
- [ ] Step 3 — Voiceover audio with Bulbul, play and download
- [ ] Brand voice from past messages
- [ ] Business type selector
- [ ] Product photo in post preview
- [ ] UI polish
- [ ] Deployment, final README, demo video
