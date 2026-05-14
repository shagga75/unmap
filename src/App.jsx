import { useState, useEffect, useRef, useCallback } from 'react'
import OpenAI from 'openai'

const LOADING_MESSAGES = [
  'Consulting locals who hate tourists...',
  'Avoiding every TripAdvisor list ever made...',
  'Asking the bartender nobody else asks...',
  'Finding streets that don\'t appear on Google Maps...',
  'Bribing the neighborhood cat for information...',
  'Cross-referencing with people who live there, not visit...',
  'Removing all monuments from the equation...',
  'Sourcing tips from taxi drivers with opinions...',
]

const DAY_SECTIONS = ['morning', 'afternoon', 'evening']

const SECTION_ICONS = {
  morning: '◎',
  afternoon: '◈',
  evening: '◉',
}

function useLoadingMessage() {
  const [idx, setIdx] = useState(0)
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const timer = setInterval(() => {
      setVisible(false)
      setTimeout(() => {
        setIdx(i => (i + 1) % LOADING_MESSAGES.length)
        setVisible(true)
      }, 300)
    }, 2400)
    return () => clearInterval(timer)
  }, [])

  return { message: LOADING_MESSAGES[idx], visible }
}

function LoadingState() {
  const { message, visible } = useLoadingMessage()
  return (
    <div className="flex flex-col items-center gap-6 py-16">
      <div className="relative">
        <div className="w-12 h-12 rounded-full border border-[#2a2a2a] flex items-center justify-center">
          <div className="w-6 h-6 rounded-full border-t border-[#f5f5f0]/40 animate-spin" />
        </div>
      </div>
      <p
        className="text-[#555] text-sm font-mono text-center max-w-xs transition-all duration-300"
        style={{ opacity: visible ? 1 : 0 }}
      >
        {message}
      </p>
    </div>
  )
}

function ItineraryOutput({ text, streaming }) {
  const days = parseItinerary(text)

  if (days.length === 0 && streaming) {
    return (
      <div className="mt-10 animate-fade-in">
        <div className="text-[#f5f5f0] font-mono text-sm leading-relaxed whitespace-pre-wrap cursor-blink">
          {renderMarkdown(text)}
        </div>
      </div>
    )
  }

  return (
    <div className="mt-10 space-y-4 animate-slide-up">
      {days.map((day, i) => (
        <div key={i} className="day-card">
          <h3 className="text-[#f5f5f0] font-semibold text-base mb-5 flex items-center gap-3">
            <span className="font-mono text-xs text-[#444] tracking-widest uppercase">Day</span>
            <span className="text-xl">{day.number || i + 1}</span>
            {day.title && (
              <span className="text-[#666] font-normal text-sm">— {day.title}</span>
            )}
          </h3>
          <div className="space-y-5">
            {DAY_SECTIONS.map(section => {
              const content = day[section]
              if (!content) return null
              return (
                <div key={section}>
                  <div className="section-tag">
                    <span>{SECTION_ICONS[section]}</span>
                    <span>{section}</span>
                  </div>
                  <p className="text-[#bbb] text-sm leading-relaxed whitespace-pre-line">{renderMarkdown(content)}</p>
                </div>
              )
            })}
            {day.raw && !day.morning && !day.afternoon && !day.evening && (
              <p className="text-[#bbb] text-sm leading-relaxed whitespace-pre-wrap">{renderMarkdown(day.raw)}</p>
            )}
          </div>
        </div>
      ))}
      {streaming && (
        <div className="text-[#333] text-xs font-mono text-center py-2 animate-pulse-slow">
          generating...
        </div>
      )}
    </div>
  )
}

function parseInline(line) {
  const regex = /\*\*(.+?)\*\*|\*(.+?)\*/g
  const parts = []
  let last = 0
  let key = 0
  let match
  while ((match = regex.exec(line)) !== null) {
    if (match.index > last) parts.push(line.slice(last, match.index))
    if (match[1] !== undefined) {
      parts.push(<strong key={key++} className="text-[#f5f5f0] font-semibold">{match[1]}</strong>)
    } else {
      parts.push(<em key={key++}>{match[2]}</em>)
    }
    last = match.index + match[0].length
  }
  if (last < line.length) parts.push(line.slice(last))
  return parts
}

function renderMarkdown(text) {
  if (!text) return null
  return text.split('\n').map((line, i, arr) => (
    <span key={i}>{parseInline(line)}{i < arr.length - 1 ? '\n' : ''}</span>
  ))
}

function parseItinerary(text) {
  if (!text) return []

  const dayRegex = /(?:^|\n)(?:#+\s*)?(?:Day\s*(\d+)(?:\s*[:\-—]\s*([^\n]*))?|(\d+)(?:st|nd|rd|th)\s+Day(?:\s*[:\-—]\s*([^\n]*))?)/gi
  const matches = [...text.matchAll(dayRegex)]

  if (matches.length === 0) return []

  const days = []
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]
    const start = match.index + match[0].length
    const end = matches[i + 1]?.index ?? text.length
    const dayText = text.slice(start, end).trim()
    const number = match[1] || match[3]
    const title = (match[2] || match[4] || '').trim()

    const sections = parseSections(dayText)
    days.push({ number, title, ...sections, raw: dayText })
  }
  return days
}

function parseSections(text) {
  const result = {}
  const sectionRegex = /(?:^|\n)(?:#+\s*)?(?:\*{1,2})?(Morning|Afternoon|Evening)(?:\*{1,2})?(?:\s*[:\-—]\s*)?/gi
  const matches = [...text.matchAll(sectionRegex)]

  if (matches.length === 0) return result

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]
    const key = match[1].toLowerCase()
    const start = match.index + match[0].length
    const end = matches[i + 1]?.index ?? text.length
    result[key] = text.slice(start, end).trim()
  }
  return result
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button onClick={copy} className="btn-ghost">
      {copied ? (
        <>
          <CheckIcon /> Copied
        </>
      ) : (
        <>
          <CopyIcon /> Copy
        </>
      )}
    </button>
  )
}

function ShareButton({ city }) {
  const [shared, setShared] = useState(false)

  const share = () => {
    const url = new URL(window.location.href)
    url.searchParams.set('city', city)
    navigator.clipboard.writeText(url.toString())
    setShared(true)
    setTimeout(() => setShared(false), 2000)
  }

  return (
    <button onClick={share} className="btn-ghost">
      {shared ? (
        <>
          <CheckIcon /> Link copied
        </>
      ) : (
        <>
          <ShareIcon /> Share
        </>
      )}
    </button>
  )
}

export default function App() {
  const [city, setCity] = useState('')
  const [days, setDays] = useState(3)
  const [itinerary, setItinerary] = useState('')
  const [loading, setLoading] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState('')
  const abortRef = useRef(null)
  const resultRef = useRef(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const cityParam = params.get('city')
    if (cityParam) setCity(cityParam)
  }, [])

  const generate = useCallback(async () => {
    const apiKey = import.meta.env.VITE_OPENAI_API_KEY
    if (!apiKey) {
      setError('Add your OpenAI API key to the .env file as VITE_OPENAI_API_KEY.')
      return
    }
    if (!city.trim()) {
      setError('Enter a city name.')
      return
    }

    setError('')
    setItinerary('')
    setLoading(true)
    setStreaming(false)

    const client = new OpenAI({ apiKey, dangerouslyAllowBrowser: true })
    abortRef.current = new AbortController()

    try {
      const stream = await client.chat.completions.create(
        {
          model: 'gpt-4o-mini',
          max_tokens: 2000,
          stream: true,
          messages: [
            {
              role: 'system',
              content:
                'You are a well-traveled local guide who has lived in cities around the world for years. You know every hidden bar, neighborhood market, local park, hole-in-the-wall restaurant, and secret viewpoint. You actively hate tourist traps, famous landmarks, souvenir shops, and anything that appears in travel guides or TripAdvisor top lists. You never mention famous monuments unless it\'s to tell people to avoid them. Write in a direct, opinionated, insider tone — like a friend giving real advice, not a travel brochure.',
            },
            {
              role: 'user',
              content: `Give me a ${days} day itinerary for ${city.trim()} that avoids all tourist traps. Be specific with real place names, neighborhoods, and local tips. Format each day clearly with Morning, Afternoon, and Evening sections. Use "Day 1", "Day 2", etc. as headers.`,
            },
          ],
        },
        { signal: abortRef.current.signal }
      )

      setLoading(false)
      setStreaming(true)

      let fullText = ''
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content ?? ''
        if (delta) {
          fullText += delta
          setItinerary(fullText)
        }
      }

      setStreaming(false)
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    } catch (err) {
      if (err.name === 'AbortError') return
      setError(err.message || 'Something went wrong. Check your API key and try again.')
      setLoading(false)
      setStreaming(false)
    }
  }, [city, days])

  const reset = () => {
    abortRef.current?.abort()
    setItinerary('')
    setError('')
    setLoading(false)
    setStreaming(false)
    setCity('')
    setDays(3)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    generate()
  }

  const hasResult = itinerary.length > 0

  return (
    <div className="min-h-screen bg-[#0a0a0a]">
      <div className="max-w-2xl mx-auto px-5 py-16 md:py-24">

        {/* Header */}
        <header className="mb-14 animate-fade-in">
          <div className="flex items-center gap-2 mb-6">
            <span className="text-xs font-mono tracking-[0.25em] uppercase text-[#444]">
              Unmap
            </span>
            <span className="w-6 h-px bg-[#222]" />
            <span className="text-xs font-mono tracking-[0.2em] uppercase text-[#333]">
              Anti-tourist itinerary
            </span>
          </div>
          <h1 className="text-4xl md:text-5xl font-light text-[#f5f5f0] leading-tight tracking-tight mb-4">
            Experience cities<br />
            <span className="text-[#444]">like you live there.</span>
          </h1>
          <p className="text-[#555] text-sm leading-relaxed max-w-sm">
            No landmarks. No top-10 lists. No souvenir shops.
            Just the city the way locals actually use it.
          </p>
        </header>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 animate-fade-in">
          <div>
            <label className="section-tag block mb-2">
              <span>◎</span> City
            </label>
            <input
              type="text"
              value={city}
              onChange={e => setCity(e.target.value)}
              placeholder="Tokyo, Lisbon, Buenos Aires..."
              className="input-field"
              disabled={loading || streaming}
              autoFocus
            />
          </div>

          <div>
            <label className="section-tag block mb-2">
              <span>◈</span> Days
              <span className="ml-2 text-[#f5f5f0]/70 normal-case tracking-normal font-sans not-uppercase">
                ({days})
              </span>
            </label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5, 6, 7].map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  disabled={loading || streaming}
                  className={`flex-1 py-3 rounded-xl text-sm font-medium transition-all duration-150
                    ${days === d
                      ? 'bg-[#f5f5f0] text-[#0a0a0a]'
                      : 'bg-[#111] border border-[#1a1a1a] text-[#555] hover:border-[#333] hover:text-[#aaa]'
                    } disabled:cursor-not-allowed`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="text-[#ff6b6b] text-sm font-mono bg-[#ff6b6b]/5 border border-[#ff6b6b]/20 rounded-xl px-4 py-3">
              {error}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading || streaming || !city.trim()}
              className="btn-primary w-full"
            >
              {loading || streaming ? (
                <>
                  <span className="w-3.5 h-3.5 rounded-full border-t border-[#0a0a0a]/60 animate-spin" />
                  {loading ? 'Starting...' : 'Generating...'}
                </>
              ) : (
                <>
                  <MapOffIcon />
                  Unmap it
                </>
              )}
            </button>
          </div>
        </form>

        {/* Loading */}
        {loading && <LoadingState />}

        {/* Result */}
        {hasResult && (
          <div ref={resultRef}>
            <ItineraryOutput text={itinerary} streaming={streaming} />

            {!streaming && (
              <div className="flex flex-wrap gap-3 mt-8 pt-8 border-t border-[#151515] animate-fade-in">
                <CopyButton text={itinerary} />
                <ShareButton city={city} />
                <button onClick={reset} className="btn-ghost ml-auto">
                  <RefreshIcon /> Try another city
                </button>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <footer className="mt-24 pt-8 border-t border-[#111] text-center">
          <p className="text-[#333] text-xs font-mono">
            No landmarks were harmed in the making of this itinerary.
          </p>
        </footer>
      </div>
    </div>
  )
}

// Icons

function MapOffIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="3" x2="21" y2="21" />
      <path d="M10.5 4.5 15 3l6 3v13" />
      <path d="M3 7l6 3 3-1.5" />
      <path d="M9 15v6l6-3 4.5 2.25" />
    </svg>
  )
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

function ShareIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  )
}

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}
