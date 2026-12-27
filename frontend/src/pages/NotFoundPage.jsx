import { AppLink } from '../app/router.jsx'

function NotFoundPage({
  title = "We couldn't find that page",
  message = 'It may have moved, or the link may be incomplete.',
}) {
  return (
    <div className="mx-auto max-w-lg py-12 text-center sm:py-20">
      <p className="ui-kicker">
        Not found
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl">
        {title}
      </h1>
      <p className="mt-4 text-base leading-relaxed text-ink-soft">{message}</p>
      <AppLink
        to="/projects"
        className="ui-primary mt-8 inline-flex min-h-12 items-center justify-center rounded-full px-7 py-3 text-base font-semibold"
      >
        Back to projects
      </AppLink>
    </div>
  )
}

export default NotFoundPage
