// lib/offlineScanQueue.ts
// Scans de cartes faits SANS RÉSEAU : gardés sur le téléphone (localStorage) puis envoyés
// au serveur dès que la connexion revient, avec l'heure réelle du scan.
// Le serveur refait toutes les vérifications (carte, niveau, doublon) au moment de l'envoi.
'use client'

import { cardScanService, ScanResult } from '@/services/cardScanService'

const QUEUE_KEY = 'ag_offline_card_scans'
const RESULTS_KEY = 'ag_offline_card_scan_results'
const CHANGE_EVENT = 'ag-offline-scans-changed'
const MAX_QUEUE = 2000
const MAX_RESULTS = 50
const PAUSE_BETWEEN_MS = 250 // reste bien sous la limite de 240 scans / minute du serveur

export interface QueuedScan {
    id: string
    sessionId: string
    token: string
    scannedAt: string
    sessionLabel?: string
}

export interface SyncedScan {
    id: string
    name: string
    outcome: ScanResult['outcome']
    ok: boolean
    message: string
    scannedAt: string
    sentAt: string
}

function read<T>(key: string): T[] {
    try {
        if (typeof window === 'undefined') return []
        const raw = localStorage.getItem(key)
        const list = raw ? JSON.parse(raw) : []
        return Array.isArray(list) ? list : []
    } catch {
        return []
    }
}

function write(key: string, list: unknown[]) {
    try {
        localStorage.setItem(key, JSON.stringify(list))
    } catch {
        /* stockage plein ou indisponible */
    }
}

function notify() {
    try {
        window.dispatchEvent(new Event(CHANGE_EVENT))
    } catch {
        /* rendu serveur */
    }
}

export const getQueue = () => read<QueuedScan>(QUEUE_KEY)
export const getSyncedResults = () => read<SyncedScan>(RESULTS_KEY)

export function clearSyncedResults() {
    write(RESULTS_KEY, [])
    notify()
}

/** Garde un scan sur le téléphone. Renvoie false si cette carte attend déjà pour cette séance. */
export function enqueueScan(scan: Omit<QueuedScan, 'id'>): { added: boolean; pending: number } {
    const queue = getQueue()
    if (queue.some((q) => q.sessionId === scan.sessionId && q.token === scan.token)) {
        return { added: false, pending: queue.length }
    }
    if (queue.length >= MAX_QUEUE) return { added: false, pending: queue.length }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    queue.push({ ...scan, id })
    write(QUEUE_KEY, queue)
    notify()
    return { added: true, pending: queue.length }
}

export function onQueueChange(listener: () => void): () => void {
    const onStorage = (e: StorageEvent) => {
        if (e.key === QUEUE_KEY || e.key === RESULTS_KEY) listener()
    }
    window.addEventListener(CHANGE_EVENT, listener)
    window.addEventListener('storage', onStorage)
    return () => {
        window.removeEventListener(CHANGE_EVENT, listener)
        window.removeEventListener('storage', onStorage)
    }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

let running: Promise<SyncSummary> | null = null

export interface SyncSummary {
    sent: number
    recorded: number
    refused: number
    remaining: number
    stoppedBy?: ScanResult['outcome']
}

/**
 * Envoie les scans en attente, un par un, dans l'ordre.
 * S'arrête au premier échec passager (réseau, serveur, session expirée) : les scans restants
 * sont gardés et renvoyés plus tard. Un seul envoi à la fois, même si on l'appelle plusieurs fois.
 */
export function syncQueue(): Promise<SyncSummary> {
    if (running) return running
    running = (async () => {
        const summary: SyncSummary = { sent: 0, recorded: 0, refused: 0, remaining: getQueue().length }
        while (true) {
            const item = getQueue()[0]
            if (!item) break
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                summary.stoppedBy = 'network_error'
                break
            }
            const res = await cardScanService.scan(item.sessionId, item.token, { scannedAt: item.scannedAt })
            if (res.retryable) {
                summary.stoppedBy = res.outcome
                break
            }
            // Réponse définitive (enregistré, déjà présent, carte refusée…) : on retire le scan
            write(QUEUE_KEY, getQueue().filter((q) => q.id !== item.id))
            // « Déjà pointé par carte » = l'envoi précédent était passé malgré la coupure
            const ok = res.ok || res.outcome === 'already_present'
            const entry: SyncedScan = {
                id: item.id,
                name: res.student?.fullName || (res.card?.cardNumber ? `Carte ${res.card.cardNumber}` : 'Carte inconnue'),
                outcome: res.outcome,
                ok,
                message: res.message,
                scannedAt: item.scannedAt,
                sentAt: new Date().toISOString(),
            }
            write(RESULTS_KEY, [entry, ...getSyncedResults()].slice(0, MAX_RESULTS))
            summary.sent += 1
            if (res.ok) summary.recorded += 1
            else if (!ok) summary.refused += 1
            notify()
            await wait(PAUSE_BETWEEN_MS)
        }
        summary.remaining = getQueue().length
        return summary
    })().finally(() => {
        running = null
    })
    return running
}
