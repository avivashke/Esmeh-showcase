import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  BatteryCharging,
  Camera,
  Flashlight,
  Home as HomeIcon,
  Moon,
  Play,
  RefreshCw,
  Sun,
  Volume2,
  Wifi
} from 'lucide-react'
import {
  BIN_ROOM_AUDIO,
  BIN_TABLET_VIDEO,
  BIN_TALK_AUDIO,
  PcmStreamPlayer,
  brainHttpUrl,
  brainWsUrl,
  getSavedBrainPin,
  resolveBrainBase,
  saveBrainPin,
  saveBrainUrl,
  startPcmMicCapture
} from '../lib/brainApi'
import { WakeLockManager } from '../lib/wakeLock'
import { useI18n } from '../lib/i18n'

async function openTabletCamera(facingMode: 'environment' | 'user'): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = [
    { video: { facingMode: { ideal: facingMode }, width: { ideal: 960 }, height: { ideal: 540 } }, audio: false },
    { video: { facingMode: facingMode === 'environment' ? 'user' : 'environment' }, audio: false },
    { video: true, audio: false }
  ]
  let lastErr: unknown = null
  for (const c of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(c)
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('לא ניתן להפעיל את מצלמת הטאבלט')
}

/** Chrome gives short English errors for the camera. Translate them into steps the user can take. */
function cameraErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : err instanceof Error ? err.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'הדפדפן חסם את המצלמה. פתח בכרום או באפליקציה את התפריט ⋮ ← הגדרות אתר ← הרשאות ← מצלמה ← אפשר, ואז לחץ שוב על הכפתור.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return 'המצלמה תפוסה על ידי חלון או אפליקציה אחרת. סגור לגמרי כל לשונית של Esmeh בכרום (וגם את האפליקציה הפתוחה ברקע), ואז לחץ שוב על הכפתור.'
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'לא נמצאה מצלמה בטאבלט הזה.'
  }
  return err instanceof Error ? err.message : 'לא ניתן להפעיל את מצלמת הטאבלט'
}

export default function BrainTablet() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { t, locale } = useI18n()

  const urlBrain = params.get('brain')
  const urlPin = params.get('pin')
  const [brainBase, setBrainBase] = useState(() => resolveBrainBase(urlBrain))
  const [pin] = useState(() => (urlPin !== null ? urlPin : getSavedBrainPin()))

  // The tablet tries the saved brain address first, then the address it was opened from.
  // A stale saved address (for example an old http LAN URL) cannot connect from an https page,
  // so the tablet moves to the next address by itself instead of failing without a message.
  const basesRef = useRef<string[]>([])
  if (basesRef.current.length === 0) {
    const list: string[] = []
    for (const raw of [resolveBrainBase(urlBrain), window.location.origin]) {
      const clean = (raw || '').trim().replace(/\/$/, '')
      if (clean && !clean.startsWith('file:') && !list.includes(clean)) list.push(clean)
    }
    basesRef.current = list.length ? list : [window.location.origin]
  }
  const baseIdxRef = useRef(0)
  const brainBaseRef = useRef(brainBase)
  brainBaseRef.current = brainBase

  const [started, setStarted] = useState(false)
  const [wsConnected, setWsConnected] = useState(false)
  const [status, setStatus] = useState('מוכן — לחץ להפעלת מצלמה, פלאש ורמקול בפול ווליום')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [dimmed, setDimmed] = useState(false)
  const [hasWakeLock, setHasWakeLock] = useState(false)
  const [micOk, setMicOk] = useState<boolean | null>(null)
  const [micError, setMicError] = useState<string | null>(null)
  const [torchSupported, setTorchSupported] = useState(false)
  const [flashActive, setFlashActive] = useState(false)
  const [screenFlashOn, setScreenFlashOn] = useState(false)
  const [playingClipName, setPlayingClipName] = useState<string | null>(null)
  const [talkingSpeaker, setTalkingSpeaker] = useState<string | null>(null)
  // Real number of pictures the brain received from this tablet.
  const [brainFrames, setBrainFrames] = useState<number | null>(null)
  const [sentFrames, setSentFrames] = useState(0)
  const sentRef = useRef(0)
  const [sendState, setSendState] = useState('ממתין')
  const [battery, setBattery] = useState<{ level?: number; charging?: boolean }>({})
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  )

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const pcmPlayerRef = useRef<PcmStreamPlayer | null>(null)
  const micCaptureRef = useRef<{ stop: () => void } | null>(null)
  const wakeLockRef = useRef<WakeLockManager | null>(null)
  const activeClipSourceRef = useRef<AudioBufferSourceNode | null>(null)
  const frameTimerRef = useRef<number | null>(null)
  const sendingFrameRef = useRef(false)
  const telemetryRef = useRef({ battery, torchSupported, flashActive })
  telemetryRef.current = { battery, torchSupported, flashActive }

  useEffect(() => {
    if (urlBrain) saveBrainUrl(urlBrain)
    if (urlPin !== null) saveBrainPin(urlPin)
  }, [urlBrain, urlPin])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }))
    }, 15000)
    return () => window.clearInterval(timer)
  }, [locale])

  useEffect(() => {
    const navAny = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (e: string, f: () => void) => void }>
    }
    if (!navAny.getBattery) return
    navAny
      .getBattery()
      .then((b) => {
        const upd = () => setBattery({ level: Math.round(b.level * 100), charging: b.charging })
        upd()
        b.addEventListener('levelchange', upd)
        b.addEventListener('chargingchange', upd)
      })
      .catch(() => {})
  }, [])

  const inspectTorchCapability = useCallback((stream: MediaStream) => {
    const track = stream.getVideoTracks()[0]
    if (!track || typeof track.getCapabilities !== 'function') {
      setTorchSupported(false)
      return false
    }
    try {
      const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean }
      const supported = Boolean(caps.torch)
      setTorchSupported(supported)
      return supported
    } catch {
      setTorchSupported(false)
      return false
    }
  }, [])

  /**
   * Controls the Tablet hardware LED flashlight (torch) when supported on rear camera,
   * and falls back automatically to full-brightness pure white screen illumination
   * so dark-room captures work on 100% of Android 10/11 tablets!
   */
  const applyFlashState = useCallback(async (enabled: boolean, screenFallback = true) => {
    setFlashActive(enabled)
    const track = streamRef.current?.getVideoTracks()[0]
    let hardwareWorked = false

    if (track && typeof track.applyConstraints === 'function') {
      try {
        const caps =
          typeof track.getCapabilities === 'function'
            ? (track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean })
            : {}
        if (caps.torch) {
          await track.applyConstraints({
            advanced: [{ torch: enabled } as MediaTrackConstraintSet]
          })
          hardwareWorked = true
        }
      } catch {
        hardwareWorked = false
      }
    }

    if (!enabled) {
      setScreenFlashOn(false)
    } else if (!hardwareWorked && screenFallback) {
      setScreenFlashOn(true)
    } else {
      setScreenFlashOn(false)
    }
  }, [])

  const activeAudioElRef = useRef<HTMLAudioElement | null>(null)

  const stopCurrentClip = useCallback(() => {
    if (activeClipSourceRef.current) {
      try {
        activeClipSourceRef.current.onended = null
        activeClipSourceRef.current.stop()
      } catch {
        // ignore
      }
      activeClipSourceRef.current = null
    }
    if (activeAudioElRef.current) {
      try {
        activeAudioElRef.current.onended = null
        activeAudioElRef.current.onerror = null
        activeAudioElRef.current.pause()
        if (activeAudioElRef.current.src.startsWith('blob:')) {
          URL.revokeObjectURL(activeAudioElRef.current.src)
        }
      } catch {
        // ignore
      }
      activeAudioElRef.current = null
    }
    setPlayingClipName(null)
  }, [])

  const playClipAtFullVolume = useCallback(
    async (clipUrl: string, clipName: string, boost: number) => {
      stopCurrentClip()
      const player = pcmPlayerRef.current
      if (!player) return
      player.unlock(boost)
      const ctx = player.getContext()
      const gain = player.getGainNode()
      if (ctx && ctx.state === 'suspended') {
        // Android may need a touch to wake audio; do not wait forever.
        await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 250))])
      }

      setPlayingClipName(clipName)
      const notifyFinished = () => {
        setPlayingClipName(null)
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'playback-finished' }))
        }
      }
      const notifyError = (errMsg: string) => {
        setPlayingClipName(null)
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'playback-error', error: errMsg }))
        }
      }

      try {
        const res = await fetch(brainHttpUrl(brainBaseRef.current, clipUrl, pin), {
          cache: 'no-store',
          credentials: 'include'
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const contentType = res.headers.get('content-type') || 'audio/wav'
        const arrBuf = await res.arrayBuffer()

        // Primary path: Web Audio API (supports >100% GainNode software volume boost).
        // A suspended AudioContext plays silently, so use the media element in that case.
        if (ctx && gain && ctx.state === 'running') {
          try {
            const decoded = await ctx.decodeAudioData(arrBuf.slice(0))
            if (ctx.state === 'running') {
              const src = ctx.createBufferSource()
              src.buffer = decoded
              src.connect(gain)
              activeClipSourceRef.current = src
              src.onended = () => {
                activeClipSourceRef.current = null
                notifyFinished()
              }
              src.start(0)
              return
            }
          } catch {
            // Fall back to HTMLAudioElement below (handles iPhone M4A/AAC/MP3/WebM on Android 10/11)
          }
        }

        const blobUrl = URL.createObjectURL(new Blob([arrBuf], { type: contentType }))
        const audio = new Audio(blobUrl)
        audio.volume = 1.0
        audio.setAttribute('playsinline', 'true')
        activeAudioElRef.current = audio
        audio.onended = () => {
          URL.revokeObjectURL(blobUrl)
          activeAudioElRef.current = null
          notifyFinished()
        }
        audio.onerror = () => {
          URL.revokeObjectURL(blobUrl)
          activeAudioElRef.current = null
          notifyError('הטאבלט לא הצליח לפענח את קובץ השמע')
        }
        await audio.play()
      } catch (err) {
        const errName = err instanceof Error ? err.name : ''
        notifyError(
          errName === 'NotAllowedError'
            ? 'הדפדפן חסם ניגון אוטומטי — גע במסך הטאבלט פעם אחת כדי לאפשר קול'
            : err instanceof Error
              ? err.message
              : String(err)
        )
      }
    },
    [pin, stopCurrentClip]
  )

  const flipCamera = useCallback(
    async (nextFacing: 'environment' | 'user') => {
      try {
        await applyFlashState(false, false)
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop())
        }
        const stream = await openTabletCamera(nextFacing)
        streamRef.current = stream
        inspectTorchCapability(stream)
        setFacingMode(nextFacing)
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => {})
        }
      } catch (err) {
        setErrorMsg(cameraErrorMessage(err))
      }
    },
    [applyFlashState, inspectTorchCapability]
  )

  const startTablet = async () => {
    setErrorMsg(null)
    setStatus('מפעיל מצלמה, פלאש, מיקרופון ורמקול בפול ווליום…')

    // A camera left open from a previous try keeps the new try from starting.
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }

    try {
      const player = new PcmStreamPlayer()
      player.unlock(2.2)
      pcmPlayerRef.current = player

      const camStream = await openTabletCamera(facingMode)
      streamRef.current = camStream
      inspectTorchCapability(camStream)
      setStarted(true)

      window.setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current
          videoRef.current.play().catch(() => {})
        }
      }, 60)

      const wl = new WakeLockManager((locked) => setHasWakeLock(locked))
      wakeLockRef.current = wl
      await wl.enable()

      try {
        micCaptureRef.current = await startPcmMicCapture(BIN_ROOM_AUDIO, (chunk) => {
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(chunk)
          }
        })
        setMicOk(true)
        setMicError(null)
      } catch (err) {
        // Camera-only still works, but the room sound is then silent.
        setMicOk(false)
        const denied = err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'SecurityError')
        setMicError(
          denied
            ? 'המיקרופון חסום בטאבלט — אשר הרשאת מיקרופון לאתר בדפדפן (⋮ ← הגדרות אתר ← הרשאות ← מיקרופון) ואז לחץ שוב על הפעל טאבלט'
            : 'המיקרופון בטאבלט לא זמין — שמע הבית והתראות הקול לא יעבדו'
        )
      }

      let reconnectTimer: number | null = null
      let closed = false

      const connectWs = () => {
        if (closed) return
        const base = basesRef.current[baseIdxRef.current] || window.location.origin
        const ws = new WebSocket(brainWsUrl(base, '/ws/tablet', pin))
        ws.binaryType = 'arraybuffer'
        wsRef.current = ws

        ws.onopen = () => {
          setWsConnected(true)
          if (base !== brainBaseRef.current) {
            brainBaseRef.current = base
            setBrainBase(base)
            saveBrainUrl(base)
          }
          setStatus('מחובר למוח באסוס — משדר מצלמה, פלאש אוטומטי ורמקול בפול ווליום')
        }

        ws.onmessage = (ev) => {
          if (ev.data instanceof ArrayBuffer) {
            const bytes = new Uint8Array(ev.data)
            if (bytes.length > 1 && bytes[0] === BIN_TALK_AUDIO) {
              pcmPlayerRef.current?.feedPcm16(bytes.subarray(1))
            }
            return
          }
          try {
            const msg = JSON.parse(ev.data as string) as {
              type: string
              url?: string
              name?: string
              volume_boost?: number
              speaker?: string
              enabled?: boolean
              screen_fallback?: boolean
              reason?: string
              command?: { action: string }
              frames?: number
            }
            if (msg.type === 'hello' || msg.type === 'pong') {
              setBrainFrames(typeof msg.frames === 'number' ? msg.frames : null)
            } else if (msg.type === 'play-recording' && msg.url) {
              void playClipAtFullVolume(msg.url, msg.name || 'הקלטה', msg.volume_boost || 2.2)
            } else if (msg.type === 'stop-deterrent') {
              stopCurrentClip()
            } else if (msg.type === 'set-flash') {
              // Automatic flash is permanently disabled (owner request,
              // 2026-12-27): only an explicit manual command may light the
              // tablet; any automatic 'set-flash' enable is ignored.
              if (msg.enabled && msg.reason !== 'manual') return
              void applyFlashState(Boolean(msg.enabled), msg.screen_fallback !== false)
            } else if (msg.type === 'talk-start') {
              stopCurrentClip()
              pcmPlayerRef.current?.unlock(msg.volume_boost || 2.2)
              setTalkingSpeaker(msg.speaker || 'טלפון')
            } else if (msg.type === 'talk-stop') {
              setTalkingSpeaker(null)
            } else if (msg.type === 'cmd' && msg.command) {
              if (msg.command.action === 'switch-camera') {
                setFacingMode((cur) => {
                  const next = cur === 'environment' ? 'user' : 'environment'
                  void flipCamera(next)
                  return next
                })
              } else if (msg.command.action === 'toggle-dim') {
                setDimmed((d) => !d)
              }
            }
          } catch {
            // ignore
          }
        }

        ws.onclose = (ev) => {
          setWsConnected(false)
          if (closed) return
          if (ev.code === 4401) {
            window.location.assign('/login?next=%2Fbrain-tablet')
            return
          }
          // Move to the next address on the list, so a wrong saved one does not block the tablet.
          if (basesRef.current.length > 1) {
            baseIdxRef.current = (baseIdxRef.current + 1) % basesRef.current.length
          }
          const next = basesRef.current[baseIdxRef.current]
          setStatus(`אין חיבור למוח — מנסה שוב בכתובת ${next}`)
          reconnectTimer = window.setTimeout(connectWs, 2000)
        }

        ws.onerror = () => {
          try {
            ws.close()
          } catch {
            // ignore
          }
        }
      }

      connectWs()

      const canvas = document.createElement('canvas')
      const ctx2d = canvas.getContext('2d')
      let stuckSince = 0
      frameTimerRef.current = window.setInterval(() => {
        const ws = wsRef.current
        const v = videoRef.current
        if (!ws || ws.readyState !== WebSocket.OPEN) {
          setSendState('אין חיבור למוח')
          return
        }
        if (!v) {
          setSendState('המצלמה לא נטענה בדף')
          return
        }
        if (v.videoWidth === 0) {
          // The video element may lose its stream; ask it to play again.
          setSendState('המצלמה לא נותנת תמונה — מנסה שוב')
          if (streamRef.current && v.srcObject !== streamRef.current) v.srcObject = streamRef.current
          void v.play().catch(() => {})
          return
        }
        if (sendingFrameRef.current) {
          // A stuck encoder must not stop the stream for good.
          if (stuckSince && Date.now() - stuckSince > 2500) {
            sendingFrameRef.current = false
            stuckSince = 0
          }
          return
        }
        if (!ctx2d) return
        if (ws.bufferedAmount > 600000) {
          setSendState('הרשת איטית — שולח פחות תמונות')
          return
        }

        const tw = Math.min(640, v.videoWidth)
        const th = Math.round((v.videoHeight / v.videoWidth) * tw)
        canvas.width = tw
        canvas.height = th
        ctx2d.drawImage(v, 0, 0, tw, th)
        sendingFrameRef.current = true
        stuckSince = Date.now()
        canvas.toBlob(
          (blob) => {
            stuckSince = 0
            if (!blob || ws.readyState !== WebSocket.OPEN) {
              sendingFrameRef.current = false
              return
            }
            blob
              .arrayBuffer()
              .then((buf) => {
                const payload = new Uint8Array(1 + buf.byteLength)
                payload[0] = BIN_TABLET_VIDEO
                payload.set(new Uint8Array(buf), 1)
                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(payload)
                  sentRef.current += 1
                  setSentFrames(sentRef.current)
                  setSendState('שולח תמונות')
                }
              })
              .finally(() => {
                sendingFrameRef.current = false
              })
          },
          'image/jpeg',
          0.55
        )
      }, 150)

      const pingTimer = window.setInterval(() => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'ping' }))
        }
      }, 4000)

      const telTimer = window.setInterval(() => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          const t = telemetryRef.current
          wsRef.current.send(
            JSON.stringify({
              type: 'telemetry',
              data: {
                batteryLevel: t.battery.level,
                charging: t.battery.charging,
                torchSupported: t.torchSupported,
                flashActive: t.flashActive
              }
            })
          )
        }
      }, 5000)

      return () => {
        closed = true
        if (reconnectTimer) window.clearTimeout(reconnectTimer)
        window.clearInterval(telTimer)
        window.clearInterval(pingTimer)
      }
    } catch (err) {
      setErrorMsg(cameraErrorMessage(err))
      setStarted(false)
    }
  }

  // Attach the camera stream only when the video element is really on the page.
  // The old fixed 60ms timer could fire before React drew the element, and then no frame ever left.
  useEffect(() => {
    if (!started) return
    const v = videoRef.current
    const s = streamRef.current
    if (!v || !s) return
    if (v.srcObject !== s) v.srcObject = s
    void v.play().catch(() => {})
  }, [started, facingMode])

  // Phones talk to this tablet through the brain. Android may suspend the audio output,
  // so any touch on the tablet wakes it again.
  useEffect(() => {
    if (!started) return
    const wakeAudio = () => pcmPlayerRef.current?.resume()
    window.addEventListener('pointerdown', wakeAudio)
    document.addEventListener('visibilitychange', wakeAudio)
    return () => {
      window.removeEventListener('pointerdown', wakeAudio)
      document.removeEventListener('visibilitychange', wakeAudio)
    }
  }, [started])

  useEffect(() => {
    return () => {
      if (frameTimerRef.current) window.clearInterval(frameTimerRef.current)
      stopCurrentClip()
      micCaptureRef.current?.stop()
      pcmPlayerRef.current?.close()
      wakeLockRef.current?.disable()
      wsRef.current?.close()
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop())
    }
  }, [stopCurrentClip])

  const offlinePrefix = 'אין חיבור למוח — מנסה שוב בכתובת '
  const shownStatus = status.startsWith(offlinePrefix)
    ? `${t('אין חיבור למוח — מנסה שוב בכתובת')} ${status.slice(offlinePrefix.length)}`
    : t(status)

  return (
    <div className="page device-page">
      {/* Screen-Flash fallback overlay when hardware LED torch isn't available on the tablet */}
      {screenFlashOn && (
        <div className="screen-flash-overlay">
          <span>🔦 {t('תאורת פלאש פעילה לצילום בחושך')}</span>
          <button
            type="button"
            className="screen-flash-close"
            onClick={() => {
              void applyFlashState(false, false)
              // Tell the brain to stop the flash too, so it does not switch back on by itself.
              if (wsRef.current?.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({ type: 'flash-off' }))
              }
            }}
          >
            <Flashlight size={18} />
            <span>{t('כבה פלאש')}</span>
          </button>
        </div>
      )}

      {started && dimmed && !screenFlashOn && (
        <div className="dim-overlay" onClick={() => setDimmed(false)}>
          <div className="dim-content">
            <div className="dim-clock">{clock}</div>
            <div className="dim-status">
              <span className="pulse-dot" />
              <span>{t('טאבלט מחובר למוח באסוס • רמקול + פלאש אוטומטי מוכנים')}</span>
            </div>
            {flashActive && (
              <div className="dim-talking">
                <Flashlight size={22} />
                <span>{t('🔦 פלאש דולק (זוהה תנועה בספות)')}</span>
              </div>
            )}
            {playingClipName && (
              <div className="dim-talking">
                <Volume2 size={22} />
                <span>{t('משמיע לבויקה/אסמה:')} {playingClipName}</span>
              </div>
            )}
            {talkingSpeaker && (
              <div className="dim-talking">
                <Volume2 size={22} />
                <span>{talkingSpeaker} {t('מדבר/ת עכשיו בלייב…')}</span>
              </div>
            )}
            <p className="dim-hint">{t('גע בכל מקום במסך להארה')}</p>
          </div>
        </div>
      )}

      <header className="topbar">
        <div className="topbar-right">
          <button className="icon-btn ghost" onClick={() => nav('/?setup=1')} title={t('מסך ראשי')}>
            <HomeIcon size={18} />
          </button>
          <div>
            <h2>{t('טאבלט — מצלמה, פלאש ורמקול')}</h2>
            <span className="subline">{t('מחובר למוח במחשב אסוס')}</span>
          </div>
        </div>
        <div className="topbar-left">
          {battery.level !== undefined && (
            <span className="pill">
              {battery.charging && <BatteryCharging size={14} />}
              <span>{battery.level}%</span>
            </span>
          )}
          <span className={`pill ${wsConnected ? 'pill-ok' : 'pill-warn'}`}>
            <Wifi size={14} />
            <span>{wsConnected ? t('מחובר') : t('ממתין')}</span>
          </span>
        </div>
      </header>

      {!started ? (
        <div className="card start-gate">
          <div className="start-icon">
            <Camera size={38} />
          </div>
          <h3>{t('הפעלת עמדת הטאבלט (מצלמה + פלאש + רמקול)')}</h3>
          <p className="muted">
            {t('העלה את עוצמת המדיה בטאבלט ל-100% (פול ווליום) ולחץ למטה. כשהמוח מזהה תנועה של בויקה או אסמה בספות בחושך, הטאבלט ידליק אוטומטית את הפלאש (או תאורת מסך חזקה אם אין פלאש אחורי)!')}
          </p>
          {errorMsg && (
            <div className="error-box">
              <AlertTriangle size={16} />
              <span>{t(errorMsg)}</span>
            </div>
          )}
          <button className="btn btn-accent btn-lg full" onClick={() => void startTablet()}>
            <Play size={20} />
            <span>{t('הפעל טאבלט (מצלמה + פלאש + רמקול)')}</span>
          </button>
        </div>
      ) : (
        <>
          <div className="video-stage">
            <video ref={videoRef} autoPlay playsInline muted className="video-el" />
            <div className="video-hud-top">
              <span className={`hud-pill ${wsConnected ? 'live' : ''}`}>
                {wsConnected && <span className="pulse-dot" />}
                <span>{wsConnected ? t('משדר למוח באסוס') : t('אין חיבור למוח — המצלמה לא מגיעה לטלפונים')}</span>
              </span>
              {started && (
                <span className="hud-pill">
                  📤 {t(sendState)} · {t('נשלחו')} {sentFrames}
                  {brainFrames !== null ? ` · ${t('המוח קיבל')} ${brainFrames}` : ''}
                </span>
              )}
              {torchSupported && <span className="hud-pill">{t('🔦 פלאש LED זמין')}</span>}
              {micOk === true && <span className="hud-pill">{t('🎤 מיקרופון פועל')}</span>}
              {flashActive && <span className="hud-pill live">{t('🔦 פלאש דולק!')}</span>}
              {hasWakeLock && <span className="hud-pill">{t('מסך ער')}</span>}
            </div>

            {(playingClipName || talkingSpeaker) && (
              <div className="talking-banner">
                <Volume2 size={22} />
                <span>
                  {talkingSpeaker
                    ? `${talkingSpeaker} ${t('מדבר/ת בלייב מהטלפון…')}`
                    : `${t('🔊 משמיע בפול ווליום:')} ${playingClipName}`}
                </span>
              </div>
            )}
          </div>

          {micError && (
            <div className="error-box">
              <AlertTriangle size={16} />
              <span>{t(micError)}</span>
            </div>
          )}

          <div className="control-strip">
            <button
              className="ctrl-btn"
              onClick={() => void flipCamera(facingMode === 'environment' ? 'user' : 'environment')}
            >
              <RefreshCw size={18} />
              <span>{facingMode === 'environment' ? t('מצלמה אחורית') : t('מצלמה קדמית')}</span>
            </button>
            <button
              className={`ctrl-btn ${flashActive ? 'warn-outline' : ''}`}
              onClick={() => void applyFlashState(!flashActive, true)}
            >
              <Flashlight size={18} />
              <span>{flashActive ? t('כבה פלאש') : t('בדוק פלאש')}</span>
            </button>
            <button
              className="ctrl-btn"
              onClick={() => {
                pcmPlayerRef.current?.resume()
                if (wsRef.current?.readyState === WebSocket.OPEN) {
                  wsRef.current.send(JSON.stringify({ type: 'test-sound' }))
                }
              }}
            >
              <Volume2 size={18} />
              <span>{t('בדוק קול')}</span>
            </button>
            <button className="ctrl-btn accent-outline" onClick={() => setDimmed((d) => !d)}>
              {dimmed ? <Sun size={18} /> : <Moon size={18} />}
              <span>{t('מסך כהה')}</span>
            </button>
          </div>
        </>
      )}

      <p className="status-footer">{shownStatus}</p>
    </div>
  )
}
