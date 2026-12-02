// lib/pwa.ts — service worker, notifications push et documents hors ligne
import axiosInstance from '@/lib/axios'

const DOCS_CACHE = 'offline-docs-v1'
const DOCS_INDEX = '/offline-docs/index.json'

export function swSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!swSupported()) return null
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  } catch (e) {
    console.warn('Service worker non enregistré :', e)
    return null
  }
}

// À la déconnexion : on efface les données gardées sur l'appareil (appareil partagé)
export async function clearOfflineUserData() {
  try {
    if (swSupported()) navigator.serviceWorker.controller?.postMessage('clear-user-data')
    if (typeof caches !== 'undefined') await Promise.all(['api-data-v1', DOCS_CACHE].map((k) => caches.delete(k)))
  } catch {
    // rien de bloquant
  }
}

// ---------------------------------------------------------------- Push
export type PushState = 'unsupported' | 'ios-needs-install' | 'denied' | 'off' | 'on' | 'server-off'

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}
function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export async function getPushState(): Promise<PushState> {
  if (!swSupported() || !('PushManager' in window) || !('Notification' in window)) {
    return typeof navigator !== 'undefined' && isIos() && !isStandalone() ? 'ios-needs-install' : 'unsupported'
  }
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration('/')
  const sub = reg ? await reg.pushManager.getSubscription() : null
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

export async function enablePush(): Promise<PushState> {
  const { data } = await axiosInstance.get('/push/public-key')
  if (!data?.publicKey) return 'server-off'
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off'
  const reg = (await navigator.serviceWorker.getRegistration('/')) || (await registerServiceWorker())
  if (!reg) return 'unsupported'
  await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(data.publicKey) })
  await axiosInstance.post('/push/subscribe', { subscription: sub.toJSON() })
  return 'on'
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration('/')
  const sub = reg ? await reg.pushManager.getSubscription() : null
  if (sub) {
    await axiosInstance.post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined)
    await sub.unsubscribe()
  }
  return 'off'
}

export async function sendTestPush() {
  await axiosInstance.post('/push/test')
}

// ---------------------------------------------------------------- Documents hors ligne
export interface OfflineDoc { id: string; title: string; size: number; savedAt: string; type: string }

async function readIndex(cache: Cache): Promise<OfflineDoc[]> {
  const r = await cache.match(DOCS_INDEX)
  if (!r) return []
  try {
    return (await r.json()) as OfflineDoc[]
  } catch {
    return []
  }
}
async function writeIndex(cache: Cache, list: OfflineDoc[]) {
  await cache.put(DOCS_INDEX, new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } }))
}

export function offlineSupported() {
  return typeof window !== 'undefined' && typeof caches !== 'undefined'
}

export async function listOfflineDocs(): Promise<OfflineDoc[]> {
  if (!offlineSupported()) return []
  return readIndex(await caches.open(DOCS_CACHE))
}

export async function saveDocOffline(id: string, title: string, fileUrl: string): Promise<OfflineDoc> {
  const res = await fetch(fileUrl, { mode: 'cors' })
  if (!res.ok) throw new Error(`Téléchargement impossible (${res.status})`)
  const blob = await res.blob()
  const cache = await caches.open(DOCS_CACHE)
  const type = blob.type || 'application/pdf'
  await cache.put(`/offline-docs/${id}`, new Response(blob, { headers: { 'Content-Type': type } }))
  const entry: OfflineDoc = { id, title, size: blob.size, savedAt: new Date().toISOString(), type }
  const list = (await readIndex(cache)).filter((d) => d.id !== id)
  await writeIndex(cache, [entry, ...list])
  return entry
}

export async function openOfflineDoc(id: string) {
  const cache = await caches.open(DOCS_CACHE)
  const r = await cache.match(`/offline-docs/${id}`)
  if (!r) throw new Error('Document absent de ce téléphone')
  const url = URL.createObjectURL(await r.blob())
  window.open(url, '_blank')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function removeOfflineDoc(id: string) {
  const cache = await caches.open(DOCS_CACHE)
  await cache.delete(`/offline-docs/${id}`)
  await writeIndex(cache, (await readIndex(cache)).filter((d) => d.id !== id))
}
