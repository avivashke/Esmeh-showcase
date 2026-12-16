import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Cpu, Lock, QrCode, RefreshCw, ShieldCheck, Smartphone, Tablet } from 'lucide-react'
import InstallBanner from '../components/InstallBanner'
import QrModal from '../components/QrModal'
import {
  detectLocalBrainBackend,
  getSavedBrainUrl,
  getSavedViewerName,
  saveBrainUrl,
  saveViewerName
} from '../lib/brainApi'
import { AppRole, generateRoomCode, loadSettings, saveSettings } from '../lib/storage'
import { getDeviceRole, isInstalledApp, saveDeviceRole } from '../lib/deviceRole'
import { useI18n } from '../lib/i18n'

export default function Home() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const forceSetup = params.get('setup') === '1'
  const nav = useNavigate()

  const initial = loadSettings()
  const [isLocalBrainHost, setIsLocalBrainHost] = useState(false)
  const [brainUrlInput, setBrainUrlInput] = useState(() => getSavedBrainUrl())
  const [viewerName, setViewerName] = useState(() => getSavedViewerName())

  const [room, setRoom] = useState(initial.room)
  const [pin, setPin] = useState(initial.pin)
  const [role, setRole] = useState<AppRole>(initial.role)
  const [autoEnter, setAutoEnter] = useState(initial.autoEnter)
  const [showQr, setShowQr] = useState(false)
  const [showPin, setShowPin] = useState(Boolean(initial.pin))
  const [showLegacyP2p, setShowLegacyP2p] = useState(false)
  const [lawfulConsent, setLawfulConsent] = useState(Boolean(initial.lawfulMonitoringConsent))
  const [consentError, setConsentError] = useState('')
  const [installedNoRole] = useState(() => isInstalledApp() && !getDeviceRole())

  useEffect(() => {
    void detectLocalBrainBackend().then((ok) => {
      setIsLocalBrainHost(ok)
    })
  }, [])

  useEffect(() => {
    if (
      !forceSetup &&
      !isLocalBrainHost &&
      initial.configured &&
      initial.autoEnter &&
      initial.room &&
      initial.lawfulMonitoringConsent
    ) {
      const qs = new URLSearchParams({ room: initial.room })
      if (initial.pin) qs.set('pin', initial.pin)
      nav(`/${initial.role}#${qs.toString()}`, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceSetup, isLocalBrainHost])

  // An installed app that already knows its job opens that screen at once.
  useEffect(() => {
    if (forceSetup || !isInstalledApp()) return
    const saved = getDeviceRole()
    if (!saved) return
    if (saved === 'tablet') {
      nav('/brain-tablet', { replace: true })
    } else {
      nav(`/brain-viewer?name=${encodeURIComponent(getSavedViewerName())}`, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceSetup])

  const enterBrain = (target: 'viewer' | 'tablet' | 'pc') => {
    if (target !== 'pc') saveDeviceRole(target === 'tablet' ? 'tablet' : 'viewer')
    if (brainUrlInput.trim()) {
      saveBrainUrl(brainUrlInput.trim())
    } else if (isLocalBrainHost) {
      saveBrainUrl('')
    }
    saveViewerName(viewerName)
    if (target === 'pc') {
      nav('/brain-pc')
    } else if (target === 'tablet') {
      nav('/brain-tablet')
    } else {
      nav(`/brain-viewer?name=${encodeURIComponent(viewerName)}`)
    }
  }

  const enterLegacy = (targetRole: AppRole = role, targetRoom: string = room, targetPin: string = pin) => {
    if (!lawfulConsent) {
      setConsentError(t('יש לאשר את הצהרת הניטור החוקי (חוק האזנת סתר וחוק הגנת הפרטיות) לפני ההפעלה.'))
      return
    }
    setConsentError('')
    const cleanRoom = targetRoom.trim() || generateRoomCode()
    const cleanPin = targetPin.trim()
    saveSettings({
      room: cleanRoom,
      pin: cleanPin,
      role: targetRole,
      autoEnter,
      configured: true,
      lawfulMonitoringConsent: true
    })
    const qs = new URLSearchParams({ room: cleanRoom })
    if (cleanPin) qs.set('pin', cleanPin)
    nav(`/${targetRole}#${qs.toString()}`)
  }

  return (
    <main id="main-content" tabIndex={-1} className="page home-page">
      <div className="home-container">
        <div className="brand-header">
          <img src="/pwa-192x192.png" alt="Esmeh" className="brand-logo" />
          <div>
            <h1>{t('Esmeh — בויקה 🐾')}</h1>
            <p className="muted">{t('שתי מצלמות (GoPro 8 + טאבלט), זיהוי ספות AI ודיבור בלייב')}</p>
          </div>
        </div>

        <InstallBanner />

        {installedNoRole && (
          <div className="card quick-card">
            <div className="quick-card-info">
              <span className="eyebrow">{t('📱 האפליקציה מותקנת במכשיר הזה')}</span>
              <strong>{t('בחר אם זה הטאבלט או הטלפון — הבחירה נשמרת לפתיחה הבאה')}</strong>
            </div>
            <button type="button" className="btn btn-accent btn-lg full" onClick={() => nav('/start?choose=1')}>
              <Tablet size={19} aria-hidden="true" />
              <span>{t('בחר את המכשיר הזה')}</span>
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Primary Mode: Asus PC Local Brain + Dual Cameras + Boyka Sofa Guardian */}
        <div className="card quick-card">
          <div className="quick-card-info">
            <span className="eyebrow">
              {isLocalBrainHost ? t('✅ מחובר ישירות למוח במחשב האסוס') : t('🧠 מצב מוח מקומי (מחשב אסוס + GoPro 8 + טאבלט)')}
            </span>
            <strong>{t('בחר מכשיר לכניסה מהירה')}</strong>
          </div>

          {!isLocalBrainHost && (
            <div className="field">
              <label htmlFor="brain-url">{t('כתובת המוח מהמחשב (אסוס — כתובת ה-HTTPS מה-QR)')}</label>
              <input
                id="brain-url"
                value={brainUrlInput}
                onChange={(e) => setBrainUrlInput(e.target.value)}
                placeholder="https://xxxx.trycloudflare.com"
                dir="ltr"
              />
            </div>
          )}

          <div className="field">
            <label>{t('מי צופה מהטלפון?')}</label>
            <div className="seg-control two-col">
              <button
                type="button"
                aria-pressed={viewerName === 'אביב'}
                className={viewerName === 'אביב' ? 'active' : ''}
                onClick={() => setViewerName('אביב')}
              >
                {t('אביב')}
              </button>
              <button
                type="button"
                aria-pressed={viewerName === 'יולי'}
                className={viewerName === 'יולי' ? 'active' : ''}
                onClick={() => setViewerName('יולי')}
              >
                {t('יולי')}
              </button>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-accent btn-lg full"
            disabled={!isLocalBrainHost && !brainUrlInput.trim()}
            onClick={() => enterBrain('viewer')}
          >
            <Smartphone size={19} aria-hidden="true" />
            <span>{t('כניסה לטלפון של')} {t(viewerName)} {t('(צפייה בשתי המצלמות + דיבור)')}</span>
            <ArrowLeft size={18} aria-hidden="true" />
          </button>

          <div className="role-grid">
            <button
              type="button"
              className="role-card"
              disabled={!isLocalBrainHost && !brainUrlInput.trim()}
              onClick={() => enterBrain('tablet')}
            >
              <Tablet size={24} aria-hidden="true" />
              <strong>{t('טאבלט בבית')}</strong>
              <span>{t('מצלמה + רמקול בפול ווליום')}</span>
            </button>
            <button
              type="button"
              className="role-card"
              disabled={!isLocalBrainHost && !brainUrlInput.trim()}
              onClick={() => enterBrain('pc')}
            >
              <Cpu size={24} aria-hidden="true" />
              <strong>{t('מרכז בקרה (אסוס)')}</strong>
              <span>{t('הגדרת GoPro, ספות ו-QR')}</span>
            </button>
          </div>
        </div>

        {/* Collapsible Direct P2P Fallback Mode */}
        <div className="card">
          <button
            type="button"
            className="text-btn"
            onClick={() => setShowLegacyP2p((v) => !v)}
          >
            <ShieldCheck size={16} aria-hidden="true" />
            <span>
              {showLegacyP2p ? t('הסתר מצב ישיר בלי מחשב (טאבלט ↔ טלפון)') : t('מצב ישיר בלי מחשב (טאבלט ↔ טלפון)')}
            </span>
          </button>

          {showLegacyP2p && (
            <>
              <div className="role-grid">
                <button
                  type="button"
                  aria-pressed={role === 'device'}
                  className={`role-card ${role === 'device' ? 'active' : ''}`}
                  onClick={() => setRole('device')}
                >
                  <Tablet size={24} aria-hidden="true" />
                  <strong>{t('טאבלט בבית')}</strong>
                  <span>{t('מצלמה + רמקול ישיר')}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={role === 'viewer'}
                  className={`role-card ${role === 'viewer' ? 'active' : ''}`}
                  onClick={() => setRole('viewer')}
                >
                  <Smartphone size={24} aria-hidden="true" />
                  <strong>{t('טלפון')}</strong>
                  <span>{t('צפייה ישירה בטאבלט')}</span>
                </button>
              </div>

              <div className="field">
                <label htmlFor="room-input">{t('קוד חדר פרטי')}</label>
                <div className="input-row">
                  <input
                    id="room-input"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="ESMEH-XXXXX-XXXXX"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t('צור קוד חדר אקראי חדש')}
                    title={t('צור קוד אקראי')}
                    onClick={() => setRoom(generateRoomCode())}
                  >
                    <RefreshCw size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {showPin ? (
                <div className="field">
                  <label htmlFor="pin-input">{t('קוד PIN פרטי (אופציונלי)')}</label>
                  <input
                    id="pin-input"
                    type="password"
                    inputMode="numeric"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="4829"
                  />
                </div>
              ) : (
                <button type="button" className="text-btn" onClick={() => setShowPin(true)}>
                  <Lock size={14} aria-hidden="true" />
                  <span>{t('הוסף קוד PIN')}</span>
                </button>
              )}

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={autoEnter}
                  onChange={(e) => setAutoEnter(e.target.checked)}
                />
                <span>{t('התחבר אוטומטית בפתיחה')}</span>
              </label>

              <label className="checkbox-row consent-gate-box">
                <input
                  type="checkbox"
                  checked={lawfulConsent}
                  onChange={(e) => {
                    setLawfulConsent(e.target.checked)
                    if (e.target.checked) setConsentError('')
                  }}
                />
                <span>
                  <strong>{t('הצהרת שימוש חוקי (חוק האזנת סתר וחוק הגנת הפרטיות):')}</strong>{' '}
                  {t('אני מצהיר/ה שהניטור מתבצע בביתי הפרטי לניטור חיית המחמד בלבד, ובידיעת כל בני הבית.')}
                </span>
              </label>

              {consentError && (
                <div role="alert" className="error-box">
                  <span>{consentError}</span>
                </div>
              )}

              <button type="button" className="btn btn-secondary full" onClick={() => enterLegacy()}>
                <span>{t('היכנס במצב ישיר')}</span>
                <ArrowLeft size={17} aria-hidden="true" />
              </button>

              <button type="button" className="btn btn-secondary full" onClick={() => setShowQr(true)}>
                <QrCode size={17} aria-hidden="true" />
                <span>{t('הצג קוד QR')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {showQr && (
        <QrModal
          room={room.trim() || initial.room}
          pin={pin.trim()}
          ntfyTopic={initial.ntfyTopic}
          onClose={() => setShowQr(false)}
        />
      )}
    </main>
  )
}
