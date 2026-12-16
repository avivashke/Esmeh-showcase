import { useState } from 'react'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Play,
  Shield,
  ShieldOff,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Zap
} from 'lucide-react'
import { BrainStatus, brainFetch, brainHttpUrl } from '../lib/brainApi'
import { tri, type Lang } from '../lib/i18nEs'

interface Props {
  brainBase: string
  status: BrainStatus
  pin?: string
  lang?: Lang
  onPatchConfig: (patch: Record<string, unknown>) => Promise<void>
  onRefresh?: () => Promise<void>
}

const SUPPRESS_LABELS: Record<string, Record<Lang, string>> = {
  'auto-disabled': {
    he: 'האוטומציה כבויה — הדלק את המתג הראשי כדי שהקלטות יושמעו אוטומטית.',
    es: 'La automatización está apagada — actívala para reproducir grabaciones automáticamente.',
    en: 'Automation is off — turn on the main switch so recordings play automatically.'
  },
  'entry-off': {
    he: 'מצב ההשמעה מוגדר כ״כבוי״ — בחר ״פעם אחת״, ״כמה ברצף״ או ״לופ עד שיוצא״.',
    es: 'El modo de reproducción está apagado — elige una vez, varias seguidas o bucle.',
    en: 'Playback mode is off — choose once, a few in a row or loop.'
  },
  'human-present': {
    he: 'זוהה אדם בחדר ולכן ההשמעה האוטומטית מושהית כרגע (אפשר לבטל למטה לצורך בדיקה).',
    es: 'Hay una persona en la habitación; el audio automático está en pausa.',
    en: 'A person is in the room, so automatic playback is paused.'
  },
  'talk-back-active': {
    he: 'דיבור ישיר פעיל כרגע — ההשמעה האוטומטית מושהית.',
    es: 'Habla en vivo activa — audio automático en pausa.',
    en: 'Live talk is active — automatic playback is paused.'
  },
  'no-enabled-recordings': {
    he: 'אין אף הקלטה מסומנת כפעילה (V) — סמן לפחות הקלטה אחת.',
    es: 'No hay ninguna grabación activada — marca al menos una.',
    en: 'No recording is enabled — mark at least one recording.'
  },
  'tablet-disconnected': {
    he: 'הטאבלט לא מחובר למוח כרגע — פתח את מסך הטאבלט ולחץ ״הפעל טאבלט״ כדי שיישמע קול.',
    es: 'El tablet no está conectado — abre la pantalla del tablet y pulsa Iniciar.',
    en: 'The tablet is not connected — open the tablet screen and tap Start tablet so sound can play.'
  }
}

export default function AutomationPanel({
  brainBase,
  status,
  pin,
  lang = 'he',
  onPatchConfig,
  onRefresh
}: Props) {
  const L = (he: string, es: string, en: string) => tri(lang, he, es, en)
  const locale = lang === 'es' ? 'es-ES' : lang === 'en' ? 'en-US' : 'he-IL'
  const cfg = status.config
  const ai = status.ai
  const profile = status.boyka_profile

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const showMsg = (ok: boolean, text: string) => {
    setFeedback({ ok, text })
    window.setTimeout(() => setFeedback(null), 5000)
  }

  const patch = async (p: Record<string, unknown>) => {
    try {
      await onPatchConfig(p)
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : String(err))
    }
  }

  const runTestMode = async () => {
    setBusy(true)
    try {
      if (ai.test_active) {
        await brainFetch(brainBase, '/api/brain/deterrent/stop', { method: 'POST' }, pin)
        showMsg(true, L('הניסיון נעצר.', 'Prueba detenida.', 'Test stopped.'))
        return
      }
      const res = await brainFetch<{ ok: boolean; sent_to_tablet?: boolean; mode?: string }>(
        brainBase,
        '/api/brain/deterrent/test',
        { method: 'POST' },
        pin
      )
      showMsg(
        Boolean(res.sent_to_tablet),
        res.sent_to_tablet
          ? L(
              'הניסיון נשלח לטאבלט! (במצב לופ נעצר אוטומטית אחרי 10 שניות).',
              'Prueba enviada al tablet (en bucle se detiene sola tras 10s).',
              'Test sent to the tablet (in loop mode it stops automatically after 10 seconds).'
            )
          : L(
              'הטאבלט לא מחובר כרגע — חבר את הטאבלט כדי לשמוע.',
              'El tablet no está conectado: conecta el tablet para oír el sonido.',
              'The tablet is not connected: connect the tablet to hear the sound.'
            )
      )
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      if (onRefresh) void onRefresh()
    }
  }

  const simulateGreenZone = async () => {
    setBusy(true)
    try {
      const res = await brainFetch<{
        ok: boolean
        sent_to_tablet?: boolean
        recording?: { name: string }
        detail?: string
      }>(brainBase, '/api/brain/deterrent/simulate-zone-entry', { method: 'POST' }, pin)
      if (!res.ok) {
        showMsg(false, res.detail || L('האוטומציה לא הופעלה.', 'No se activó la regla.', 'The automation did not trigger.'))
      } else if (!res.sent_to_tablet) {
        showMsg(
          false,
          L(
            `הטריגר האוטומטי עבד (${res.recording?.name || ''}), אבל הטאבלט לא מחובר לרמקול כרגע.`,
            `Regla activada (${res.recording?.name || ''}), pero el tablet no está conectado.`,
            `The trigger worked (${res.recording?.name || ''}), but the tablet is not connected to the speaker right now.`
          )
        )
      } else {
        showMsg(
          true,
          L(
            `עובד! סימולציית כניסה לאזור הירוק הפעילה אוטומטית את ״${res.recording?.name || ''}״ בטאבלט!`,
            `¡Éxito! Zona verde activada → reproduciendo "${res.recording?.name || ''}" en el tablet.`,
            `It works! Green zone simulation automatically played "${res.recording?.name || ''}" on the tablet!`
          )
        )
      }
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      if (onRefresh) void onRefresh()
    }
  }

  const stopNow = async () => {
    await brainFetch(brainBase, '/api/brain/deterrent/stop', { method: 'POST' }, pin).catch(() => {})
    if (onRefresh) void onRefresh()
  }

  const uploadBoykaPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setBusy(true)
    let uploaded = 0
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData()
        fd.append('file', file, file.name)
        await brainFetch(brainBase, '/api/brain/boyka-profile/photos', { method: 'POST', body: fd }, pin)
        uploaded++
      }
      showMsg(
        true,
        L(
          `נוספו ${uploaded} תמונות של בויקה לפרופיל הזיהוי! הזיהוי עודכן מיידית.`,
          `${uploaded} foto(s) de Boyka añadidas al perfil visual.`,
          `${uploaded} Boyka photo(s) added to the visual profile. Detection updated immediately.`
        )
      )
      if (onRefresh) void onRefresh()
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const captureLiveBoyka = async () => {
    setBusy(true)
    try {
      await brainFetch(brainBase, '/api/brain/boyka-profile/capture-live', { method: 'POST' }, pin)
      showMsg(
        true,
        L(
          'הפריים הנוכחי נשמר כתמונת אימון לבויקה!',
          'Foto en vivo guardada para mejorar la detección de Boyka.',
          'Current frame saved as a training photo for Boyka!'
        )
      )
      if (onRefresh) void onRefresh()
    } catch (err) {
      showMsg(false, err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const deleteBoykaPhoto = async (filename: string) => {
    await brainFetch(
      brainBase,
      `/api/brain/boyka-profile/photos/${encodeURIComponent(filename)}`,
      { method: 'DELETE' },
      pin
    )
    if (onRefresh) void onRefresh()
  }

  const suppressedKey = ai.suppressed_reason || ''
  const suppressedMsg = suppressedKey ? SUPPRESS_LABELS[suppressedKey]?.[lang] : ''
  const playbackErr = status.cameras.tablet.playback_error

  const fsmLabel =
    ai.state === 'ACTIVE'
      ? L('🚨 פעיל — משמיע עכשיו בטאבלט!', '🚨 Activo — reproduciendo en el tablet', '🚨 Active — playing on the tablet now!')
      : ai.state === 'CONFIRMING'
        ? L(
            '⏳ מזהה כניסה לאזור הירוק (מאשר)…',
            '⏳ Confirmando entrada en la zona verde…',
            '⏳ Confirming entry into the green zone…'
          )
        : L(
            '✅ בהמתנה — סורק כניסה לאזור הירוק',
            '✅ En guardia — esperando entrada en zona verde',
            '✅ Standing by — scanning for entry into the green zone'
          )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header + Master Automation Toggle */}
      <div className="alerts-header" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>
            <Zap size={16} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }} />
            {L(
              'הגדרות אוטומציה: השמעה אוטומטית בכניסה לאזור הירוק',
              'Automatización de voz y detección de Boyka',
              'Voice automation and Boyka detection'
            )}
          </h3>
          <span className="muted small">
            {fsmLabel} • AI: <strong>{status.ai_engine}</strong>
          </span>
        </div>
        <button
          type="button"
          className={`btn ${cfg.auto_deterrent_enabled ? 'btn-accent' : 'btn-secondary'}`}
          onClick={() => void patch({ auto_deterrent_enabled: !cfg.auto_deterrent_enabled })}
        >
          {cfg.auto_deterrent_enabled ? <Shield size={16} /> : <ShieldOff size={16} />}
          <span>
            {cfg.auto_deterrent_enabled
              ? L('אוטומציה: פעילה', 'Automatización: ACTIVA', 'Automation: ACTIVE')
              : L('אוטומציה: כבויה', 'Automatización: APAGADA', 'Automation: OFF')}
          </span>
        </button>
      </div>

      {/* Live Diagnostics Banner (explains immediately why audio isn't playing if suppressed) */}
      {suppressedMsg && (
        <div className="error-box">
          <AlertTriangle size={16} />
          <span>{suppressedMsg}</span>
        </div>
      )}

      {playbackErr && (
        <div className="error-box">
          <AlertTriangle size={16} />
          <span>
            {L('שגיאת שמע בטאבלט: ', 'Error de audio en el tablet: ', 'Audio error on the tablet: ')}
            {playbackErr}
          </span>
        </div>
      )}

      {ai.last_auto_trigger_at ? (
        <div className="pill pill-ok" style={{ alignSelf: 'flex-start' }}>
          <CheckCircle2 size={14} />
          <span>
            {L('הפעלה אוטומטית אחרונה: ', 'Última activación automática: ', 'Last automatic trigger: ')}
            {ai.last_auto_trigger_name} ({new Date(ai.last_auto_trigger_at * 1000).toLocaleTimeString(locale)})
          </span>
        </div>
      ) : null}

      {feedback && (
        <div className={feedback.ok ? 'pill pill-ok' : 'error-box'}>
          {feedback.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Rule 1: WHEN does it trigger? */}
      <div className="field">
        <label>{L('1. מתי ההקלטה תופעל אוטומטית?', '1. ¿Cuándo se activa la grabación?', '1. When does the recording trigger automatically?')}</label>
        <div className="mode-buttons">
          <button
            type="button"
            className={cfg.deterrent_trigger === 'sofa' ? 'active' : ''}
            onClick={() => void patch({ deterrent_trigger: 'sofa' })}
          >
            {L('🟢 שבויקה נכנס לאזור הירוק (ספות)', '🟢 Al entrar en la zona verde (sofás)', '🟢 When Boyka enters the green zone (sofas)')}
          </button>
          <button
            type="button"
            className={cfg.deterrent_trigger === 'frame' ? 'active' : ''}
            onClick={() => void patch({ deterrent_trigger: 'frame' })}
          >
            {L('📷 בכל מקום בפריים', '📷 En cualquier parte de la imagen', '📷 Anywhere in the frame')}
          </button>
        </div>
      </div>

      {/* Rule 2: HOW does it play? */}
      <div className="field">
        <label>{L('2. איך יושמע כשבויקה נכנס לטווח?', '2. ¿Cómo se reproduce al detectarlo?', '2. How does it play when Boyka enters the zone?')}</label>
        <div className="mode-buttons">
          {(
            [
              ['once', 'פעם אחת', 'Una vez', 'Once'],
              ['sequence', 'כמה ברצף', 'Varias seguidas', 'A few in a row'],
              ['loop', 'לופ עד שיוצא', 'Bucle hasta que sale', 'Loop until they leave'],
              ['off', 'כבוי', 'Apagado', 'Off']
            ] as const
          ).map(([val, he, es, en]) => (
            <button
              key={val}
              type="button"
              className={cfg.entry_mode === val ? 'active' : ''}
              onClick={() => void patch({ entry_mode: val })}
            >
              {L(he, es, en)}
            </button>
          ))}
        </div>
      </div>

      {/* Rule 3: WHICH recording + sequence count */}
      {cfg.entry_mode !== 'off' && (
        <>
          <div className="field">
            <label>{L('3. איזו הקלטה תושמע ראשונה?', '3. ¿Qué grabación suena primero?', '3. Which recording plays first?')}</label>
            <select
              className="cfg-select"
              value={cfg.entry_clip_id || ''}
              onChange={(e) => void patch({ entry_clip_id: e.target.value })}
            >
              <option value="">{L('לפי הסדר ברשימה', 'Según el orden de la lista', 'In list order')}</option>
              {cfg.recordings.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} {!r.enabled ? L('(כבויה — תופעל בבחירה)', '(desactivada)', '(disabled — turns on when chosen)') : ''}
                </option>
              ))}
            </select>
          </div>

          {cfg.entry_mode === 'sequence' && (
            <div className="field">
              <label>
                {L('כמה הקלטות יושמעו ברצף?', '¿Cuántas grabaciones seguidas?', 'How many recordings play in a row?')}: {cfg.entry_sequence_len}
              </label>
              <input
                type="range"
                min={1}
                max={Math.max(1, cfg.recordings.length)}
                step={1}
                value={cfg.entry_sequence_len}
                onChange={(e) => void patch({ entry_sequence_len: Number(e.target.value) })}
              />
            </div>
          )}
        </>
      )}

      {/* Action Buttons: Try Now + Real End-to-End Green-Zone Simulation */}
      <div className="zone-actions">
        <button
          type="button"
          className={`btn ${ai.test_active ? 'btn-danger' : 'btn-accent'}`}
          disabled={busy || cfg.entry_mode === 'off'}
          onClick={() => void runTestMode()}
        >
          {ai.test_active ? <Square size={15} /> : <Play size={15} />}
          <span>
            {ai.test_active
              ? L('עצור ניסיון', 'Parar prueba', 'Stop test')
              : L('נסה עכשיו', 'Probar ahora', 'Try now')}
          </span>
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void simulateGreenZone()}
        >
          <Zap size={15} />
          <span>
            {L(
              'בדוק טריגר אזור ירוק (אוטומציה מלאה)',
              'Simular entrada en zona verde',
              'Test green zone trigger (full automation)'
            )}
          </span>
        </button>

        {(ai.is_playing || ai.state === 'ACTIVE') && (
          <button type="button" className="btn btn-danger" onClick={() => void stopNow()}>
            <Square size={15} />
            <span>{L('עצור השמעה', 'Parar sonido', 'Stop playback')}</span>
          </button>
        )}
      </div>

      {/* Timing & Volume Sliders */}
      <div className="field" style={{ borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
        <label>
          {L(
            'זמן אישור לפני השמעה (מהיר יותר = מגיב מיד)',
            'Tiempo de confirmación al entrar',
            'Confirmation time before playback (faster = reacts sooner)'
          )}
          : {cfg.enter_confirm_sec} {L('שניות', 's', 's')}
        </label>
        <input
          type="range"
          min={0.2}
          max={3.0}
          step={0.2}
          value={cfg.enter_confirm_sec}
          onChange={(e) => void patch({ enter_confirm_sec: Number(e.target.value) })}
        />

        <label style={{ marginTop: 6 }}>
          {L(
            'זמן שקט אחרי ירידה מהספה עד עצירה',
            'Espera antes de parar al bajar',
            'Quiet time after leaving the sofa before stopping'
          )}
          : {cfg.exit_confirm_sec} {L('שניות', 's', 's')}
        </label>
        <input
          type="range"
          min={0.5}
          max={8.0}
          step={0.5}
          value={cfg.exit_confirm_sec}
          onChange={(e) => void patch({ exit_confirm_sec: Number(e.target.value) })}
        />

        <label style={{ marginTop: 6 }}>
          {L('השהייה בין הקלטה להקלטה', 'Pausa entre grabaciones', 'Pause between recordings')}: {cfg.recording_gap_sec}{' '}
          {L('שניות', 's', 's')}
        </label>
        <input
          type="range"
          min={0.5}
          max={8.0}
          step={0.5}
          value={cfg.recording_gap_sec}
          onChange={(e) => void patch({ recording_gap_sec: Number(e.target.value) })}
        />

        <label style={{ marginTop: 6 }}>
          {L('הגברת ווליום רמקול טאבלט', 'Volumen del altavoz del tablet', 'Tablet speaker volume boost')}:{' '}
          {Math.round(cfg.tablet_volume_boost * 100)}%
        </label>
        <input
          type="range"
          min={1}
          max={3}
          step={0.1}
          value={cfg.tablet_volume_boost}
          onChange={(e) => void patch({ tablet_volume_boost: Number(e.target.value) })}
        />
      </div>

      {/* Room audio alarm from the tablet microphone */}
      <div className="field" style={{ borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
        <label>
          {L(
            'התראת בכי או רעש חזק מהמיקרופון של הטאבלט',
            'Alerta de llanto o ruido fuerte (micrófono del tablet)',
            'Crying or loud noise alert from the tablet microphone'
          )}
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={cfg.audio_alert_enabled !== false}
            onChange={(e) => void patch({ audio_alert_enabled: e.target.checked })}
          />
          <span>
            {L(
              'שלח התראה לטלפונים כשנשמע בכי או רעש חזק',
              'Avisar en el móvil cuando se oye llanto o un ruido fuerte',
              'Send an alert to phones when crying or loud noise is heard'
            )}
          </span>
        </label>
        {cfg.audio_alert_enabled !== false && (
          <div className="mode-buttons">
            {(
              [
                ['low', 'רגישות נמוכה', 'Baja', 'Low'],
                ['medium', 'רגישות בינונית', 'Media', 'Medium'],
                ['high', 'רגישות גבוהה', 'Alta', 'High']
              ] as const
            ).map(([val, he, es, en]) => (
              <button
                key={val}
                type="button"
                className={(cfg.audio_alert_sensitivity || 'medium') === val ? 'active' : ''}
                onClick={() => void patch({ audio_alert_sensitivity: val })}
              >
                {L(he, es, en)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Boyka Detection Tuning + Visual Profile Photo Training */}
      <div className="field" style={{ borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
        <label>
          <Sparkles size={15} style={{ verticalAlign: 'middle', marginInlineEnd: 5 }} />
          {L('מנגנון זיהוי משופר לבויקה (וויפט מנומר)', 'Mejora de detección de Boyka (Whippet)', 'Improved Boyka detection (brindle whippet)')}
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={cfg.boyka_visual_boost !== false}
            onChange={(e) => void patch({ boyka_visual_boost: e.target.checked })}
          />
          <span>
            {L(
              'פרופיל חזותי מכויל לבויקה (פרווה לבנה-מנומרת) + זום אוטומטי על האזור הירוק',
              'Perfil visual calibrado de Boyka + zoom automático en la zona verde',
              'Calibrated visual profile for Boyka + automatic zoom on the green zone'
            )}
          </span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={cfg.include_cat_class}
            onChange={(e) => void patch({ include_cat_class: e.target.checked })}
          />
          <span>
            {L(
              'מצב וויפט מכורבל/מנומר (מזהה גם כשבויקה מתכדרר או מצולם מהצד)',
              'Modo Whippet acurrucado / atigrado (evita falsos negativos)',
              'Curled / brindle whippet mode (also detects Boyka curled up or from the side)'
            )}
          </span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={cfg.ignore_when_human_present}
            onChange={(e) => void patch({ ignore_when_human_present: e.target.checked })}
          />
          <span>
            {L(
              'השהה אוטומציה כשיש אדם בחדר (כבה זמנית אם אתה עומד ליד בויקה בזמן בדיקה!)',
              'Pausar automatización cuando Aviv o Yuli están en la habitación',
              'Pause automation when a person is in the room'
            )}
          </span>
        </label>

        <label style={{ marginTop: 6 }}>
          {L(
            'סף ביטחון AI (נמוך יותר = מזהה את בויקה בקלות יותר)',
            'Umbral de confianza IA (menor = más sensible)',
            'AI confidence threshold (lower = detects Boyka more easily)'
          )}
          : {Math.round(cfg.confidence_threshold * 100)}%
        </label>
        <input
          type="range"
          min={0.14}
          max={0.65}
          step={0.02}
          value={cfg.confidence_threshold}
          onChange={(e) => void patch({ confidence_threshold: Number(e.target.value) })}
        />

        {/* Reference Photos Gallery for Boyka */}
        <div className="gdrive-status-box ok" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8, marginTop: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <strong style={{ fontSize: '0.86rem' }}>
              🐾{' '}
              {L(
                `פרופיל בויקה מכויל (כיול בסיס מתמונות בויקה + ${profile?.custom_photos_count ?? 0} תמונות נוספות)`,
                `Perfil de Boyka activo (${profile?.custom_photos_count ?? 0} fotos añadidas + calibración base)`,
                `Boyka profile active (${profile?.custom_photos_count ?? 0} added photos + base calibration)`
              )}
            </strong>
          </div>
          <div className="zone-actions">
            <label className="btn btn-accent" style={{ cursor: 'pointer' }}>
              <Upload size={14} />
              <span>
                {L(
                  'העלה תמונות של בויקה (מגוגל פוטוס / גלריה)',
                  'Subir fotos de Boyka (Google Photos / galería)',
                  'Upload Boyka photos (Google Photos / gallery)'
                )}
              </span>
              <input
                type="file"
                accept="image/*,.heic,.heif"
                multiple
                hidden
                disabled={busy}
                onChange={(e) => {
                  void uploadBoykaPhotos(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void captureLiveBoyka()}
            >
              <Camera size={14} />
              <span>{L('שמור פריים חי כאימון', 'Guardar foto actual de la cámara', 'Save live frame as training')}</span>
            </button>
          </div>

          {profile && profile.photos.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {profile.photos.map((ph) => (
                <div
                  key={ph.filename}
                  style={{
                    position: 'relative',
                    width: 68,
                    height: 68,
                    borderRadius: 8,
                    overflow: 'hidden',
                    border: '1px solid var(--card-border)'
                  }}
                >
                  <img
                    src={brainHttpUrl(
                      brainBase,
                      `/api/brain/boyka-profile/photos/${encodeURIComponent(ph.filename)}`,
                      pin
                    )}
                    alt="Boyka ref"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <button
                    type="button"
                    onClick={() => void deleteBoykaPhoto(ph.filename)}
                    title={L('מחק תמונה', 'Eliminar foto', 'Delete photo')}
                    style={{
                      position: 'absolute',
                      top: 2,
                      right: 2,
                      background: 'rgba(0,0,0,0.7)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 4,
                      padding: 2,
                      cursor: 'pointer'
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
