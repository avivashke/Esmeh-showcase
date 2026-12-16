import { useCallback, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Monitor,
  Trash2
} from 'lucide-react'
import { AuthDevicesResponse, brainFetch } from '../lib/brainApi'
import { tri, type Lang } from '../lib/i18nEs'

interface Props {
  brainBase: string
  publicBaseUrl?: string
  lang?: Lang
}

export default function DeviceManager({ brainBase, publicBaseUrl, lang = 'he' }: Props) {
  const L = (he: string, es: string, en: string) => tri(lang, he, es, en)
  const locale = lang === 'es' ? 'es-ES' : lang === 'en' ? 'en-US' : 'he-IL'
  const [data, setData] = useState<AuthDevicesResponse | null>(null)
  const [newName, setNewName] = useState('')
  const [newRole, setNewRole] = useState<'phone' | 'tablet' | 'pc'>('phone')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [latestInviteUrl, setLatestInviteUrl] = useState('')
  const [latestInviteQr, setLatestInviteQr] = useState('')
  const [copied, setCopied] = useState(false)
  const [showLog, setShowLog] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await brainFetch<AuthDevicesResponse>(brainBase, '/api/auth/devices')
      setData(res)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [brainBase])

  useEffect(() => {
    void load()
  }, [load])

  const createInvite = async () => {
    const cleanName =
      newName.trim() ||
      (newRole === 'tablet'
        ? L('טאבלט בבית', 'Tablet en casa', 'Tablet at home')
        : L('טלפון חדש', 'Teléfono nuevo', 'New phone'))
    setBusy(true)
    setError(null)
    try {
      const res = await brainFetch<{ ok: boolean; invite?: { path: string; url: string } }>(
        brainBase,
        '/api/auth/devices',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: cleanName, role: newRole, ttl_hours: 24 })
        }
      )
      if (res.invite) {
        const base = (publicBaseUrl || window.location.origin).replace(/\/$/, '')
        const fullUrl = res.invite.url.startsWith('http') ? res.invite.url : `${base}${res.invite.path}`
        setLatestInviteUrl(fullUrl)
        QRCode.toDataURL(fullUrl, { width: 180, margin: 2 }).then(setLatestInviteQr).catch(() => {})
        setNewName('')
      }
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const revokeDevice = async (deviceId: string) => {
    setBusy(true)
    setError(null)
    try {
      await brainFetch(brainBase, `/api/auth/devices/${encodeURIComponent(deviceId)}/revoke`, {
        method: 'POST'
      })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {})
    window.location.assign('/login')
  }

  const copyInvite = async () => {
    if (!latestInviteUrl) return
    try {
      await navigator.clipboard.writeText(latestInviteUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore
    }
  }

  const roleIcon = (role: string) => {
    if (role === 'tablet') return <Tablet size={15} />
    if (role === 'pc') return <Monitor size={15} />
    return <Smartphone size={15} />
  }

  return (
    <div className="device-manager" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="alerts-header">
        <h3 style={{ margin: 0 }}>
          <KeyRound size={16} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }} />
          {L('ניהול מכשירים מאושרים ואבטחה', 'Dispositivos autorizados y seguridad', 'Approved devices and security')}
        </h3>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="icon-btn" onClick={() => void load()} title={L('רענן', 'Actualizar', 'Refresh')}>
            <RefreshCw size={15} />
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void logout()}>
            <LogOut size={14} />
            <span>{L('התנתק', 'Salir', 'Log out')}</span>
          </button>
        </div>
      </div>

      <p className="muted small" style={{ margin: 0 }}>
        {L(
          'צור קישור הזמנה חד-פעמי לכל טלפון או טאבלט. ניתן לבטל מכשיר בודד בכל רגע בלי לנתק את שאר המכשירים.',
          'Crea un enlace de invitación de un solo uso para cada teléfono o tablet. Puedes revocar cualquier dispositivo sin afectar a los demás.',
          'Create a one-time invite link for each phone or tablet. You can revoke any single device at any time without disconnecting the others.'
        )}
      </p>

      {error && (
        <div className="error-box">
          <ShieldAlert size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Create one-time invite link */}
      <div className="record-box">
        <div className="input-row">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={L(
              'שם המכשיר (למשל: אייפון אביב / סמסונג יולי)',
              'Nombre del dispositivo (ej. iPhone de Aviv)',
              'Device name (e.g. Aviv iPhone / Yuli Samsung)'
            )}
          />
          <select
            className="cfg-select"
            style={{ maxWidth: 120 }}
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as 'phone' | 'tablet' | 'pc')}
          >
            <option value="phone">{L('טלפון', 'Teléfono', 'Phone')}</option>
            <option value="tablet">{L('טאבלט', 'Tablet', 'Tablet')}</option>
            <option value="pc">PC</option>
          </select>
        </div>
        <button type="button" className="btn btn-accent full" disabled={busy} onClick={() => void createInvite()}>
          <Plus size={15} />
          <span>
            {L(
              'צור קישור הזמנה חד-פעמי (תוקף 24 שעות)',
              'Crear enlace de invitación (1 uso, 24h)',
              'Create one-time invite link (valid 24 hours)'
            )}
          </span>
        </button>
      </div>

      {latestInviteUrl && (
        <div className="gdrive-status-box ok" style={{ flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: '0.9rem' }}>
            {L('קישור הזמנה חד-פעמי מוכן:', 'Enlace de un solo uso listo:', 'One-time invite link is ready:')}
          </strong>
          {latestInviteQr && (
            <img src={latestInviteQr} alt="Invite QR" style={{ borderRadius: 8, background: '#fff', padding: 4 }} />
          )}
          <code style={{ fontSize: '0.75rem', wordBreak: 'break-all', textAlign: 'center' }}>{latestInviteUrl}</code>
          <button type="button" className="btn btn-secondary full" onClick={() => void copyInvite()}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>
              {copied
                ? L('הועתק!', '¡Copiado!', 'Copied!')
                : L('העתק קישור הזמנה', 'Copiar enlace', 'Copy invite link')}
            </span>
          </button>
        </div>
      )}

      {/* Approved & Revoked devices list */}
      <div className="recordings-list">
        {(data?.devices || []).map((dev) => {
          const isRevoked = dev.revoked_at !== null
          const isCurrent = dev.id === data?.current_device_id
          return (
            <div key={dev.id} className={`rec-item ${isRevoked ? 'disabled' : ''}`}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                {roleIcon(dev.role)}
                <div>
                  <strong>
                    {dev.name}{' '}
                    {isCurrent && (
                      <span className="eyebrow">
                        ({L('מכשיר נוכחי', 'Este dispositivo', 'This device')})
                      </span>
                    )}
                  </strong>
                  <span className="muted small" style={{ display: 'block' }}>
                    {isRevoked
                      ? `${L('בוטל', 'Revocado', 'Revoked')} • ${new Date(dev.revoked_at! * 1000).toLocaleString(locale)}`
                      : `${L('פעיל מאז', 'Activo desde', 'Active since')} ${new Date(dev.created_at * 1000).toLocaleDateString(locale)}`}
                  </span>
                </div>
              </div>
              {!isRevoked ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void revokeDevice(dev.id)}
                  title={L('בטל גישה למכשיר זה', 'Revocar este dispositivo', 'Revoke this device')}
                >
                  <Trash2 size={14} />
                  <span>{L('בטל', 'Revocar', 'Revoke')}</span>
                </button>
              ) : (
                <span className="pill">{L('מבוטל', 'Revocado', 'Revoked')}</span>
              )}
            </div>
          )
        })}
      </div>

      {/* Login audit log toggle */}
      <div>
        <button type="button" className="btn btn-secondary full" onClick={() => setShowLog((v) => !v)}>
          <ShieldCheck size={15} />
          <span>
            {showLog
              ? L('הסתר יומן כניסות', 'Ocultar registro de accesos', 'Hide login log')
              : `${L('הצג יומן כניסות', 'Ver registro de accesos', 'Show login log')} (${data?.login_log.length ?? 0})`}
          </span>
        </button>

        {showLog && (
          <div className="recordings-list" style={{ marginTop: 8, maxHeight: 220, overflowY: 'auto' }}>
            {(data?.login_log || []).map((entry) => (
              <div key={entry.id} className="rec-item" style={{ padding: '6px 10px' }}>
                <div style={{ flex: 1 }}>
                  <strong style={{ fontSize: '0.82rem' }}>
                    {entry.success ? '✅' : '🚫'} {entry.device_name || '—'} ({entry.ip})
                  </strong>
                  <span className="muted small" style={{ display: 'block' }}>
                    {new Date(entry.ts * 1000).toLocaleString(locale)} • {entry.reason}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
