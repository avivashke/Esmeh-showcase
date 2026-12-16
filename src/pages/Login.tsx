import { FormEvent, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { LANG_STORAGE_KEY, type Lang } from '../lib/i18nEs'

const COPY: Record<Lang, Record<string, string>> = {
  he: {
    title: 'כניסה למערכת Esmeh',
    subtitle: 'גישה מוגנת למצלמות, הקלטות ורמקול הבית',
    inviteTitle: 'הפעלת מכשיר חדש',
    inviteSub: 'בחר סיסמה אישית למכשיר זה (לפחות 6 תווים)',
    deviceLabel: 'מכשיר מוזמן',
    passwordLabel: 'סיסמה',
    passwordPlaceholder: 'הזן סיסמה…',
    confirmLabel: 'אימות סיסמה',
    confirmPlaceholder: 'הזן שוב את הסיסמה…',
    remember: 'זכור אותי במכשיר הזה (30 יום)',
    submit: 'התחבר',
    submitInvite: 'הפעל מכשיר והתחבר',
    loading: 'בודק…',
    mismatch: 'הסיסמאות אינן תואמות',
    tooShort: 'הסיסמה חייבת להכיל לפחות 6 תווים',
    invalidInvite: 'קישור ההזמנה אינו תקף או שכבר נוצל',
    remaining: 'ניסיונות שנותרו לפני חסימה זמנית',
    genericErr: 'ההתחברות נכשלה'
  },
  es: {
    title: 'Acceso a Esmeh',
    subtitle: 'Acceso protegido a cámaras, grabaciones y altavoz de casa',
    inviteTitle: 'Activar nuevo dispositivo',
    inviteSub: 'Elige una contraseña personal para este dispositivo (mínimo 6 caracteres)',
    deviceLabel: 'Dispositivo invitado',
    passwordLabel: 'Contraseña',
    passwordPlaceholder: 'Introduce tu contraseña…',
    confirmLabel: 'Confirmar contraseña',
    confirmPlaceholder: 'Repite la contraseña…',
    remember: 'Recordarme en este dispositivo (30 días)',
    submit: 'Entrar',
    submitInvite: 'Activar dispositivo y entrar',
    loading: 'Comprobando…',
    mismatch: 'Las contraseñas no coinciden',
    tooShort: 'La contraseña debe tener al menos 6 caracteres',
    invalidInvite: 'El enlace de invitación no es válido o ya se usó',
    remaining: 'Intentos restantes antes del bloqueo temporal',
    genericErr: 'No se pudo iniciar sesión'
  },
  en: {
    title: 'Sign in to Esmeh',
    subtitle: 'Protected access to cameras, recordings and the home speaker',
    inviteTitle: 'Activate a new device',
    inviteSub: 'Choose a personal password for this device (at least 6 characters)',
    deviceLabel: 'Invited device',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password…',
    confirmLabel: 'Confirm password',
    confirmPlaceholder: 'Enter the password again…',
    remember: 'Remember me on this device (30 days)',
    submit: 'Sign in',
    submitInvite: 'Activate device and sign in',
    loading: 'Checking…',
    mismatch: 'The passwords do not match',
    tooShort: 'The password must have at least 6 characters',
    invalidInvite: 'The invite link is not valid or was already used',
    remaining: 'Attempts left before a temporary lock',
    genericErr: 'Sign in failed'
  }
}

function safeNextPath(raw: string | null): string {
  if (!raw) return '/start'
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/login')) return '/start'
  return raw
}

export default function Login() {
  const [params] = useSearchParams()
  const inviteToken = (params.get('invite') || '').trim()
  const nextPath = safeNextPath(params.get('next'))

  const { lang, dir, setLang } = useI18n()

  const [password, setPassword] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inviteInfo, setInviteInfo] = useState<{ name: string; role: string } | null>(null)
  const [inviteBad, setInviteBad] = useState(false)

  const t = COPY[lang]

  useEffect(() => {
    if (!inviteToken) return
    fetch(`/api/auth/invite?token=${encodeURIComponent(inviteToken)}`, { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) {
          setInviteBad(true)
          return
        }
        const data = (await res.json()) as { invite?: { name: string; role: string } }
        if (data.invite) setInviteInfo(data.invite)
        else setInviteBad(true)
      })
      .catch(() => setInviteBad(true))
  }, [inviteToken])

  // A Yuli device starts in Spanish until someone chooses another language with the button.
  useEffect(() => {
    if (!inviteInfo) return
    if (!/יולי|yuli/i.test(inviteInfo.name)) return
    const q = params.get('lang')
    let saved: string | null = null
    try {
      saved = localStorage.getItem(LANG_STORAGE_KEY)
    } catch {
      // ignore storage errors
    }
    if (!q && !saved) setLang('es')
  }, [inviteInfo, params, setLang])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (inviteToken) {
      if (password.trim().length < 6) {
        setError(t.tooShort)
        return
      }
      if (password !== confirmPw) {
        setError(t.mismatch)
        return
      }
    }

    setSubmitting(true)
    try {
      const endpoint = inviteToken ? '/api/auth/redeem-invite' : '/api/auth/login'
      const body = inviteToken
        ? { token: inviteToken, password, remember_me: rememberMe }
        : { password, remember_me: rememberMe }

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        detail?: string
        remaining_attempts?: number
      }
      if (!res.ok || !data.ok) {
        const extra =
          typeof data.remaining_attempts === 'number' && data.remaining_attempts > 0
            ? ` (${t.remaining}: ${data.remaining_attempts})`
            : ''
        setError((data.detail || t.genericErr) + extra)
        return
      }
      window.location.assign(nextPath)
    } catch {
      setError(t.genericErr)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="page home-page"
      dir={dir}
    >
      <div className="home-container" style={{ maxWidth: 440 }}>
        <div className="brand-header" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src="/pwa-192x192.png" alt="Esmeh" className="brand-logo" />
            <div>
              <h1 style={{ fontSize: '1.35rem' }}>{inviteToken ? t.inviteTitle : t.title}</h1>
              <p className="muted small">{inviteToken ? t.inviteSub : t.subtitle}</p>
            </div>
          </div>
        </div>

        <form className="card" onSubmit={(e) => void handleSubmit(e)}>
          {inviteToken && inviteBad && (
            <div className="error-box">
              <AlertTriangle size={16} />
              <span>{t.invalidInvite}</span>
            </div>
          )}

          {inviteInfo && (
            <div className="pill pill-ok" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
              <ShieldCheck size={15} />
              <span>
                {t.deviceLabel}: <strong>{inviteInfo.name}</strong>
              </span>
            </div>
          )}

          {error && (
            <div className="error-box">
              <AlertTriangle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="field">
            <label htmlFor="esmeh-login-password">
              <Lock size={14} style={{ verticalAlign: 'middle', marginInlineEnd: 5 }} />
              {t.passwordLabel}
            </label>
            <input
              id="esmeh-login-password"
              type="password"
              autoComplete={inviteToken ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.passwordPlaceholder}
              required
              autoFocus
              disabled={inviteBad}
            />
          </div>

          {inviteToken && !inviteBad && (
            <div className="field">
              <label htmlFor="esmeh-login-confirm">
                <KeyRound size={14} style={{ verticalAlign: 'middle', marginInlineEnd: 5 }} />
                {t.confirmLabel}
              </label>
              <input
                id="esmeh-login-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder={t.confirmPlaceholder}
                required
              />
            </div>
          )}

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={inviteBad}
            />
            <span>{t.remember}</span>
          </label>

          <button
            type="submit"
            className="btn btn-accent full"
            disabled={submitting || inviteBad || !password}
          >
            <Lock size={16} />
            <span>{submitting ? t.loading : inviteToken ? t.submitInvite : t.submit}</span>
          </button>
        </form>
      </div>
    </main>
  )
}
