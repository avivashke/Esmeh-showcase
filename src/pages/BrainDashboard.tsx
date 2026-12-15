import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import QRCode from 'qrcode'
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Home as HomeIcon,
  RefreshCw,
  Shield,
  ShieldOff,
  Smartphone,
  Square,
  Tablet,
  Video,
  Volume2,
  VolumeX
} from 'lucide-react'
import AutomationPanel from '../components/AutomationPanel'
import DeviceManager from '../components/DeviceManager'
import FavoriteMap from '../components/FavoriteMap'
import SofaZoneEditor from '../components/SofaZoneEditor'
import {
  BIN_ROOM_AUDIO,
  BrainStatus,
  PcmStreamPlayer,
  SofaZone,
  brainFetch,
  brainHttpUrl,
  brainWsUrl
} from '../lib/brainApi'
import { useI18n } from '../lib/i18n'

interface ScannedCam {
  index: number
  source: string
  label: string
}

export default function BrainDashboard() {
  const nav = useNavigate()
  const { lang, t } = useI18n()
  // The PC dashboard always talks to the local Brain serving it (same-origin so HttpOnly auth cookies work
  // and stale localStorage tunnel URLs can never break the PC camera display).
  const brainBase = typeof window !== 'undefined' ? window.location.origin : ''

  const [status, setStatus] = useState<BrainStatus | null>(null)
  const [scannedCams, setScannedCams] = useState<ScannedCam[]>([])
  const [customSource, setCustomSource] = useState('')
  const [scanning, setScanning] = useState(false)
  const [tabletQr, setTabletQr] = useState('')
  const [avivQr, setAvivQr] = useState('')
  const [yuliQr, setYuliQr] = useState('')
  const [copiedUrl, setCopiedUrl] = useState('')
  const [streamNonce, setStreamNonce] = useState(1)
  const prevTabletOnlineRef = useRef<boolean>(false)
  const prevGoproOnlineRef = useRef<boolean>(false)
  const retryTimerRef = useRef<number | null>(null)
  const [listening, setListening] = useState(false)
  const listeningRef = useRef(false)
  const wsRef = useRef<WebSocket | null>(null)
  const roomAudioPlayerRef = useRef<PcmStreamPlayer | null>(null)

  // Live state + room sound from the tablet microphone (the "listen home" button).
  useEffect(() => {
    let closed = false
    let reconnectTimer: number | null = null
    const connect = () => {
      if (closed) return
      const ws = new WebSocket(
        brainWsUrl(brainBase, `/ws/viewer?name=${encodeURIComponent('מחשב אסוס')}`)
      )
      ws.binaryType = 'arraybuffer'
      wsRef.current = ws
      ws.onopen = () => {
        if (listeningRef.current) ws.send(JSON.stringify({ type: 'listen', enabled: true }))
      }
      ws.onmessage = (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          const bytes = new Uint8Array(ev.data)
          if (bytes.length > 1 && bytes[0] === BIN_ROOM_AUDIO) {
            roomAudioPlayerRef.current?.feedPcm16(bytes.subarray(1))
          }
          return
        }
        try {
          const msg = JSON.parse(ev.data as string) as { type?: string; data?: BrainStatus }
          if (msg.type === 'state' && msg.data) setStatus(msg.data)
        } catch {
          // ignore
        }
      }
      ws.onclose = () => {
        if (!closed) reconnectTimer = window.setTimeout(connect, 2000)
      }
      ws.onerror = () => {
        try {
          ws.close()
        } catch {
          // ignore
        }
      }
    }
    connect()
    return () => {
      closed = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      wsRef.current?.close()
      roomAudioPlayerRef.current?.close()
    }
  }, [brainBase])

  const toggleListening = () => {
    const next = !listening
    setListening(next)
    listeningRef.current = next
    if (next) {
      if (!roomAudioPlayerRef.current) roomAudioPlayerRef.current = new PcmStreamPlayer()
      roomAudioPlayerRef.current.unlock(1.4)
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'listen', enabled: next }))
    }
  }

  const refreshStatus = async () => {
    try {
      const s = await brainFetch<BrainStatus>(brainBase, '/api/brain/status')
      setStatus(s)
    } catch {
      // ignore transient network errors
    }
  }

  useEffect(() => {
    void refreshStatus()
    const t = window.setInterval(() => void refreshStatus(), 2500)
    return () => {
      window.clearInterval(t)
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brainBase])

  // Automatically remount MJPEG <img> when either camera comes online (e.g. tablet connects after /brain-pc opens)
  const tabletOnline = Boolean(status?.cameras.tablet.online)
  const goproOnline = Boolean(status?.cameras.gopro.online)

  useEffect(() => {
    if ((tabletOnline && !prevTabletOnlineRef.current) || (goproOnline && !prevGoproOnlineRef.current)) {
      setStreamNonce((n) => n + 1)
    }
    prevTabletOnlineRef.current = tabletOnline
    prevGoproOnlineRef.current = goproOnline
  }, [tabletOnline, goproOnline])

  const scheduleStreamRetry = () => {
    if (retryTimerRef.current) return
    retryTimerRef.current = window.setTimeout(() => {
      retryTimerRef.current = null
      setStreamNonce((n) => n + 1)
    }, 2500)
  }

  // Prefer permanent Cloudflare Named Tunnel HTTPS URL for phone/tablet QR codes
  const bestBaseUrl = status?.public_url || window.location.origin
  const tabletLink = `${bestBaseUrl}/brain-tablet`
  const avivLink = `${bestBaseUrl}/brain-viewer?name=${encodeURIComponent('אביב')}`
  const yuliLink = `${bestBaseUrl}/brain-viewer?name=${encodeURIComponent('יולי')}&lang=es`

  useEffect(() => {
    const opts = { width: 190, margin: 2, color: { dark: '#0b1220', light: '#ffffff' } }
    QRCode.toDataURL(tabletLink, opts).then(setTabletQr).catch(() => {})
    QRCode.toDataURL(avivLink, opts).then(setAvivQr).catch(() => {})
    QRCode.toDataURL(yuliLink, opts).then(setYuliQr).catch(() => {})
  }, [tabletLink, avivLink, yuliLink])

  const scanCams = async () => {
    setScanning(true)
    try {
      const res = await brainFetch<{ cameras: ScannedCam[] }>(brainBase, '/api/brain/cameras/scan')
      setScannedCams(res.cameras || [])
    } finally {
      setScanning(false)
    }
  }

  const setGoproSource = async (source: string) => {
    await brainFetch(brainBase, '/api/brain/gopro/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source })
    })
    setStreamNonce((n) => n + 1)
    void refreshStatus()
  }

  const patchConfig = async (patch: Record<string, unknown>) => {
    await brainFetch(brainBase, '/api/brain/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    })
    void refreshStatus()
  }

  const copyText = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val)
      setCopiedUrl(val)
      window.setTimeout(() => setCopiedUrl(''), 2000)
    } catch {
      // ignore
    }
  }

  const cfg = status?.config
  const sofaCam = cfg?.sofa_camera || 'tablet'

  return (
    <div className="page pc-page">
      <header className="topbar pc-wide">
        <div className="topbar-right">
          <button className="icon-btn ghost" onClick={() => nav('/?setup=1')} title={t('ראשי')}>
            <HomeIcon size={18} />
          </button>
          <div>
            <h2>Esmeh — {t('מרכז הבקרה המקומי (מחשב אסוס)')}</h2>
            <span className="subline">
              {t('מנוע AI')}: {status?.ai_engine || t('טוען…')} • {t('צופים מחוברים')}: {status?.viewers_count ?? 0}
            </span>
          </div>
        </div>
        <div className="topbar-left">
          <button
            type="button"
            className={`btn ${listening ? 'btn-accent' : 'btn-secondary'}`}
            onClick={toggleListening}
            title={t('שמע את המיקרופון של הטאבלט בבית')}
          >
            {listening ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>{listening ? t('שומע בית') : t('שמע בית')}</span>
          </button>
          <button
            className={`btn ${cfg?.auto_deterrent_enabled ? 'btn-accent' : 'btn-secondary'}`}
            onClick={() => void patchConfig({ auto_deterrent_enabled: !cfg?.auto_deterrent_enabled })}
          >
            {cfg?.auto_deterrent_enabled ? <Shield size={16} /> : <ShieldOff size={16} />}
            <span>{cfg?.auto_deterrent_enabled ? t('הגנת ספות פעילה') : t('הגנת ספות כבויה')}</span>
          </button>
          {status?.ai.is_playing && (
            <button
              className="btn btn-danger"
              onClick={() => void brainFetch(brainBase, '/api/brain/deterrent/stop', { method: 'POST' })}
            >
              <Square size={15} />
              <span>{t('עצור השמעה')}</span>
            </button>
          )}
        </div>
      </header>

      <div className="pc-grid">
        {/* Live Dual Cameras */}
        <div className="card pc-span-2">
          <div className="alerts-header">
            <h3>{t('שידור חי משתי המצלמות')}</h3>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                className="icon-btn"
                title={t('רענן זרם מצלמה')}
                onClick={() => setStreamNonce((n) => n + 1)}
              >
                <RefreshCw size={15} />
              </button>
              <span className={`pill ${status?.ai.dog_in_violation ? 'pill-warn' : 'pill-ok'}`}>
                <Cpu size={14} />
                <span>
                  {status?.ai.dog_in_violation
                    ? t('🚨 בויקה באזור הספות!')
                    : status?.ai.dog_detected
                      ? t('🐾 בויקה זוהה (מחוץ לספה)')
                      : t('סורק את הספות…')}
                </span>
              </span>
            </div>
          </div>

          <div className={`dual-cam-grid ${!goproOnline ? 'single' : ''}`}>
            <div className={`cam-card ${status?.ai.dog_in_violation && sofaCam === 'tablet' ? 'cam-alert' : ''}`}>
              {tabletOnline ? (
                <img
                  key={`tablet-${streamNonce}`}
                  src={brainHttpUrl(brainBase, `/api/brain/stream/tablet.mjpeg?overlay=1&v=${streamNonce}`)}
                  alt={t('מצלמת טאבלט')}
                  className="cam-img"
                  onError={scheduleStreamRetry}
                />
              ) : (
                <div className="cam-offline-note">
                  <Camera size={28} />
                  <strong>{t('ממתין לשידור מהטאבלט')}</strong>
                  <span>{t('פתח את הקישור בטאבלט ולחץ "הפעל טאבלט" — השידור יופיע כאן אוטומטית')}</span>
                </div>
              )}
              <div className="cam-overlay-top">
                <span className={`hud-pill ${tabletOnline ? 'live' : ''}`}>
                  <Camera size={13} />
                  <span>
                    {t('טאבלט')} ({sofaCam === 'tablet' ? t('ספות + AI') : t('מרחב')}) •{' '}
                    {tabletOnline ? `${status?.cameras.tablet.fps ?? 0} FPS` : t('ממתין לוידאו')} •{' '}
                    {status?.cameras.tablet.speaker_connected ? t('רמקול מחובר') : t('רמקול מנותק')}
                  </span>
                </span>
              </div>
            </div>

            {goproOnline && (
              <div className={`cam-card ${status?.ai.dog_in_violation && sofaCam === 'gopro' ? 'cam-alert' : ''}`}>
                <img
                  key={`gopro-${streamNonce}`}
                  src={brainHttpUrl(brainBase, `/api/brain/stream/gopro.mjpeg?overlay=1&v=${streamNonce}`)}
                  alt={t('GoPro / מצלמת מרחב')}
                  className="cam-img"
                  onError={scheduleStreamRetry}
                />
                <div className="cam-overlay-top">
                  <span className="hud-pill live">
                    <Video size={13} />
                    <span>
                      GoPro ({sofaCam === 'gopro' ? t('ספות + AI') : t('מרחב')}) • {status?.cameras.gopro.fps ?? 0} FPS
                    </span>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Unified Automation & Boyka Detection Control Card */}
        {status && (
          <div className="card pc-span-2">
            <AutomationPanel
              brainBase={brainBase}
              status={status}
              lang={lang}
              onPatchConfig={patchConfig}
              onRefresh={refreshStatus}
            />
          </div>
        )}

        {/* Room / GoPro Camera Connection Card */}
        <div className="card">
          <h3>{t('מצלמת המרחב (GoPro או מצלמת USB)')}</h3>
          <p className="muted small">
            {t('המצלמה הזו היא המצלמה השנייה. אם אין מצלמה מחוברת, כבה אותה כאן — אחרת היא תציג את המצלמה המובנית של המחשב כאילו הייתה GoPro.')}
          </p>
          <p className="muted small">
            {t('סטטוס נוכחי:')} <strong>{status?.cameras.gopro.status || t('בודק…')}</strong>
          </p>
          <p className="muted small">
            <strong>{t('חיבור GoPro:')}</strong>{' '}
            {t('דגמי HERO8+ מתחברים ב-USB-C עם GoPro Webcam. לדגמי GoPro ותיקים עם Mini-USB / Micro-USB (USB-B) יש לחבר דרך מתאם HDMI-ל-USB (Capture Card) או להזין את זרם ה-Wi-Fi (udp://@:8554) למטה.')}
          </p>

          <div className="zone-actions">
            <button className="btn btn-accent" onClick={() => void scanCams()} disabled={scanning}>
              <RefreshCw size={15} />
              <span>{scanning ? t('סורק מצלמות USB…') : t('סרוק מצלמות USB / GoPro')}</span>
            </button>
            <button className="btn btn-secondary" onClick={() => void setGoproSource('gopro-usb')}>
              {t('חבר GoPro USB API ישיר')}
            </button>
            <button
              className={`btn ${cfg?.gopro_source === 'none' ? 'btn-accent' : 'btn-secondary'}`}
              onClick={() => void setGoproSource('none')}
            >
              {t('כבה מצלמת מרחב (טאבלט בלבד)')}
            </button>
          </div>

          {scannedCams.length > 0 && (
            <div className="field">
              <label>{t('בחר מצלמה שזוהתה:')}</label>
              <div className="zone-actions">
                {scannedCams.map((c) => (
                  <button
                    key={c.source}
                    className={`btn ${cfg?.gopro_source === c.source ? 'btn-accent' : 'btn-secondary'}`}
                    onClick={() => void setGoproSource(c.source)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <label>{t('או הזן כתובת זרם מותאמת (Wi-Fi UDP / RTSP):')}</label>
            <div className="input-row">
              <input
                value={customSource}
                onChange={(e) => setCustomSource(e.target.value)}
                placeholder={t('udp://@:8554 או 0 או 1')}
              />
              <button
                className="btn btn-secondary"
                onClick={() => customSource.trim() && void setGoproSource(customSource.trim())}
              >
                {t('חבר')}
              </button>
            </div>
          </div>
        </div>

        {/* Favorite Places Map */}
        <div className="card pc-span-2">
          <FavoriteMap lang={lang} />
        </div>

        {/* Sofa Zone Editor */}
        <div className="card">
          <h3>{t('סימון אזור הספות והטווח')}</h3>
          {cfg && (
            <SofaZoneEditor
              imageUrl={brainHttpUrl(brainBase, `/api/brain/snapshot/${sofaCam}.jpg?overlay=0&v=${streamNonce}`)}
              zones={cfg.sofa_zones}
              approachMarginPct={cfg.approach_margin_pct}
              onSave={async (zones: SofaZone[], margin: number) => {
                await patchConfig({ sofa_zones: zones, approach_margin_pct: margin })
                setStreamNonce((n) => n + 1)
              }}
            />
          )}
        </div>

        {/* Approved Devices & Security Management */}
        <div className="card pc-span-2">
          <DeviceManager brainBase={brainBase} publicBaseUrl={status?.public_url || undefined} lang={lang} />
        </div>

        {/* Instant QR Codes for Tablet, Aviv & Yuli */}
        <div className="card pc-span-2">
          <h3>{t('חיבור מהיר של הטאבלט והטלפונים של אביב ויולי (QR)')}</h3>

          {status?.public_url ? (
            <div className="pill pill-ok" style={{ alignSelf: 'flex-start' }}>
              <ExternalLink size={14} />
              <span>{t('מנהרת Cloudflare קבועה פעילה:')} {status.public_url}</span>
            </div>
          ) : (
            <div className="error-box">
              <AlertTriangle size={16} />
              <span>
                {t('השרת מאזין כרגע רק ל-')}<code>127.0.0.1</code>{t(' (אבטחה מלאה). לגישה מרחוק ב-HTTPS דרך מנהרה קבועה + Cloudflare Access, שמור את הטוקן ב-')}
                <code>brain/data/tunnel_token.txt</code>{t(' לפי ההוראות ב-')}
                <code>cloudflare/SETUP.md</code>.
              </span>
            </div>
          )}

          <div className="qr-trio">
            <div className="qr-card-mini">
              <div className="qr-card-title">
                <Tablet size={17} />
                <strong>{t('1. טאבלט בבית (מצלמה + רמקול)')}</strong>
              </div>
              {tabletQr && <img src={tabletQr} alt={t('QR טאבלט')} />}
              <button className="btn btn-secondary full" onClick={() => void copyText(tabletLink)}>
                {copiedUrl === tabletLink ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedUrl === tabletLink ? t('הועתק!') : t('העתק קישור לטאבלט')}</span>
              </button>
            </div>

            <div className="qr-card-mini">
              <div className="qr-card-title">
                <Smartphone size={17} />
                <strong>{t('2. הטלפון של אביב')}</strong>
              </div>
              {avivQr && <img src={avivQr} alt={t('QR אביב')} />}
              <button className="btn btn-secondary full" onClick={() => void copyText(avivLink)}>
                {copiedUrl === avivLink ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedUrl === avivLink ? t('הועתק!') : t('העתק קישור לאביב')}</span>
              </button>
            </div>

            <div className="qr-card-mini">
              <div className="qr-card-title">
                <Smartphone size={17} />
                <strong>{t('3. הטלפון של יולי')}</strong>
              </div>
              {yuliQr && <img src={yuliQr} alt={t('QR יולי')} />}
              <button className="btn btn-secondary full" onClick={() => void copyText(yuliLink)}>
                {copiedUrl === yuliLink ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedUrl === yuliLink ? t('הועתק!') : t('העתק קישור ליולי')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
