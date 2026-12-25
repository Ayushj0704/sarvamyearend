# BolKeBecho ("speak and sell")

## Context
Entry for the Sarvam Year-End Hackathon, Open Initiative track. Submit on 29 Dec 2026.
The GitHub repo is public. Commit every day.

## Problem and users
Small businesses that already sell on WhatsApp or Instagram (home bakers, boutiques,
salons, food stalls, local shops) may find writing good ads slow or hard, especially
in more than one language. (To be checked with real users.)

## Idea
Speak about a product in your own language and get a ready-to-share ad:
- an Instagram caption
- a WhatsApp promo message
- a short voiceover script and its audio

## User flow
1. Choose business type (after MVP) and ad language (Hindi or English).
2. Record or upload up to 30 seconds of audio, or type instead.
3. Check and correct the transcript.
4. Generate the text, edit it, then create the voiceover.
5. Copy the text or download the audio.

## Sarvam products (each does a real job)
- Saaras: speech to text
- Sarvam 105B: writes the ad copy
- Bulbul: text to speech

## Stack
- Python 3.10+, FastAPI, uvicorn
- sarvamai (official Python SDK), python-dotenv, python-multipart
- React with Vite and Tailwind CSS in frontend/ (Node.js LTS), mobile first
- In development, proxy /api to FastAPI. For deployment, serve the React build from FastAPI.
- No database, login or task queue.

## Setup
    python -m venv .venv
    source .venv/bin/activate      # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    uvicorn main:app --reload

## Rules
- Before writing any Sarvam call, read docs.sarvam.ai for current model names, parameters and limits. Do not guess.
- Never open or print .env. Read SARVAM_API_KEY with os.getenv, in the backend only.
- Create .gitignore (.env, .venv, node_modules, dist) first, and add .env.example without a real key.
- Do not invent prices, discounts or product claims the user did not say.
- Show clear errors (bad audio, no credits, rate limit).
- Keep test inputs short and never call APIs in automatic loops.
- After installing, pin the installed versions in requirements.txt.

## Build order (stop after each step so I can test and commit)
MVP first. Add nothing from "After the MVP" until Hindi and English work end to end.
1. Basic unstyled React screen and FastAPI: text input to ad copy with Sarvam 105B.
2. Record/upload and voice input with Saaras, with an editable transcript.
3. Voiceover with Bulbul, with play and download.

## After the MVP, in this order
4. Brand voice: paste 2 or 3 old messages and follow their style (prompt only, no training).
5. Business type selector: home business, boutique, salon, food, shop.
6. Product photo upload, shown in the post preview (no image generation).
7. UI polish: large mic button, visible recording and progress states, Instagram and
   WhatsApp style result cards, copy buttons, a clearly labelled sample, readable Hindi font.
8. Deployment, README with setup steps, demo video.


## Timeline
Steps 1 to 3 by 27 Dec. Steps 4 to 7 and a first deployment on 28 Dec.
Final README, demo video and submission on 29 Dec. If time runs short, drop step 6, then 5.

Start with step 1 only, and tell me how to test it.