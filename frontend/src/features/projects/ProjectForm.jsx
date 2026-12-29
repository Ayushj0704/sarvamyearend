import { useEffect, useId, useRef, useState } from 'react'
import { AppLink } from '../../app/router.jsx'
import Notice from '../../components/Notice.jsx'
import Spinner from '../../components/Spinner.jsx'
import { ApiError } from '../../lib/api.js'
import { requestLinkPreview, requestSocialPreview } from '../ads/api.js'
import { requestLinkContext } from '../ads/aiStudioApi.js'
import { LOGO_ACCEPT, prepareLogoFile } from './logo.js'
import {
  LANGUAGES,
  PROFILE_LIMITS,
  SOCIAL_INSIGHT_PLATFORMS,
  SOCIAL_INSIGHT_TTL_MS,
  TONES,
  createEmptyProfile,
  isSocialInsightFilled,
  isSocialInsightStale,
  normalizeSocialInsights,
  socialInsightSourceLabel,
  supportsVoiceover,
  validateProfile,
} from './model.js'

const INPUT_BASE =
  'ui-input w-full rounded-xl border bg-white px-3.5 py-3 text-base text-ink placeholder:text-ink-soft/60 shadow-sm transition-colors focus:outline-none focus:ring-2'
const INPUT_NORMAL =
  'border-ink/15 focus:border-ink focus:ring-ink/15'
const INPUT_INVALID =
  'border-red-400 focus:border-red-700 focus:ring-red-600/15'

function fieldClass(hasError) {
  return `${INPUT_BASE} ${hasError ? INPUT_INVALID : INPUT_NORMAL}`
}

function FieldError({ id, children }) {
  if (!children) return null
  return (
    <p id={id} className="mt-1.5 text-sm font-medium text-red-700">
      {children}
    </p>
  )
}

function formatSocialInsightDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function ProjectForm({
  initialProfile,
  submitLabel,
  cancelTo,
  cancelLabel = 'Cancel',
  onSubmit,
  submitError = '',
}) {
  const idPrefix = useId()
  const mountedRef = useRef(true)
  useEffect(
    () => () => {
      mountedRef.current = false
    },
    [],
  )
  const [values, setValues] = useState(() => ({
    ...createEmptyProfile(),
    ...(initialProfile ?? {}),
    socialInsights: normalizeSocialInsights(initialProfile?.socialInsights),
  }))
  const [errors, setErrors] = useState({})
  const [linkStatus, setLinkStatus] = useState(null)
  const [isReadingLink, setIsReadingLink] = useState(false)
  const [isReadingTreg, setIsReadingTreg] = useState(false)
  const [socialBusy, setSocialBusy] = useState('')
  const [socialFeedback, setSocialFeedback] = useState({})
  const [logoBusy, setLogoBusy] = useState(false)

  function clearFieldError(name) {
    if (!errors[name]) return
    setErrors((current) => {
      const next = { ...current }
      delete next[name]
      return next
    })
  }

  async function handleLogoChange(event) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    clearFieldError('logoDataUrl')
    setLogoBusy(true)
    try {
      const logoDataUrl = await prepareLogoFile(file)
      if (!mountedRef.current) return
      setValues((current) => ({ ...current, logoDataUrl }))
    } catch (caught) {
      if (!mountedRef.current) return
      setErrors((current) => ({
        ...current,
        logoDataUrl:
          caught instanceof Error && caught.message
            ? caught.message
            : 'Could not prepare that logo. Choose a smaller PNG, JPG or WebP image.',
      }))
    } finally {
      if (mountedRef.current) setLogoBusy(false)
    }
  }

  function handleRemoveLogo() {
    if (logoBusy) return
    setValues((current) => ({ ...current, logoDataUrl: '' }))
    clearFieldError('logoDataUrl')
  }

  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    if (errors[name]) {
      setErrors((current) => {
        const next = { ...current }
        delete next[name]
        return next
      })
    }
  }

  function handleSocialChange(event) {
    const { name, value } = event.target
    setValues((current) => ({
      ...current,
      socialLinks: { ...(current.socialLinks ?? {}), [name]: value },
    }))
    if (errors.socialLinks) {
      setErrors((current) => {
        const next = { ...current }
        delete next.socialLinks
        return next
      })
    }
  }

  function clearSocialFeedback(platform) {
    setSocialFeedback((current) => {
      if (!current[platform]) return current
      const next = { ...current }
      delete next[platform]
      return next
    })
  }

  function handleSocialInsightChange(platform, field, value) {
    setValues((current) => ({
      ...current,
      socialInsights: normalizeSocialInsights(current.socialInsights).map(
        (item) => {
          if (item.platform !== platform) return item
          if (field === 'summary' || field === 'profileUrl') {
            const now = new Date()
            const nextSummary = field === 'summary' ? value : item.summary
            const hasSummary = Boolean(nextSummary.trim())
            return {
              ...item,
              [field]: value,
              source: 'manual',
              fetchedAt: hasSummary ? now.toISOString() : '',
              expiresAt: hasSummary
                ? new Date(now.getTime() + SOCIAL_INSIGHT_TTL_MS).toISOString()
                : '',
            }
          }
          return { ...item, [field]: value }
        },
      ),
    }))
    if (errors.socialInsights) {
      setErrors((current) => {
        const next = { ...current }
        delete next.socialInsights
        return next
      })
    }
    clearSocialFeedback(platform)
  }

  function handleClearSocialInsight(platform) {
    setValues((current) => ({
      ...current,
      socialInsights: normalizeSocialInsights(current.socialInsights).map(
        (item) =>
          item.platform === platform
            ? {
                platform,
                handle: '',
                profileUrl: '',
                summary: '',
                source: 'manual',
                fetchedAt: '',
                expiresAt: '',
              }
            : item,
      ),
    }))
    clearSocialFeedback(platform)
    if (errors.socialInsights) {
      setErrors((current) => {
        const next = { ...current }
        delete next.socialInsights
        return next
      })
    }
  }

  async function handleSaveSocialInsight(platform) {
    const currentInsight = normalizeSocialInsights(values.socialInsights).find(
      (item) => item.platform === platform,
    )
    if (!currentInsight) return
    const url = currentInsight.profileUrl.trim()
    const summary = currentInsight.summary.trim()
    if (!url && !summary && !currentInsight.handle.trim()) {
      setSocialFeedback((current) => ({
        ...current,
        [platform]: {
          tone: 'warning',
          message: 'Add a profile link or type social insights first.',
        },
      }))
      return
    }
    if (url && !/^https?:\/\//i.test(url)) {
      setSocialFeedback((current) => ({
        ...current,
        [platform]: {
          tone: 'error',
          message: 'Start the profile link with http:// or https://.',
        },
      }))
      return
    }

    setSocialBusy(platform)
    clearSocialFeedback(platform)
    try {
      const result = await requestSocialPreview({
        platform,
        url,
        manualText: summary,
      })
      if (!mountedRef.current) return
      const nextInsight = result?.insight
      if (nextInsight) {
        setValues((current) => ({
          ...current,
          socialInsights: normalizeSocialInsights(current.socialInsights).map(
            (item) =>
              item.platform === platform
                ? {
                    ...item,
                    handle: item.handle || nextInsight.handle || '',
                    profileUrl: nextInsight.profile_url || item.profileUrl,
                    summary: nextInsight.summary || item.summary,
                    source: nextInsight.source || 'manual',
                    fetchedAt: nextInsight.fetched_at || '',
                    expiresAt: nextInsight.expires_at || '',
                  }
                : item,
          ),
        }))
      }
      setSocialFeedback((current) => ({
        ...current,
        [platform]: {
          tone: result?.status === 'manual_required' ? 'warning' : 'info',
          message:
            result?.message ||
            (result?.status === 'manual_required'
              ? 'Paste what you want ads to know, then save these insights.'
              : 'Social insights saved.'),
        },
      }))
    } catch (caught) {
      setSocialFeedback((current) => ({
        ...current,
        [platform]: {
          tone: 'error',
          message:
            caught instanceof ApiError
              ? caught.message
              : 'Could not check that link. You can still type and save insights manually.',
        },
      }))
    } finally {
      if (mountedRef.current) setSocialBusy('')
    }
  }

  async function handleReadLink() {
    const url = (values.productLink ?? '').trim()
    if (!url) {
      setErrors((current) => ({
        ...current,
        productLink: 'Paste a product or store page link first.',
      }))
      return
    }
    if (!/^https?:\/\//i.test(url)) {
      setErrors((current) => ({
        ...current,
        productLink: 'Start the link with http:// or https://.',
      }))
      return
    }
    setIsReadingLink(true)
    setLinkStatus(null)
    try {
      const preview = await requestLinkPreview({ url })
      const lines = []
      if (preview?.site_name) lines.push(preview.site_name)
      if (preview?.title) lines.push(preview.title)
      if (preview?.description) lines.push(preview.description)
      const found = lines.join(' - ').slice(0, PROFILE_LIMITS.productInsights)
      if (!found) {
        setLinkStatus({
          tone: 'error',
          message: 'No public product details were found. Type them manually below.',
        })
        return
      }
      setValues((current) => ({
        ...current,
        productInsights: found,
      }))
      setErrors((current) => {
        const next = { ...current }
        delete next.productInsights
        delete next.productLink
        return next
      })
      setLinkStatus({
        tone: 'success',
        message: 'Public page details added below. Edit them to keep only what is accurate.',
      })
    } catch (error) {
      setLinkStatus({
        tone: 'error',
        message:
          error instanceof ApiError
            ? error.message
            : 'Could not read that link. You can type product details manually.',
      })
    } finally {
      setIsReadingLink(false)
    }
  }

  async function handleReadLinkWithTreg() {
    const url = (values.productLink ?? '').trim()
    if (!url) {
      setErrors((current) => ({
        ...current,
        productLink: 'Paste a product or store page link first.',
      }))
      return
    }
    if (!/^https?:\/\//i.test(url)) {
      setErrors((current) => ({
        ...current,
        productLink: 'Start the link with http:// or https://.',
      }))
      return
    }
    setIsReadingTreg(true)
    setLinkStatus(null)
    try {
      const context = await requestLinkContext({ url })
      const lines = [context?.title, context?.description, context?.context_text]
        .map((value) => (typeof value === 'string' ? value.trim() : ''))
        .filter(Boolean)
      const found = lines.join('\n').slice(0, PROFILE_LIMITS.productInsights)
      if (!found) {
        setLinkStatus({
          tone: 'error',
          message:
            'Treg could not find readable product context. Type details manually below.',
        })
        return
      }
      setValues((current) => ({ ...current, productInsights: found }))
      setErrors((current) => {
        const next = { ...current }
        delete next.productInsights
        delete next.productLink
        return next
      })
      setLinkStatus({
        tone: 'success',
        message:
          context?.message ||
          'Product context read with Treg. Review before generating.',
      })
    } catch (error) {
      setLinkStatus({
        tone: 'error',
        message:
          error instanceof ApiError
            ? error.message
            : 'Could not read that link with Treg. You can type product details manually.',
      })
    } finally {
      setIsReadingTreg(false)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (logoBusy) return
    const check = validateProfile(values)
    if (!check.valid) {
      setErrors(check.errors)
      const firstInvalid = Object.keys(check.errors)[0]
      const field = event.currentTarget.elements.namedItem(firstInvalid)
      if (field instanceof HTMLElement) field.focus()
      return
    }

    setErrors({})
    onSubmit(check.profile)
  }

  const fieldId = (name) => `${idPrefix}-${name}`
  const errorId = (name) => `${idPrefix}-${name}-error`
  const helpId = (name) => `${idPrefix}-${name}-help`
  const describedBy = (name) =>
    [errors[name] ? errorId(name) : null, helpId(name)].filter(Boolean).join(' ')
  const socialInsightValues = normalizeSocialInsights(values.socialInsights)

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-7">
      {submitError ? (
        <Notice tone="error">
          <span className="font-semibold">Couldn&apos;t save this project.</span>{' '}
          {submitError}
        </Notice>
      ) : null}

      <p className="ui-kicker">Business basics</p>

      <div>
        <label
          htmlFor={fieldId('businessName')}
          className="block text-sm font-semibold text-ink"
        >
          Business name
        </label>
        <p id={helpId('businessName')} className="mt-1 text-sm text-ink-soft">
          The name your customers know you by.
        </p>
        <input
          id={fieldId('businessName')}
          name="businessName"
          type="text"
          value={values.businessName}
          onChange={handleChange}
          maxLength={PROFILE_LIMITS.businessName}
          placeholder="e.g. Meera Candles"
          autoComplete="organization"
          required
          aria-invalid={errors.businessName ? 'true' : undefined}
          aria-describedby={describedBy('businessName')}
          className={`mt-3 ${fieldClass(errors.businessName)}`}
        />
        <FieldError id={errorId('businessName')}>
          {errors.businessName}
        </FieldError>
      </div>

      <div>
        <p className="block text-sm font-semibold text-ink">
          Business logo{' '}
          <span className="font-normal text-ink-soft/80">(optional)</span>
        </p>
        <p id={helpId('logoDataUrl')} className="mt-1 text-sm text-ink-soft">
          Add your logo once. AutoAd uses it as the brand mark on AI posters.
        </p>
        <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-ink/10 bg-paper-light/55 p-3.5 sm:flex-row sm:items-center">
          <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-ink/10 bg-white">
            {values.logoDataUrl ? (
              <img
                src={values.logoDataUrl}
                alt="Business logo preview"
                className="h-full w-full object-contain p-2"
              />
            ) : (
              <span className="text-sm text-ink-soft/75">No logo</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-paper-light focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-cobalt">
                <input
                  id={fieldId('logoDataUrl')}
                  name="logoDataUrl"
                  type="file"
                  accept={LOGO_ACCEPT}
                  onChange={handleLogoChange}
                  disabled={logoBusy}
                  aria-invalid={errors.logoDataUrl ? 'true' : undefined}
                  aria-describedby={describedBy('logoDataUrl')}
                  className="sr-only"
                />
                {logoBusy ? <Spinner className="h-4 w-4" /> : null}
                {logoBusy
                  ? 'Preparing logo...'
                  : values.logoDataUrl
                    ? 'Replace logo'
                    : 'Upload logo'}
              </label>
              {values.logoDataUrl ? (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  disabled={logoBusy}
                  className="inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Remove logo
                </button>
              ) : null}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              PNG, JPG or WebP up to 5 MB. AutoAd stores the logo with this
              project and attaches it as a private, short-lived reference when
              you generate an AI poster.
            </p>
          </div>
        </div>
        <FieldError id={errorId('logoDataUrl')}>
          {errors.logoDataUrl}
        </FieldError>
      </div>

      <div>
        <label
          htmlFor={fieldId('products')}
          className="block text-sm font-semibold text-ink"
        >
          Products or services
        </label>
        <p id={helpId('products')} className="mt-1 text-sm text-ink-soft">
          List your main products or services. One per line or separated by
          commas.
        </p>
        <textarea
          id={fieldId('products')}
          name="products"
          value={values.products}
          onChange={handleChange}
          maxLength={PROFILE_LIMITS.products}
          rows={4}
          placeholder={'e.g. Handmade soy candles\nGift sets'}
          required
          aria-invalid={errors.products ? 'true' : undefined}
          aria-describedby={describedBy('products')}
          className={`mt-3 resize-y ${fieldClass(errors.products)}`}
        />
        <FieldError id={errorId('products')}>{errors.products}</FieldError>
      </div>

      <div>
        <label
          htmlFor={fieldId('prices')}
          className="block text-sm font-semibold text-ink"
        >
          Prices <span className="font-normal text-ink-soft/80">(optional)</span>
        </label>
        <p id={helpId('prices')} className="mt-1 text-sm text-ink-soft">
          Add prices only if you want them mentioned. AutoAd never invents
          prices or discounts.
        </p>
        <textarea
          id={fieldId('prices')}
          name="prices"
          value={values.prices}
          onChange={handleChange}
          maxLength={PROFILE_LIMITS.prices}
          rows={2}
          placeholder="e.g. Gift set ₹499 · Single candle ₹199"
          aria-invalid={errors.prices ? 'true' : undefined}
          aria-describedby={describedBy('prices')}
          className={`mt-3 resize-y ${fieldClass(errors.prices)}`}
        />
        <FieldError id={errorId('prices')}>{errors.prices}</FieldError>
      </div>

      <div className="border-t border-ink/10 pt-6">
        <p className="ui-kicker">Product page and social links (optional)</p>
        <p className="mt-1 text-sm text-ink-soft">
          Add a public product page so AutoAd can read its title and
          description for better ads, posters and videos. Nothing is invented
          when a page cannot be read.
        </p>

        <div className="mt-4">
          <label
            htmlFor={fieldId('productLink')}
            className="block text-sm font-semibold text-ink"
          >
            Product or store link
          </label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              id={fieldId('productLink')}
              name="productLink"
              type="url"
              inputMode="url"
              value={values.productLink}
              onChange={handleChange}
              maxLength={PROFILE_LIMITS.productLink}
              placeholder="https://your-shop.example/product"
              aria-invalid={errors.productLink ? 'true' : undefined}
              aria-describedby={describedBy('productLink')}
              className={fieldClass(errors.productLink)}
            />
            <button
              type="button"
              onClick={handleReadLink}
              disabled={isReadingLink || isReadingTreg}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-paper-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-wait disabled:opacity-60"
            >
              {isReadingLink ? <Spinner className="h-4 w-4" /> : null}
              {isReadingLink ? 'Reading page' : 'Read page details'}
            </button>
            <button
              type="button"
              onClick={handleReadLinkWithTreg}
              disabled={isReadingLink || isReadingTreg}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full border border-ink/15 bg-[#f8e4af] px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-[#f4d991] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-wait disabled:opacity-60"
              title="Reads public product page context with Treg for AI poster prompts."
            >
              {isReadingTreg ? <Spinner className="h-4 w-4" /> : null}
              {isReadingTreg ? 'Reading with Treg' : 'Read with Treg'}
            </button>
          </div>
          <p id={helpId('productLink')} className="mt-1 text-sm text-ink-soft">
            Only public pages on standard web ports. Private and local
            addresses are blocked. Treg reads product page context for poster
            generation only; copy and voice still run through Sarvam.
          </p>
          <FieldError id={errorId('productLink')}>{errors.productLink}</FieldError>
        </div>

        {linkStatus ? (
          <div className="mt-3">
            <Notice
              tone={linkStatus.tone === 'success' ? 'success' : 'error'}
              onDismiss={() => setLinkStatus(null)}
            >
              {linkStatus.message}
            </Notice>
          </div>
        ) : null}

        <div className="mt-4">
          <label
            htmlFor={fieldId('productInsights')}
            className="block text-sm font-semibold text-ink"
          >
            Product details for ads
          </label>
          <p id={helpId('productInsights')} className="mt-1 text-sm text-ink-soft">
            Confirmed details from the link, or type your own. Used as context
            for ideas, captions, posters and video text.
          </p>
          <textarea
            id={fieldId('productInsights')}
            name="productInsights"
            value={values.productInsights}
            onChange={handleChange}
            maxLength={PROFILE_LIMITS.productInsights}
            rows={3}
            placeholder="e.g. Hand-poured soy wax, jasmine scent, reusable glass jar"
            aria-invalid={errors.productInsights ? 'true' : undefined}
            aria-describedby={describedBy('productInsights')}
            className={`mt-3 resize-y ${fieldClass(errors.productInsights)}`}
          />
          <FieldError id={errorId('productInsights')}>
            {errors.productInsights}
          </FieldError>
        </div>

        <details className="mt-4 rounded-2xl border border-ink/10 bg-paper-light/50 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">
            Social links
          </summary>
          <p className="mt-2 text-sm text-ink-soft">
            Optional links you want ads to reference. AutoAd stores links as
            context and does not log in to or scrape private profiles.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {[
              ['instagram', 'Instagram link'],
              ['facebook', 'Facebook link'],
              ['x', 'X link'],
              ['youtube', 'YouTube link'],
              ['website', 'Website link'],
            ].map(([key, label]) => (
              <div key={key}>
                <label
                  htmlFor={fieldId(`social-${key}`)}
                  className="block text-sm font-semibold text-ink-soft"
                >
                  {label}
                </label>
                <input
                  id={fieldId(`social-${key}`)}
                  name={key}
                  type="url"
                  inputMode="url"
                  value={values.socialLinks?.[key] ?? ''}
                  onChange={handleSocialChange}
                  maxLength={PROFILE_LIMITS.socialLink}
                  placeholder="https://"
                  className={`mt-1.5 ${fieldClass(errors.socialLinks)}`}
                />
              </div>
            ))}
          </div>
          <FieldError id={errorId('socialLinks')}>{errors.socialLinks}</FieldError>
        </details>

        <details className="mt-4 rounded-2xl border border-ink/10 bg-paper-light/50 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">
            Social insights (optional)
          </summary>
          <p className="mt-2 text-sm text-ink-soft">
            Instagram, LinkedIn, X and TikTok need a login for profile details,
            so AutoAd never scrapes them. Paste what you want ads to know, or
            check a link to save a manual fallback. Saved insights guide ideas,
            captions and media direction.
          </p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {SOCIAL_INSIGHT_PLATFORMS.map(({ key, label }) => {
              const insight = socialInsightValues.find(
                (item) => item.platform === key,
              ) ?? {
                platform: key,
                handle: '',
                profileUrl: '',
                summary: '',
                source: 'manual',
                fetchedAt: '',
                expiresAt: '',
              }
              const hasContent = isSocialInsightFilled(insight)
              const stale = isSocialInsightStale(insight)
              const expiry = formatSocialInsightDate(insight.expiresAt)
              const feedback = socialFeedback[key]
              const busy = socialBusy === key
              return (
                <div
                  key={key}
                  className="rounded-xl border border-ink/10 bg-white p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">
                      {label} insights
                    </p>
                    {hasContent ? (
                      <span className="ui-tag">
                        {socialInsightSourceLabel(insight)}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={fieldId(`social-insight-${key}-url`)}
                        className="block text-sm font-semibold text-ink-soft"
                      >
                        {label} profile link (optional)
                      </label>
                      <input
                        id={fieldId(`social-insight-${key}-url`)}
                        type="url"
                        inputMode="url"
                        value={insight.profileUrl}
                        onChange={(event) =>
                          handleSocialInsightChange(
                            key,
                            'profileUrl',
                            event.target.value,
                          )
                        }
                        maxLength={PROFILE_LIMITS.socialInsightUrl}
                        placeholder="https://"
                        className={`mt-1.5 ${fieldClass(errors.socialInsights)}`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={fieldId(`social-insight-${key}-handle`)}
                        className="block text-sm font-semibold text-ink-soft"
                      >
                        Handle (optional)
                      </label>
                      <input
                        id={fieldId(`social-insight-${key}-handle`)}
                        type="text"
                        value={insight.handle}
                        onChange={(event) =>
                          handleSocialInsightChange(
                            key,
                            'handle',
                            event.target.value,
                          )
                        }
                        maxLength={PROFILE_LIMITS.socialInsightHandle}
                        placeholder="@yourbrand"
                        className={`mt-1.5 ${fieldClass(errors.socialInsights)}`}
                      />
                    </div>
                  </div>
                  <div className="mt-3">
                    <label
                      htmlFor={fieldId(`social-insight-${key}-summary`)}
                      className="block text-sm font-semibold text-ink-soft"
                    >
                      {label} notes for ads
                    </label>
                    <textarea
                      id={fieldId(`social-insight-${key}-summary`)}
                      rows={2}
                      value={insight.summary}
                      onChange={(event) =>
                        handleSocialInsightChange(
                          key,
                          'summary',
                          event.target.value,
                        )
                      }
                      maxLength={PROFILE_LIMITS.socialInsightSummary}
                      placeholder="Audience, content themes and what ads should reflect"
                      className={`mt-1.5 resize-y ${fieldClass(errors.socialInsights)}`}
                    />
                  </div>
                  {hasContent ? (
                    <p
                      className="mt-2 text-sm leading-relaxed text-ink-soft"
                      data-testid={`social-insight-status-${key}`}
                    >
                      {socialInsightSourceLabel(insight)}
                      {insight.expiresAt
                        ? stale
                          ? `. Review or save again to refresh${expiry ? ` after ${expiry}` : ''}.`
                          : expiry
                            ? `. Current until ${expiry}.`
                            : '.'
                        : '.'}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleSaveSocialInsight(key)}
                      disabled={Boolean(socialBusy)}
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-paper-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-wait disabled:opacity-60"
                    >
                      {busy ? <Spinner className="h-4 w-4" /> : null}
                      {busy
                        ? 'Checking'
                        : insight.profileUrl
                          ? 'Check link'
                          : 'Save insights'}
                    </button>
                    {hasContent ? (
                      <button
                        type="button"
                        onClick={() => handleClearSocialInsight(key)}
                        disabled={Boolean(socialBusy)}
                        className="ui-quiet-link rounded-lg text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>
                  {feedback ? (
                    <div className="mt-3">
                      <Notice
                        tone={feedback.tone}
                        onDismiss={() => clearSocialFeedback(key)}
                      >
                        {feedback.message}
                      </Notice>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
          <FieldError id={errorId('socialInsights')}>
            {errors.socialInsights}
          </FieldError>
        </details>
      </div>

      <div className="border-t border-ink/10 pt-6">
        <p className="ui-kicker">Ad defaults</p>
      </div>

      <div className="grid gap-7 sm:grid-cols-2">
        <div>
          <label
            htmlFor={fieldId('tone')}
            className="block text-sm font-semibold text-ink"
          >
            Tone
          </label>
          <p id={helpId('tone')} className="mt-1 text-sm text-ink-soft">
            How your ads should sound.
          </p>
          <select
            id={fieldId('tone')}
            name="tone"
            value={values.tone}
            onChange={handleChange}
            aria-invalid={errors.tone ? 'true' : undefined}
            aria-describedby={describedBy('tone')}
            className={`mt-3 ${fieldClass(errors.tone)}`}
          >
            {TONES.map((tone) => (
              <option key={tone.value} value={tone.value}>
                {tone.label}
              </option>
            ))}
          </select>
          <FieldError id={errorId('tone')}>{errors.tone}</FieldError>
        </div>

        <div>
          <label
            htmlFor={fieldId('language')}
            className="block text-sm font-semibold text-ink"
          >
            Ad language
          </label>
          <p id={helpId('language')} className="mt-1 text-sm text-ink-soft">
            Used for ads: ideas, captions, scripts, posters and video text.
            The AutoAd app interface stays in English. Voiceover audio uses
            Sarvam Bulbul and is not available for Maithili yet.
          </p>
          <select
            id={fieldId('language')}
            name="language"
            value={values.language}
            onChange={handleChange}
            aria-invalid={errors.language ? 'true' : undefined}
            aria-describedby={describedBy('language')}
            className={`mt-3 ${fieldClass(errors.language)}`}
          >
            {LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>
                {language.label}
              </option>
            ))}
          </select>
          <FieldError id={errorId('language')}>{errors.language}</FieldError>
          {errors.language ? null : values.language === 'mai' || !supportsVoiceover(values.language) ? (
            <p className="mt-2 rounded-xl bg-mint/25 px-3 py-2 text-sm leading-relaxed text-ink-soft">
              Maithili works for ad text and voice input. Generated voiceover
              audio is not available yet because Sarvam Bulbul does not support
              Maithili speech synthesis.
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-ink/12 pt-6 sm:flex-row sm:justify-end">
        <AppLink
          to={cancelTo}
          className="ui-secondary inline-flex min-h-12 items-center justify-center rounded-full border border-ink/15 bg-white px-6 py-3 text-base font-semibold text-ink transition-colors hover:bg-paper-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
        >
          {cancelLabel}
        </AppLink>
        <button
          type="submit"
          disabled={logoBusy}
          className="ui-primary inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full px-7 py-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-wait disabled:opacity-60"
        >
          {logoBusy ? 'Preparing logo...' : submitLabel}
        </button>
      </div>
    </form>
  )
}

export default ProjectForm
