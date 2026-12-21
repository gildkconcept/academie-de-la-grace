// components/v3/OfflineScanSync.tsx
// Envoie en arrière-plan les présences scannées sans réseau, sur n'importe quelle page du site :
// au chargement, au retour de la connexion, puis toutes les 30 s tant qu'il en reste.
'use client'

import { useEffect } from 'react'
import { toast } from 'sonner'
import { getQueue, syncQueue } from '@/lib/offlineScanQueue'

const RETRY_MS = 30000

export function OfflineScanSync() {
    useEffect(() => {
        let stopped = false
        const run = async () => {
            if (stopped || getQueue().length === 0 || navigator.onLine === false) return
            const res = await syncQueue()
            if (stopped || res.sent === 0) return
            const parts = [`${res.recorded} présence${res.recorded > 1 ? 's' : ''} hors ligne envoyée${res.recorded > 1 ? 's' : ''}`]
            if (res.refused > 0) parts.push(`${res.refused} refusée${res.refused > 1 ? 's' : ''} (voir la page de pointage)`)
            if (res.remaining > 0) parts.push(`${res.remaining} encore en attente`)
            if (res.refused > 0) toast.warning(parts.join(' · '))
            else toast.success(parts.join(' · '))
        }
        const onVisible = () => {
            if (document.visibilityState === 'visible') run()
        }
        const first = window.setTimeout(run, 2000)
        const timer = window.setInterval(run, RETRY_MS)
        window.addEventListener('online', run)
        document.addEventListener('visibilitychange', onVisible)
        return () => {
            stopped = true
            window.clearTimeout(first)
            window.clearInterval(timer)
            window.removeEventListener('online', run)
            document.removeEventListener('visibilitychange', onVisible)
        }
    }, [])
    return null
}
