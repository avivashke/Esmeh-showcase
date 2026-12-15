import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Smartphone, Tablet } from 'lucide-react'
import {
  detectLocalBrainBackend,
  getSavedBrainUrl,
  getSavedViewerName,
  saveBrainUrl
} from '../lib/brainApi'
import { DeviceRole, getDeviceRole, saveDeviceRole } from '../lib/deviceRole'
import { useI18n } from '../lib/i18n'

/**
 * First screen of the installed app: it asks what this device is.
 * The answer is saved, so the next launch goes straight to the tablet or the phone screen.
 */
export default function Start() {
  const { t } = useI18n()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const forceChoose = params.get('choose') === '1'

  const [isLocalBrainHost, setIsLocalBrainHost] = useState(false)
  const [brainUrlInput, setBrainUrlInput] = useState(() => getSavedBrainUrl())

  useEffect(() => {
    void detectLocalBrainBackend().then((ok) => setIsLocalBrainHost(ok))
  }, [])

  useEffect(() => {
    if (forceChoose) return
    const saved = getDeviceRole()
    if (!saved) return
    if (saved === 'tablet') {
      nav('/brain-tablet', { replace: true })
    } else {
      nav(`/brain-viewer?name=${encodeURIComponent(getSavedViewerName())}`, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceChoose])

  const enter = (role: DeviceRole) => {
    const url = brainUrlInput.trim()
    if (url) {
      saveBrainUrl(url)
    } else if (isLocalBrainHost) {
      saveBrainUrl('')
    }
    saveDeviceRole(role)
    if (role === 'tablet') {
      nav('/brain-tablet')
    } else {
      nav(`/brain-viewer?name=${encodeURIComponent(getSavedViewerName())}`)
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="page home-page">
      <div className="home-container">
        <div className="brand-header">
          <img src="/pwa-192x192.png" alt="Esmeh" className="brand-logo" />
          <div>
            <h1>{t('מה המכשיר הזה?')}</h1>
            <p className="muted">{t('הבחירה נשמרת — בפתיחה הבאה האפליקציה תיכנס ישר למסך הנכון')}</p>
          </div>
        </div>

        {!isLocalBrainHost && (
          <div className="card">
            <div className="field">
              <label htmlFor="start-brain-url">{t('כתובת המוח מהמחשב (אסוס — כתובת ה-HTTPS)')}</label>
              <input
                id="start-brain-url"
                value={brainUrlInput}
                onChange={(e) => setBrainUrlInput(e.target.value)}
                placeholder="https://esmeh.your-domain.com"
                dir="ltr"
              />
            </div>
          </div>
        )}

        <div className="card quick-card">
          <div className="quick-card-info">
            <span className="eyebrow">{t('בחר את התפקיד של המכשיר')}</span>
            <strong>{t('טאבלט בבית או טלפון לצפייה')}</strong>
          </div>

          <div className="role-grid">
            <button
              type="button"
              className="role-card"
              disabled={!isLocalBrainHost && !brainUrlInput.trim()}
              onClick={() => enter('tablet')}
            >
              <Tablet size={26} aria-hidden="true" />
              <strong>{t('טאבלט בבית')}</strong>
              <span>{t('מצלמה, פלאש ורמקול בפול ווליום')}</span>
            </button>
            <button
              type="button"
              className="role-card"
              disabled={!isLocalBrainHost && !brainUrlInput.trim()}
              onClick={() => enter('viewer')}
            >
              <Smartphone size={26} aria-hidden="true" />
              <strong>{t('טלפון שלי')}</strong>
              <span>{t('צפייה במצלמות ודיבור בלייב')}</span>
            </button>
          </div>

          <button type="button" className="btn btn-secondary full" onClick={() => nav('/?setup=1')}>
            <span>{t('מסך הבית הרגיל')}</span>
            <ArrowLeft size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>
  )
}
