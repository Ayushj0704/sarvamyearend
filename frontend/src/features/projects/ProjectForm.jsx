import { useId, useState } from 'react'
import { AppLink } from '../../app/router.jsx'
import Notice from '../../components/Notice.jsx'
import Spinner from '../../components/Spinner.jsx'
import { ApiError } from '../../lib/api.js'
import { requestLinkPreview } from '../ads/api.js'
import {
  LANGUAGES,
  PROFILE_LIMITS,
  TONES,
  createEmptyProfile,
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

function ProjectForm({
  initialProfile,
  submitLabel,
  cancelTo,
  cancelLabel = 'Cancel',
  onSubmit,
  submitError = '',
}) {
  const idPrefix = useId()
  const [values, setValues] = useState(() => ({
    ...createEmptyProfile(),
    ...(initialProfile ?? {}),
  }))
  const [errors, setErrors] = useState({})
  const [linkStatus, setLinkStatus] = useState(null)
  const [isReadingLink, setIsReadingLink] = useState(false)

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

  function handleSubmit(event) {
    event.preventDefault()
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
              disabled={isReadingLink}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-paper-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-wait disabled:opacity-60"
            >
              {isReadingLink ? <Spinner className="h-4 w-4" /> : null}
              {isReadingLink ? 'Reading page' : 'Read page details'}
            </button>
          </div>
          <p id={helpId('productLink')} className="mt-1 text-sm text-ink-soft">
            Only public pages on standard web ports. Private and local
            addresses are blocked.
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
                  className="block text-xs font-semibold text-ink-soft"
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
            <p className="mt-2 rounded-xl bg-mint/25 px-3 py-2 text-xs leading-relaxed text-ink-soft">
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
          className="ui-primary inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full px-7 py-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

export default ProjectForm
