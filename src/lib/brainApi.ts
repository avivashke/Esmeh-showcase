export interface SofaZone {
  id: string
  name: string
  points: [number, number][]
}

export interface BrainRecording {
  id: string
  name: string
  filename: string
  enabled: boolean
  builtin: boolean
}

export interface MotionClip {
  filename: string
  cam_id: 'gopro' | 'tablet' | string
  reason: string
  duration_sec: number
  size_kb: number
  timestamp: number
  gdrive_status: 'uploaded' | 'uploading' | 'local_only' | string
  gdrive_method?: string
}

export interface GDriveStatus {
  enabled: boolean
  connected: boolean
  method: string
  target_label: string
  folder_id: string
  folder_name: string
  folder_url: string
  desktop_dir: string
}

export interface BrainConfig {
  sofa_camera: 'gopro' | 'tablet'
  gopro_source: string
  auto_deterrent_enabled: boolean
  ignore_when_human_present: boolean
  include_cat_class: boolean
  boyka_visual_boost?: boolean
  ai_model?: string
  confidence_threshold: number
  approach_margin_pct: number
  enter_confirm_sec: number
  exit_confirm_sec: number
  recording_gap_sec: number
  entry_mode: 'off' | 'once' | 'sequence' | 'loop'
  entry_clip_id: string
  entry_sequence_len: number
  deterrent_trigger: 'sofa' | 'frame'
  tablet_volume_boost: number
  show_ai_overlay: boolean
  audio_alert_enabled: boolean
  audio_alert_sensitivity: 'low' | 'medium' | 'high'
  ntfy_topic: string
  room_pin: string
  dog_name: string
  auto_flash_enabled: boolean
  flash_on_sofa_motion: boolean
  flash_hold_sec: number
  flash_screen_fallback: boolean
  motion_recording_enabled: boolean
  motion_record_gopro: boolean
  motion_record_tablet: boolean
  motion_sensitivity_pct: number
  motion_pre_sec: number
  motion_post_sec: number
  motion_max_clip_sec: number
  max_local_clips_mb: number
  gdrive_sync_enabled: boolean
  gdrive_folder_id: string
  gdrive_folder_name: string
  gdrive_local_sync_dir: string
  sofa_zones: SofaZone[]
  recordings: BrainRecording[]
}

export interface BoykaRefPhoto {
  filename: string
  size_kb: number
  created_at: number
}

export interface BoykaProfile {
  calibrated_brindle_whippet_prior: boolean
  custom_photos_count: number
  total_signatures: number
  photos: BoykaRefPhoto[]
}

export interface BrainEvent {
  id: number
  kind: string
  title: string
  detail: string
  timestamp: number
  snapshot?: string | null
}

export interface AuthDevice {
  id: string
  name: string
  role: 'phone' | 'tablet' | 'pc' | string
  created_at: number
  revoked_at: number | null
}

export interface AuthInvite {
  token: string
  name: string
  role: string
  created_at: number
  expires_at: number
  path?: string
  url?: string
}

export interface LoginLogEntry {
  id: number
  ts: number
  ip: string
  device_id: string | null
  device_name: string | null
  success: boolean
  reason: string
}

export interface AuthDevicesResponse {
  ok: boolean
  current_device_id: string
  devices: AuthDevice[]
  invites: AuthInvite[]
  login_log: LoginLogEntry[]
}

export interface BrainStatus {
  ok: boolean
  mode: 'local-brain'
  demo_mode?: boolean
  lan_url: string
  public_url: string
  tunnel_status?: string
  ai_engine: string
  boyka_profile?: BoykaProfile
  cameras: {
    gopro: {
      online: boolean
      fps: number
      source: string
      active_source: string
      status: string
      role: 'sofa' | 'room'
      label: string
      recording?: boolean
    }
    tablet: {
      online: boolean
      speaker_connected: boolean
      fps: number
      role: 'sofa' | 'room'
      label: string
      recording?: boolean
      flash_active?: boolean
      manual_flash_on?: boolean
      playback_error?: string
      telemetry?: {
        batteryLevel?: number
        charging?: boolean
        facingMode?: string
        dimmed?: boolean
        torchSupported?: boolean
        flashActive?: boolean
      }
    }
  }
  ai: {
    state: 'IDLE' | 'CONFIRMING' | 'ACTIVE'
    dog_detected: boolean
    dog_in_violation: boolean
    human_detected: boolean
    violating_zone: string
    max_confidence: number
    is_playing: boolean
    test_active?: boolean
    test_mode?: string | null
    current_recording_id: string | null
    suppressed_reason?: string
    last_auto_trigger_at?: number
    last_auto_trigger_name?: string
    talk_back_active: boolean
    active_talker: string | null
  }
  gdrive?: GDriveStatus
  clips_count?: number
  viewers_count: number
  config: BrainConfig
}

export const BIN_TABLET_VIDEO = 0x01
export const BIN_ROOM_AUDIO = 0x02
export const BIN_TALK_AUDIO = 0x03

const BRAIN_URL_KEY = 'esmeh-brain-url'
const BRAIN_PIN_KEY = 'esmeh-brain-pin'
const VIEWER_NAME_KEY = 'esmeh-viewer-name'

export function getSavedBrainUrl(): string {
  try {
    return (localStorage.getItem(BRAIN_URL_KEY) || '').trim().replace(/\/$/, '')
  } catch {
    return ''
  }
}

export function saveBrainUrl(url: string) {
  try {
    localStorage.setItem(BRAIN_URL_KEY, url.trim().replace(/\/$/, ''))
  } catch {
    // ignore
  }
}

export function getSavedBrainPin(): string {
  try {
    return (localStorage.getItem(BRAIN_PIN_KEY) || '').trim()
  } catch {
    return ''
  }
}

export function saveBrainPin(pin: string) {
  try {
    localStorage.setItem(BRAIN_PIN_KEY, pin.trim())
  } catch {
    // ignore
  }
}

export function getSavedViewerName(): string {
  try {
    return localStorage.getItem(VIEWER_NAME_KEY) || 'אביב'
  } catch {
    return 'אביב'
  }
}

export function saveViewerName(name: string) {
  try {
    localStorage.setItem(VIEWER_NAME_KEY, name)
  } catch {
    // ignore
  }
}

export function resolveBrainBase(overrideUrl?: string | null): string {
  if (overrideUrl && overrideUrl.trim()) {
    return overrideUrl.trim().replace(/\/$/, '')
  }
  const saved = getSavedBrainUrl()
  if (saved) return saved
  return typeof window !== 'undefined' ? window.location.origin : ''
}

export function brainHttpUrl(base: string, path: string, pin?: string): string {
  const cleanBase = base.replace(/\/$/, '')
  const sep = path.includes('?') ? '&' : '?'
  const pinPart = pin ? `${sep}pin=${encodeURIComponent(pin)}` : ''
  return `${cleanBase}${path}${pinPart}`
}

export function brainWsUrl(base: string, path: string, pin?: string): string {
  const http = brainHttpUrl(base, path, pin)
  return http.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:')
}

export async function brainFetch<T = unknown>(
  base: string,
  path: string,
  opts: RequestInit = {},
  pin?: string
): Promise<T> {
  const res = await fetch(brainHttpUrl(base, path, pin), {
    credentials: 'include',
    ...opts
  })
  if (res.status === 401 && typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    const next = encodeURIComponent(window.location.pathname + window.location.search)
    window.location.assign(`/login?next=${next}`)
    throw new Error('נדרשת התחברות')
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => res.statusText)
    throw new Error(txt || `HTTP ${res.status}`)
  }
  return (await res.json()) as T
}

export async function detectLocalBrainBackend(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' })
    if (!res.ok) return false
    const data = (await res.json()) as { backend?: string }
    return data.backend === 'local-brain'
  } catch {
    return false
  }
}

/**
 * Downsamples Float32 audio samples to 16kHz Int16 PCM prefixed with a 1-byte message type.
 * Works identically on iOS Safari, Samsung Chrome, Android 10/11 Chrome, and Desktop!
 */
export function encodePcm16Chunk(float32: Float32Array, inputSampleRate: number, prefixByte: number): Uint8Array {
  const targetRate = 16000
  const ratio = inputSampleRate / targetRate
  const outLen = Math.max(1, Math.floor(float32.length / ratio))
  const out = new Uint8Array(1 + outLen * 2)
  out[0] = prefixByte
  const view = new DataView(out.buffer, 1)

  for (let i = 0; i < outLen; i++) {
    const idx = Math.min(float32.length - 1, Math.floor(i * ratio))
    const s = Math.max(-1, Math.min(1, float32[idx]))
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return out
}

/**
 * Smooth jitter-buffered 16kHz Int16 PCM player using Web Audio API + software GainNode boost.
 */
export class PcmStreamPlayer {
  private ctx: AudioContext | null = null
  private gain: GainNode | null = null
  private nextTime = 0
  private boost = 1.0

  unlock(boost = 1.0) {
    this.boost = boost
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AudioCtx()
      this.gain = this.ctx.createGain()
      this.gain.gain.value = boost
      this.gain.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    if (this.gain) this.gain.gain.value = boost
  }

  /** Wakes a suspended audio context without changing the volume boost. */
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
  }

  setBoost(boost: number) {
    this.boost = boost
    if (this.gain) this.gain.gain.value = boost
  }

  getContext(): AudioContext | null {
    return this.ctx
  }

  getGainNode(): GainNode | null {
    return this.gain
  }

  feedPcm16(pcmBytes: Uint8Array) {
    if (!this.ctx || !this.gain) this.unlock(this.boost)
    if (!this.ctx || !this.gain) return
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    const sampleCount = Math.floor(pcmBytes.byteLength / 2)
    if (sampleCount <= 0) return

    const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, sampleCount * 2)
    const audioBuf = this.ctx.createBuffer(1, sampleCount, 16000)
    const channel = audioBuf.getChannelData(0)
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = view.getInt16(i * 2, true) / 32768
    }

    const src = this.ctx.createBufferSource()
    src.buffer = audioBuf
    src.connect(this.gain)

    const now = this.ctx.currentTime
    if (this.nextTime < now || this.nextTime > now + 0.6) {
      this.nextTime = now + 0.04
    }
    src.start(this.nextTime)
    this.nextTime += audioBuf.duration
  }

  close() {
    try {
      this.ctx?.close()
    } catch {
      // ignore
    }
    this.ctx = null
    this.gain = null
  }
}

/**
 * Captures microphone audio and emits 16kHz Int16 PCM chunks via callback.
 */
export async function startPcmMicCapture(
  prefixByte: number,
  onChunk: (bytes: Uint8Array) => void
): Promise<{ stop: () => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  })
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new AudioCtx()
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {})
  }
  const src = ctx.createMediaStreamSource(stream)
  // ScriptProcessorNode works reliably across Android 10/11 Chrome AND iOS Safari without extra worklet files
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const silentGain = ctx.createGain()
  silentGain.gain.value = 0

  proc.onaudioprocess = (ev) => {
    const input = ev.inputBuffer.getChannelData(0)
    onChunk(encodePcm16Chunk(input, ctx.sampleRate, prefixByte))
  }

  src.connect(proc)
  proc.connect(silentGain)
  silentGain.connect(ctx.destination)

  return {
    stop: () => {
      try {
        proc.disconnect()
        src.disconnect()
        silentGain.disconnect()
        stream.getTracks().forEach((t) => t.stop())
        ctx.close().catch(() => {})
      } catch {
        // ignore
      }
    }
  }
}
