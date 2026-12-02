// hooks/useNotifications.ts
'use client'

import { useEffect } from 'react'
import { useNotificationStore } from '@/stores/notificationStore'

// Une seule boucle de mise à jour pour toute la page, même si plusieurs composants
// (cloche ordinateur + cloche mobile, centre de notifications) utilisent ce hook.
let subscribers = 0
let timer: ReturnType<typeof setInterval> | null = null
let lastFetch = 0
const EVERY_MS = 180_000

function poll(force = false) {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  if (!force && Date.now() - lastFetch < 30_000) return
  lastFetch = Date.now()
  useNotificationStore.getState().fetchNotifications()
}

function onVisible() {
  if (document.visibilityState === 'visible' && Date.now() - lastFetch > EVERY_MS) poll(true)
}

function start() {
  subscribers += 1
  if (subscribers > 1) return
  poll()
  timer = setInterval(() => poll(true), EVERY_MS)
  document.addEventListener('visibilitychange', onVisible)
}

function stop() {
  subscribers = Math.max(0, subscribers - 1)
  if (subscribers > 0) return
  if (timer) clearInterval(timer)
  timer = null
  document.removeEventListener('visibilitychange', onVisible)
}

export function useNotifications() {
  const notifications = useNotificationStore(state => state.notifications)
  const unreadCount = useNotificationStore(state => state.unreadCount)
  const loading = useNotificationStore(state => state.loading)
  const fetchNotifications = useNotificationStore(state => state.fetchNotifications)
  const markAsRead = useNotificationStore(state => state.markAsRead)
  const markAllAsRead = useNotificationStore(state => state.markAllAsRead)
  const deleteNotification = useNotificationStore(state => state.deleteNotification)

  useEffect(() => {
    start()
    return stop
  }, [])

  return {
    notifications,
    unreadCount,
    loading,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    refresh: fetchNotifications
  }
}
