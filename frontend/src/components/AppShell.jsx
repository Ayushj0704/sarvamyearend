import { AppLink } from '../app/router.jsx'
import { useRouter } from '../app/router-context.js'
import { BrandMark, BrandWordmark } from './BrandLogo.jsx'

function ArrowUpRightIcon({ className = 'h-4 w-4' }) {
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

function LandingHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-ink/10 bg-paper/90 text-ink backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] w-full max-w-[1360px] items-center justify-between gap-3 px-5 sm:h-[84px] sm:px-8 lg:px-12">
        <AppLink
          to="/"
          className="flex shrink-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
          aria-label="AutoAd home"
        >
          <BrandMark className="h-14 w-14 sm:h-16 sm:w-16" />
          <BrandWordmark className="text-[1.65rem] text-ink sm:text-[1.95rem]" />
        </AppLink>

        <nav
          aria-label="Landing sections"
          className="hidden items-center gap-7 font-mono text-sm tracking-[0.13em] text-ink-soft uppercase lg:flex xl:gap-9"
        >
          <a
            href="#how-it-works"
            className="rounded-md transition-colors hover:text-coral-deep focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
          >
            How it works
          </a>
          <a
            href="#studio"
            className="rounded-md transition-colors hover:text-coral-deep focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
          >
            Studio
          </a>
          <a
            href="#languages"
            className="rounded-md transition-colors hover:text-coral-deep focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
          >
            Languages
          </a>
          <a
            href="#sarvam"
            className="rounded-md transition-colors hover:text-coral-deep focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
          >
            Why Sarvam
          </a>
        </nav>

        <nav aria-label="Main" className="flex items-center gap-1.5 sm:gap-3">
          <AppLink
            to="/projects"
            className="hidden min-h-11 items-center justify-center rounded-full px-3 py-2 text-sm font-semibold text-ink-soft transition-colors hover:bg-paper-deep/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt min-[390px]:inline-flex sm:px-4"
          >
            Projects
          </AppLink>
          <AppLink
            to="/projects/new"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold whitespace-nowrap text-paper transition-colors hover:bg-cobalt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral sm:px-5"
            aria-label="Create project"
          >
            <span className="sm:hidden">Create</span>
            <span className="hidden sm:inline">Create project</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </AppLink>
        </nav>
      </div>
    </header>
  )
}

function AppHeader() {
  const { path } = useRouter()
  const onProjects =
    path === '/projects' ||
    (path.startsWith('/projects/') && !path.endsWith('/new'))

  return (
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-paper/88 backdrop-blur-xl">
      <div className="mx-auto flex h-[74px] w-full max-w-6xl items-center justify-between gap-4 px-5 sm:h-[82px] sm:px-8">
        <AppLink
          to="/"
          className="flex items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
          aria-label="AutoAd home"
        >
          <BrandMark className="h-12 w-12 sm:h-14 sm:w-14" />
          <BrandWordmark className="text-[1.45rem] text-ink sm:text-[1.65rem]" />
        </AppLink>

        <nav aria-label="Main" className="flex items-center gap-1.5 sm:gap-2.5">
          <AppLink
            to="/projects"
            aria-current={onProjects ? 'page' : undefined}
            className="inline-flex min-h-10 items-center justify-center rounded-full px-3 py-2 text-sm font-semibold text-ink-soft transition-colors hover:bg-paper-deep/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt sm:px-4"
          >
            Projects
          </AppLink>
          <AppLink
            to="/projects/new"
            aria-current={path === '/projects/new' ? 'page' : undefined}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-ink px-3.5 py-2 text-sm font-bold text-paper transition-colors hover:bg-cobalt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral sm:px-4"
          >
            <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New project</span>
            <ArrowUpRightIcon className="hidden h-3.5 w-3.5 sm:block" />
          </AppLink>
        </nav>
      </div>
    </header>
  )
}

function AppFooter() {
  return (
    <footer className="app-footer mt-4 px-5 py-8 sm:px-8">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <BrandMark className="h-12 w-12" />
          <div>
            <p className="app-footer-mark text-sm font-bold">AutoAd studio</p>
            <p className="text-sm text-ink-soft">
              Private workspace with a local copy on this device. Ad language
              applies to generated ads only; the app stays in English.
            </p>
          </div>
        </div>
        <AppLink
          to="/"
          className="ui-quiet-link w-fit text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
        >
          Back to home
        </AppLink>
      </div>
    </footer>
  )
}

function LandingFooter() {
  return (
    <footer className="overflow-hidden bg-night px-5 pt-16 text-paper sm:px-8 lg:px-12">
      <div className="mx-auto w-full max-w-[1360px]">
        <div className="grid gap-10 border-b border-paper/12 pb-12 sm:grid-cols-[1.2fr_0.8fr] lg:gap-16">
          <div className="max-w-md">
            <div className="flex items-center gap-3.5">
              <BrandMark className="h-16 w-16 sm:h-[72px] sm:w-[72px]" />
              <BrandWordmark className="text-4xl text-paper" />
            </div>
            <p className="mt-5 text-base leading-relaxed text-paper/72">
              One calm studio for grounded ad copy, AI posters, voiceover and a
              basic beta video made for your next post.
            </p>
            <p className="mt-5 font-mono text-sm leading-relaxed tracking-[0.12em] text-mint uppercase">
              Homepreneurs · Social sellers · Solopreneurs
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm sm:gap-x-16">
            <div className="space-y-3">
              <p className="font-mono text-sm tracking-[0.14em] text-paper/50 uppercase">
                Explore
              </p>
              <p>
                <a
                  href="#how-it-works"
                  className="landing-footer-link text-paper/72 transition-colors hover:text-mint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
                >
                  How it works
                </a>
              </p>
              <p>
                <a
                  href="#studio"
                  className="landing-footer-link text-paper/72 transition-colors hover:text-mint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
                >
                  Inside the studio
                </a>
              </p>
              <p>
                <a
                  href="#languages"
                  className="landing-footer-link text-paper/72 transition-colors hover:text-mint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
                >
                  Languages
                </a>
              </p>
              <p>
                <a
                  href="#sarvam"
                  className="landing-footer-link text-paper/72 transition-colors hover:text-mint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
                >
                  Why Sarvam
                </a>
              </p>
            </div>
            <div className="space-y-3">
              <p className="font-mono text-sm tracking-[0.14em] text-paper/50 uppercase">
                Start
              </p>
              <p>
                <AppLink
                  to="/projects/new"
                  className="landing-footer-link text-paper/72 transition-colors hover:text-mint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
                >
                  Create a project
                </AppLink>
              </p>
              <p>
                <AppLink
                  to="/projects"
                  className="landing-footer-link text-paper/72 transition-colors hover:text-mint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
                >
                  Open my projects
                </AppLink>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 py-6 font-mono text-sm leading-relaxed tracking-[0.06em] text-paper/50 uppercase sm:flex-row sm:items-center sm:justify-between">
          <p>For homepreneurs, social sellers and solopreneurs.</p>
          <p>Private media storage. No automatic paid retries.</p>
        </div>

        <div className="landing-footer-wordmark-wrap select-none pb-2">
          <span
            aria-hidden="true"
            data-word="AutoAd"
            className="landing-footer-wordmark brand-wordmark block font-bold tracking-[-0.06em]"
          >
            AutoAd
          </span>
        </div>
      </div>
    </footer>
  )
}

function AppShell({ banner, children, variant = 'app' }) {
  const isLanding = variant === 'landing'
  return (
    <div
      id={isLanding ? 'top' : undefined}
      className={
        isLanding ? 'min-h-screen bg-paper' : 'app-shell min-h-screen bg-paper'
      }
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-paper"
      >
        Skip to content
      </a>

      {isLanding ? <LandingHeader /> : <AppHeader />}

      {banner ? (
        <div
          className={
            isLanding
              ? 'mx-auto w-full max-w-6xl px-5 pt-4 sm:px-8'
              : 'mx-auto w-full max-w-6xl px-5 pt-5 sm:px-8 sm:pt-6'
          }
        >
          {banner}
        </div>
      ) : null}

      <main
        id="main-content"
        className={
          isLanding
            ? ''
            : 'mx-auto w-full max-w-6xl px-5 pt-7 pb-20 sm:px-8 sm:pt-10'
        }
      >
        {children}
      </main>

      {isLanding ? <LandingFooter /> : <AppFooter />}
    </div>
  )
}

export default AppShell
