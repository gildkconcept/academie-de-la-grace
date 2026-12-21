// services/cardScanService.ts
// Pointage des présences par scan de carte (superadmin).
import axiosInstance from '@/lib/axios'

export interface AttendanceCounts {
  present: number
  late: number
  absent: number
  byMethod: Record<string, number>
}

export interface ScanSession {
  id: string
  code: string
  date: string
  level: number | null
  createdAt: string
  expiresAt: string
  codeOpen: boolean
  counts: AttendanceCounts
}

export type ScanOutcome =
  | 'recorded'
  | 'upgraded'
  | 'already_present'
  | 'not_eligible'
  | 'invalid_card'
  | 'revoked'
  | 'suspended'
  | 'inactive'
  | 'student_not_found'
  | 'session_closed'
  | 'session_not_found'
  | 'technical'
  | 'rate_limited'
  | 'network_error'
  | 'unauthorized'
  | 'queued'

export interface ScanStudent {
  fullName: string
  photoUrl: string | null
  branch: string | null
  serviceName: string | null
  level: number | null
  cardNumber: string
  matricule?: string
}

export interface ScanResult {
  ok: boolean
  outcome: ScanOutcome
  message: string
  student?: ScanStudent
  card?: { cardNumber: string }
  previous?: { status: string; method: string | null; at: string | null }
  scannedAt?: string
  method?: string
  reason?: string
  offline?: boolean
  /** Échec passager (réseau, serveur, session) : le scan peut être renvoyé plus tard */
  retryable?: boolean
}

export interface AttendanceItem {
  studentId: string | null
  fullName: string
  photoUrl: string | null
  branch: string | null
  serviceName: string | null
  level: number | null
  status: string
  method: string | null
  recordedBy?: string | null
  scannedAt: string
}

export interface SessionAttendance {
  session: { id: string; code: string; date: string; level: number | null; expiresAt: string }
  counts: AttendanceCounts
  items: AttendanceItem[]
}

export const cardScanService = {
  async listSessions(): Promise<ScanSession[]> {
    const { data } = await axiosInstance.get('/card-scan/sessions')
    return data.sessions || []
  },

  async getAttendance(sessionId: string): Promise<SessionAttendance> {
    const { data } = await axiosInstance.get(`/card-scan/sessions/${sessionId}/attendance`)
    return data
  },

  // Ne lève jamais d'erreur : renvoie toujours un résultat affichable.
  // offline.scannedAt : heure réelle d'un scan fait sans réseau et envoyé plus tard.
  async scan(sessionId: string, token: string, offline?: { scannedAt: string }): Promise<ScanResult> {
    try {
      const body = offline ? { sessionId, token, scannedAt: offline.scannedAt, offline: true } : { sessionId, token }
      // Délai court : sur un réseau trop faible, le scan est gardé sur le téléphone plutôt que d'attendre 30 s
      const { data } = await axiosInstance.post('/card-scan/scan', body, { timeout: 12000 })
      return data as ScanResult
    } catch (error: any) {
      const data = error?.response?.data
      const status: number | undefined = error?.response?.status
      if (status === 401 || status === 403) {
        return { ok: false, outcome: 'unauthorized', retryable: true, message: 'Session expirée : reconnectez-vous pour envoyer les présences.' }
      }
      if (status === 429) {
        return { ok: false, outcome: 'rate_limited', retryable: true, message: 'Trop de scans en peu de temps, patientez quelques secondes.' }
      }
      if (status !== undefined && data && typeof data.outcome === 'string') {
        return { ...(data as ScanResult), retryable: status >= 500 }
      }
      if (status !== undefined) {
        return {
          ok: false,
          outcome: 'technical',
          retryable: status >= 500,
          message: data?.message || data?.error || "Impossible d'enregistrer la présence, veuillez réessayer",
        }
      }
      return {
        ok: false,
        outcome: 'network_error',
        retryable: true,
        message: "Connexion perdue : la présence n'a PAS été enregistrée. Réessayez.",
      }
    }
  },

  async getMissingCards(): Promise<{ totalActive: number; missing: number }> {
    const { data } = await axiosInstance.get('/card-scan/missing-cards')
    return data
  },

  async generateMissingCards(): Promise<{ created: number; totalActive: number; alreadyHadCard: number }> {
    const { data } = await axiosInstance.post('/card-scan/generate-missing-cards')
    return data
  },
}