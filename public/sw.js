/* public/sw.js — service worker de l'Académie de la Grâce
 * 1. Notifications push sur le téléphone (rappels de cours, d'examens, annonces)
 * 2. Mode hors ligne : pages déjà visitées, fichiers du site, documents gardés hors ligne,
 *    et dernières données (cours, documents, dossier) pour les consulter sans connexion.
 */
const VERSION = 'v3-1'
const STATIC_CACHE = `static-${VERSION}`
const PAGES_CACHE = `pages-${VERSION}`
const API_CACHE = 'api-data-v1'
const DOCS_CACHE = 'offline-docs-v1' // rempli par le site (bouton « Garder hors ligne »)
const OFFLINE_URL = '/offline.html'

// Données conservées pour la consultation hors ligne (lecture seule)
const API_OFFLINE = [/^\/api\/taught-courses\/me$/, /^\/api\/documents\/student$/, /^\/api\/dossiers\/me$/, /^\/api\/certificates\/me$/]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((c) => c.addAll([OFFLINE_URL, '/icons/icon-192.png', '/manifest.webmanifest'])).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => (k.startsWith('static-') || k.startsWith('pages-')) && ![STATIC_CACHE, PAGES_CACHE].includes(k)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Documents gardés hors ligne
  if (url.pathname.startsWith('/offline-docs/')) {
    event.respondWith(caches.open(DOCS_CACHE).then((c) => c.match(url.pathname)).then((r) => r || new Response('Document non disponible hors ligne', { status: 404 })))
    return
  }

  // Données : réseau d'abord, copie de secours pour le mode hors ligne
  if (url.pathname.startsWith('/api/')) {
    if (!API_OFFLINE.some((re) => re.test(url.pathname))) return
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(API_CACHE).then((c) => c.put(url.pathname + url.search, copy))
          }
          return res
        })
        .catch(() => caches.open(API_CACHE).then((c) => c.match(url.pathname + url.search)).then((r) => r || Response.error()))
    )
    return
  }

  // Fichiers du site (JS, CSS, polices, images) : cache d'abord (ils ont un nom unique par version)
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || /\.(png|jpg|jpeg|svg|webp|woff2?)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((c) =>
        c.match(req).then((hit) => hit || fetch(req).then((res) => {
          if (res.ok) c.put(req, res.clone())
          return res
        }))
      )
    )
    return
  }

  // Pages : réseau d'abord, dernière version visitée sinon, page « hors ligne » en dernier recours
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && url.pathname.startsWith('/dashboard')) {
            const copy = res.clone()
            caches.open(PAGES_CACHE).then((c) => c.put(url.pathname, copy))
          }
          return res
        })
        .catch(() => caches.open(PAGES_CACHE).then((c) => c.match(url.pathname)).then((r) => r || caches.match(OFFLINE_URL)))
    )
  }
})

// ---------------------------------------------------------------- Notifications push
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Académie de la Grâce'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: data.tag || undefined,
      data: { url: data.url || '/dashboard/student' },
      lang: 'fr',
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate(target).catch(() => undefined)
          return client.focus()
        }
      }
      return self.clients.openWindow(target)
    })
  )
})

// Le site demande d'effacer les données gardées (déconnexion)
self.addEventListener('message', (event) => {
  if (event.data === 'clear-user-data') {
    event.waitUntil(Promise.all([caches.delete(API_CACHE), caches.delete(PAGES_CACHE), caches.delete(DOCS_CACHE)]))
  }
})
