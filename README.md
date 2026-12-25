# AutoAd

**Tell it what you sell and what's coming up. Get an ad you can share, in your language.**

Built for the Sarvam Year-End Hackathon (Open Initiative track), for small businesses
that sell on WhatsApp or Instagram.

## Working now
- Type or speak about a product, with an editable transcript
- Ad copy generation
- Voiceover with playback and download

## Planned
- 3 campaign ideas for an occasion, then content for the chosen one
- Changes by voice or text
- Image ad and video ad from a product photo
- Share through the phone's share menu
- More Indian languages

## Sarvam products used
| Product | Used for |
|---|---|
| Saaras | Speech to text |
| Sarvam 105B | Ad copy |
| Bulbul | Voiceover |

## Tech stack
React, Vite, Tailwind CSS, Python, FastAPI

## Run locally
Needs Python 3.10+, Node.js LTS and a Sarvam API key from https://indus.sarvam.ai/key-management

```bash
git clone <your-repo-url>
cd <repo-folder>
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env           # then add your SARVAM_API_KEY
uvicorn main:app --reload
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the address that Vite prints.

## Demo
- Live link: _add after deployment_
- Demo video: _add after recording_

## Team
_Your name(s)_
