// components/v3/ui.tsx
// Briques d'interface communes aux pages de la version 3.0 (même style que le reste du site).
'use client'

import { ReactNode, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { useAuth } from '@/hooks/useAuth'

export const GOLD = '#e0b84a'

// Redirige si l'utilisateur n'a pas le bon rôle ; renvoie l'utilisateur quand tout est prêt
export function useRequireRole(role: 'student' | 'superadmin') {
  const { user, loading, logout } = useAuth()
  const router = useRouter()
  useEffect(() => {
    if (loading) return
    if (!user) router.push('/login')
    else if (user.role !== role) router.push(user.role === 'superadmin' ? '/dashboard/superadmin' : '/dashboard/student')
  }, [user, loading, role, router])
  return { user: user && user.role === role ? user : null, loading, logout }
}

export function FullPageSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #0a1a5a 0%, #0f2d82 50%, #0a1e64 100%)' }}>
      <div className="w-10 h-10 border-2 border-white border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

export function Spinner({ className = '' }: { className?: string }) {
  return <div className={`w-6 h-6 border-2 border-white/80 border-t-transparent rounded-full animate-spin ${className}`} />
}

export function PageShell({
  title,
  subtitle,
  backHref,
  actions,
  children,
  maxWidth = 'max-w-7xl',
}: {
  title: string
  subtitle?: string
  backHref: string
  actions?: ReactNode
  children: ReactNode
  maxWidth?: string
}) {
  return (
    <div className="min-h-screen relative" style={{ fontFamily: "'Crimson Text', Georgia, serif" }}>
      <div className="fixed inset-0 bg-cover bg-center z-0" style={{ backgroundImage: "url('/ok.png')" }} />
      <div className="fixed inset-0 z-10" style={{ background: 'linear-gradient(135deg, rgba(8,20,90,0.94) 0%, rgba(15,45,130,0.9) 40%, rgba(10,30,100,0.92) 70%, rgba(4,12,65,0.96) 100%)' }} />
      <div className="relative z-30 pb-16">
        <div className="bg-[rgba(5,15,70,0.6)] backdrop-blur-2xl border-b border-white/[0.08] sticky top-0 z-40">
          <div className={`${maxWidth} mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-4 flex items-center gap-3`}>
            <Link href={backHref} className="p-2 hover:bg-white/10 rounded-lg shrink-0" aria-label="Retour">
              <ArrowLeftIcon className="w-5 h-5 text-white/60" />
            </Link>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-2xl font-normal text-white truncate" style={{ fontFamily: "'Playfair Display', serif" }}>{title}</h1>
              {subtitle && <p className="text-white/50 text-xs sm:text-sm truncate">{subtitle}</p>}
            </div>
            {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
          </div>
        </div>
        <div className={`${maxWidth} mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6`}>{children}</div>
      </div>
    </div>
  )
}

export function Glass({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bg-white/[0.06] backdrop-blur-2xl border border-white/[0.1] rounded-xl ${className}`}>{children}</div>
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 mb-3">
      <h2 className="text-base sm:text-lg text-white font-normal" style={{ fontFamily: "'Playfair Display', serif" }}>{children}</h2>
      {right}
    </div>
  )
}

export function Stat({ label, value, hint, color = 'text-white' }: { label: string; value: ReactNode; hint?: string; color?: string }) {
  return (
    <Glass className="p-3 sm:p-4">
      <p className="text-white/50 text-[11px] sm:text-xs">{label}</p>
      <p className={`text-xl sm:text-2xl font-bold mt-0.5 ${color}`} style={{ fontFamily: "'Playfair Display', serif" }}>{value}</p>
      {hint && <p className="text-white/40 text-[11px] mt-0.5">{hint}</p>}
    </Glass>
  )
}

const PILL: Record<string, string> = {
  green: 'bg-green-500/20 text-green-300',
  red: 'bg-red-500/20 text-red-300',
  amber: 'bg-amber-500/20 text-amber-200',
  blue: 'bg-blue-500/20 text-blue-200',
  gray: 'bg-white/10 text-white/70',
  purple: 'bg-purple-500/20 text-purple-200',
}
export function Pill({ children, tone = 'gray' }: { children: ReactNode; tone?: keyof typeof PILL | string }) {
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${PILL[tone] || PILL.gray}`}>{children}</span>
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-white/40 text-center py-8 text-sm">{children}</p>
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Glass className="p-5 text-center">
      <p className="text-white/80 text-sm">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 px-4 py-2 rounded-lg text-sm text-white bg-white/10 hover:bg-white/20">Réessayer</button>
      )}
    </Glass>
  )
}

export const inputClass = 'w-full bg-white/[0.07] border border-white/[0.15] rounded-lg px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none focus:border-white/40'
export const selectClass = 'bg-[#0f2366] border border-white/[0.15] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white/40'
export const btnPrimary = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-[#0b1a5c] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed'
export const btnGhost = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm text-white bg-white/10 hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed'
export const btnDanger = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm text-red-200 bg-red-500/20 hover:bg-red-500/30 disabled:opacity-50 disabled:cursor-not-allowed'

export function apiError(error: any, fallback = 'Une erreur est survenue'): string {
  return error?.response?.data?.error || (error?.message && !String(error.message).startsWith('Request failed') ? error.message : fallback)
}

export function formatDate(iso?: string | null, withTime = false): string {
  if (!iso) return '—'
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  if (isNaN(d.getTime())) return '—'
  return withTime
    ? d.toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-center gap-3 mt-4 text-sm text-white/70">
      <button className={btnGhost} disabled={page <= 1} onClick={() => onChange(page - 1)}>Précédent</button>
      <span>Page {page} / {pages}</span>
      <button className={btnGhost} disabled={page >= pages} onClick={() => onChange(page + 1)}>Suivant</button>
    </div>
  )
}

// Liste des services (filtres)
export type ServiceOption = { id: string; name: string }
