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
  Video
} from 'lucide-react'
import AutomationPanel from '../components/AutomationPanel'
import DeviceManager from '../components/DeviceManager'
import SofaZoneEditor from '../components/SofaZoneEditor'
import { BrainStatus, SofaZone, brainFetch, brainHttpUrl } from '../lib/brainApi'

interface ScannedCam {
  index: number
  source: string
  label: string
}

export default function BrainDashboard() {
  const nav = useNavigate()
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
          <button className="icon-btn ghost" onClick={() => nav('/?setup=1')} title="ראשי">
            <HomeIcon size={18} />
          </button>
          <div>
            <h2>Esmeh — מרכז הבקרה המקומי (מחשב אסוס)</h2>
            <span className="subline">
              מנוע AI: {status?.ai_engine || 'טוען…'} • צופים מחוברים: {status?.viewers_count ?? 0}
            </span>
          </div>
        </div>
        <div className="topbar-left">
          <button
            className={`btn ${cfg?.auto_deterrent_enabled ? 'btn-accent' : 'btn-secondary'}`}
            onClick={() => void patchConfig({ auto_deterrent_enabled: !cfg?.auto_deterrent_enabled })}
          >
            {cfg?.auto_deterrent_enabled ? <Shield size={16} /> : <ShieldOff size={16} />}
            <span>{cfg?.auto_deterrent_enabled ? 'הגנת ספות פעילה' : 'הגנת ספות כבויה'}</span>
          </button>
          {status?.ai.is_playing && (
            <button
              className="btn btn-danger"
              onClick={() => void brainFetch(brainBase, '/api/brain/deterrent/stop', { method: 'POST' })}
            >
              <Square size={15} />
              <span>עצור השמעה</span>
            </button>
          )}
        </div>
      </header>

      <div className="pc-grid">
        {/* Live Dual Cameras */}
        <div className="card pc-span-2">
          <div className="alerts-header">
            <h3>שידור חי משתי המצלמות</h3>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                className="icon-btn"
                title="רענן זרם מצלמה"
                onClick={() => setStreamNonce((n) => n + 1)}
              >
                <RefreshCw size={15} />
              </button>
              <span className={`pill ${status?.ai.dog_in_violation ? 'pill-warn' : 'pill-ok'}`}>
                <Cpu size={14} />
                <span>
                  {status?.ai.dog_in_violation
                    ? '🚨 בויקה באזור הספות!'
                    : status?.ai.dog_detected
                      ? '🐾 בויקה זוהה (מחוץ לספה)'
                      : 'סורק את הספות…'}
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
                  alt="מצלמת טאבלט"
                  className="cam-img"
                  onError={scheduleStreamRetry}
                />
              ) : (
                <div className="cam-offline-note">
                  <Camera size={28} />
                  <strong>ממתין לשידור מהטאבלט</strong>
                  <span>פתח את הקישור בטאבלט ולחץ &quot;הפעל טאבלט&quot; — השידור יופיע כאן אוטומטית</span>
                </div>
              )}
              <div className="cam-overlay-top">
                <span className={`hud-pill ${tabletOnline ? 'live' : ''}`}>
                  <Camera size={13} />
                  <span>
                    טאבלט ({sofaCam === 'tablet' ? 'ספות + AI' : 'מרחב'}) •{' '}
                    {tabletOnline ? `${status?.cameras.tablet.fps ?? 0} FPS` : 'ממתין לוידאו'} •{' '}
                    {status?.cameras.tablet.speaker_connected ? 'רמקול מחובר' : 'רמקול מנותק'}
                  </span>
                </span>
              </div>
            </div>

            {goproOnline && (
              <div className={`cam-card ${status?.ai.dog_in_violation && sofaCam === 'gopro' ? 'cam-alert' : ''}`}>
                <img
                  key={`gopro-${streamNonce}`}
                  src={brainHttpUrl(brainBase, `/api/brain/stream/gopro.mjpeg?overlay=1&v=${streamNonce}`)}
                  alt="GoPro / מצלמת מרחב"
                  className="cam-img"
                  onError={scheduleStreamRetry}
                />
                <div className="cam-overlay-top">
                  <span className="hud-pill live">
                    <Video size={13} />
                    <span>
                      GoPro ({sofaCam === 'gopro' ? 'ספות + AI' : 'מרחב'}) • {status?.cameras.gopro.fps ?? 0} FPS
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
              onPatchConfig={patchConfig}
              onRefresh={refreshStatus}
            />
          </div>
        )}

        {/* Room / GoPro Camera Connection Card */}
        <div className="card">
          <h3>מצלמת המרחב (GoPro או מצלמת USB)</h3>
          <p className="muted small">
            המצלמה הזו היא המצלמה השנייה. אם אין מצלמה מחוברת, כבה אותה כאן — אחרת היא תציג את המצלמה
            המובנית של המחשב כאילו הייתה GoPro.
          </p>
          <p className="muted small">
            סטטוס נוכחי: <strong>{status?.cameras.gopro.status || 'בודק…'}</strong>
          </p>
          <p className="muted small">
            <strong>חיבור GoPro:</strong> דגמי HERO8+ מתחברים ב-USB-C עם <strong>GoPro Webcam</strong>. לדגמי GoPro
            ותיקים עם <strong>Mini-USB / Micro-USB (USB-B)</strong> יש לחבר דרך מתאם HDMI-ל-USB (Capture Card) או
            להזין את זרם ה-Wi-Fi (<code>udp://@:8554</code>) למטה.
          </p>

          <div className="zone-actions">
            <button className="btn btn-accent" onClick={() => void scanCams()} disabled={scanning}>
              <RefreshCw size={15} />
              <span>{scanning ? 'סורק מצלמות USB…' : 'סרוק מצלמות USB / GoPro'}</span>
            </button>
            <button className="btn btn-secondary" onClick={() => void setGoproSource('gopro-usb')}>
              חבר GoPro USB API ישיר
            </button>
            <button
              className={`btn ${cfg?.gopro_source === 'none' ? 'btn-accent' : 'btn-secondary'}`}
              onClick={() => void setGoproSource('none')}
            >
              כבה מצלמת מרחב (טאבלט בלבד)
            </button>
          </div>

          {scannedCams.length > 0 && (
            <div className="field">
              <label>בחר מצלמה שזוהתה:</label>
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
            <label>או הזן כתובת זרם מותאמת (Wi-Fi UDP / RTSP):</label>
            <div className="input-row">
              <input
                value={customSource}
                onChange={(e) => setCustomSource(e.target.value)}
                placeholder="udp://@:8554 או 0 או 1"
              />
              <button
                className="btn btn-secondary"
                onClick={() => customSource.trim() && void setGoproSource(customSource.trim())}
              >
                חבר
              </button>
            </div>
          </div>
        </div>

        {/* Sofa Zone Editor */}
        <div className="card">
          <h3>סימון אזור הספות והטווח</h3>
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
          <DeviceManager brainBase={brainBase} publicBaseUrl={status?.public_url || undefined} />
        </div>

        {/* Instant QR Codes for Tablet, Aviv & Yuli */}
        <div className="card pc-span-2">
          <h3>חיבור מהיר של הטאבלט והטלפונים של אביב ויולי (QR)</h3>

          {status?.public_url ? (
            <div className="pill pill-ok" style={{ alignSelf: 'flex-start' }}>
              <ExternalLink size={14} />
              <span>מנהרת Cloudflare קבועה פעילה: {status.public_url}</span>
            </div>
          ) : (
            <div className="error-box">
              <AlertTriangle size={16} />
              <span>
                השרת מאזין כרגע רק ל-<code>127.0.0.1</code> (אבטחה מלאה). לגישה מרחוק ב-HTTPS דרך מנהרה קבועה +
                Cloudflare Access, שמור את הטוקן ב-<code>brain/data/tunnel_token.txt</code> לפי ההוראות ב-
                <code>cloudflare/SETUP.md</code>.
              </span>
            </div>
          )}

          <div className="qr-trio">
            <div className="qr-card-mini">
              <div className="qr-card-title">
                <Tablet size={17} />
                <strong>1. טאבלט בבית (מצלמה + רמקול)</strong>
              </div>
              {tabletQr && <img src={tabletQr} alt="QR טאבלט" />}
              <button className="btn btn-secondary full" onClick={() => void copyText(tabletLink)}>
                {copiedUrl === tabletLink ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedUrl === tabletLink ? 'הועתק!' : 'העתק קישור לטאבלט'}</span>
              </button>
            </div>

            <div className="qr-card-mini">
              <div className="qr-card-title">
                <Smartphone size={17} />
                <strong>2. הטלפון של אביב</strong>
              </div>
              {avivQr && <img src={avivQr} alt="QR אביב" />}
              <button className="btn btn-secondary full" onClick={() => void copyText(avivLink)}>
                {copiedUrl === avivLink ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedUrl === avivLink ? 'הועתק!' : 'העתק קישור לאביב'}</span>
              </button>
            </div>

            <div className="qr-card-mini">
              <div className="qr-card-title">
                <Smartphone size={17} />
                <strong>3. הטלפון של יולי</strong>
              </div>
              {yuliQr && <img src={yuliQr} alt="QR יולי" />}
              <button className="btn btn-secondary full" onClick={() => void copyText(yuliLink)}>
                {copiedUrl === yuliLink ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedUrl === yuliLink ? 'הועתק!' : 'העתק קישור ליולי'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
