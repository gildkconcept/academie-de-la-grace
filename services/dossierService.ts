// services/dossierService.ts — dossier numérique de l'étudiant (phase 1)
import axiosInstance from '@/lib/axios'

export interface DossierAttendance {
  id: string
  date: string
  status: 'present' | 'late' | 'absent' | string
  method: string | null
  at: string | null
  recordedBy: string | null
  session: { id: string; date: string; level: number | null; openedAt: string } | null
}

export interface Dossier {
  student: {
    id: string
    fullName: string
    firstName: string | null
    lastName: string | null
    matricule: string | null
    username: string
    phone: string | null
    maisonGrace: string | null
    baptized: boolean | null
    branch: string | null
    serviceId: string | null
    serviceName: string | null
    level: number | null
    academicYear: string
    registeredAt: string
    status: 'actif' | 'inactif'
    profileImageUrl: string | null
  }
  card: { cardNumber: string; status: string; issuedAt: string; renewedAt: string | null } | null
  academic: {
    currentLevel: number | null
    levelHistory: { from: number | null; to: number; at: string; reason: string | null }[]
    results: { id: string; quizId: string; title: string; level: number | null; score: number; percentage: number | null; at: string }[]
    average: number | null
    evaluationsDone: number
    progression: { levelQuizzes: number; levelQuizzesDone: number; percent: number | null }
    documentsViewed: { id: string; title: string; level: number | null; lastAt: string; count: number }[]
    coursesTaught: { id: string; title: string; date: string; teacher: string | null }[]
    badges: any[]
    certificates: { id: string; number: string; kind: string; program_title: string; level: number | null; academic_year: string | null; status: string; issued_at: string | null; revoked_at: string | null }[]
  }
  attendance: {
    totalSessions: number
    present: number
    late: number
    absent: number
    attendanceRate: number | null
    consecutiveAbsences: number
    byMethod: { CODE: number; QR_SCAN: number; MANUEL: number }
    history: DossierAttendance[]
  }
  timeline: { at: string; type: string; label: string; detail?: string | null }[]
  difficulties: string[]
  alerts: { id: string; kind: string; severity: string; reason: string; status: string; created_at: string }[]
}

export interface DossierListItem {
  id: string
  fullName: string
  level: number | null
  branch: string | null
  serviceName: string | null
  photoUrl: string | null
  matricule: string | null
  cardStatus: string | null
  attendanceRate: number | null
  sessions: number
  average: number | null
  evaluations: number
  inDifficulty: boolean
  flags: string[]
}

export const dossierService = {
  async me(): Promise<Dossier> {
    const { data } = await axiosInstance.get('/dossiers/me')
    return data
  },
  async get(studentId: string): Promise<Dossier> {
    const { data } = await axiosInstance.get(`/dossiers/${studentId}`)
    return data
  },
  async search(params: { search?: string; serviceId?: string; level?: string; difficulty?: boolean; page?: number }): Promise<{ items: DossierListItem[]; total: number; page: number; pageSize: number }> {
    const { data } = await axiosInstance.get('/dossiers', { params: { ...params, difficulty: params.difficulty ? 'true' : undefined } })
    return data
  },
}
