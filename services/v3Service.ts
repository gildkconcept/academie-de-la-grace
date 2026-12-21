// services/v3Service.ts — appels au serveur pour les fonctions de la version 3.0
import axiosInstance from '@/lib/axios'

type Paged<T> = { items: T[]; total: number; page: number; pageSize: number }

// ---------------------------------------------------------------- Réglages
export type SettingsSection = 'academic' | 'alerts' | 'certificates' | 'reminders' | 'reports' | 'monitoring' | 'assistant'
export const settingsService = {
  async getAll(): Promise<{ settings: Record<string, Record<string, any>>; defaults: Record<string, Record<string, any>> }> {
    const { data } = await axiosInstance.get('/settings')
    return data
  },
  async save(section: SettingsSection, values: Record<string, any>) {
    const { data } = await axiosInstance.put(`/settings/${section}`, values)
    return data.value as Record<string, any>
  },
}

// ---------------------------------------------------------------- Alertes
export interface StudentAlert {
  id: string
  kind: 'consecutive_absences' | 'low_attendance' | 'low_grades' | string
  kindLabel: string
  severity: 'warning' | 'critical'
  reason: string
  status: 'open' | 'in_progress' | 'resolved'
  absencesCount: number
  consecutiveAbsences: number
  attendanceRate: number | null
  gradeAverage: number | null
  lastAbsenceDate: string | null
  createdAt: string
  updatedAt: string
  handledAt: string | null
  resolvedAt: string | null
  student: {
    id: string; fullName: string; level: number | null; serviceName: string | null; photoUrl: string | null; matricule: string | null
    phone?: string | null
    whatsappNumber?: string | null // format international sans « + », ex. 2250707070707
    phoneIssue?: 'missing' | 'old_format' | 'invalid' | null
  }
  lastRelance?: { at: string; channel: 'whatsapp' | 'sms' } | null
  notes?: { id: string; author_name: string | null; note: string; created_at: string }[]
}
export const alertService = {
  async list(params: Record<string, any>): Promise<Paged<StudentAlert> & { counts: Record<string, number> }> {
    const { data } = await axiosInstance.get('/alerts', { params })
    return data
  },
  async get(id: string): Promise<StudentAlert> {
    const { data } = await axiosInstance.get(`/alerts/${id}`)
    return data
  },
  async setStatus(id: string, status: StudentAlert['status']): Promise<StudentAlert> {
    const { data } = await axiosInstance.patch(`/alerts/${id}`, { status })
    return data
  },
  async addNote(id: string, note: string): Promise<StudentAlert> {
    const { data } = await axiosInstance.post(`/alerts/${id}/notes`, { note })
    return data
  },
  async run(): Promise<{ analyzed: number; created: number; refreshed: number; escalated: number; skipped?: string }> {
    const { data } = await axiosInstance.post('/alerts/run')
    return data
  },
  // Note qu'une relance WhatsApp / SMS vient d'être envoyée depuis le téléphone de l'admin
  async relance(id: string, channel: 'whatsapp' | 'sms', numbers: { to?: string; from?: string } = {}): Promise<StudentAlert> {
    const { data } = await axiosInstance.post(`/alerts/${id}/relance`, { channel, ...numbers })
    return data
  },
}

// ---------------------------------------------------------------- Cours dispensés
export interface TaughtCourse {
  id: string
  title: string
  documentId: string | null
  documentTitle: string | null
  date: string
  startsAt: string | null
  status: 'planned' | 'done' | 'cancelled'
  level: number | null
  serviceId: string | null
  serviceName: string | null
  teacher: string | null
  sessionId: string | null
  notes: string | null
  academicYear: string | null
  registrationEnabled?: boolean
  capacity?: number | null
  registrations?: { registered: number; waitlist: number }
}
export interface CourseRegistrationInfo {
  open: boolean
  capacity: number | null
  registered: number
  waitlist: number
  spotsLeft: number | null
  myStatus: 'registered' | 'waitlist' | null
  myPosition: number | null
}
export interface CourseRegistrant {
  studentId: string
  fullName: string
  phone: string | null
  level: number | null
  serviceName: string | null
  status: 'registered' | 'waitlist'
  requestedAt: string
  promotedAt: string | null
  position?: number
}
export interface StudentCourse {
  id: string
  title: string
  date: string
  startsAt: string | null
  level: number | null
  teacher: string | null
  academicYear: string | null
  documentTitle: string | null
  registration?: CourseRegistrationInfo | null
}
export const courseService = {
  async list(params: Record<string, any>): Promise<Paged<TaughtCourse>> {
    const { data } = await axiosInstance.get('/taught-courses', { params })
    return data
  },
  async suggestions(search: string): Promise<{ documents: { id: string; title: string; level: number | null }[]; titles: string[] }> {
    const { data } = await axiosInstance.get('/taught-courses/suggestions', { params: { search } })
    return data
  },
  async create(input: Partial<TaughtCourse>) {
    const { data } = await axiosInstance.post('/taught-courses', input)
    return data as TaughtCourse
  },
  async update(id: string, input: Partial<TaughtCourse>) {
    const { data } = await axiosInstance.put(`/taught-courses/${id}`, input)
    return data as TaughtCourse
  },
  async remove(id: string) {
    await axiosInstance.delete(`/taught-courses/${id}`)
  },
  async mine(academicYear?: string): Promise<{ items: StudentCourse[]; upcoming: StudentCourse[]; academicYears: string[] }> {
    const { data } = await axiosInstance.get('/taught-courses/me', { params: { academicYear } })
    return data
  },
  // Inscription en un clic : « registered » s'il reste une place, sinon « waitlist »
  async register(id: string): Promise<{ status: 'registered' | 'waitlist'; waitlistPosition: number | null }> {
    const { data } = await axiosInstance.post(`/taught-courses/${id}/register`)
    return data
  },
  async unregister(id: string) {
    await axiosInstance.delete(`/taught-courses/${id}/register`)
  },
  async registrations(id: string): Promise<{ course: { id: string; title: string; date: string; startsAt: string | null; capacity: number | null; registrationEnabled: boolean }; registered: CourseRegistrant[]; waitlist: CourseRegistrant[] }> {
    const { data } = await axiosInstance.get(`/taught-courses/${id}/registrations`)
    return data
  },
  async removeRegistration(id: string, studentId: string) {
    await axiosInstance.delete(`/taught-courses/${id}/registrations/${studentId}`)
  },
}

// ---------------------------------------------------------------- Certificats
export interface Certificate {
  id: string
  number: string
  kind: 'attestation' | 'certificate'
  kindLabel: string
  programTitle: string
  level: number | null
  academicYear: string | null
  status: 'pending' | 'issued' | 'revoked' | 'rejected'
  criteria: any
  issuedAt: string | null
  revokedAt: string | null
  revokedReason: string | null
  createdAt: string
  student: { id: string; fullName: string; matricule: string | null; serviceName: string | null }
  verifyToken?: string | null
  signatory?: { name: string; title: string }
}
export interface CertificateCriteria {
  level: number
  attendanceRate: number | null
  sessions: number
  average: number | null
  evaluations: number
  levelEvaluations: number
  checks: { label: string; ok: boolean; value: string }[]
  eligible: boolean
}
export const certificateService = {
  async mine(): Promise<{ items: Certificate[] }> {
    const { data } = await axiosInstance.get('/certificates/me')
    return data
  },
  async get(id: string): Promise<Certificate> {
    const { data } = await axiosInstance.get(`/certificates/${id}`)
    return data
  },
  async list(params: Record<string, any>): Promise<Paged<Certificate> & { counts: Record<string, number> }> {
    const { data } = await axiosInstance.get('/certificates', { params })
    return data
  },
  async criteria(studentId: string, level?: number): Promise<CertificateCriteria> {
    const { data } = await axiosInstance.get(`/certificates/criteria/${studentId}`, { params: { level } })
    return data
  },
  async create(input: { studentId: string; level?: number; kind: string; programTitle?: string; force?: boolean }) {
    const { data } = await axiosInstance.post('/certificates', input)
    return data as Certificate
  },
  async approve(id: string) {
    const { data } = await axiosInstance.post(`/certificates/${id}/approve`)
    return data as Certificate
  },
  async reject(id: string, reason?: string) {
    const { data } = await axiosInstance.post(`/certificates/${id}/reject`, { reason })
    return data as Certificate
  },
  async revoke(id: string, reason?: string) {
    const { data } = await axiosInstance.post(`/certificates/${id}/revoke`, { reason })
    return data as Certificate
  },
  // Vérification publique (ne lève jamais d'exception)
  async verify(token: string): Promise<any> {
    try {
      const { data } = await axiosInstance.get(`/certificates/verify/${encodeURIComponent(token)}`)
      return data
    } catch (error: any) {
      const body = error?.response?.data
      if (body && typeof body === 'object' && 'status' in body) return body
      if (error?.response?.status === 404) return { valid: false, status: 'unknown' }
      return { valid: false, status: 'error' }
    }
  },
}

export function getCertificateVerifyUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : process.env.NEXT_PUBLIC_SITE_URL || 'https://www.academiedelagrace.org'
  return `${origin.replace(/\/+$/, '')}/verify-certificate/${encodeURIComponent(token)}`
}

// ---------------------------------------------------------------- Rapports
export interface ReportTable { title: string; columns: string[]; rows: (string | number | null)[][] }
export interface Report {
  type: string
  title: string
  academy: string
  period: { from: string; to: string }
  filters: string[]
  generatedAt: string
  sections: { title: string; kpis?: { label: string; value: string | number | null }[]; tables?: ReportTable[] }[]
}
export const reportV3Service = {
  async types(): Promise<Record<string, string>> {
    const { data } = await axiosInstance.get('/reports/v3/types')
    return data.types
  },
  async build(type: string, params: Record<string, any>): Promise<Report> {
    const { data } = await axiosInstance.get(`/reports/v3/${type}`, { params })
    return data
  },
  async excel(type: string, params: Record<string, any>): Promise<Blob> {
    const { data } = await axiosInstance.get(`/reports/v3/${type}/excel`, { params, responseType: 'blob', timeout: 120000 })
    return data
  },
  async generated(page = 1): Promise<Paged<{ id: number; kind: string; period_key: string; title: string; period_from: string; period_to: string; created_at: string }>> {
    const { data } = await axiosInstance.get('/reports/v3/generated', { params: { page } })
    return data
  },
  async getGenerated(id: number): Promise<{ id: number; title: string; period_key: string; data: Record<string, Report> }> {
    const { data } = await axiosInstance.get(`/reports/v3/generated/${id}`)
    return data
  },
  async generatedExcel(id: number, type: string): Promise<Blob> {
    const { data } = await axiosInstance.get(`/reports/v3/generated/${id}/${type}/excel`, { responseType: 'blob', timeout: 120000 })
    return data
  },
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

// ---------------------------------------------------------------- Surveillance
export interface MonitoringOverview {
  overall: 'ok' | 'degraded' | 'down'
  instance: string
  uptimeSeconds: number
  services: { name: string; ok: boolean; ms?: number; configured?: boolean; error?: string }[]
  last15min: { requests: number; avgMs: number; status4xx: number; status5xx: number; authFailures: number; processes: number }
  errors24h: number
  series: { minute: string; requests: number; avgMs: number; errors: number }[]
  slowRoutes: any
  jobs: { job: string; status: string; lastRunAt: string; lastSuccessAt: string | null; consecutiveFailures: number; everyMinutes: number | null; error: string | null }[]
  events: SystemEvent[]
}
export interface SystemEvent { id: number; created_at: string; type: string; severity: string; service: string | null; message: string | null; details: any }
export interface AuditEntry { id: number; created_at: string; actor_name: string | null; actor_role: string | null; action: string; entity: string | null; entity_id: string | null; method: string | null; path: string | null; status: number | null; summary: string | null; changes: any }
export const monitoringService = {
  async overview(): Promise<MonitoringOverview> {
    const { data } = await axiosInstance.get('/monitoring/overview')
    return data
  },
  async events(params: Record<string, any>): Promise<Paged<SystemEvent>> {
    const { data } = await axiosInstance.get('/monitoring/events', { params })
    return data
  },
  async audit(params: Record<string, any>): Promise<Paged<AuditEntry>> {
    const { data } = await axiosInstance.get('/monitoring/audit', { params })
    return data
  },
  async backups(): Promise<{ items: { created_at: string; severity: string; message: string; details: any }[] }> {
    const { data } = await axiosInstance.get('/monitoring/backups')
    return data
  },
}

// ---------------------------------------------------------------- Assistant IA
export interface AssistantMessage { id: number; role: 'user' | 'assistant'; content: string; sources: { id: string; title: string; kind: string }[]; createdAt: string }
export interface AssistantSource { id: string; title: string; kind: string; documentId: string | null; documentTitle: string | null; level: number | null; enabled: boolean; status: string; error: string | null; contentChars: number; createdAt: string; updatedAt: string; preview?: string | null }
export const assistantService = {
  async status(): Promise<{ enabled: boolean; reason: string | null; dailyLimit: number; usedToday: number; remainingToday: number }> {
    const { data } = await axiosInstance.get('/assistant/status')
    return data
  },
  async conversations(): Promise<{ items: { id: string; title: string | null; createdAt: string; updatedAt: string }[] }> {
    const { data } = await axiosInstance.get('/assistant/conversations')
    return data
  },
  async conversation(id: string): Promise<{ id: string; title: string | null; messages: AssistantMessage[] }> {
    const { data } = await axiosInstance.get(`/assistant/conversations/${id}`)
    return data
  },
  async deleteConversation(id: string) {
    await axiosInstance.delete(`/assistant/conversations/${id}`)
  },
  async ask(message: string, conversationId?: string | null): Promise<{ conversationId: string; message: AssistantMessage; remainingToday: number }> {
    const { data } = await axiosInstance.post('/assistant/ask', { message, conversationId: conversationId || undefined }, { timeout: 120000 })
    return data
  },
  // Administration
  async usage(days = 30): Promise<any> {
    const { data } = await axiosInstance.get('/assistant/usage', { params: { days } })
    return data
  },
  async sources(): Promise<{ items: AssistantSource[] }> {
    const { data } = await axiosInstance.get('/assistant/sources')
    return data
  },
  async createSource(input: { title?: string; kind: string; level?: string; text?: string; documentId?: string }): Promise<AssistantSource> {
    const { data } = await axiosInstance.post('/assistant/sources', input, { timeout: 120000 })
    return data
  },
  async updateSource(id: string, input: Record<string, any>): Promise<AssistantSource> {
    const { data } = await axiosInstance.put(`/assistant/sources/${id}`, input)
    return data
  },
  async reindexSource(id: string): Promise<AssistantSource> {
    const { data } = await axiosInstance.post(`/assistant/sources/${id}/reindex`, {}, { timeout: 120000 })
    return data
  },
  async deleteSource(id: string) {
    await axiosInstance.delete(`/assistant/sources/${id}`)
  },
}
