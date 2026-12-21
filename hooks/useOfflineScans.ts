// hooks/useOfflineScans.ts — état des scans de cartes gardés hors ligne (voir lib/offlineScanQueue)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { getQueue, getSyncedResults, onQueueChange, syncQueue, QueuedScan, SyncedScan, SyncSummary } from '@/lib/offlineScanQueue'

export function useOfflineScans() {
    const [pending, setPending] = useState<QueuedScan[]>([])
    const [results, setResults] = useState<SyncedScan[]>([])
    const [online, setOnline] = useState(true)
    const [syncing, setSyncing] = useState(false)

    useEffect(() => {
        const refresh = () => {
            setPending(getQueue())
            setResults(getSyncedResults())
        }
        const updateOnline = () => setOnline(navigator.onLine !== false)
        refresh()
        updateOnline()
        const off = onQueueChange(refresh)
        window.addEventListener('online', updateOnline)
        window.addEventListener('offline', updateOnline)
        return () => {
            off()
            window.removeEventListener('online', updateOnline)
            window.removeEventListener('offline', updateOnline)
        }
    }, [])

    const syncNow = useCallback(async (): Promise<SyncSummary> => {
        setSyncing(true)
        try {
            return await syncQueue()
        } finally {
            setSyncing(false)
        }
    }, [])

    return { pending, results, online, syncing, syncNow }
}
