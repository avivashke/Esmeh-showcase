/// <reference lib="webworker" />

// Esmeh service worker — deliberately NETWORK-FIRST / pass-through.
//
// History: the previous Workbox precache SW served stale builds to the
// tablet/phones. This SW never precaches: every request goes to the network
// first and the cache is only an offline fallback, so a new deploy is always
// what the user gets while online. API / websocket / live-room traffic is
// never intercepted.

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<unknown> }

// vite-plugin-pwa (injectManifest) replaces this token at build time.
// The build manifest is intentionally discarded — no precaching.
// (Assigned onto the global so the bundler cannot tree-shake the token away.)
;(self as unknown as Record<string, unknown>).__DISCARDED_MANIFEST = self.__WB_MANIFEST

const CACHE = 'esmeh-runtime-v1'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Drop every cache left behind by the old precaching service worker.
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      await self.clients.claim()
    })()
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Live traffic: pure pass-through (don't even call respondWith).
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/ws/') ||
    url.pathname.startsWith('/room/')
  ) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request)
          const cache = await caches.open(CACHE)
          void cache.put('/index.html', fresh.clone())
          return fresh
        } catch {
          const cache = await caches.open(CACHE)
          const fallback = await cache.match('/index.html')
          return fallback ?? Response.error()
        }
      })()
    )
    return
  }

  // Static assets: network-first, cache only as an offline fallback.
  event.respondWith(
    (async () => {
      try {
        const fresh = await fetch(request)
        if (fresh.ok) {
          const cache = await caches.open(CACHE)
          void cache.put(request, fresh.clone())
        }
        return fresh
      } catch {
        const cached = await caches.match(request)
        return cached ?? Response.error()
      }
    })()
  )
})

export {}
