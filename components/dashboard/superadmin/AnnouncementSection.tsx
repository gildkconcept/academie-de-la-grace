// components/dashboard/superadmin/AnnouncementSection.tsx
// Annonces de l'administration : un message envoyé à tous les étudiants, à un niveau,
// à un service ou à une filière. Il arrive dans la cloche de chaque destinataire.
'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { MegaphoneIcon, PaperAirplaneIcon, UsersIcon } from '@heroicons/react/24/outline'
import axiosInstance from '@/lib/axios'
import { studentService } from '@/services/studentService'
import { announcementService, Announcement, AnnouncementTargetType } from '@/services/announcementService'

const MAX_TITLE = 200
const MAX_MESSAGE = 2000
const LEVELS = ['1', '2', '3']

const TARGETS: { value: AnnouncementTargetType; label: string }[] = [
  { value: 'all', label: 'Tous les étudiants' },
  { value: 'level', label: 'Un niveau (promotion)' },
  { value: 'service', label: 'Un service' },
  { value: 'branch', label: 'Une filière' },
]

const inputClass = 'w-full p-2.5 bg-white/90 border border-white/30 rounded-lg text-gray-900 placeholder-gray-500 text-sm focus:outline-none focus:border-indigo-400'
const selectClass = `${inputClass} [&>option]:bg-white [&>option]:text-gray-900`

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
})

export const AnnouncementSection = () => {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [targetType, setTargetType] = useState<AnnouncementTargetType>('all')
  const [targetValue, setTargetValue] = useState('')

  const [services, setServices] = useState<{ id: string; name: string }[]>([])
  const [branches, setBranches] = useState<string[]>([])

  const [recipients, setRecipients] = useState<{ count: number; label: string } | null>(null)
  const [counting, setCounting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)

  const [history, setHistory] = useState<Announcement[]>([])
  const [historyAvailable, setHistoryAvailable] = useState(true)
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [openId, setOpenId] = useState<string | null>(null)

  const loadHistory = useCallback(async () => {
    try {
      const data = await announcementService.list()
      setHistory(data.announcements || [])
      setHistoryAvailable(data.historyAvailable !== false)
    } catch {
      setHistory([])
    } finally {
      setLoadingHistory(false)
    }
  }, [])

  useEffect(() => {
    loadHistory()
    axiosInstance.get('/services')
      .then((r) => Array.isArray(r.data) && setServices(r.data))
      .catch(() => {})
    studentService.getBranches()
      .then((b: string[]) => Array.isArray(b) && setBranches(b.filter(Boolean)))
      .catch(() => {})
  }, [loadHistory])

  const needsValue = targetType !== 'all'
  const targetReady = !needsValue || !!targetValue

  // Nombre d'étudiants visés, recalculé à chaque changement de destinataires
  useEffect(() => {
    setConfirming(false)
    if (!targetReady) { setRecipients(null); return }
    let cancelled = false
    setCounting(true)
    announcementService.countRecipients({ type: targetType, value: targetValue || undefined })
      .then((r) => { if (!cancelled) setRecipients(r) })
      .catch(() => { if (!cancelled) setRecipients(null) })
      .finally(() => { if (!cancelled) setCounting(false) })
    return () => { cancelled = true }
  }, [targetType, targetValue, targetReady])

  const changeTargetType = (t: AnnouncementTargetType) => {
    setTargetType(t)
    setTargetValue('')
  }

  const askConfirm = () => {
    if (!title.trim() || !message.trim()) { toast.error('Le titre et le message sont requis'); return }
    if (!targetReady) { toast.error('Choisissez les destinataires'); return }
    if (recipients && recipients.count === 0) { toast.error('Aucun étudiant ne correspond à ces destinataires'); return }
    setConfirming(true)
  }

  const send = async () => {
    setSending(true)
    try {
      const r = await announcementService.send(title, message, { type: targetType, value: targetValue || undefined })
      toast.success(`Annonce envoyée à ${r.recipients} étudiant(s) (${r.label})`)
      setTitle('')
      setMessage('')
      setConfirming(false)
      loadHistory()
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Erreur lors de l'envoi de l'annonce")
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6" style={{ fontFamily: "'Crimson Text', Georgia, serif" }}>
      <div>
        <h2 className="text-xl font-normal text-white flex items-center gap-2" style={{ fontFamily: "'Playfair Display', serif" }}>
          <MegaphoneIcon className="w-5 h-5 text-blue-300" /> Annonces
        </h2>
        <p className="text-sm text-white/50 mt-1">
          Le message arrive dans la cloche (🔔) de chaque étudiant visé.
        </p>
      </div>

      {/* Formulaire */}
      <div className="bg-white/[0.06] backdrop-blur-2xl border border-white/[0.1] rounded-xl p-4 sm:p-6 space-y-4">
        <div>
          <label className="block text-sm text-white/70 mb-1">Titre <span className="text-red-400">*</span></label>
          <input type="text" value={title} onChange={(e) => { setTitle(e.target.value); setConfirming(false) }}
            placeholder="Ex : Pas de cours dimanche prochain" className={inputClass} maxLength={MAX_TITLE} />
        </div>
        <div>
          <label className="block text-sm text-white/70 mb-1">Message <span className="text-red-400">*</span></label>
          <textarea value={message} onChange={(e) => { setMessage(e.target.value); setConfirming(false) }}
            placeholder="Votre message..." className={inputClass} rows={5} maxLength={MAX_MESSAGE} />
          <p className="text-xs text-white/30 mt-1">{message.length}/{MAX_MESSAGE}</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm text-white/70 mb-1">Destinataires</label>
            <select value={targetType} onChange={(e) => changeTargetType(e.target.value as AnnouncementTargetType)} className={selectClass}>
              {TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          {targetType === 'level' && (
            <div>
              <label className="block text-sm text-white/70 mb-1">Niveau</label>
              <select value={targetValue} onChange={(e) => setTargetValue(e.target.value)} className={selectClass}>
                <option value="">Choisissez un niveau</option>
                {LEVELS.map((l) => <option key={l} value={l}>Niveau {l}</option>)}
              </select>
            </div>
          )}
          {targetType === 'service' && (
            <div>
              <label className="block text-sm text-white/70 mb-1">Service</label>
              <select value={targetValue} onChange={(e) => setTargetValue(e.target.value)} className={selectClass}>
                <option value="">Choisissez un service</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
          {targetType === 'branch' && (
            <div>
              <label className="block text-sm text-white/70 mb-1">Filière</label>
              <select value={targetValue} onChange={(e) => setTargetValue(e.target.value)} className={selectClass}>
                <option value="">Choisissez une filière</option>
                {branches.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-white/[0.08]">
          <p className="text-sm text-white/60 flex items-center gap-2">
            <UsersIcon className="w-4 h-4" />
            {!targetReady ? 'Choisissez les destinataires'
              : counting ? 'Calcul des destinataires…'
              : recipients ? `${recipients.count} étudiant(s) recevront ce message`
              : 'Nombre de destinataires indisponible'}
          </p>
          {!confirming ? (
            <button onClick={askConfirm} disabled={sending}
              className="px-6 py-2 bg-white text-[#1a3a8f] rounded-lg text-sm font-bold hover:shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2">
              <PaperAirplaneIcon className="w-4 h-4" /> Envoyer l&apos;annonce
            </button>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <span className="text-sm text-amber-200">
                Envoyer à {recipients ? `${recipients.count} étudiant(s)` : 'ces destinataires'} ?
              </span>
              <div className="flex gap-2">
                <button onClick={() => setConfirming(false)} disabled={sending}
                  className="px-4 py-2 bg-white/10 text-white/70 rounded-lg text-sm hover:bg-white/20 transition-colors">Annuler</button>
                <button onClick={send} disabled={sending}
                  className="px-5 py-2 bg-amber-400 text-[#1a2a6f] rounded-lg text-sm font-bold hover:shadow-lg transition-all disabled:opacity-50">
                  {sending ? 'Envoi…' : 'Oui, envoyer'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Historique */}
      <div>
        <h3 className="text-lg font-normal text-white mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>Annonces envoyées</h3>
        {loadingHistory ? (
          <div className="flex justify-center py-8">
            <div className="w-6 h-6 border-2 border-white/80 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : !historyAvailable ? (
          <p className="text-sm text-white/40 bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
            L&apos;historique s&apos;affichera ici une fois la mise à jour de la base faite. L&apos;envoi fonctionne déjà.
          </p>
        ) : history.length === 0 ? (
          <p className="text-sm text-white/40 bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">Aucune annonce envoyée pour le moment.</p>
        ) : (
          <div className="space-y-2">
            {history.map((a) => (
              <button key={a.id} onClick={() => setOpenId(openId === a.id ? null : a.id)}
                className="w-full text-left bg-white/[0.05] hover:bg-white/[0.08] border border-white/[0.08] rounded-xl p-4 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1">
                  <p className="text-white font-semibold">{a.title}</p>
                  <p className="text-xs text-white/40 shrink-0">{formatDate(a.created_at)}</p>
                </div>
                <p className={`text-sm text-white/60 mt-1 whitespace-pre-line ${openId === a.id ? '' : 'line-clamp-2'}`}>{a.message}</p>
                <p className="text-xs text-blue-200/70 mt-2">
                  {a.target_label || 'Tous les étudiants'} · {a.recipients_count} destinataire(s)
                  {a.sent_by_name ? ` · par ${a.sent_by_name}` : ''}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
