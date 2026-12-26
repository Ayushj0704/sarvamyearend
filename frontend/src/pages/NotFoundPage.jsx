import { AppLink } from '../app/router.jsx'

function NotFoundPage({
  title = "We couldn't find that page",
  message = 'It may have moved, or the link may be incomplete.',
}) {
  return (
    <div className="mx-auto max-w-lg py-12 text-center sm:py-20">
      <p className="text-xs font-semibold tracking-[0.2em] text-stone-500 uppercase">
        Not found
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-stone-900 sm:text-4xl">
        {title}
      </h1>
      <p className="mt-4 text-base leading-relaxed text-stone-600">{message}</p>
      <AppLink
        to="/"
        className="mt-8 inline-flex min-h-12 items-center justify-center rounded-full bg-stone-900 px-7 py-3 text-base font-semibold text-stone-50 transition-colors hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
      >
        Back to projects
      </AppLink>
    </div>
  )
}

export default NotFoundPage
