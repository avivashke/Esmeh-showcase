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

interface Props {
  brainBase: string
  status: BrainStatus
  pin?: string
  lang?: 'he' | 'es'
  onPatchConfig: (patch: Record<string, unknown>) => Promise<void>
  onRefresh?: () => Promise<void>
}

const SUPPRESS_LABELS: Record<string, { he: string; es: string }> = {
  'auto-disabled': {
    he: 'האוטומציה כבויה — הדלק את המתג הראשי כדי שהקלטות יושמעו אוטומטית.',
    es: 'La automatización está apagada — actívala para reproducir grabaciones automáticamente.'
  },
  'entry-off': {
    he: 'מצב ההשמעה מוגדר כ״כבוי״ — בחר ״פעם אחת״, ״כמה ברצף״ או ״לופ עד שיוצא״.',
    es: 'El modo de reproducción está apagado — elige una vez, varias seguidas o bucle.'
  },
  'human-present': {
    he: 'זוהה אדם בחדר ולכן ההשמעה האוטומטית מושהית כרגע (אפשר לבטל למטה לצורך בדיקה).',
    es: 'Hay una persona en la habitación; el audio automático está en pausa.'
  },
  'talk-back-active': {
    he: 'דיבור ישיר פעיל כרגע — ההשמעה האוטומטית מושהית.',
    es: 'Habla en vivo activa — audio automático en pausa.'
  },
  'no-enabled-recordings': {
    he: 'אין אף הקלטה מסומנת כפעילה (V) — סמן לפחות הקלטה אחת.',
    es: 'No hay ninguna grabación activada — marca al menos una.'
  },
  'tablet-disconnected': {
    he: 'הטאבלט לא מחובר למוח כרגע — פתח את מסך הטאבלט ולחץ ״הפעל טאבלט״ כדי שיישמע קול.',
    es: 'El tablet no está conectado — abre la pantalla del tablet y pulsa Iniciar.'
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
  const isEs = lang === 'es'
  const cfg = status.config
  const ai = status.ai
  const profile = status.boyka_profile

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const showMsg = (ok: boolean, text: string) => {
    setFeedback({ ok, text })
    window.setTimeout(() => setFeedback(null), 5000)
  }

  const runTestMode = async () => {
    setBusy(true)
    try {
      if (ai.test_active) {
        await brainFetch(brainBase, '/api/brain/deterrent/stop', { method: 'POST' }, pin)
        showMsg(true, isEs ? 'Prueba detenida.' : 'הניסיון נעצר.')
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
          ? isEs
            ? 'Prueba enviada al tablet (en bucle se detiene sola tras 10s).'
            : 'הניסיון נשלח לטאבלט! (במצב לופ נעצר אוטומטית אחרי 10 שניות).'
          : isEs
            ? 'El tablet no está conectado: conecta el tablet para oír el sonido.'
            : 'הטאבלט לא מחובר כרגע — חבר את הטאבלט כדי לשמוע.'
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
        showMsg(false, res.detail || (isEs ? 'No se activó la regla.' : 'האוטומציה לא הופעלה.'))
      } else if (!res.sent_to_tablet) {
        showMsg(
          false,
          isEs
            ? `Regla activada (${res.recording?.name || ''}), pero el tablet no está conectado.`
            : `הטריגר האוטומטי עבד (${res.recording?.name || ''}), אבל הטאבלט לא מחובר לרמקול כרגע.`
        )
      } else {
        showMsg(
          true,
          isEs
            ? `¡Éxito! Zona verde activada → reproduciendo "${res.recording?.name || ''}" en el tablet.`
            : `עובד! סימולציית כניסה לאזור הירוק הפעילה אוטומטית את ״${res.recording?.name || ''}״ בטאבלט!`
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
        isEs
          ? `${uploaded} foto(s) de Boyka añadidas al perfil visual.`
          : `נוספו ${uploaded} תמונות של בויקה לפרופיל הזיהוי! הזיהוי עודכן מיידית.`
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
        isEs
          ? 'Foto en vivo guardada para mejorar la detección de Boyka.'
          : 'הפריים הנוכחי נשמר כתמונת אימון לבויקה!'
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
  const suppressedMsg = suppressedKey ? SUPPRESS_LABELS[suppressedKey]?.[isEs ? 'es' : 'he'] : ''
  const playbackErr = status.cameras.tablet.playback_error

  const fsmLabel =
    ai.state === 'ACTIVE'
      ? isEs
        ? '🚨 Activo — reproduciendo en el tablet'
        : '🚨 פעיל — משמיע עכשיו בטאבלט!'
      : ai.state === 'CONFIRMING'
        ? isEs
          ? '⏳ Confirmando entrada en la zona verde…'
          : '⏳ מזהה כניסה לאזור הירוק (מאשר)…'
        : isEs
          ? '✅ En guardia — esperando entrada en zona verde'
          : '✅ בהמתנה — סורק כניסה לאזור הירוק'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header + Master Automation Toggle */}
      <div className="alerts-header" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>
            <Zap size={16} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }} />
            {isEs ? 'Automatización de voz y detección de Boyka' : 'הגדרות אוטומציה: השמעה אוטומטית בכניסה לאזור הירוק'}
          </h3>
          <span className="muted small">
            {fsmLabel} • AI: <strong>{status.ai_engine}</strong>
          </span>
        </div>
        <button
          type="button"
          className={`btn ${cfg.auto_deterrent_enabled ? 'btn-accent' : 'btn-secondary'}`}
          onClick={() => void onPatchConfig({ auto_deterrent_enabled: !cfg.auto_deterrent_enabled })}
        >
          {cfg.auto_deterrent_enabled ? <Shield size={16} /> : <ShieldOff size={16} />}
          <span>
            {cfg.auto_deterrent_enabled
              ? isEs
                ? 'Automatización: ACTIVA'
                : 'אוטומציה: פעילה'
              : isEs
                ? 'Automatización: APAGADA'
                : 'אוטומציה: כבויה'}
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
            {isEs ? 'Error de audio en el tablet: ' : 'שגיאת שמע בטאבלט: '}
            {playbackErr}
          </span>
        </div>
      )}

      {ai.last_auto_trigger_at ? (
        <div className="pill pill-ok" style={{ alignSelf: 'flex-start' }}>
          <CheckCircle2 size={14} />
          <span>
            {isEs ? 'Última activación automática: ' : 'הפעלה אוטומטית אחרונה: '}
            {ai.last_auto_trigger_name} ({new Date(ai.last_auto_trigger_at * 1000).toLocaleTimeString(isEs ? 'es-ES' : 'he-IL')})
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
        <label>{isEs ? '1. ¿Cuándo se activa la grabación?' : '1. מתי ההקלטה תופעל אוטומטית?'}</label>
        <div className="mode-buttons">
          <button
            type="button"
            className={cfg.deterrent_trigger === 'sofa' ? 'active' : ''}
            onClick={() => void onPatchConfig({ deterrent_trigger: 'sofa' })}
          >
            {isEs ? '🟢 Al entrar en la zona verde (sofás)' : '🟢 שבויקה נכנס לאזור הירוק (ספות)'}
          </button>
          <button
            type="button"
            className={cfg.deterrent_trigger === 'frame' ? 'active' : ''}
            onClick={() => void onPatchConfig({ deterrent_trigger: 'frame' })}
          >
            {isEs ? '📷 En cualquier parte de la imagen' : '📷 בכל מקום בפריים'}
          </button>
        </div>
      </div>

      {/* Rule 2: HOW does it play? */}
      <div className="field">
        <label>{isEs ? '2. ¿Cómo se reproduce al detectarlo?' : '2. איך יושמע כשבויקה נכנס לטווח?'}</label>
        <div className="mode-buttons">
          {(
            [
              ['once', 'פעם אחת', 'Una vez'],
              ['sequence', 'כמה ברצף', 'Varias seguidas'],
              ['loop', 'לופ עד שיוצא', 'Bucle hasta que sale'],
              ['off', 'כבוי', 'Apagado']
            ] as const
          ).map(([val, he, es]) => (
            <button
              key={val}
              type="button"
              className={cfg.entry_mode === val ? 'active' : ''}
              onClick={() => void onPatchConfig({ entry_mode: val })}
            >
              {isEs ? es : he}
            </button>
          ))}
        </div>
      </div>

      {/* Rule 3: WHICH recording + sequence count */}
      {cfg.entry_mode !== 'off' && (
        <>
          <div className="field">
            <label>{isEs ? '3. ¿Qué grabación suena primero?' : '3. איזו הקלטה תושמע ראשונה?'}</label>
            <select
              className="cfg-select"
              value={cfg.entry_clip_id || ''}
              onChange={(e) => void onPatchConfig({ entry_clip_id: e.target.value })}
            >
              <option value="">{isEs ? 'Según el orden de la lista' : 'לפי הסדר ברשימה'}</option>
              {cfg.recordings.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} {!r.enabled ? (isEs ? '(desactivada)' : '(כבויה — תופעל בבחירה)') : ''}
                </option>
              ))}
            </select>
          </div>

          {cfg.entry_mode === 'sequence' && (
            <div className="field">
              <label>
                {isEs ? '¿Cuántas grabaciones seguidas?' : 'כמה הקלטות יושמעו ברצף?'}: {cfg.entry_sequence_len}
              </label>
              <input
                type="range"
                min={1}
                max={Math.max(1, cfg.recordings.length)}
                step={1}
                value={cfg.entry_sequence_len}
                onChange={(e) => void onPatchConfig({ entry_sequence_len: Number(e.target.value) })}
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
          <span>{ai.test_active ? (isEs ? 'Parar prueba' : 'עצור ניסיון') : isEs ? 'Probar ahora' : 'נסה עכשיו'}</span>
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void simulateGreenZone()}
        >
          <Zap size={15} />
          <span>{isEs ? 'Simular entrada en zona verde' : 'בדוק טריגר אזור ירוק (אוטומציה מלאה)'}</span>
        </button>

        {(ai.is_playing || ai.state === 'ACTIVE') && (
          <button type="button" className="btn btn-danger" onClick={() => void stopNow()}>
            <Square size={15} />
            <span>{isEs ? 'Parar sonido' : 'עצור השמעה'}</span>
          </button>
        )}
      </div>

      {/* Timing & Volume Sliders */}
      <div className="field" style={{ borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
        <label>
          {isEs ? 'Tiempo de confirmación al entrar' : 'זמן אישור לפני השמעה (מהיר יותר = מגיב מיד)'}:{' '}
          {cfg.enter_confirm_sec} {isEs ? 's' : 'שניות'}
        </label>
        <input
          type="range"
          min={0.2}
          max={3.0}
          step={0.2}
          value={cfg.enter_confirm_sec}
          onChange={(e) => void onPatchConfig({ enter_confirm_sec: Number(e.target.value) })}
        />

        <label style={{ marginTop: 6 }}>
          {isEs ? 'Espera antes de parar al bajar' : 'זמן שקט אחרי ירידה מהספה עד עצירה'}: {cfg.exit_confirm_sec}{' '}
          {isEs ? 's' : 'שניות'}
        </label>
        <input
          type="range"
          min={0.5}
          max={8.0}
          step={0.5}
          value={cfg.exit_confirm_sec}
          onChange={(e) => void onPatchConfig({ exit_confirm_sec: Number(e.target.value) })}
        />

        <label style={{ marginTop: 6 }}>
          {isEs ? 'Pausa entre grabaciones' : 'השהייה בין הקלטה להקלטה'}: {cfg.recording_gap_sec}{' '}
          {isEs ? 's' : 'שניות'}
        </label>
        <input
          type="range"
          min={0.5}
          max={8.0}
          step={0.5}
          value={cfg.recording_gap_sec}
          onChange={(e) => void onPatchConfig({ recording_gap_sec: Number(e.target.value) })}
        />

        <label style={{ marginTop: 6 }}>
          {isEs ? 'Volumen del altavoz del tablet' : 'הגברת ווליום רמקול טאבלט'}:{' '}
          {Math.round(cfg.tablet_volume_boost * 100)}%
        </label>
        <input
          type="range"
          min={1}
          max={3}
          step={0.1}
          value={cfg.tablet_volume_boost}
          onChange={(e) => void onPatchConfig({ tablet_volume_boost: Number(e.target.value) })}
        />
      </div>

      {/* Boyka Detection Tuning + Visual Profile Photo Training */}
      <div className="field" style={{ borderTop: '1px solid var(--card-border)', paddingTop: 12 }}>
        <label>
          <Sparkles size={15} style={{ verticalAlign: 'middle', marginInlineEnd: 5 }} />
          {isEs ? 'Mejora de detección de Boyka (Whippet)' : 'מנגנון זיהוי משופר לבויקה (וויפט מנומר)'}
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={cfg.boyka_visual_boost !== false}
            onChange={(e) => void onPatchConfig({ boyka_visual_boost: e.target.checked })}
          />
          <span>
            {isEs
              ? 'Perfil visual calibrado de Boyka + zoom automático en la zona verde'
              : 'פרופיל חזותי מכויל לבויקה (פרווה לבנה-מנומרת) + זום אוטומטי על האזור הירוק'}
          </span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={cfg.include_cat_class}
            onChange={(e) => void onPatchConfig({ include_cat_class: e.target.checked })}
          />
          <span>
            {isEs
              ? 'Modo Whippet acurrucado / atigrado (evita falsos negativos)'
              : 'מצב וויפט מכורבל/מנומר (מזהה גם כשבויקה מתכדרר או מצולם מהצד)'}
          </span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={cfg.ignore_when_human_present}
            onChange={(e) => void onPatchConfig({ ignore_when_human_present: e.target.checked })}
          />
          <span>
            {isEs
              ? 'Pausar automatización cuando Aviv o Yuli están en la habitación'
              : 'השהה אוטומציה כשיש אדם בחדר (כבה זמנית אם אתה עומד ליד בויקה בזמן בדיקה!)'}
          </span>
        </label>

        <label style={{ marginTop: 6 }}>
          {isEs ? 'Umbral de confianza IA (menor = más sensible)' : 'סף ביטחון AI (נמוך יותר = מזהה את בויקה בקלות יותר)'}:{' '}
          {Math.round(cfg.confidence_threshold * 100)}%
        </label>
        <input
          type="range"
          min={0.14}
          max={0.65}
          step={0.02}
          value={cfg.confidence_threshold}
          onChange={(e) => void onPatchConfig({ confidence_threshold: Number(e.target.value) })}
        />

        {/* Reference Photos Gallery for Boyka */}
        <div className="gdrive-status-box ok" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8, marginTop: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <strong style={{ fontSize: '0.86rem' }}>
              🐾{' '}
              {isEs
                ? `Perfil de Boyka activo (${profile?.custom_photos_count ?? 0} fotos añadidas + calibración base)`
                : `פרופיל בויקה מכויל (כיול בסיס מתמונות בויקה + ${profile?.custom_photos_count ?? 0} תמונות נוספות)`}
            </strong>
          </div>
          <div className="zone-actions">
            <label className="btn btn-accent" style={{ cursor: 'pointer' }}>
              <Upload size={14} />
              <span>{isEs ? 'Subir fotos de Boyka (Google Photos / galería)' : 'העלה תמונות של בויקה (מגוגל פוטוס / גלריה)'}</span>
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
              <span>{isEs ? 'Guardar foto actual de la cámara' : 'שמור פריים חי כאימון'}</span>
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
                    title={isEs ? 'Eliminar foto' : 'מחק תמונה'}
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
