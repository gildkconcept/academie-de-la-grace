// services/announcementService.ts — annonces de l'administration (superadmin)
import axiosInstance from '@/lib/axios'

export type AnnouncementTargetType = 'all' | 'level' | 'service' | 'branch'

export interface AnnouncementTarget {
  type: AnnouncementTargetType
  value?: string
}

export interface Announcement {
  id: string
  title: string
  message: string
  target_type: AnnouncementTargetType
  target_value: string | null
  target_label: string | null
  recipients_count: number
  sent_by_name: string | null
  created_at: string
}

export const announcementService = {
  async send(title: string, message: string, target: AnnouncementTarget) {
    const { data } = await axiosInstance.post('/notifications/announcements', { title, message, target })
    return data as { success: boolean; recipients: number; label: string; historySaved: boolean }
  },

  async countRecipients(target: AnnouncementTarget) {
    const params = new URLSearchParams({ type: target.type })
    if (target.value) params.set('value', target.value)
    const { data } = await axiosInstance.get(`/notifications/announcements/recipients?${params}`)
    return data as { count: number; label: string }
  },

  async list(limit = 30) {
    const { data } = await axiosInstance.get(`/notifications/announcements?limit=${limit}`)
    return data as { announcements: Announcement[]; historyAvailable: boolean }
  },
}
