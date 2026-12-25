import { useState } from 'react'
import './App.css'

const RESULT_FIELDS = [
  { key: 'instagram_caption', label: 'Instagram caption', rows: 5 },
  { key: 'whatsapp_message', label: 'WhatsApp message', rows: 5 },
  { key: 'voiceover_script', label: 'Voiceover script', rows: 4 },
]

function App() {
  const [description, setDescription] = useState('')
  const [language, setLanguage] = useState('en')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmed = description.trim()
    if (!trimmed) {
      setError('Please describe your product or business first.')
      return
    }

    setLoading(true)
    setError('')
    setResult(null)

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed, language }),
      })

      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }

      if (!response.ok) {
        const message =
          data && typeof data.detail === 'string'
            ? data.detail
            : 'Something went wrong. Make sure the backend is running and try again.'
        throw new Error(message)
      }

      if (
        !data ||
        typeof data.instagram_caption !== 'string' ||
        typeof data.whatsapp_message !== 'string' ||
        typeof data.voiceover_script !== 'string'
      ) {
        throw new Error('The server returned an unexpected response. Please try again.')
      }

      setResult(data)
    } catch (err) {
      const message =
        err instanceof TypeError
          ? 'Could not reach the server. Check that the backend is running and try again.'
          : err.message || 'Something went wrong. Please try again.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  function updateResult(key, value) {
    setResult((current) => (current ? { ...current, [key]: value } : current))
  }

  return (
    <main className="app">
      <h1>BolKeBecho</h1>
      <p className="tagline">Describe your product. Get ready-to-share ad copy.</p>

      <form onSubmit={handleSubmit}>
        <fieldset>
          <legend>Ad language</legend>
          <label>
            <input
              type="radio"
              name="language"
              value="en"
              checked={language === 'en'}
              onChange={(event) => setLanguage(event.target.value)}
              disabled={loading}
            />
            English
          </label>
          <label>
            <input
              type="radio"
              name="language"
              value="hi"
              checked={language === 'hi'}
              onChange={(event) => setLanguage(event.target.value)}
              disabled={loading}
            />
            हिन्दी
          </label>
        </fieldset>

        <label htmlFor="description">Describe your product or business</label>
        <textarea
          id="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={2000}
          rows={6}
          placeholder="For example: I run a home bakery and make chocolate truffle cakes to order."
          disabled={loading}
        />
        <p className="hint">
          {description.length}/2000 characters. The ad uses only the details you write here.
        </p>

        <button type="submit" disabled={loading || !description.trim()}>
          {loading ? 'Generating ad copy…' : 'Generate ad copy'}
        </button>
      </form>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {result && (
        <section className="results" aria-live="polite">
          <h2>Your ad copy</h2>
          {RESULT_FIELDS.map((field) => (
            <div key={field.key}>
              <label htmlFor={field.key}>{field.label}</label>
              <textarea
                id={field.key}
                value={result[field.key]}
                rows={field.rows}
                onChange={(event) => updateResult(field.key, event.target.value)}
              />
            </div>
          ))}
          <p className="hint">You can edit any field above.</p>
        </section>
      )}
    </main>
  )
}

export default App
