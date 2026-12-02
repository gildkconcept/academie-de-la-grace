// services/cardService.ts
// Carte d'identité numérique des étudiants.
// - getMyCard : carte de l'étudiant connecté (GET /api/cards/me)
// - verify    : vérification PUBLIQUE d'une carte via son QR code (GET /api/cards/verify/:token)
// - revoke / reactivate : gestion des cartes (superadmin)
import axiosInstance from '@/lib/axios'

export type CardStatus = 'active' | 'suspended' | 'revoked'

export interface MyCard {
  card: {
    cardNumber: string
    status: CardStatus
    issuedAt: string
    renewedAt?: string | null
    suspendedAt?: string | null
    suspendedReason?: string | null
    revokedAt?: string | null
    revokedReason?: string | null
    version?: number
    academicYear?: string | null
    // null quand la carte est révoquée : aucun QR n'est alors affiché
    verifyToken: string | null
  }
  student: {
    id?: string
    serviceId?: string | null
    registeredAt?: string | null
    active?: boolean
    fullName: string
    firstName: string | null
    lastName: string | null
    branch: string | null
    level: number | null
    serviceName: string | null
    profileImageUrl: string | null
  }
}

export type VerifyStatus =
  | 'valid'
  | 'suspended'
  | 'inactive'
  | 'revoked'
  | 'invalid'
  | 'unknown'
  | 'unavailable'
  | 'rate_limited'
  | 'error'

export interface VerifyResult {
  valid: boolean
  status: VerifyStatus | string
  cardNumber?: string
  issuedAt?: string | null
  revokedAt?: string | null
  suspendedAt?: string | null
  replaced?: boolean
  student?: {
    fullName: string
    photoUrl: string | null
    matricule?: string
    serviceName?: string | null
    level?: number | null
    academicYear?: string | null
  }
}

export interface CardListItem {
  studentId: string
  fullName: string
  level: number | null
  branch: string | null
  serviceName: string | null
  photoUrl: string | null
  card: { cardNumber: string; status: CardStatus; issuedAt: string; renewedAt: string | null } | null
}

export interface CardEvent {
  id: string
  action: string
  reason: string | null
  actor_id: string | null
  actor_role: string | null
  actor_name: string | null
  created_at: string
}

export interface CardAdminDetail extends MyCard {
  events: CardEvent[]
}

// Lien encodé dans le QR code de la carte : https://<site>/verify/<jeton>
export function getVerifyUrl(token: string): string {
  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.academiedelagrace.org')
  return `${origin.replace(/\/+$/, '')}/verify/${encodeURIComponent(token)}`
}

export const cardService = {
  async getMyCard(): Promise<MyCard> {
    const { data } = await axiosInstance.get('/cards/me')
    return data
  },

  // Ne lève jamais d'exception : la page publique affiche toujours un statut.
  async verify(token: string): Promise<VerifyResult> {
    try {
      const { data } = await axiosInstance.get(`/cards/verify/${encodeURIComponent(token)}`)
      return data
    } catch (error: any) {
      const body = error?.response?.data
      if (body && typeof body === 'object' && 'status' in body) return body as VerifyResult
      if (error?.response?.status === 429) return { valid: false, status: 'rate_limited' }
      if (error?.response?.status === 404) return { valid: false, status: 'unknown' }
      return { valid: false, status: 'error' }
    }
  },

  // ---- Administration (superadmin) ----
  async list(params: { search?: string; status?: string; serviceId?: string; level?: string; page?: number }): Promise<{ items: CardListItem[]; total: number; page: number; pageSize: number }> {
    const { data } = await axiosInstance.get('/cards', { params })
    return data
  },

  async getAdmin(studentId: string): Promise<CardAdminDetail> {
    const { data } = await axiosInstance.get(`/cards/${studentId}`)
    return data
  },

  async suspend(studentId: string, reason?: string) {
    const { data } = await axiosInstance.post(`/cards/${studentId}/suspend`, { reason })
    return data
  },

  async revoke(studentId: string, reason?: string) {
    const { data } = await axiosInstance.post(`/cards/${studentId}/revoke`, { reason })
    return data
  },

  async reactivate(studentId: string) {
    const { data } = await axiosInstance.post(`/cards/${studentId}/reactivate`)
    return data
  },

  // Nouveau QR : l'ancien devient immédiatement invalide (carte perdue ou volée)
  async renew(studentId: string, reason?: string) {
    const { data } = await axiosInstance.post(`/cards/${studentId}/renew`, { reason })
    return data
  },
}
