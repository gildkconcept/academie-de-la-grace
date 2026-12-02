// hooks/useLiveStatus.ts
'use client'

import { useState, useEffect, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import axiosInstance from '@/lib/axios'

// sendBeacon a besoin d'une URL absolue vers le backend (même construction que lib/axios.ts)
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://85.31.238.112:3001'
const API_BASE_URL = `${API_URL}/api`
const EVERY_MS = 120_000

// ---------------------------------------------------------------------------
// Un seul « heartbeat » par onglet, partagé par tous les composants LiveStatus
// (avant : un par composant, donc deux requêtes toutes les 2 min par étudiant).
// ---------------------------------------------------------------------------
type LiveState = { isOnline: boolean; connectedSince: Date | null }
let state: LiveState = { isOnline: true, connectedSince: null }
const listeners = new Set<() => void>()
let subscribers = 0
let timer: ReturnType<typeof setInterval> | null = null
let currentPage = 'Dashboard'
let lastBeat = 0

function setState(patch: Partial<LiveState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

function pageName(pathname: string | null) {
  if (pathname?.includes('/quiz')) return 'Quiz'
  if (pathname?.includes('/chat')) return 'Chat'
  if (pathname?.includes('/profile')) return 'Profil'
  if (pathname?.includes('/superadmin')) return 'Admin'
  if (pathname?.includes('/manager')) return 'Manager'
  return 'Dashboard'
}

async function beat() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  lastBeat = Date.now()
  try {
    const response = await axiosInstance.post('/live/heartbeat', { currentPage })
    const since = response.data?.data?.connected_at
    setState({ isOnline: true, ...(since && !state.connectedSince ? { connectedSince: new Date(since) } : {}) })
  } catch (error: any) {
    // 429 = heartbeat en trop refusé par le serveur : pas une vraie déconnexion
    if (error?.response?.status === 429) return
    setState({ isOnline: false })
  }
}

function onVisible() {
  if (document.visibilityState === 'visible' && Date.now() - lastBeat > EVERY_MS) beat()
}

function onUnload() {
  try {
    navigator.sendBeacon(`${API_BASE_URL}/live/heartbeat`, new Blob([JSON.stringify({ isOnline: false })], { type: 'application/json' }))
  } catch {
    // rien : l'utilisateur sera marqué hors ligne par le nettoyage automatique
  }
}

function start() {
  subscribers += 1
  if (subscribers > 1) return
  beat()
  timer = setInterval(beat, EVERY_MS)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('beforeunload', onUnload)
}

function stop() {
  subscribers = Math.max(0, subscribers - 1)
  if (subscribers > 0) return
  if (timer) clearInterval(timer)
  timer = null
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('beforeunload', onUnload)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const serverState: LiveState = { isOnline: true, connectedSince: null }

export function useLiveStatus() {
  const [currentTime, setCurrentTime] = useState(new Date())
  const pathname = usePathname()
  const live = useSyncExternalStore(subscribe, () => state, () => serverState)

  useEffect(() => {
    currentPage = pageName(pathname)
  }, [pathname])

  useEffect(() => {
    start()
    const interval = setInterval(() => setCurrentTime(new Date()), 60000)
    return () => {
      clearInterval(interval)
      stop()
    }
  }, [])

  const formatTime = (date: Date, withSeconds = false) =>
    date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: withSeconds ? '2-digit' : undefined })

  const getConnectedDuration = () => {
    if (!live.connectedSince) return null
    const diff = Date.now() - live.connectedSince.getTime()
    const hours = Math.floor(diff / 3600000)
    const minutes = Math.floor((diff % 3600000) / 60000)
    return hours > 0 ? `${hours}h ${minutes}min` : `${minutes}min`
  }

  return {
    currentTime: formatTime(currentTime),
    currentTimeWithSeconds: formatTime(currentTime, true),
    isOnline: live.isOnline,
    connectedSince: live.connectedSince,
    connectedDuration: getConnectedDuration()
  }
}
