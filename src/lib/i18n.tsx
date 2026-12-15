import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Globe2 } from 'lucide-react'
import { LANG_STORAGE_KEY, makeEventT, makeT, type Lang } from './i18nEs'

interface I18nValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (he: string) => string
  trEvent: (text: string) => string
  locale: string
  dir: 'rtl' | 'ltr'
}

const I18nContext = createContext<I18nValue | null>(null)

function isLang(value: string | null): value is Lang {
  return value === 'he' || value === 'es' || value === 'en'
}

function initialLang(): Lang {
  if (typeof window !== 'undefined') {
    const q = new URLSearchParams(window.location.search).get('lang')
    if (isLang(q)) return q
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY)
      if (isLang(saved)) return saved
    } catch {
      // ignore storage errors
    }
    const browser = (navigator.language || '').toLowerCase()
    if (browser.startsWith('es')) return 'es'
    if (browser.startsWith('en')) return 'en'
    try {
      if ((localStorage.getItem('esmeh-viewer-name') || '') === 'יולי') return 'es'
    } catch {
      // ignore storage errors
    }
  }
  return 'he'
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => initialLang())

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next)
    } catch {
      // ignore storage errors
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (next === 'he') url.searchParams.delete('lang')
      else url.searchParams.set('lang', next)
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
    }
  }, [])

  useEffect(() => {
    const dir = lang === 'he' ? 'rtl' : 'ltr'
    document.documentElement.lang = lang
    document.documentElement.dir = dir
    document.documentElement.dataset.lang = lang
  }, [lang])

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      setLang,
      t: makeT(lang),
      trEvent: makeEventT(lang),
      locale: lang === 'es' ? 'es-ES' : lang === 'en' ? 'en-US' : 'he-IL',
      dir: lang === 'he' ? 'rtl' : 'ltr'
    }),
    [lang, setLang]
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside LangProvider')
  return ctx
}

/** One language button, shown on every screen. */
export function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n()
  const options: { value: Lang; label: string; title: string }[] = [
    { value: 'he', label: 'עב', title: t('עברית') },
    { value: 'es', label: 'ES', title: t('ספרדית') },
    { value: 'en', label: 'EN', title: t('אנגלית') }
  ]
  return (
    <div className="lang-switch" role="group" aria-label={t('בחר שפת ממשק')} title={t('שפה')}>
      <span className="lang-switch-icon" aria-hidden="true">
        <Globe2 size={15} />
      </span>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={lang === opt.value ? 'active' : ''}
          aria-pressed={lang === opt.value}
          aria-label={opt.title}
          title={`${t('שפה')}: ${opt.title}`}
          onClick={() => setLang(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}
