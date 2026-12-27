import { useId, useState } from 'react'
import { AppLink } from '../../app/router.jsx'
import Notice from '../../components/Notice.jsx'
import {
  LANGUAGES,
  PROFILE_LIMITS,
  TONES,
  createEmptyProfile,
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
            Used for ideas, captions, scripts and voiceover.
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
