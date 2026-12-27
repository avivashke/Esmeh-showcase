import { useEffect, useRef, useState } from 'react'
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { SofaZone } from '../lib/brainApi'
import { useI18n } from '../lib/i18n'

interface Props {
  imageUrl: string
  zones: SofaZone[]
  approachMarginPct: number
  onSave: (zones: SofaZone[], approachMarginPct: number) => Promise<void>
}

const DEFAULT_ZONES: SofaZone[] = [
  {
    id: 'sofa-1',
    name: 'ספה ראשית',
    points: [
      [0.15, 0.42],
      [0.85, 0.42],
      [0.88, 0.88],
      [0.12, 0.88]
    ]
  }
]

export default function SofaZoneEditor({ imageUrl, zones, approachMarginPct, onSave }: Props) {
  const { t } = useI18n()
  const [localZones, setLocalZones] = useState<SofaZone[]>(zones.length > 0 ? zones : DEFAULT_ZONES)
  const [activeIdx, setActiveIdx] = useState(0)
  const [margin, setMargin] = useState(approachMarginPct)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState(false)
  const [draggingPt, setDraggingPt] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  // Single active pointer (finger or mouse) driving the canvas; extra touches are ignored
  const activePointerRef = useRef<number | null>(null)
  // A press that didn't land on a handle becomes a tap-to-add-point candidate on release
  const tapCandidateRef = useRef<{ x: number; y: number } | null>(null)

  // Keep editor in sync with saved backend zones whenever the user isn't mid-edit
  const zonesKey = JSON.stringify(zones)
  useEffect(() => {
    if (!dirty && draggingPt === null && zones.length > 0) {
      setLocalZones(zones)
      setActiveIdx((cur) => Math.min(cur, Math.max(0, zones.length - 1)))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zonesKey, dirty, draggingPt])

  useEffect(() => {
    if (!dirty) {
      setMargin(approachMarginPct)
    }
  }, [approachMarginPct, dirty])

  const currentZone = localZones[activeIdx] || localZones[0]

  const getNormCoords = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current
    if (!svg) return null
    const rect = svg.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    const x = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width))
    const y = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height))
    return [Number(x.toFixed(3)), Number(y.toFixed(3))]
  }

  const addPointAt = (clientX: number, clientY: number) => {
    const pt = getNormCoords(clientX, clientY)
    if (!pt) return
    setDirty(true)
    setLocalZones((prev) =>
      prev.map((z, idx) => (idx === activeIdx ? { ...z, points: [...z.points, pt] } : z))
    )
  }

  // Finger-friendly hit test in real pixels: a press within HIT_RADIUS_PX of a corner
  // grabs that corner, no matter how small the drawn handle is on a phone screen.
  const HIT_RADIUS_PX = 26

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointerRef.current !== null || !currentZone) return
    const svg = svgRef.current
    if (!svg) return
    activePointerRef.current = e.pointerId
    tapCandidateRef.current = null
    const rect = svg.getBoundingClientRect()
    let nearest = -1
    let nearestDist = Infinity
    currentZone.points.forEach(([nx, ny], pIdx) => {
      const px = rect.left + nx * rect.width
      const py = rect.top + ny * rect.height
      const d = Math.hypot(e.clientX - px, e.clientY - py)
      if (d < nearestDist) {
        nearestDist = d
        nearest = pIdx
      }
    })
    if (nearest >= 0 && nearestDist <= HIT_RADIUS_PX) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        /* pointer already released — drag still works while pressed inside the canvas */
      }
      setDraggingPt(nearest)
    } else {
      tapCandidateRef.current = { x: e.clientX, y: e.clientY }
    }
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingPt === null || e.pointerId !== activePointerRef.current) return
    const pt = getNormCoords(e.clientX, e.clientY)
    if (!pt) return
    setDirty(true)
    setLocalZones((prev) =>
      prev.map((z, idx) =>
        idx === activeIdx
          ? { ...z, points: z.points.map((p, pIdx) => (pIdx === draggingPt ? pt : p)) }
          : z
      )
    )
  }

  const handlePointerEnd = (e: React.PointerEvent<SVGSVGElement>, cancelled: boolean) => {
    if (e.pointerId !== activePointerRef.current) return
    activePointerRef.current = null
    if (draggingPt !== null) {
      setDraggingPt(null)
    } else if (!cancelled && tapCandidateRef.current) {
      // A short press that stayed in place = tap → add a corner (same as desktop click)
      const tap = tapCandidateRef.current
      if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= 10) {
        addPointAt(e.clientX, e.clientY)
      }
    }
    tapCandidateRef.current = null
  }

  const addNewSofa = () => {
    const id = `sofa-${Date.now()}`
    const next: SofaZone = {
      id,
      name: `${t('ספה')} ${localZones.length + 1}`,
      points: [
        [0.3, 0.35],
        [0.7, 0.35],
        [0.7, 0.7],
        [0.3, 0.7]
      ]
    }
    setDirty(true)
    setLocalZones((prev) => [...prev, next])
    setActiveIdx(localZones.length)
  }

  const clearCurrentPoints = () => {
    setDirty(true)
    setLocalZones((prev) => prev.map((z, idx) => (idx === activeIdx ? { ...z, points: [] } : z)))
  }

  const deleteCurrentZone = () => {
    if (localZones.length <= 1) return
    setDirty(true)
    setLocalZones((prev) => prev.filter((_, idx) => idx !== activeIdx))
    setActiveIdx(0)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const valid = localZones.filter((z) => z.points.length >= 3)
      await onSave(valid, margin)
      setDirty(false)
      setSavedMsg(true)
      window.setTimeout(() => setSavedMsg(false), 2000)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="sofa-editor">
      <div className="sofa-zone-tabs">
        {localZones.map((z, idx) => (
          <button
            key={z.id}
            type="button"
            className={`pill ${idx === activeIdx ? 'pill-ok' : ''}`}
            onClick={() => setActiveIdx(idx)}
          >
            {t(z.name)} ({z.points.length})
          </button>
        ))}
        <button type="button" className="pill" onClick={addNewSofa}>
          <Plus size={13} />
          <span>{t('הוסף ספה')}</span>
        </button>
      </div>

      <p className="muted small">
        {t('גרור את הנקודות הירוקות על גבולות הספה, או לחץ על התמונה כדי להוסיף פינות חדשות.')}
      </p>

      {/* Wrapper sizes strictly to the natural camera aspect ratio so normalized SVG points match OpenCV pixels 1:1 */}
      <div className="zone-canvas-wrap">
        <img src={imageUrl} alt={t('תצוגת מצלמת הספות')} className="zone-bg-img" />
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="zone-svg"
          style={{ touchAction: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => handlePointerEnd(e, false)}
          onPointerCancel={(e) => handlePointerEnd(e, true)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {localZones.map((z, zIdx) => {
            const ptsStr = z.points.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')
            const isSel = zIdx === activeIdx
            return (
              <g key={z.id}>
                {z.points.length >= 3 && (
                  <polygon
                    points={ptsStr}
                    fill={isSel ? 'rgba(74, 222, 128, 0.25)' : 'rgba(56, 189, 248, 0.16)'}
                    stroke={isSel ? '#4ade80' : '#38bdf8'}
                    strokeWidth={isSel ? 0.9 : 0.6}
                  />
                )}
                {isSel &&
                  z.points.map(([x, y], pIdx) => (
                    <g key={pIdx} pointerEvents="none">
                      <circle cx={x * 100} cy={y * 100} r={5.5} fill="rgba(74, 222, 128, 0.18)" />
                      <circle
                        cx={x * 100}
                        cy={y * 100}
                        r={3.3}
                        fill="#4ade80"
                        stroke="#080e1a"
                        strokeWidth={0.7}
                      />
                    </g>
                  ))}
              </g>
            )
          })}
        </svg>
      </div>

      <div className="field">
        <label>{t('טווח התקרבות לספות (שוליים סביב הספה):')} {margin}%</label>
        <input
          type="range"
          min={0}
          max={25}
          step={1}
          value={margin}
          onChange={(e) => {
            setDirty(true)
            setMargin(Number(e.target.value))
          }}
        />
        <span className="muted small">
          {t('0% = רק כשבויקה ממש על הספה • 8%–15% = מזהה גם כשהוא מתקרב ומתכונן לקפוץ')}
        </span>
      </div>

      <div className="zone-actions">
        <button type="button" className="btn btn-secondary" onClick={clearCurrentPoints}>
          <RotateCcw size={15} />
          <span>{t('נקה נקודות')}</span>
        </button>
        {localZones.length > 1 && (
          <button type="button" className="btn btn-secondary" onClick={deleteCurrentZone}>
            <Trash2 size={15} />
            <span>{t('מחק ספה זו')}</span>
          </button>
        )}
        <button type="button" className="btn btn-accent" onClick={() => void handleSave()} disabled={saving}>
          <Check size={16} />
          <span>{savedMsg ? t('נשמר במוח!') : saving ? t('שומר…') : dirty ? t('שמור אזור ספות *') : t('שמור אזור ספות')}</span>
        </button>
      </div>
    </div>
  )
}
