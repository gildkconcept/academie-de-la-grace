// services/dashboardService.ts — tableau de bord de suivi (superadmin)
import axiosInstance from '@/lib/axios'

export interface DashboardWeek { week: string; start: string; attended: number; absent: number; total: number; rate: number | null; uniqueStudents: number }
export interface DecliningStudent { studentId: string; fullName: string; level: number | null; service: string | null; before: number; now: number; drop: number; sessionsBefore: number; sessionsNow: number }
export interface FailedQuiz { quizId: string; title: string; level: number | null; attempts: number; failed: number; failRate: number; average: number }
export interface DashboardData {
  generatedAt: string
  period: { from: string; to: string; weeks: number }
  comparison: { recentFrom: string; prevFrom: string }
  failThreshold: number
  summary: { activeStudents: number; attendanceRate: number | null; lastWeekRate: number | null; previousWeekRate: number | null; decliningCount: number; quizResults: number }
  weekly: DashboardWeek[]
  declining: DecliningStudent[]
  quizzes: FailedQuiz[]
}

export const dashboardService = {
  async get(weeks = 12): Promise<DashboardData> {
    const { data } = await axiosInstance.get('/stats/dashboard', { params: { weeks }, timeout: 60000 })
    return data
  },
  async excel(weeks = 12): Promise<Blob> {
    const { data } = await axiosInstance.get('/stats/dashboard/excel', { params: { weeks }, responseType: 'blob', timeout: 120000 })
    return data
  },
}
