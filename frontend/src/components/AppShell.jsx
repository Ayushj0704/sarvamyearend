import { AppLink } from '../app/router.jsx'

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="grid h-8 w-8 place-items-center rounded-lg bg-stone-900 text-sm font-bold text-stone-50"
    >
      A
    </span>
  )
}

function AppShell({ banner, children }) {
  return (
    <div className="min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-stone-900 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      <header className="border-b border-stone-200/80">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-5 sm:px-8">
          <AppLink
            to="/"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
            aria-label="AutoAd projects"
          >
            <BrandMark />
            <span className="text-lg font-semibold tracking-tight text-stone-900">
              AutoAd
            </span>
          </AppLink>
          <span className="hidden text-sm text-stone-500 sm:block">
            Ads for small businesses
          </span>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-5 pt-5 sm:px-8 sm:pt-6">
        {banner}
      </div>

      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl px-5 pt-6 pb-20 sm:px-8 sm:pt-10"
      >
        {children}
      </main>
    </div>
  )
}

export default AppShell
