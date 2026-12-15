import { useCallback, useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapPin, Search, Star, Trash2 } from 'lucide-react'
import type { Lang } from '../lib/i18nEs'

interface Props {
  lang?: Lang
}

interface FavoritePlace {
  id: string
  name: string
  address: string
  lat: number
  lng: number
  created_at: number
}

interface SearchResult {
  display_name: string
  lat: string
  lon: string
}

const STORAGE_KEY = 'esmeh-favorite-places-v1'
const ISRAEL_CENTER: [number, number] = [31.5, 34.9]
const ISRAEL_ZOOM = 7
const NOMINATIM = 'https://nominatim.openstreetmap.org'

const T = {
  he: {
    title: 'מפה — מועדפים',
    hint: 'חפש כתובת בישראל, או לחץ על המפה לבחירת נקודה, ואז שמור אותה במועדפים.',
    search: 'חפש כתובת או מקום בישראל…',
    searchBtn: 'חפש',
    searching: 'מחפש…',
    noResults: 'לא נמצאו תוצאות בישראל.',
    searchError: 'החיפוש נכשל. בדוק את החיבור לאינטרנט ונסה שוב.',
    loadingMap: 'טוען מפה…',
    selected: 'הנקודה שנבחרה',
    nameLabel: 'שם למועדף',
    namePlaceholder: 'למשל: וטרינר, גינת כלבים, הבית',
    save: 'שמור כמועדף',
    saved: 'נשמר במועדפים.',
    favorites: 'המועדפים שלי',
    noFavorites: 'אין עדיין מועדפים. בחר נקודה על המפה ושמור אותה.',
    show: 'הצג במפה',
    remove: 'מחק',
    copied: 'הכתובת הועתקה.',
    mapError: 'לא ניתן להציג את המפה כרגע.',
    attribution: 'OpenStreetMap'
  },
  es: {
    title: 'Mapa — favoritos',
    hint: 'Busca una dirección en Israel o toca el mapa para elegir un punto y guárdalo en favoritos.',
    search: 'Buscar una dirección o lugar en Israel…',
    searchBtn: 'Buscar',
    searching: 'Buscando…',
    noResults: 'No se encontraron resultados en Israel.',
    searchError: 'La búsqueda falló. Revisa la conexión y prueba otra vez.',
    loadingMap: 'Cargando mapa…',
    selected: 'Punto elegido',
    nameLabel: 'Nombre del favorito',
    namePlaceholder: 'Ej.: veterinario, parque canino, casa',
    save: 'Guardar en favoritos',
    saved: 'Guardado en favoritos.',
    favorites: 'Mis favoritos',
    noFavorites: 'Aún no hay favoritos. Elige un punto en el mapa y guárdalo.',
    show: 'Ver en el mapa',
    remove: 'Borrar',
    copied: 'Dirección copiada.',
    mapError: 'No se puede mostrar el mapa ahora.',
    attribution: 'OpenStreetMap'
  },
  en: {
    title: 'Map — favorites',
    hint: 'Search for an address in Israel, or tap the map to choose a point, then save it to favorites.',
    search: 'Search for an address or place in Israel…',
    searchBtn: 'Search',
    searching: 'Searching…',
    noResults: 'No results found in Israel.',
    searchError: 'Search failed. Check your internet connection and try again.',
    loadingMap: 'Loading map…',
    selected: 'Selected point',
    nameLabel: 'Favorite name',
    namePlaceholder: 'E.g. vet, dog park, home',
    save: 'Save to favorites',
    saved: 'Saved to favorites.',
    favorites: 'My favorites',
    noFavorites: 'No favorites yet. Choose a point on the map and save it.',
    show: 'Show on map',
    remove: 'Delete',
    copied: 'Address copied.',
    mapError: 'The map cannot be shown right now.',
    attribution: 'OpenStreetMap'
  }
}

function loadFavorites(): FavoritePlace[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (p): p is FavoritePlace =>
        Boolean(p) &&
        typeof (p as FavoritePlace).id === 'string' &&
        typeof (p as FavoritePlace).name === 'string' &&
        typeof (p as FavoritePlace).lat === 'number' &&
        typeof (p as FavoritePlace).lng === 'number'
    )
  } catch {
    return []
  }
}

function saveFavorites(list: FavoritePlace[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // ignore storage errors
  }
}

function pinIcon(selected: boolean) {
  return L.divIcon({
    className: 'fav-map-pin',
    html: `<span style="font-size:${selected ? 30 : 24}px;line-height:1;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))">${selected ? '📍' : '⭐'}</span>`,
    iconSize: selected ? [30, 30] : [24, 24],
    iconAnchor: selected ? [15, 28] : [12, 22],
    popupAnchor: [0, -24]
  })
}

export default function FavoriteMap({ lang = 'he' }: Props) {
  const t = T[lang]
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const selectedMarkerRef = useRef<L.Marker | null>(null)
  const favoriteMarkersRef = useRef<L.LayerGroup | null>(null)
  const clickHandlerRef = useRef<(lat: number, lng: number) => void>(() => {})
  const reverseTimerRef = useRef<number | null>(null)

  const [favorites, setFavorites] = useState<FavoritePlace[]>(() => loadFavorites())
  const [selected, setSelected] = useState<{ lat: number; lng: number; address: string } | null>(null)
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [mapFailed, setMapFailed] = useState(false)

  const showMessage = (ok: boolean, text: string) => {
    setMessage({ ok, text })
    window.setTimeout(() => setMessage(null), 5000)
  }

  const reverseGeocode = useCallback(
    async (lat: number, lng: number) => {
      try {
        const url =
          `${NOMINATIM}/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1` +
          `&accept-language=${lang}`
        const res = await fetch(url, { headers: { Accept: 'application/json' } })
        if (!res.ok) return ''
        const data = (await res.json()) as { display_name?: string }
        return data.display_name || ''
      } catch {
        return ''
      }
    },
    [lang]
  )

  const selectPoint = useCallback(
    (lat: number, lng: number, address?: string) => {
      setSelected({ lat, lng, address: address || '' })
      setResults([])
      if (address) {
        setName((cur) => cur.trim() || address.split(',')[0].trim())
        return
      }
      if (reverseTimerRef.current) window.clearTimeout(reverseTimerRef.current)
      reverseTimerRef.current = window.setTimeout(() => {
        void reverseGeocode(lat, lng).then((addr) => {
          if (!addr) return
          setSelected((cur) => (cur && cur.lat === lat && cur.lng === lng ? { ...cur, address: addr } : cur))
          setName((cur) => cur.trim() || addr.split(',')[0].trim())
        })
      }, 450)
    },
    [reverseGeocode]
  )

  useEffect(() => {
    clickHandlerRef.current = (lat, lng) => selectPoint(lat, lng)
  }, [selectPoint])

  // Create the Leaflet map once.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let map: L.Map | null = null
    try {
      map = L.map(container, {
        center: ISRAEL_CENTER,
        zoom: ISRAEL_ZOOM,
        scrollWheelZoom: false,
        attributionControl: true
      })
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map)
      favoriteMarkersRef.current = L.layerGroup().addTo(map)
      map.on('click', (ev: L.LeafletMouseEvent) => {
        clickHandlerRef.current(ev.latlng.lat, ev.latlng.lng)
      })
      mapRef.current = map
      setMapReady(true)
      window.setTimeout(() => map?.invalidateSize(), 150)
    } catch {
      setMapFailed(true)
    }
    return () => {
      if (reverseTimerRef.current) window.clearTimeout(reverseTimerRef.current)
      selectedMarkerRef.current = null
      favoriteMarkersRef.current = null
      mapRef.current = null
      try {
        map?.remove()
      } catch {
        // ignore
      }
    }
  }, [])

  // Draw the selected-point marker.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (!selected) {
      if (selectedMarkerRef.current) {
        map.removeLayer(selectedMarkerRef.current)
        selectedMarkerRef.current = null
      }
      return
    }
    if (selectedMarkerRef.current) {
      selectedMarkerRef.current.setLatLng([selected.lat, selected.lng])
    } else {
      selectedMarkerRef.current = L.marker([selected.lat, selected.lng], {
        icon: pinIcon(true),
        zIndexOffset: 500
      }).addTo(map)
    }
    if (selected.address) {
      selectedMarkerRef.current.bindTooltip(selected.address, { direction: 'top', offset: [0, -24] })
    }
  }, [selected, mapReady])

  // Draw saved favorites as star markers.
  useEffect(() => {
    const group = favoriteMarkersRef.current
    if (!group) return
    group.clearLayers()
    for (const fav of favorites) {
      const marker = L.marker([fav.lat, fav.lng], { icon: pinIcon(false) })
      marker.bindTooltip(fav.name, { direction: 'top', offset: [0, -20] })
      marker.on('click', () => {
        const map = mapRef.current
        if (map) map.setView([fav.lat, fav.lng], Math.max(map.getZoom(), 13))
        selectPoint(fav.lat, fav.lng, fav.address)
      })
      group.addLayer(marker)
    }
  }, [favorites, selectPoint, mapReady])

  const runSearch = async () => {
    const q = query.trim()
    if (!q) return
    setSearching(true)
    setMessage(null)
    try {
      const url =
        `${NOMINATIM}/search?format=jsonv2&countrycodes=il&limit=5&q=${encodeURIComponent(q)}` +
        `&accept-language=${lang}`
      const res = await fetch(url, { headers: { Accept: 'application/json' } })
      if (!res.ok) throw new Error('search failed')
      const data = (await res.json()) as SearchResult[]
      setResults(Array.isArray(data) ? data : [])
      if (!data || data.length === 0) showMessage(false, t.noResults)
    } catch {
      setResults([])
      showMessage(false, t.searchError)
    } finally {
      setSearching(false)
    }
  }

  const pickResult = (r: SearchResult) => {
    const lat = Number(r.lat)
    const lng = Number(r.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    setSelected({ lat, lng, address: r.display_name })
    setName(r.display_name.split(',')[0].trim())
    setResults([])
    const map = mapRef.current
    if (map) map.setView([lat, lng], 15)
  }

  const saveFavorite = () => {
    if (!selected) return
    const label = name.trim() || selected.address || `${selected.lat.toFixed(5)}, ${selected.lng.toFixed(5)}`
    const fav: FavoritePlace = {
      id: `fav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name: label,
      address: selected.address,
      lat: selected.lat,
      lng: selected.lng,
      created_at: Date.now()
    }
    const next = [fav, ...favorites]
    setFavorites(next)
    saveFavorites(next)
    showMessage(true, t.saved)
  }

  const removeFavorite = (id: string) => {
    const next = favorites.filter((f) => f.id !== id)
    setFavorites(next)
    saveFavorites(next)
  }

  const showFavorite = (fav: FavoritePlace) => {
    const map = mapRef.current
    if (map) map.setView([fav.lat, fav.lng], 15)
    selectPoint(fav.lat, fav.lng, fav.address)
  }

  return (
    <div className="fav-map">
      <div className="alerts-header" style={{ flexWrap: 'wrap', gap: 8 }}>
        <h3 style={{ margin: 0 }}>
          <MapPin size={16} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }} />
          {t.title}
        </h3>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        {t.hint}
      </p>

      <div className="input-row">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void runSearch()
            }
          }}
          placeholder={t.search}
          aria-label={t.search}
        />
        <button type="button" className="btn btn-accent" disabled={searching || !query.trim()} onClick={() => void runSearch()}>
          <Search size={15} />
          <span>{searching ? t.searching : t.searchBtn}</span>
        </button>
      </div>

      {results.length > 0 && (
        <div className="fav-map-results">
          {results.map((r, i) => (
            <button key={`${r.lat}-${r.lon}-${i}`} type="button" className="fav-map-result" onClick={() => pickResult(r)}>
              <MapPin size={13} />
              <span>{r.display_name}</span>
            </button>
          ))}
        </div>
      )}

      {message && (
        <div className={message.ok ? 'pill pill-ok' : 'error-box'}>
          <span>{message.text}</span>
        </div>
      )}

      <div className="fav-map-frame">
        <div ref={containerRef} className="fav-map-canvas" aria-label={t.title} />
        {!mapReady && !mapFailed && <div className="fav-map-note">{t.loadingMap}</div>}
        {mapFailed && <div className="fav-map-note">{t.mapError}</div>}
      </div>

      {selected && (
        <div className="field">
          <label>{t.selected}</label>
          <span className="muted small">
            {selected.address || `${selected.lat.toFixed(5)}, ${selected.lng.toFixed(5)}`}
          </span>
          <label htmlFor="fav-map-name">{t.nameLabel}</label>
          <div className="input-row">
            <input
              id="fav-map-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.namePlaceholder}
            />
            <button type="button" className="btn btn-accent" onClick={saveFavorite}>
              <Star size={15} />
              <span>{t.save}</span>
            </button>
          </div>
        </div>
      )}

      <div className="field">
        <label>
          {t.favorites} ({favorites.length})
        </label>
        {favorites.length === 0 ? (
          <span className="muted small">{t.noFavorites}</span>
        ) : (
          <div className="fav-map-list">
            {favorites.map((fav) => (
              <div key={fav.id} className="fav-map-item">
                <button type="button" className="fav-map-show" onClick={() => showFavorite(fav)} title={t.show}>
                  <Star size={14} />
                  <span>
                    <strong>{fav.name}</strong>
                    <span className="muted small" style={{ display: 'block' }}>
                      {fav.address || `${fav.lat.toFixed(5)}, ${fav.lng.toFixed(5)}`}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-btn ghost"
                  onClick={() => removeFavorite(fav.id)}
                  title={t.remove}
                  aria-label={`${t.remove} ${fav.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
