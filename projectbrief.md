# AutoAd: final project brief

## 1. Idea
AutoAd helps a small seller work out what to post for an occasion or for regular living too., then makes it.
Example: "I sell candles and New Year is coming. What should I post?"
Users: home bakers, makers, boutiques, salons and local shops selling on WhatsApp or Instagram.
Never promise sales, and never invent prices, discounts or product claims.

## 2. Complete user flow
1. Landing page, then "Create project".
2. Project setup once: business name, products, prices (optional), tone, language.
3. "New ad": say or type the occasion. Saved details are used automatically.
4. Get 3 campaign ideas with a short reason each, and pick one.
5. Get caption, WhatsApp message, video script and voiceover.
6. Add a product photo to get an image ad and a video ad.
7. Edit text directly, or ask for changes by voice or text.
8. Download or share. The ad is saved in the project's history.
9. Reopen, duplicate or delete past ads.

## 3. Projects, context and history
- Like a project dashboard: many projects, each with its own profile and ads.
- Store in the browser (localStorage for text). No login or database.
- Send the model only the project profile and the last 2 or 3 finalised ads.
- Handle missing, broken or full storage without crashing.

## 4. Multilingual
- One output language dropdown for ideas, text, script and voiceover.
- Offer only languages the Sarvam docs support for the products used.
- Test Hindi and English first, then add others one at a time. Use Noto fonts.

## 5. Already built (keep and reuse, do not rewrite)
Voice or text input with editable transcript (Saaras v4), ad copy (Sarvam 105B),
voiceover with playback and download (Bulbul v4 Flash), first UI with cards and copy buttons.
The earlier product name was BolKeBecho; rename visible text to AutoAd.

## 6. Design
References for mood: https://duo-studio.co/ , https://lainagency.com/ , https://codybrowndesign.com/

- Landing page: large expressive type, generous space, a distinct colour palette,
  smooth scroll reveals, a pinned "speak to ad" walkthrough, subtle parallax and hover motion.
- App screens: calm, fast and mobile first. Mic button visible without scrolling.
  Motion only to show recording, progress and results.
- Respect  motion, keep text readable, and keep it smooth on a mid-range phone.

## 7. Tech
- React, Vite, Tailwind CSS in frontend/
- Python, FastAPI, uvicorn, sarvamai, python-dotenv, python-multipart
- FFmpeg for the video ad; image ad drawn in the browser from 2 or 3 templates
- Web Share API for sharing, with download as fallback
- Production: FastAPI serves the React build over HTTPS

## 8. Rules
- Read docs.sarvam.ai before changing any Sarvam call. Do not guess names or limits.
- Never open or print .env. The key stays in the backend. Never commit .env.
- Clear errors for bad audio, rate limit and no credits. No automatic API loops.
- Do one step at a time, say how to test it, then stop so I can commit.

## 9. Build order and timeline
a. Set up a clean React and FastAPI structure, 
b. Define the data: project profile and saved ads.
c. Build project creation and the saved profile.
d. Build occasion → 3-5 ideas → chosen ad, in plain text.
e. Save each finalised ad to history.
f. Bring over voice input and voiceover from the old code.
g. Test Hindi and English, then redeploy.

h. Add change requests.
i. Add the image ad , Video ad.and sharing.

j. Design the UI and  landing page, heavier scroll effects.

l. More languages,  and RAG.



m. README, demo video and submission
AI image or video generation, direct Canva integration, direct social posting,
accounts and sync, brand voice from uploaded ads.
Optional only if everything works: simple RAG over 30 to 50 idea notes in a JSON file,
with an on/off switch and no vector database.

Start with step (a) only.
and dont commit your self , complete the task , then tell to review and then on user permissions , commit it.

Build everything from scratch. Don't use some existing thing. The only thing which will be kept as is is what we were using of Sarvam. If something is additionally needed from Sarvam, then we can use it, but all the other things, like frontend or backend, whichever we have built, need to be revised and need to be created from scratch. Nothing which is present from previous should be used. 