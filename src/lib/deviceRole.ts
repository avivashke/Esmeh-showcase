export type DeviceRole = 'tablet' | 'viewer'

const KEY = 'esmeh-device-role-v1'

/** Remembers what this installed app is: the tablet in the room, or a phone that watches. */
export function getDeviceRole(): DeviceRole | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw === 'tablet' || raw === 'viewer' ? raw : null
  } catch {
    return null
  }
}

export function saveDeviceRole(role: DeviceRole): void {
  try {
    localStorage.setItem(KEY, role)
  } catch {
    // ignore storage errors
  }
}

export function isInstalledApp(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  )
}
