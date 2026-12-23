const DEVICE_ID_KEY = 'frogy_pixel_device_id'
let memoryDeviceId = ''

function createDeviceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

function readDeviceId() {
  try {
    const stored = window.localStorage.getItem(DEVICE_ID_KEY)
    if (stored && /^[a-z0-9-]{8,64}$/i.test(stored)) return stored
    const created = createDeviceId()
    window.localStorage.setItem(DEVICE_ID_KEY, created)
    return created
  } catch {
    if (!memoryDeviceId) memoryDeviceId = createDeviceId()
    return memoryDeviceId
  }
}

export function getDeviceSignal() {
  if (typeof window === 'undefined') return ''
  const nav = window.navigator as Navigator & { deviceMemory?: number }
  return [
    readDeviceId(),
    nav.userAgent ?? '',
    nav.language ?? '',
    (nav.languages ?? []).join(','),
    `${window.screen.width}x${window.screen.height}`,
    String(window.devicePixelRatio ?? ''),
    String(window.screen.colorDepth ?? ''),
    Intl.DateTimeFormat().resolvedOptions().timeZone ?? '',
    String(nav.hardwareConcurrency ?? ''),
    String(nav.deviceMemory ?? ''),
    nav.platform ?? '',
    String(nav.maxTouchPoints ?? ''),
  ].join('|').slice(0, 1024)
}
