import { AppLink } from '../../app/router.jsx'
import { LANGUAGES } from '../projects/model.js'
import HeroAdShop from './HeroAdShop.jsx'
import { Reveal } from './LandingReveal.jsx'

const MARQUEE = [
  'Homepreneurs',
  'Social sellers',
  'Solopreneurs',
  'Grounded in your business',
  '12 Indian languages',
  'AI posters by Treg',
  'Copy and voice by Sarvam',
  'Real media sharing',
]

const PERSONAS = [
  {
    number: '01',
    title: 'Homepreneurs',
    body: 'Turn what you make at home into a clear post and a polished poster, without hiring a design team.',
    tint: 'bg-[#f8e4af]',
    art: 'candle',
  },
  {
    number: '02',
    title: 'Social sellers',
    body: 'Keep captions, WhatsApp messages, voiceovers and visuals moving when you post every week.',
    tint: 'bg-[#f6c8b8]',
    art: 'bags',
  },
  {
    number: '03',
    title: 'Solopreneurs',
    body: 'One calm workspace for campaign ideas, finished ads and the files you actually share.',
    tint: 'bg-[#b9dce8]',
    art: 'desk',
  },
]

const STEPS = [
  {
    number: '1',
    kicker: 'Say it or type it',
    title: 'Start with one real occasion.',
    body: 'Speak or type the moment you are selling for. AutoAd keeps your saved business facts, prices and social context close.',
    accent: 'bg-[#e8795c] text-[#fffaf0]',
  },
  {
    number: '2',
    kicker: 'Pick a grounded angle',
    title: 'Three ideas, shaped for your business.',
    body: 'Sarvam 105B reasons over your products, tone and language, then offers three campaign directions you can choose from.',
    accent: 'bg-[#f0c259] text-[#1d2a23]',
  },
  {
    number: '3',
    kicker: 'Shape the voice and words',
    title: 'Copy that sounds ready to send.',
    body: 'Get an Instagram caption, WhatsApp message, scene by scene video script and a voiceover script in one place.',
    accent: 'bg-[#b9dce8] text-[#1d2a23]',
  },
  {
    number: '4',
    kicker: 'Generate and share',
    title: 'Poster, voice and beta video.',
    body: 'Generate an AI poster with Treg, add a Bulbul voiceover, make a basic beta video and hand it to Canva or share the media.',
    accent: 'bg-[#9ecfc0] text-[#1d2a23]',
  },
]

const STUDIO_CARDS = [
  {
    tag: 'AI poster',
    title: 'A finished poster, not a template.',
    body: 'Treg builds the final artwork from your exact headline, product facts, palette and language. Retry manually with a second route if a generation misses.',
    className: 'bg-[#f8e4af] text-ink md:col-span-7',
    accent: 'bg-[#fffaf0]',
    icon: 'poster',
  },
  {
    tag: 'Beta video',
    title: 'A basic video, clearly in beta.',
    body: 'Turn your AI poster into a vertical beta video with a gentle push and voiceover. Still under development and labelled pre-release.',
    className: 'bg-night text-paper md:col-span-5',
    accent: 'bg-white/10',
    icon: 'video',
  },
  {
    tag: 'Creative Kit',
    title: 'Every piece you need to post.',
    body: 'Caption, WhatsApp message, video script and voiceover script live together with direct edit and save.',
    className: 'bg-[#fffaf0] text-ink md:col-span-4',
    accent: 'bg-[#f6c8b8]',
    icon: 'kit',
  },
  {
    tag: 'Canva handoff',
    title: 'Open the real design in Canva.',
    body: 'Preview first, sign in with official Canva, then open the returned design edit link. If Canva is not connected, download the poster and caption honestly.',
    className: 'bg-[#b9dce8] text-ink md:col-span-4',
    accent: 'bg-[#fffaf0]',
    icon: 'canva',
  },
  {
    tag: 'Social sharing',
    title: 'Share the actual media.',
    body: 'Send the PNG or MP4 through your device share sheet. Direct posting lights up when an authorized platform connection is available.',
    className: 'bg-[#f6c8b8] text-ink md:col-span-4',
    accent: 'bg-[#fffaf0]',
    icon: 'share',
  },
]

const SARVAM_PILLARS = [
  {
    label: 'Think and write',
    model: 'Sarvam 105B',
    body: 'Grounded ad ideas, captions, WhatsApp copy, revision notes and poster direction from your saved business context.',
  },
  {
    label: 'Listen to you',
    model: 'Saaras v4',
    body: 'Speak the occasion instead of typing it. AutoAd keeps a short voice note as the starting point for your ad.',
  },
  {
    label: 'Speak it out',
    model: 'Bulbul v4 Flash',
    body: 'A natural voiceover for your video script in supported languages, including English, Hindi and more Indian languages.',
  },
]

function ArrowIcon({ className = 'h-4 w-4' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
      <path
        d="M5.5 14.5 14.5 5.5m0 0h-6m6 0v6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SparkIcon({ className = 'h-4 w-4' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
      <path
        d="M10 2.5c.5 3.7 2.3 5.6 6 6.2-3.7.6-5.5 2.5-6 6.2-.5-3.7-2.3-5.6-6-6.2 3.7-.6 5.5-2.5 6-6.2Z"
        fill="currentColor"
      />
      <path d="M15.5 13c.2 1.5.9 2.2 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.3 2.3-1 2.5-2.5Z" fill="currentColor" opacity=".7" />
    </svg>
  )
}

function PersonaArt({ kind }) {
  if (kind === 'candle') {
    return (
      <svg aria-hidden="true" viewBox="0 0 180 120" className="h-28 w-full">
        <ellipse cx="90" cy="104" rx="62" ry="8" fill="#1d2a23" opacity=".12" />
        <rect x="54" y="48" width="72" height="54" rx="12" fill="#1d2a23" />
        <rect x="62" y="58" width="56" height="30" rx="4" fill="#fffaf0" />
        <rect x="72" y="67" width="36" height="3" rx="1.5" fill="#c85f44" />
        <rect x="77" y="74" width="26" height="3" rx="1.5" fill="#5c645b" />
        <path d="M90 18c9 11 10 20 0 26-10-6-9-15 0-26Z" fill="#e8795c" />
        <path d="M90 27c4 5 4 10 0 13-4-3-4-8 0-13Z" fill="#f0c259" />
        <rect x="88" y="43" width="4" height="8" rx="2" fill="#1d2a23" />
        <circle cx="38" cy="38" r="5" fill="#fffaf0" opacity=".8" />
        <circle cx="146" cy="32" r="3" fill="#fffaf0" opacity=".7" />
      </svg>
    )
  }
  if (kind === 'bags') {
    return (
      <svg aria-hidden="true" viewBox="0 0 180 120" className="h-28 w-full">
        <ellipse cx="90" cy="105" rx="66" ry="8" fill="#1d2a23" opacity=".12" />
        <path d="M52 45c0-13 10-23 22-23s22 10 22 23" fill="none" stroke="#1d2a23" strokeWidth="5" strokeLinecap="round" />
        <rect x="34" y="45" width="80" height="56" rx="10" fill="#fffaf0" stroke="#1d2a23" strokeWidth="3" />
        <rect x="48" y="60" width="52" height="5" rx="2.5" fill="#c85f44" />
        <rect x="48" y="72" width="32" height="4" rx="2" fill="#5c645b" opacity=".65" />
        <circle cx="128" cy="56" r="20" fill="#f0c259" stroke="#1d2a23" strokeWidth="3" />
        <path d="m120 56 6 6 12-13" fill="none" stroke="#1d2a23" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="148" cy="88" r="5" fill="#e8795c" />
      </svg>
    )
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 180 120" className="h-28 w-full">
      <ellipse cx="90" cy="106" rx="66" ry="8" fill="#1d2a23" opacity=".12" />
      <rect x="36" y="70" width="108" height="10" rx="5" fill="#1d2a23" />
      <rect x="48" y="80" width="6" height="22" rx="3" fill="#1d2a23" />
      <rect x="126" y="80" width="6" height="22" rx="3" fill="#1d2a23" />
      <rect x="62" y="28" width="54" height="40" rx="5" fill="#fffaf0" stroke="#1d2a23" strokeWidth="3" />
      <rect x="72" y="39" width="34" height="4" rx="2" fill="#c85f44" />
      <rect x="72" y="49" width="22" height="4" rx="2" fill="#5c645b" opacity=".6" />
      <circle cx="132" cy="54" r="14" fill="#9ecfc0" stroke="#1d2a23" strokeWidth="3" />
      <path d="M132 47v14M125 54h14" stroke="#1d2a23" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

function StudioIcon({ kind, dark = false }) {
  const stroke = dark ? '#fffaf0' : '#1d2a23'
  if (kind === 'poster') {
    return (
      <svg aria-hidden="true" viewBox="0 0 44 44" fill="none" className="h-11 w-11">
        <rect x="5" y="5" width="34" height="34" rx="7" stroke={stroke} strokeWidth="2" />
        <circle cx="16" cy="16" r="4" fill="#e8795c" />
        <path d="M10 32 19 22l7 6 4-4 5 8H10Z" fill={stroke} opacity=".85" />
      </svg>
    )
  }
  if (kind === 'video') {
    return (
      <svg aria-hidden="true" viewBox="0 0 44 44" fill="none" className="h-11 w-11">
        <rect x="6" y="9" width="32" height="26" rx="7" stroke={stroke} strokeWidth="2" />
        <path d="m19 16 10 6-10 6V16Z" fill="#f0c259" />
      </svg>
    )
  }
  if (kind === 'kit') {
    return (
      <svg aria-hidden="true" viewBox="0 0 44 44" fill="none" className="h-11 w-11">
        <rect x="6" y="8" width="22" height="28" rx="5" fill={stroke} opacity=".14" stroke={stroke} strokeWidth="2" />
        <rect x="16" y="13" width="22" height="24" rx="5" fill="#fffaf0" stroke={stroke} strokeWidth="2" />
        <path d="M22 22h10M22 28h7" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    )
  }
  if (kind === 'canva') {
    return (
      <svg aria-hidden="true" viewBox="0 0 44 44" fill="none" className="h-11 w-11">
        <circle cx="22" cy="22" r="16" fill="#1f5145" />
        <path d="M26.5 18.2c-1-1.5-2.6-2.3-4.5-2.3-3.2 0-5.4 2.5-5.4 6.1s2.2 6.1 5.4 6.1c2 0 3.6-.9 4.7-2.5" stroke="#fffaf0" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 44 44" fill="none" className="h-11 w-11">
      <path d="M7 20v4a3 3 0 0 0 3 3h4l10 8V9L14 17h-4a3 3 0 0 0-3 3Z" fill={stroke} />
      <path d="M30 16c3 3 3 9 0 12M35 12c5 5 5 15 0 20" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

function MarqueeRow() {
  const items = [...MARQUEE, ...MARQUEE]
  return (
    <div className="ed-marquee border-y border-ink/12 bg-[#f0c259] py-3 text-ink">
      <div className="ed-marquee-track flex w-max items-center gap-8">
        {items.map((item, index) => (
          <span
            key={`${item}-${index}`}
            className="flex items-center gap-8 text-sm font-semibold tracking-[0.01em] whitespace-nowrap"
          >
            {item}
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-ink/45" aria-hidden="true" />
          </span>
        ))}
      </div>
    </div>
  )
}

function LandingPage() {
  return (
    <div className="landing-page ed-page overflow-hidden">
      <section className="ed-hero relative border-b border-ink/10 px-5 pt-12 pb-16 sm:px-8 sm:pt-16 lg:px-12 lg:pt-20 lg:pb-24">
        <div className="ed-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto grid w-full max-w-[1360px] items-center gap-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
          <div className="max-w-[700px]">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-ink/15 bg-paper-light/80 px-4 py-2 text-sm font-semibold text-ink shadow-[0_2px_0_rgba(29,42,35,0.08)]">
              <SparkIcon className="h-4 w-4 text-coral-deep" />
              AI ad studio for homepreneurs and social sellers
            </div>

            <h1 className="mt-6 font-editorial text-[clamp(3.4rem,7.8vw,7.2rem)] leading-[0.88] tracking-[-0.035em] text-ink text-balance">
              A whole ad studio for the shop in your{' '}
              <span className="relative inline-block text-coral-deep italic">
                spare room.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 320 18"
                  className="absolute -bottom-2 left-0 h-3 w-full text-[#f0c259]"
                  preserveAspectRatio="none"
                >
                  <path d="M4 12C68 4 140 15 204 8c42-4 78-4 112 1" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
                </svg>
              </span>
            </h1>

            <p className="mt-8 max-w-[560px] text-lg leading-relaxed text-ink-soft sm:text-xl">
              Turn one occasion into grounded caption and WhatsApp copy, a natural
              voiceover, an AI poster and a basic beta video. Built on Sarvam,
              with AI visuals by Treg.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <AppLink
                to="/projects/new"
                className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-ink px-6 py-3.5 text-base font-bold text-paper shadow-[0_4px_0_#c85f44] transition-transform hover:-translate-y-0.5 hover:bg-cobalt focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-coral"
              >
                Create your first ad
                <ArrowIcon className="h-5 w-5" />
              </AppLink>
              <a
                href="#how-it-works"
                className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full border border-ink/20 bg-paper-light px-6 py-3.5 text-base font-bold text-ink transition-colors hover:border-ink/45 hover:bg-paper-deep/60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
              >
                See how it works
              </a>
            </div>

            <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-ink-soft">
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#2c6e5d]" aria-hidden="true" />
                Copy and voice by Sarvam
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#e8795c]" aria-hidden="true" />
                AI posters by Treg
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#4d8da1]" aria-hidden="true" />
                12 Indian languages
              </span>
            </div>

            <p className="mt-5 max-w-[560px] text-sm leading-relaxed text-ink-soft">
              The app stays in English. Your ad language choice applies to
              generated ads only. One paid request per click and no automatic
              retries.
            </p>
          </div>

          <div className="relative flex justify-center lg:justify-end">
            <div className="ed-hero-sticker ed-hero-sticker-a hidden rounded-2xl bg-[#e8795c] px-4 py-3 text-sm font-bold text-[#fffaf0] shadow-lg sm:block">
              Caption, voice and visuals in one place
            </div>
            <div className="ed-hero-sticker ed-hero-sticker-b hidden rounded-2xl bg-[#b9dce8] px-4 py-3 text-sm font-bold text-ink shadow-lg sm:block">
              Made for real small businesses
            </div>
            <div className="ed-phone-stage relative w-full max-w-[500px]">
              <HeroAdShop />
            </div>
          </div>
        </div>
      </section>

      <MarqueeRow />

      <section className="landing-section px-5 py-20 sm:px-8 sm:py-24 lg:px-12 lg:py-28" aria-labelledby="personas-title">
        <div className="mx-auto w-full max-w-[1360px]">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-sm tracking-[0.14em] text-coral-deep uppercase">
                Who it is for
              </p>
              <h2 id="personas-title" className="mt-3 max-w-3xl font-editorial text-[clamp(2.8rem,5.8vw,5.4rem)] leading-[0.92] tracking-[-0.035em] text-ink">
                Built for the way you already sell.
              </h2>
            </div>
            <p className="max-w-sm text-base leading-relaxed text-ink-soft">
              No agency brief. No blank design canvas. Start from the occasion
              you already have in mind.
            </p>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {PERSONAS.map((persona, index) => (
              <Reveal key={persona.title} delay={index * 90}>
                <article className={`ed-card-lift flex h-full flex-col rounded-[2rem] border border-ink/12 p-6 sm:p-7 ${persona.tint}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-medium text-ink/65">{persona.number}</span>
                    <span className="rounded-full border border-ink/20 bg-paper-light/60 px-3 py-1 text-sm font-semibold text-ink">
                      For you
                    </span>
                  </div>
                  <div className="mt-6 rounded-2xl bg-paper-light/55 px-4 py-3">
                    <PersonaArt kind={persona.art} />
                  </div>
                  <h3 className="mt-6 font-editorial text-4xl leading-none tracking-[-0.025em] text-ink">
                    {persona.title}
                  </h3>
                  <p className="mt-3 text-base leading-relaxed text-ink/75">{persona.body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="landing-section border-y border-ink/10 bg-[#fffaf0] px-5 py-20 sm:px-8 sm:py-24 lg:px-12 lg:py-28">
        <div className="mx-auto w-full max-w-[1360px]">
          <div className="grid gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <p className="font-mono text-sm tracking-[0.14em] text-coral-deep uppercase">
                How it works
              </p>
              <h2 className="mt-3 font-editorial text-[clamp(3rem,6vw,5.8rem)] leading-[0.9] tracking-[-0.035em] text-ink">
                From one sentence to a post you can share.
              </h2>
              <p className="mt-5 max-w-md text-base leading-relaxed text-ink-soft">
                Every step is deliberate. You choose the idea, edit the words,
                trigger visual generation and decide where it goes.
              </p>
              <div className="mt-8 rounded-3xl border border-ink/12 bg-[#f8e4af] p-5">
                <p className="text-sm font-bold tracking-[0.08em] text-ink uppercase">Sarvam at the core</p>
                <p className="mt-2 text-base leading-relaxed text-ink/80">
                  Copy, creative direction, language and voice all run through
                  Sarvam. Treg is only for AI visuals and product context.
                </p>
              </div>
            </div>

            <div className="grid gap-4">
              {STEPS.map((step, index) => (
                <Reveal key={step.number} delay={index * 70}>
                  <article className="grid gap-5 rounded-[2rem] border border-ink/12 bg-paper p-5 shadow-[0_2px_0_rgba(29,42,35,0.06)] sm:grid-cols-[auto_1fr] sm:items-start sm:p-7">
                    <div className={`grid h-14 w-14 place-items-center rounded-2xl font-editorial text-3xl leading-none ${step.accent}`}>
                      {step.number}
                    </div>
                    <div>
                      <p className="font-mono text-sm tracking-[0.12em] text-ink-soft uppercase">{step.kicker}</p>
                      <h3 className="mt-2 font-editorial text-3xl leading-[0.98] tracking-[-0.02em] text-ink sm:text-4xl">
                        {step.title}
                      </h3>
                      <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-soft">{step.body}</p>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="studio" className="landing-section px-5 py-20 sm:px-8 sm:py-24 lg:px-12 lg:py-28">
        <div className="mx-auto w-full max-w-[1360px]">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-sm tracking-[0.14em] text-coral-deep uppercase">
                Inside the studio
              </p>
              <h2 className="mt-3 max-w-4xl font-editorial text-[clamp(3rem,6vw,5.8rem)] leading-[0.9] tracking-[-0.035em] text-ink">
                Every piece, already thought through.
              </h2>
            </div>
            <p className="max-w-sm text-base leading-relaxed text-ink-soft">
              A creative kit, a real AI poster, a labelled beta video and an
              honest handoff to Canva and your social apps.
            </p>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-12">
            {STUDIO_CARDS.map((card, index) => {
              const dark = card.tag === 'Beta video'
              return (
                <Reveal key={card.tag} className={card.className} delay={index * 80}>
                  <article className={`ed-card-lift flex h-full flex-col rounded-[2rem] border p-6 sm:p-7 ${dark ? 'border-paper/12' : 'border-ink/12'} ${card.className}`}>
                    <div className="flex items-center justify-between gap-3">
                      <span className={`rounded-full px-3 py-1 text-sm font-bold ${dark ? 'bg-[#f0c259] text-ink' : 'bg-ink text-paper'}`}>
                        {card.tag}
                      </span>
                      <span className={`grid h-14 w-14 place-items-center rounded-2xl ${card.accent}`}>
                        <StudioIcon kind={card.icon} dark={dark} />
                      </span>
                    </div>
                    <h3 className={`mt-8 font-editorial text-[clamp(2.3rem,4vw,3.6rem)] leading-[0.95] tracking-[-0.025em] ${dark ? 'text-paper' : 'text-ink'}`}>
                      {card.title}
                    </h3>
                    <p className={`mt-4 max-w-xl text-base leading-relaxed ${dark ? 'text-paper/72' : 'text-ink/72'}`}>
                      {card.body}
                    </p>
                    {dark ? (
                      <p className="mt-6 inline-flex w-fit rounded-full border border-paper/20 px-3 py-1 text-sm font-medium text-[#f0c259]">
                        Beta · Pre-release · Still under development
                      </p>
                    ) : null}
                  </article>
                </Reveal>
              )
            })}
          </div>
        </div>
      </section>

      <section id="sarvam" className="landing-section relative overflow-hidden bg-night px-5 py-20 text-paper sm:px-8 sm:py-24 lg:px-12 lg:py-28">
        <div className="ed-sarvam-glow pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto w-full max-w-[1360px]">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <div>
              <p className="font-mono text-sm tracking-[0.14em] text-[#f0c259] uppercase">
                Why Sarvam
              </p>
              <h2 className="mt-3 font-editorial text-[clamp(3.2rem,6.4vw,6.4rem)] leading-[0.88] tracking-[-0.035em] text-paper">
                Built on Sarvam. Made for how India sells.
              </h2>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-paper/72">
                Sarvam is the single intelligence behind the words, the
                direction and the voice. That keeps your ads grounded in your
                business and fluent in the language your customers read.
              </p>
              <div className="mt-8 inline-flex flex-wrap items-center gap-3 rounded-2xl border border-paper/15 bg-white/[0.05] px-4 py-3">
                <span className="text-sm font-semibold text-[#f0c259]">Treg</span>
                <span className="text-sm text-paper/70">
                  AI image generation and product page context only. No direct
                  Gemini billing.
                </span>
              </div>
            </div>

            <div className="grid gap-4">
              {SARVAM_PILLARS.map((pillar, index) => (
                <Reveal key={pillar.model} delay={index * 80}>
                  <article className="rounded-[1.8rem] border border-paper/14 bg-white/[0.055] p-6 backdrop-blur-sm sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-sm tracking-[0.12em] text-[#9ecfc0] uppercase">{pillar.label}</p>
                      <p className="rounded-full bg-[#f0c259] px-3 py-1 text-sm font-bold text-ink">{pillar.model}</p>
                    </div>
                    <p className="mt-4 text-base leading-relaxed text-paper/78 sm:text-lg">{pillar.body}</p>
                  </article>
                </Reveal>
              ))}
              <article className="rounded-[1.8rem] border border-[#e8795c]/45 bg-[#e8795c]/12 p-6 sm:p-7">
                <p className="text-base leading-relaxed text-paper/88">
                  <span className="font-bold text-[#f8e4af]">Language note:</span>{' '}
                  Ad language applies to generated ads only. The app interface
                  stays in English. Review AI poster text before posting,
                  especially in languages outside English.
                </p>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section id="languages" className="landing-section border-b border-ink/10 bg-[#b9dce8] px-5 py-20 sm:px-8 sm:py-24 lg:px-12 lg:py-28">
        <div className="mx-auto w-full max-w-[1360px]">
          <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
            <div>
              <p className="font-mono text-sm tracking-[0.14em] text-ink/70 uppercase">
                12 Indian languages
              </p>
              <h2 className="mt-3 font-editorial text-[clamp(3rem,6vw,5.8rem)] leading-[0.9] tracking-[-0.035em] text-ink">
                Write like your customer talks.
              </h2>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-ink/75 sm:text-lg">
                Choose the language for your generated ad, not for the app.
                Your dashboard, buttons and guidance stay in clear English.
              </p>
              <div className="mt-7 rounded-3xl border border-ink/15 bg-paper-light/72 p-5">
                <p className="text-sm font-bold tracking-[0.08em] text-ink uppercase">Maithili limits, stated plainly</p>
                <p className="mt-2 text-base leading-relaxed text-ink/78">
                  Maithili text ads and speech input are supported. Voiceover
                  is not available in Maithili yet because Bulbul v4 does not
                  offer Maithili speech synthesis. AI poster lettering should
                  be checked before posting.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {LANGUAGES.map((language) => (
                <div
                  key={language.code}
                  className="flex min-h-20 flex-col justify-between rounded-2xl border border-ink/12 bg-paper-light/72 px-4 py-3 transition-transform hover:-translate-y-0.5"
                >
                  <span className="text-base leading-snug font-semibold text-ink" lang={language.code}>
                    {language.label}
                  </span>
                  <span className="font-mono text-sm tracking-[0.12em] text-ink/55 uppercase">
                    {language.code}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-[#e8795c] px-5 py-20 text-[#fffaf0] sm:px-8 sm:py-24 lg:px-12 lg:py-28">
        <div className="ed-cta-sun pointer-events-none absolute -top-24 -right-20 h-72 w-72 rounded-full bg-[#f0c259]" aria-hidden="true" />
        <div className="ed-cta-ring pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full border-[28px] border-[#fffaf0]/20" aria-hidden="true" />
        <div className="relative mx-auto flex w-full max-w-[1200px] flex-col items-start gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-mono text-sm tracking-[0.14em] text-[#fffaf0]/80 uppercase">
              Start with one idea
            </p>
            <h2 className="mt-4 max-w-4xl font-editorial text-[clamp(3.2rem,7vw,7rem)] leading-[0.86] tracking-[-0.04em] text-balance">
              Your next post is closer than you think.
            </h2>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#fffaf0]/85">
              Tell AutoAd what you are selling and who it is for. Pick an
              angle. Leave with words, a voice and a poster you can actually use.
            </p>
          </div>
          <AppLink
            to="/projects/new"
            className="inline-flex min-h-14 shrink-0 items-center justify-center gap-2 rounded-full bg-[#fffaf0] px-7 py-4 text-base font-bold text-ink shadow-[0_5px_0_#1d2a23] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#fffaf0]"
          >
            Open the studio
            <ArrowIcon className="h-5 w-5" />
          </AppLink>
        </div>
      </section>
    </div>
  )
}

export default LandingPage
