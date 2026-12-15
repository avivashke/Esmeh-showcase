import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  Camera,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  ExternalLink,
  Eye,
  Film,
  Flashlight,
  Home as HomeIcon,
  Maximize2,
  Mic,
  MicOff,
  Music,
  Play,
  RefreshCw,
  Shield,
  ShieldOff,
  Sliders,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX
} from 'lucide-react'
import InstallBanner from '../components/InstallBanner'
import DeviceManager from '../components/DeviceManager'
import SofaZoneEditor from '../components/SofaZoneEditor'
import {
  BIN_ROOM_AUDIO,
  BIN_TALK_AUDIO,
  BrainEvent,
  BrainRecording,
  BrainStatus,
  MotionClip,
  PcmStreamPlayer,
  SofaZone,
  brainFetch,
  brainHttpUrl,
  brainWsUrl,
  getSavedBrainPin,
  getSavedViewerName,
  resolveBrainBase,
  saveBrainPin,
  saveBrainUrl,
  saveViewerName,
  startPcmMicCapture
} from '../lib/brainApi'
import { playAlertChime, showBrowserNotification } from '../lib/notify'
import { makeEventT, makeT } from '../lib/i18nEs'

type ActiveTab = 'recordings' | 'clips' | 'zones' | 'events'

/** Choices for what the tablet says when a dog comes into view. */
const ENTRY_MODES: { value: 'off' | 'once' | 'sequence' | 'loop'; label: string }[] = [
  { value: 'off', label: 'כבוי' },
  { value: 'once', label: 'פעם אחת' },
  { value: 'sequence', label: 'כמה ברצף' },
  { value: 'loop', label: 'לופ עד שיוצא' }
]

const TRIGGERS: { value: 'sofa' | 'frame'; label: string }[] = [
  { value: 'sofa', label: 'באזור הספות' },
  { value: 'frame', label: 'בכל הפריים' }
]

export default function BrainViewer() {
  const [params] = useSearchParams()
  const nav = useNavigate()

  const urlBrain = params.get('brain')
  const urlPin = params.get('pin')
  const urlName = params.get('name')

  const [brainBase] = useState(() => resolveBrainBase(urlBrain))
  const [pin] = useState(() => (urlPin !== null ? urlPin : getSavedBrainPin()))
  const [viewerName, setViewerName] = useState(() => urlName || getSavedViewerName())

  // Yuli's interface is in Spanish: ?lang=es, or the viewer name is Yuli.
  // The name switch (Aviv / Yuli) changes the language too, without a page reload.
  const urlLang = params.get('lang')
  const [lang, setLang] = useState<'he' | 'es'>(() => {
    if (urlLang === 'es' || urlLang === 'he') return urlLang
    return (urlName || getSavedViewerName()) === 'יולי' ? 'es' : 'he'
  })

  const switchViewer = (next: string) => {
    setViewerName(next)
    saveViewerName(next)
    setLang(next === 'יולי' ? 'es' : 'he')
    const nextParams = new URLSearchParams(params)
    nextParams.set('name', next)
    nextParams.set('lang', next === 'יולי' ? 'es' : 'he')
    nav({ search: nextParams.toString() }, { replace: true })
  }
  const tr = makeT(lang)
  const trEvent = makeEventT(lang)
  const locale = lang === 'es' ? 'es-ES' : 'he-IL'

  const [status, setStatus] = useState<BrainStatus | null>(null)
  const [events, setEvents] = useState<BrainEvent[]>([])
  const [clips, setClips] = useState<MotionClip[]>([])
  const [wsConnected, setWsConnected] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [focusCam, setFocusCam] = useState<'both' | 'gopro' | 'tablet'>('both')
  const [showOverlay, setShowOverlay] = useState(true)
  const [listening, setListening] = useState(false)
  const [talking, setTalking] = useState(false)
  const [handsFree, setHandsFree] = useState(false)
  const [activeTab, setActiveTab] = useState<ActiveTab>('recordings')
  const [expandedSnap, setExpandedSnap] = useState<string | null>(null)
  const [playingClipUrl, setPlayingClipUrl] = useState<string | null>(null)

  // Voice clip recorder
  const defaultClipName = tr('בויקה! אסמה! רדו מהספה!')
  const [recName, setRecName] = useState(defaultClipName)

  // Keep the pre-filled clip name in the current language, unless the user typed their own text.
  useEffect(() => {
    setRecName((cur) =>
      cur.trim() === makeT('he')('בויקה! אסמה! רדו מהספה!') || cur.trim() === makeT('es')('בויקה! אסמה! רדו מהספה!')
        ? makeT(lang)('בויקה! אסמה! רדו מהספה!')
        : cur
    )
  }, [lang])
  const [isRecordingClip, setIsRecordingClip] = useState(false)
  const [uploadingClip, setUploadingClip] = useState(false)
  const mediaRecRef = useRef<MediaRecorder | null>(null)
  const mediaChunksRef = useRef<Blob[]>([])

  const wsRef = useRef<WebSocket | null>(null)
  const roomAudioPlayerRef = useRef<PcmStreamPlayer | null>(null)
  const micCaptureRef = useRef<{ stop: () => void } | null>(null)
  const talkingRef = useRef(false)

  useEffect(() => {
    if (urlBrain) saveBrainUrl(urlBrain)
    if (urlPin !== null) saveBrainPin(urlPin)
    if (urlName) saveViewerName(urlName)
  }, [urlBrain, urlPin, urlName])

  const loadClips = useCallback(async () => {
    try {
      const res = await brainFetch<{ clips: MotionClip[] }>(brainBase, '/api/brain/clips', {}, pin)
      setClips(res.clips || [])
    } catch {
      // ignore
    }
  }, [brainBase, pin])

  useEffect(() => {
    if (activeTab === 'clips') {
      void loadClips()
    }
  }, [activeTab, loadClips])

  // WebSocket connection to Local Brain on Asus PC
  useEffect(() => {
    let closed = false
    let reconnectTimer: number | null = null

    const connect = () => {
      if (closed) return
      const wsUrl = brainWsUrl(
        brainBase,
        `/ws/viewer?name=${encodeURIComponent(viewerName)}`,
        pin
      )
      const ws = new WebSocket(wsUrl)
      ws.binaryType = 'arraybuffer'
      wsRef.current = ws

      ws.onopen = () => {
        if (closed) return
        setWsConnected(true)
        setErrorMsg(null)
        if (listening) {
          ws.send(JSON.stringify({ type: 'listen', enabled: true }))
        }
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
          const msg = JSON.parse(ev.data as string) as {
            type: string
            data?: BrainStatus
            event?: BrainEvent
            events?: BrainEvent[]
            message?: string
          }
          if (msg.type === 'state' && msg.data) {
            setStatus(msg.data)
          } else if (msg.type === 'notice' && msg.message) {
            setErrorMsg(trEvent(msg.message))
          } else if (msg.type === 'events' && msg.events) {
            setEvents(msg.events)
          } else if (msg.type === 'event' && msg.event) {
            setEvents((prev) => [msg.event!, ...prev].slice(0, 60))
            if (msg.event.kind === 'sofa_alert') {
              playAlertChime()
              showBrowserNotification(`Esmeh — ${trEvent(msg.event.title)}`, trEvent(msg.event.detail))
            }
          }
        } catch {
          // ignore
        }
      }

      ws.onclose = (ev) => {
        setWsConnected(false)
        if (ev.code === 4401 && !closed) {
          const next = encodeURIComponent(window.location.pathname + window.location.search)
          window.location.assign(`/login?next=${next}`)
          return
        }
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 2000)
        }
      }

      ws.onerror = () => {
        setErrorMsg(tr('לא ניתן להתחבר למוח על המחשב (אסוס). ודא שהתוכנה רצה במחשב.'))
        try {
          ws.close()
        } catch {
          // ignore
        }
      }
    }

    connect()

    const ping = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }))
      }
    }, 20000)

    return () => {
      closed = true
      window.clearInterval(ping)
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      wsRef.current?.close()
      micCaptureRef.current?.stop()
      roomAudioPlayerRef.current?.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brainBase, pin, viewerName])

  const toggleListening = () => {
    const next = !listening
    setListening(next)
    if (next) {
      if (!roomAudioPlayerRef.current) roomAudioPlayerRef.current = new PcmStreamPlayer()
      roomAudioPlayerRef.current.unlock(1.4)
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'listen', enabled: next }))
    }
  }

  const startTalk = async () => {
    if (talkingRef.current) return
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorMsg(tr('אין חיבור למוח כרגע'))
      return
    }
    talkingRef.current = true
    setTalking(true)
    setErrorMsg(null)
    try {
      wsRef.current.send(JSON.stringify({ type: 'talk-start', speaker: viewerName }))
      micCaptureRef.current = await startPcmMicCapture(BIN_TALK_AUDIO, (chunk) => {
        if (wsRef.current?.readyState === WebSocket.OPEN && talkingRef.current) {
          wsRef.current.send(chunk)
        }
      })
    } catch (err) {
      talkingRef.current = false
      setTalking(false)
      setHandsFree(false)
      setErrorMsg(`${tr('גישה למיקרופון נחסמה')}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const stopTalk = useCallback(() => {
    if (!talkingRef.current) return
    talkingRef.current = false
    setTalking(false)
    micCaptureRef.current?.stop()
    micCaptureRef.current = null
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'talk-stop' }))
    }
  }, [])

  const toggleHandsFree = async () => {
    if (handsFree) {
      setHandsFree(false)
      stopTalk()
    } else {
      setHandsFree(true)
      await startTalk()
    }
  }

  const toggleAutoDeterrent = async () => {
    if (!status) return
    try {
      await brainFetch(
        brainBase,
        '/api/brain/deterrent/toggle',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: !status.config.auto_deterrent_enabled })
        },
        pin
      )
    } catch (err) {
      setErrorMsg(String(err))
    }
  }

  const toggleManualFlash = async () => {
    try {
      await brainFetch(brainBase, '/api/brain/flash/toggle', { method: 'POST' }, pin)
    } catch (err) {
      setErrorMsg(String(err))
    }
  }

  const stopPlaybackNow = async () => {
    try {
      await brainFetch(brainBase, '/api/brain/deterrent/stop', { method: 'POST' }, pin)
    } catch {
      // ignore
    }
  }

  const playRecordingNow = async (recId: string) => {
    try {
      await brainFetch(brainBase, `/api/brain/deterrent/play/${encodeURIComponent(recId)}`, { method: 'POST' }, pin)
    } catch (err) {
      setErrorMsg(String(err))
    }
  }

  const runDeterrentTest = async () => {
    try {
      setErrorMsg(null)
      if (status?.ai.test_active) {
        await stopPlaybackNow()
        return
      }
      const res = await brainFetch<{ ok: boolean; sent_to_tablet?: boolean }>(
        brainBase,
        '/api/brain/deterrent/test',
        { method: 'POST' },
        pin
      )
      if (res.sent_to_tablet === false) {
        setErrorMsg(tr('הטאבלט לא מחובר למוח — הדיבור לא יישמע שם'))
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err))
    }
  }

  const patchConfig = async (patch: Record<string, unknown>) => {
    try {
      await brainFetch(
        brainBase,
        '/api/brain/config',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch)
        },
        pin
      )
    } catch (err) {
      setErrorMsg(String(err))
    }
  }

  const saveZones = async (zones: SofaZone[], approachMarginPct: number) => {
    await patchConfig({ sofa_zones: zones, approach_margin_pct: approachMarginPct })
  }

  const toggleRecordVoiceClip = async () => {
    if (isRecordingClip && mediaRecRef.current) {
      mediaRecRef.current.stop()
      setIsRecordingClip(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : ''
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      mediaChunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) mediaChunksRef.current.push(e.data)
      }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(mediaChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        const ext = (recorder.mimeType || '').includes('mp4') ? 'm4a' : 'webm'
        await uploadAudioBlob(blob, `${recName.trim() || tr('הקלטה קולית')}.${ext}`, recName.trim() || tr('הקלטה קולית'))
      }
      mediaRecRef.current = recorder
      recorder.start()
      setIsRecordingClip(true)
    } catch (err) {
      setErrorMsg(`${tr('לא ניתן להקליט קול מהטלפון')}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const uploadAudioBlob = async (blob: Blob, filename: string, label: string) => {
    setUploadingClip(true)
    try {
      const fd = new FormData()
      fd.append('file', blob, filename)
      fd.append('name', label)
      await brainFetch(brainBase, '/api/brain/recordings', { method: 'POST', body: fd }, pin)
    } catch (err) {
      setErrorMsg(String(err))
    } finally {
      setUploadingClip(false)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await uploadAudioBlob(file, file.name, file.name.replace(/\.[^.]+$/, ''))
    e.target.value = ''
  }

  const moveRecording = async (idx: number, dir: -1 | 1) => {
    if (!status) return
    const list = [...status.config.recordings]
    const target = idx + dir
    if (target < 0 || target >= list.length) return
    ;[list[idx], list[target]] = [list[target], list[idx]]
    await brainFetch(
      brainBase,
      '/api/brain/recordings/reorder',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: list.map((r) => r.id) })
      },
      pin
    )
  }

  const toggleRecordingEnabled = async (rec: BrainRecording) => {
    await brainFetch(
      brainBase,
      `/api/brain/recordings/${encodeURIComponent(rec.id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !rec.enabled })
      },
      pin
    )
  }

  const deleteRec = async (recId: string) => {
    await brainFetch(brainBase, `/api/brain/recordings/${encodeURIComponent(recId)}`, { method: 'DELETE' }, pin)
  }

  const syncClipToDrive = async (filename: string) => {
    await brainFetch(brainBase, `/api/brain/clips/${encodeURIComponent(filename)}/sync`, { method: 'POST' }, pin)
    await loadClips()
  }

  const deleteClip = async (filename: string) => {
    await brainFetch(brainBase, `/api/brain/clips/${encodeURIComponent(filename)}`, { method: 'DELETE' }, pin)
    setClips((prev) => prev.filter((c) => c.filename !== filename))
  }

  const cfg = status?.config
  const dogName = cfg?.dog_name || tr('בויקה / אסמה')
  const ai = status?.ai
  const isViolation = ai?.state === 'ACTIVE' || ai?.dog_in_violation
  const sofaCamId = cfg?.sofa_camera || 'tablet'
  const roomCamId = sofaCamId === 'gopro' ? 'tablet' : 'gopro'
  const flashOn = Boolean(status?.cameras.tablet.flash_active)

  // A camera that is not connected is not shown at all, so the phone never shows a stand-in picture.
  const camOnline = (id: 'gopro' | 'tablet') =>
    id === 'tablet' ? Boolean(status?.cameras.tablet.online) : Boolean(status?.cameras.gopro.online)
  const sofaOnline = camOnline(sofaCamId)
  const roomOnline = camOnline(roomCamId)
  const visibleCount = (sofaOnline ? 1 : 0) + (roomOnline ? 1 : 0)
  const shownFocus = focusCam !== 'both' && !camOnline(focusCam) ? 'both' : focusCam

  const streamUrl = (cam: 'gopro' | 'tablet') =>
    brainHttpUrl(brainBase, `/api/brain/stream/${cam}.mjpeg?overlay=${showOverlay ? 1 : 0}`, pin)

  const snapshotUrl = (cam: 'gopro' | 'tablet') =>
    brainHttpUrl(brainBase, `/api/brain/snapshot/${cam}.jpg?overlay=0`, pin)

  return (
    <div className="page viewer-page">
      <header className="topbar">
        <div className="topbar-right">
          <button className="icon-btn ghost" onClick={() => nav('/?setup=1')} title={tr('מסך ראשי')}>
            <HomeIcon size={18} />
          </button>
          <div>
            <h2>{tr('בויקה ואסמה — ניטור חי')}</h2>
            <span className="subline">
              {viewerName} • {wsConnected ? tr('מחובר למוח באסוס') : tr('מתחבר…')}
            </span>
          </div>
        </div>
        <div className="topbar-left">
          <button
            className="pill"
            onClick={() => switchViewer(viewerName === 'אביב' ? 'יולי' : 'אביב')}
            title={tr('החלף שם משתמש (אביב / יולי)')}
          >
            <span>👤 {viewerName}</span>
          </button>
          {status?.cameras.tablet.telemetry?.batteryLevel !== undefined && (
            <span className="pill">
              {status.cameras.tablet.telemetry.charging && <BatteryCharging size={14} />}
              <span>{status.cameras.tablet.telemetry.batteryLevel}%</span>
            </span>
          )}
          <span className={`pill ${wsConnected ? 'pill-ok' : 'pill-warn'}`}>
            <span className={`dot ${wsConnected ? 'ok' : ''}`} />
            <span>{wsConnected ? tr('מחובר') : tr('ממתין')}</span>
          </span>
        </div>
      </header>

      <div className="viewer-container">
        <InstallBanner />

        {errorMsg && (
          <div className="error-box">
            <AlertTriangle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Boyka & Esmeh Sofa Status Hero Banner */}
        <div className={`boyka-banner ${isViolation ? 'alert' : cfg?.auto_deterrent_enabled ? 'safe' : 'paused'}`}>
          <div className="boyka-banner-main">
            {isViolation ? (
              <AlertTriangle size={24} />
            ) : cfg?.auto_deterrent_enabled ? (
              <CheckCircle2 size={24} />
            ) : (
              <ShieldOff size={24} />
            )}
            <div>
              <strong>
                {isViolation
                  ? `🚨 ${dogName} ${tr('באזור הספות! משמיע הקלטות בטאבלט…')}`
                  : cfg?.auto_deterrent_enabled
                    ? `${dogName} ${tr('לא על הספות — הגנה פעילה')}`
                    : tr('הגנת הספות האוטומטית כבויה כרגע')}
              </strong>
              <span>
                {ai?.talk_back_active
                  ? `🎙️ ${ai.active_talker || tr('טלפון')} ${tr('מדבר/ת עכשיו בטאבלט')}`
                  : flashOn
                    ? tr('פלאש הטאבלט דולק כרגע להארת הספות')
                    : ai?.human_detected && cfg?.ignore_when_human_present
                      ? tr('זוהה אדם בחדר — ההשמעה האוטומטית מושהית')
                      : status?.cameras.tablet.speaker_connected
                        ? `${tr('רמקול טאבלט מחובר')} • AI: ${status.ai_engine}`
                        : tr('הטאבלט לא מחובר כרגע — פתח מצב טאבלט')}
              </span>
            </div>
          </div>

          <div className="boyka-banner-actions">
            <button
              type="button"
              className={`btn ${cfg?.auto_deterrent_enabled ? 'btn-accent' : 'btn-secondary'}`}
              onClick={() => void toggleAutoDeterrent()}
            >
              {cfg?.auto_deterrent_enabled ? <Shield size={17} /> : <ShieldOff size={17} />}
              <span>{cfg?.auto_deterrent_enabled ? tr('אוטומציה: פעילה') : tr('אוטומציה: כבויה')}</span>
            </button>

            <button
              type="button"
              className={`btn ${flashOn ? 'btn-accent' : 'btn-secondary'}`}
              onClick={() => void toggleManualFlash()}
            >
              <Flashlight size={16} />
              <span>{flashOn ? tr('פלאש: דולק') : tr('פלאש טאבלט')}</span>
            </button>

            {(isViolation || ai?.is_playing) && (
              <button type="button" className="btn btn-danger" onClick={() => void stopPlaybackNow()}>
                <Square size={15} />
                <span>{tr('עצור השמעה')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Dual Live Camera Grid */}
        <div className="cam-toolbar">
          <div className="seg-control compact">
            {visibleCount > 1 && (
              <button className={shownFocus === 'both' ? 'active' : ''} onClick={() => setFocusCam('both')}>
                {tr('שתי המצלמות')}
              </button>
            )}
            {sofaOnline && (
              <button className={shownFocus === sofaCamId ? 'active' : ''} onClick={() => setFocusCam(sofaCamId)}>
                🛋️ {tr('ספות')}
              </button>
            )}
            {roomOnline && (
              <button className={shownFocus === roomCamId ? 'active' : ''} onClick={() => setFocusCam(roomCamId)}>
                🏠 {tr('מרחב')}
              </button>
            )}
          </div>
          <button
            type="button"
            className={`pill ${showOverlay ? 'pill-ok' : ''}`}
            onClick={() => setShowOverlay((v) => !v)}
          >
            <Eye size={13} />
            <span>{tr('סימון AI')}</span>
          </button>
        </div>

        <div className={`dual-cam-grid ${shownFocus !== 'both' || visibleCount <= 1 ? 'single' : ''}`}>
          {visibleCount === 0 && (
            <div className="cam-card">
              <div className="cam-offline-note">
                <Camera size={26} />
                <strong>{tr('אין מצלמה מחוברת כרגע')}</strong>
                <span>{tr('פתח את הקישור בטאבלט ולחץ "הפעל טאבלט"')}</span>
              </div>
            </div>
          )}
          {sofaOnline && (shownFocus === 'both' || shownFocus === sofaCamId) && (
            <div className={`cam-card ${isViolation ? 'cam-alert' : ''}`}>
              <img src={streamUrl(sofaCamId)} alt={tr('מצלמת ספות')} className="cam-img" />
              <div className="cam-overlay-top">
                <span className="hud-pill live">
                  <span className="pulse-dot" />
                  <span>
                    🛋️ {tr('ספות')} (
                    {sofaCamId === 'gopro'
                      ? status?.cameras.gopro.online
                        ? 'GoPro'
                        : tr('לא מחובר')
                      : tr('טאבלט')}
                    )
                  </span>
                </span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {status?.cameras[sofaCamId]?.recording && (
                    <span className="hud-pill rec-pill">🔴 {tr('מקליט')}</span>
                  )}
                  <button
                    type="button"
                    className="hud-btn"
                    onClick={() => setFocusCam(shownFocus === sofaCamId ? 'both' : sofaCamId)}
                    aria-label={tr('הגדל')}
                  >
                    <Maximize2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {roomOnline && (shownFocus === 'both' || shownFocus === roomCamId) && (
            <div className="cam-card">
              <img src={streamUrl(roomCamId)} alt={tr('מצלמת מרחב')} className="cam-img" />
              <div className="cam-overlay-top">
                <span className="hud-pill">
                  <Camera size={13} />
                  <span>
                    🏠 {tr('מרחב')} (
                    {roomCamId === 'gopro'
                      ? status?.cameras.gopro.online
                        ? 'GoPro'
                        : tr('לא מחובר')
                      : tr('טאבלט')}
                    )
                  </span>
                </span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {status?.cameras[roomCamId]?.recording && (
                    <span className="hud-pill rec-pill">🔴 {tr('מקליט')}</span>
                  )}
                  <button
                    type="button"
                    className="hud-btn"
                    onClick={() => setFocusCam(shownFocus === roomCamId ? 'both' : roomCamId)}
                    aria-label={tr('הגדל')}
                  >
                    <Maximize2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Talk-Back & Live Room Audio Controls */}
        <div className="talk-panel three-col">
          <button
            type="button"
            className={`talk-main-btn ${talking && !handsFree ? 'talking' : ''}`}
            disabled={!wsConnected || handsFree}
            onPointerDown={(e) => {
              e.preventDefault()
              e.currentTarget.setPointerCapture(e.pointerId)
              void startTalk()
            }}
            onPointerUp={(e) => {
              e.preventDefault()
              if (!handsFree) stopTalk()
            }}
            onPointerCancel={() => {
              if (!handsFree) stopTalk()
            }}
          >
            <Mic size={24} />
            <div>
              <strong>{talking && !handsFree ? tr('משדר לטאבלט בלייב…') : tr('החזק ודבר לכלבים')}</strong>
              <span>{tr('שידור ישיר לרמקולים של הטאבלט')}</span>
            </div>
          </button>

          <button
            type="button"
            className={`talk-toggle-btn ${handsFree ? 'talking' : ''}`}
            disabled={!wsConnected}
            onClick={() => void toggleHandsFree()}
          >
            {handsFree ? <MicOff size={19} /> : <Mic size={19} />}
            <span>{handsFree ? tr('עצור') : tr('רציף')}</span>
          </button>

          <button
            type="button"
            className={`talk-toggle-btn ${listening ? 'listening' : ''}`}
            disabled={!wsConnected}
            onClick={toggleListening}
          >
            {listening ? <Volume2 size={19} /> : <VolumeX size={19} />}
            <span>{listening ? tr('שומע בית') : tr('שמע בית')}</span>
          </button>
        </div>

        {/* Management Tabs */}
        <div className="seg-control">
          <button className={activeTab === 'recordings' ? 'active' : ''} onClick={() => setActiveTab('recordings')}>
            <Music size={13} style={{ verticalAlign: 'middle', marginLeft: 3 }} />
            {tr('קול')}
          </button>
          <button className={activeTab === 'clips' ? 'active' : ''} onClick={() => setActiveTab('clips')}>
            <Film size={13} style={{ verticalAlign: 'middle', marginLeft: 3 }} />
            {tr('סרטונים')} ({status?.clips_count ?? clips.length})
          </button>
          <button className={activeTab === 'zones' ? 'active' : ''} onClick={() => setActiveTab('zones')}>
            <Sliders size={13} style={{ verticalAlign: 'middle', marginLeft: 3 }} />
            {tr('ספות ופלאש')}
          </button>
          <button className={activeTab === 'events' ? 'active' : ''} onClick={() => setActiveTab('events')}>
            {tr('יומן')} ({events.length})
          </button>
        </div>

        {/* Tab 1: Voice Deterrent Sequence */}
        {activeTab === 'recordings' && cfg && (
          <div className="card">
            <h3>{tr('רצף הקלטות קוליות אוטומטי לטאבלט')}</h3>
            <p className="muted small">
              {tr('כשבויקה או אסמה עולים/מתקרבים לספות, הטאבלט משמיע את ההקלטות בפול ווליום לפי הסדר בלולאה עד שהם יורדים.')}
            </p>

            {/* Entry settings: what plays when a dog comes into view */}
            <div className="field">
              <label>{tr('מה יושמע כשבויקה נכנס לפריים?')}</label>
              <div className="mode-buttons">
                {ENTRY_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    className={cfg.entry_mode === m.value ? 'active' : ''}
                    onClick={() => void patchConfig({ entry_mode: m.value })}
                  >
                    {tr(m.label)}
                  </button>
                ))}
              </div>
            </div>

            {cfg.entry_mode !== 'off' && (
              <>
                <div className="field">
                  <label>{tr('איזו הקלטה תושמע ראשונה?')}</label>
                  <select
                    className="cfg-select"
                    value={cfg.entry_clip_id || ''}
                    onChange={(e) => void patchConfig({ entry_clip_id: e.target.value })}
                  >
                    <option value="">{tr('לפי הסדר ברשימה')}</option>
                    {cfg.recordings.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                {cfg.entry_mode === 'sequence' && (
                  <div className="field">
                    <label>
                      {tr('כמה הקלטות ברצף?')}: {cfg.entry_sequence_len}
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={Math.max(1, cfg.recordings.length)}
                      step={1}
                      value={cfg.entry_sequence_len}
                      onChange={(e) => void patchConfig({ entry_sequence_len: Number(e.target.value) })}
                    />
                  </div>
                )}

                <div className="field">
                  <label>{tr('מתי זה מופעל?')}</label>
                  <div className="mode-buttons">
                    {TRIGGERS.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        className={cfg.deterrent_trigger === t.value ? 'active' : ''}
                        onClick={() => void patchConfig({ deterrent_trigger: t.value })}
                      >
                        {tr(t.label)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <button
                    type="button"
                    className={`btn ${ai?.test_active ? 'btn-danger' : 'btn-accent'} full`}
                    onClick={() => void runDeterrentTest()}
                  >
                    {ai?.test_active ? <Square size={15} /> : <Play size={15} />}
                    <span>{ai?.test_active ? tr('עצור ניסיון') : tr('נסה עכשיו')}</span>
                  </button>
                  <span className="muted small">
                    {ai?.test_active
                      ? tr('בודק… (לופ נעצר לבד אחרי 10 שניות)')
                      : tr('מפעיל ניסיון בטאבלט לפי המצב שנבחר (בלופ נעצר אוטומטית אחרי 10 שניות)')}
                  </span>
                </div>
              </>
            )}

            <div className="record-box">
              <div className="input-row">
                <input
                  value={recName}
                  onChange={(e) => setRecName(e.target.value)}
                  placeholder={tr('שם ההקלטה (למשל: בויקה רד מהספה!)')}
                />
                <button
                  type="button"
                  className={`btn ${isRecordingClip ? 'btn-danger' : 'btn-accent'}`}
                  onClick={() => void toggleRecordVoiceClip()}
                  disabled={uploadingClip}
                >
                  {isRecordingClip ? <Square size={16} /> : <Mic size={16} />}
                  <span>{isRecordingClip ? tr('עצור ושמור') : tr('הקלט קול')}</span>
                </button>
              </div>
              <label className="upload-link">
                <Upload size={14} />
                <span>{tr('או העלה קובץ שמע (MP3 / WAV / M4A)')}</span>
                <input type="file" accept="audio/*" onChange={(e) => void handleFileUpload(e)} hidden />
              </label>
            </div>

            <div className="recordings-list">
              {cfg.recordings.map((rec, idx) => (
                <div
                  key={rec.id}
                  className={`rec-item ${ai?.current_recording_id === rec.id ? 'playing' : ''} ${!rec.enabled ? 'disabled' : ''}`}
                >
                  <label className="rec-check">
                    <input
                      type="checkbox"
                      checked={rec.enabled}
                      onChange={() => void toggleRecordingEnabled(rec)}
                    />
                    <div>
                      <strong>
                        {idx + 1}. {rec.name}
                      </strong>
                      {ai?.current_recording_id === rec.id && (
                        <span className="eyebrow"> {tr('מתנגן עכשיו בטאבלט!')}</span>
                      )}
                    </div>
                  </label>
                  <div className="rec-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      title={tr('נגן עכשיו בטאבלט לבדיקה')}
                      onClick={() => void playRecordingNow(rec.id)}
                    >
                      <Play size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={idx === 0}
                      onClick={() => void moveRecording(idx, -1)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={idx === cfg.recordings.length - 1}
                      onClick={() => void moveRecording(idx, 1)}
                    >
                      <ArrowDown size={15} />
                    </button>
                    {!rec.builtin && (
                      <button
                        type="button"
                        className="icon-btn"
                        title={tr('מחק הקלטה')}
                        onClick={() => void deleteRec(rec.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="field">
              <label>
                {tr('השהייה בין הקלטה להקלטה ברצף')}: {cfg.recording_gap_sec} {tr('שניות')}
              </label>
              <input
                type="range"
                min={0.5}
                max={8}
                step={0.5}
                value={cfg.recording_gap_sec}
                onChange={(e) => void patchConfig({ recording_gap_sec: Number(e.target.value) })}
              />
            </div>

            <div className="field">
              <label>
                {tr('הגברת ווליום רמקול טאבלט')}: {Math.round(cfg.tablet_volume_boost * 100)}%
              </label>
              <input
                type="range"
                min={1}
                max={3}
                step={0.1}
                value={cfg.tablet_volume_boost}
                onChange={(e) => void patchConfig({ tablet_volume_boost: Number(e.target.value) })}
              />
            </div>
          </div>
        )}

        {/* Tab 2: Compressed Motion Video Clips + Google Drive */}
        {activeTab === 'clips' && (
          <div className="card">
            <div className="alerts-header">
              <h3>{tr('הקלטות תנועה דחוסות (Google Drive)')}</h3>
              <button className="icon-btn" onClick={() => void loadClips()} title={tr('רענן רשימה')}>
                <RefreshCw size={15} />
              </button>
            </div>

            {status?.gdrive && (
              <div className={`gdrive-status-box ${status.gdrive.connected ? 'ok' : ''}`}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Cloud size={18} />
                  <div>
                    <strong>
                      {status.gdrive.connected
                        ? tr('סנכרון Google Drive פעיל')
                        : tr('שמירה מקומית באסוס (Drive ממתין לחיבור)')}
                    </strong>
                    <span className="muted small" style={{ display: 'block' }}>
                      {status.gdrive.target_label}
                    </span>
                  </div>
                </div>
                {status.gdrive.folder_url && (
                  <a
                    href={status.gdrive.folder_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary full"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={15} />
                    <span>{tr('פתח תיקיית ההקלטות ב-Google Drive')}</span>
                  </a>
                )}
              </div>
            )}

            {clips.length === 0 ? (
              <p className="muted">
                {tr('אין עדיין הקלטות תנועה — בכל פעם שתהיה תזוזה יישמר כאן סרטון MP4 דחוס ויעלה ל-Drive.')}
              </p>
            ) : (
              <div className="recordings-list">
                {clips.map((clip) => {
                  const fileUrl = brainHttpUrl(brainBase, `/api/brain/clips/${encodeURIComponent(clip.filename)}`, pin)
                  return (
                    <div key={clip.filename} className="rec-item">
                      <div className="alert-text" style={{ flex: 1 }}>
                        <strong>
                          {clip.cam_id === 'tablet' ? `📱 ${tr('טאבלט')}` : '🎥 GoPro 8'} •{' '}
                          {clip.reason.includes('sofa') ? `🛋️ ${tr('תנועה בספות')}` : `🏠 ${tr('תנועה בחדר')}`}
                        </strong>
                        <span className="muted small">
                          {new Date(clip.timestamp).toLocaleString(locale, {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}{' '}
                          • {clip.duration_sec} {tr('שניות')} •{' '}
                          {clip.size_kb > 1024 ? `${(clip.size_kb / 1024).toFixed(1)} MB` : `${clip.size_kb} KB`} •{' '}
                          {clip.gdrive_status === 'uploaded' ? `☁️ ${tr('ב-Google Drive')}` : `💾 ${tr('מקומי')}`}
                        </span>
                      </div>
                      <div className="rec-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          title={tr('צפה בסרטון')}
                          onClick={() => setPlayingClipUrl(fileUrl)}
                        >
                          <Play size={15} />
                        </button>
                        {clip.gdrive_status !== 'uploaded' && (
                          <button
                            type="button"
                            className="icon-btn"
                            title={tr('העלה ל-Google Drive')}
                            onClick={() => void syncClipToDrive(clip.filename)}
                          >
                            <CloudUpload size={15} />
                          </button>
                        )}
                        <a href={fileUrl} download={clip.filename} className="icon-btn" title={tr('הורד')}>
                          <Download size={15} />
                        </a>
                        <button
                          type="button"
                          className="icon-btn"
                          title={tr('מחק סרטון')}
                          onClick={() => void deleteClip(clip.filename)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Sofa Zones, Dark-Room Flash & Recording Settings */}
        {activeTab === 'zones' && cfg && (
          <div className="card">
            <h3>{tr('אזור הספות, פלאש בחושך והקלטות תנועה')}</h3>

            <div className="field">
              <label>{tr('איזו מצלמה צופה על הספות?')}</label>
              <div className="seg-control two-col">
                <button
                  className={cfg.sofa_camera === 'tablet' ? 'active' : ''}
                  onClick={() => void patchConfig({ sofa_camera: 'tablet' })}
                >
                  {tr('טאבלט = ספות (+ פלאש!)')}
                </button>
                <button
                  className={cfg.sofa_camera === 'gopro' ? 'active' : ''}
                  onClick={() => void patchConfig({ sofa_camera: 'gopro' })}
                >
                  {tr('GoPro 8 = ספות')}
                </button>
              </div>
            </div>

            <SofaZoneEditor
              imageUrl={snapshotUrl(sofaCamId)}
              zones={cfg.sofa_zones}
              approachMarginPct={cfg.approach_margin_pct}
              onSave={saveZones}
            />

            <div className="field" style={{ borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
              <label>{tr('🔦 פלאש אוטומטי בטאבלט לצילום בחושך')}</label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={cfg.auto_flash_enabled}
                  onChange={(e) => void patchConfig({ auto_flash_enabled: e.target.checked })}
                />
                <span>{tr('הדלק פלאש אוטומטית כשבויקה או אסמה זזים באזור הספות')}</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={cfg.flash_screen_fallback}
                  onChange={(e) => void patchConfig({ flash_screen_fallback: e.target.checked })}
                />
                <span>{tr('אם לטאבלט אין פלאש LED אחורי — האר את המסך בלבן מלא')}</span>
              </label>
              <label style={{ marginTop: 6 }}>
                {tr('משך השארת הפלאש דולק')}: {cfg.flash_hold_sec} {tr('שניות')}
              </label>
              <input
                type="range"
                min={3}
                max={30}
                step={1}
                value={cfg.flash_hold_sec}
                onChange={(e) => void patchConfig({ flash_hold_sec: Number(e.target.value) })}
              />
            </div>

            <div className="field" style={{ borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
              <label>{tr('🎥 הקלטת תנועה דחוסה + Google Drive')}</label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={cfg.motion_recording_enabled}
                  onChange={(e) => void patchConfig({ motion_recording_enabled: e.target.checked })}
                />
                <span>{tr('הקלט וידאו דחוס אוטומטית בכל זיהוי תזוזה')}</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={cfg.gdrive_sync_enabled}
                  onChange={(e) => void patchConfig({ gdrive_sync_enabled: e.target.checked })}
                />
                <span>{tr('העלה אוטומטית כל הקלטה לתיקיית Google Drive')}</span>
              </label>
              <label style={{ marginTop: 6 }}>
                {tr('רגישות תנועה (נמוך = רגיש יותר)')}: {cfg.motion_sensitivity_pct}%
              </label>
              <input
                type="range"
                min={0.4}
                max={6}
                step={0.2}
                value={cfg.motion_sensitivity_pct}
                onChange={(e) => void patchConfig({ motion_sensitivity_pct: Number(e.target.value) })}
              />
            </div>

            <div className="field" style={{ borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
              <label>{tr('🤖 כוונון AI לבויקה ואסמה')}</label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={cfg.ignore_when_human_present}
                  onChange={(e) => void patchConfig({ ignore_when_human_present: e.target.checked })}
                />
                <span>{tr('אל תפעיל הקלטות/פלאש כשאביב או יולי מופיעים בחדר')}</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={cfg.include_cat_class}
                  onChange={(e) => void patchConfig({ include_cat_class: e.target.checked })}
                />
                <span>{tr('מצב וויפט מכורבל (זיהוי משופר כשבויקה מתכדרר על הספה)')}</span>
              </label>
              <label style={{ marginTop: 6 }}>
                {tr('סף ביטחון AI')}: {Math.round(cfg.confidence_threshold * 100)}%
              </label>
              <input
                type="range"
                min={0.15}
                max={0.75}
                step={0.05}
                value={cfg.confidence_threshold}
                onChange={(e) => void patchConfig({ confidence_threshold: Number(e.target.value) })}
              />
            </div>

            <div className="field" style={{ borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
              <DeviceManager
                brainBase={brainBase}
                publicBaseUrl={status?.public_url || undefined}
                lang={lang}
              />
            </div>
          </div>
        )}

        {/* Tab 4: Events Log */}
        {activeTab === 'events' && (
          <div className="card">
            <div className="alerts-header">
              <h3>{tr('יומן אירועי ספה — בויקה ואסמה')}</h3>
              {events.length > 0 && (
                <button
                  className="text-btn"
                  onClick={() => {
                    void brainFetch(brainBase, '/api/brain/events', { method: 'DELETE' }, pin)
                    setEvents([])
                  }}
                >
                  <Trash2 size={14} />
                  <span>{tr('נקה')}</span>
                </button>
              )}
            </div>
            {events.length === 0 ? (
              <p className="muted">{tr('אין אירועים עדיין — בויקה ואסמה מתנהגים יפה 🐾')}</p>
            ) : (
              <ul className="alerts-list">
                {events.map((e) => (
                  <li key={e.id} className={`alert-item kind-${e.kind === 'sofa_alert' ? 'whine' : 'bark'}`}>
                    <div className="alert-text">
                      <strong>{trEvent(e.title)}</strong>
                      <span className="muted small">
                        {new Date(e.timestamp).toLocaleTimeString(locale)} • {trEvent(e.detail)}
                      </span>
                    </div>
                    {e.snapshot && (
                      <img
                        src={e.snapshot}
                        alt={tr('צילום אירוע')}
                        className="alert-thumb clickable"
                        onClick={() => setExpandedSnap(e.snapshot || null)}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {expandedSnap && (
        <div className="modal-backdrop" onClick={() => setExpandedSnap(null)}>
          <div className="snap-modal" onClick={(e) => e.stopPropagation()}>
            <img src={expandedSnap} alt={tr('תמונה מוגדלת')} />
            <button className="btn btn-secondary full" onClick={() => setExpandedSnap(null)}>
              {tr('סגור')}
            </button>
          </div>
        </div>
      )}

      {playingClipUrl && (
        <div className="modal-backdrop" onClick={() => setPlayingClipUrl(null)}>
          <div className="snap-modal" onClick={(e) => e.stopPropagation()}>
            <video src={playingClipUrl} controls autoPlay playsInline style={{ width: '100%', borderRadius: 14, background: '#000' }} />
            <button className="btn btn-secondary full" onClick={() => setPlayingClipUrl(null)}>
              {tr('סגור סרטון')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
