// app/dashboard/superadmin/cards/page.tsx — gestion des cartes étudiantes (phase 2)
'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import QRCode from 'qrcode'
import { toast } from 'sonner'
import { cardService, getVerifyUrl, CardListItem, CardAdminDetail } from '@/services/cardService'
import { StudentIdCard } from '@/components/StudentIdCard'
import { downloadStudentCardPdf } from '@/lib/studentCardPdf'
import {
  PageShell, FullPageSpinner, Glass, Pill, Empty, ErrorBox, Pagination, Spinner, SectionTitle,
  useRequireRole, apiError, formatDate, btnGhost, btnDanger, btnPrimary, selectClass, inputClass, GOLD,
} from '@/components/v3/ui'
import { SearchInput, ServiceSelect, LevelSelect } from '@/components/v3/Filters'

const STATUS: Record<string, { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'green' },
  suspended: { label: 'Suspendue', tone: 'amber' },
  revoked: { label: 'Révoquée', tone: 'red' },
}
const EVENT_LABEL: Record<string, string> = {
  created: 'Carte créée',
  suspended: 'Carte suspendue',
  reactivated: 'Carte réactivée',
  revoked: 'Carte révoquée',
  renewed: 'Nouveau QR code (carte remplacée)',
}

function CardsInner() {
  const { user, loading } = useRequireRole('superadmin')
  const params = useSearchParams()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [serviceId, setServiceId] = useState('all')
  const [level, setLevel] = useState('all')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{ items: CardListItem[]; total: number; pageSize: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(params.get('student'))

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      setData(await cardService.list({ search, status: status === 'all' ? undefined : status, serviceId, level, page }))
    } catch (e) {
      setError(apiError(e, 'Impossible de charger les cartes.'))
    } finally {
      setBusy(false)
    }
  }, [search, status, serviceId, level, page])

  useEffect(() => {
    if (user) load()
  }, [user, load])
  useEffect(() => setPage(1), [search, status, serviceId, level])

  if (loading || !user) return <FullPageSpinner />
  return (
    <PageShell
      title="🪪 Cartes étudiantes"
      subtitle={data ? `${data.total} étudiant(s)` : undefined}
      backHref="/dashboard/superadmin"
      actions={<Link href="/dashboard/superadmin/scan" className={btnGhost}>📷 Scanner</Link>}
    >
      <Glass className="p-3 mb-4 flex flex-col sm:flex-row flex-wrap gap-2 sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Nom ou matricule (AG-000123)…" />
        <select className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Tous les statuts</option>
          <option value="active">Actives</option>
          <option value="suspended">Suspendues</option>
          <option value="revoked">Révoquées</option>
        </select>
        <ServiceSelect value={serviceId} onChange={setServiceId} />
        <LevelSelect value={level} onChange={setLevel} />
        {busy && <Spinner className="ml-auto" />}
      </Glass>

      <div className="grid lg:grid-cols-[1fr_minmax(0,460px)] gap-4 items-start">
        <div>
          {error ? (
            <ErrorBox message={error} onRetry={load} />
          ) : !data ? null : data.items.length === 0 ? (
            <Glass><Empty>Aucune carte</Empty></Glass>
          ) : (
            <Glass className="divide-y divide-white/[0.06]">
              {data.items.map((s) => {
                const st = s.card ? STATUS[s.card.status] : null
                return (
                  <button
                    key={s.studentId}
                    onClick={() => setSelected(s.studentId)}
                    className={`w-full text-left flex items-center gap-3 p-3 hover:bg-white/[0.06] ${selected === s.studentId ? 'bg-white/[0.08]' : ''}`}
                  >
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-white/10 flex items-center justify-center text-white/60 shrink-0">
                      {s.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.photoUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      ) : (
                        s.fullName.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-white truncate">{s.fullName}</p>
                      <p className="text-white/50 text-xs truncate">{s.serviceName || 'Sans service'} · niveau {s.level ?? '—'}</p>
                    </div>
                    <div className="text-right shrink-0">
                      {s.card ? (
                        <>
                          <p className="text-xs font-semibold" style={{ color: GOLD }}>{s.card.cardNumber}</p>
                          {st && <Pill tone={st.tone}>{st.label}</Pill>}
                        </>
                      ) : (
                        <Pill>Pas de carte</Pill>
                      )}
                    </div>
                  </button>
                )
              })}
            </Glass>
          )}
          {data && <Pagination page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
        </div>
        <div className="lg:sticky lg:top-24">
          {selected ? <CardDetail studentId={selected} onChanged={load} onClose={() => setSelected(null)} /> : (
            <Glass className="p-6 hidden lg:block"><Empty>Choisissez un étudiant pour voir et gérer sa carte</Empty></Glass>
          )}
        </div>
      </div>
    </PageShell>
  )
}

function CardDetail({ studentId, onChanged, onClose }: { studentId: string; onChanged: () => void; onClose: () => void }) {
  const [detail, setDetail] = useState<CardAdminDetail | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [acting, setActing] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const d = await cardService.getAdmin(studentId)
      setDetail(d)
      setQr(d.card.verifyToken ? await QRCode.toDataURL(getVerifyUrl(d.card.verifyToken), { errorCorrectionLevel: 'M', margin: 1, width: 600 }) : null)
    } catch (e) {
      setError(apiError(e, 'Impossible de charger la carte.'))
    }
  }, [studentId])

  useEffect(() => {
    setDetail(null)
    setReason('')
    load()
  }, [load])

  const act = async (action: 'suspend' | 'reactivate' | 'revoke' | 'renew') => {
    const confirmText: Record<string, string> = {
      suspend: 'Suspendre cette carte ? Elle ne pourra plus servir à pointer.',
      revoke: 'Révoquer définitivement cette carte ? Pour en redonner une, utilisez « Nouveau QR ».',
      renew: "Générer un nouveau QR code ? L'ancienne carte (perdue ou volée) deviendra immédiatement invalide.",
      reactivate: 'Réactiver cette carte ?',
    }
    if (!window.confirm(confirmText[action])) return
    setActing(true)
    try {
      if (action === 'suspend') await cardService.suspend(studentId, reason || undefined)
      if (action === 'revoke') await cardService.revoke(studentId, reason || undefined)
      if (action === 'renew') await cardService.renew(studentId, reason || undefined)
      if (action === 'reactivate') await cardService.reactivate(studentId)
      toast.success('Carte mise à jour')
      setReason('')
      await load()
      onChanged()
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setActing(false)
    }
  }

  const download = async () => {
    if (!detail?.card.verifyToken || !qr) return
    try {
      await downloadStudentCardPdf(detail, getVerifyUrl(detail.card.verifyToken), qr)
    } catch {
      toast.error('Impossible de générer le PDF')
    }
  }

  if (error) return <ErrorBox message={error} onRetry={load} />
  if (!detail) return <Glass className="p-6 flex justify-center"><Spinner /></Glass>
  const st = detail.card.status
  return (
    <Glass className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <SectionTitle>{detail.student.fullName}</SectionTitle>
        <button onClick={onClose} className="text-white/50 hover:text-white text-sm lg:hidden">Fermer</button>
      </div>
      <StudentIdCard card={detail.card} student={detail.student} qrDataUrl={qr} />
      <div className="flex flex-wrap gap-2 text-xs text-white/60">
        <span>Émise le {formatDate(detail.card.issuedAt)}</span>
        {detail.card.renewedAt && <span>· remplacée le {formatDate(detail.card.renewedAt)}</span>}
        {detail.card.suspendedReason && st === 'suspended' && <span>· motif : {detail.card.suspendedReason}</span>}
        {detail.card.revokedReason && st === 'revoked' && <span>· motif : {detail.card.revokedReason}</span>}
      </div>
      <input className={inputClass} placeholder="Motif (facultatif) : perte, vol, sanction…" value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {st === 'active' && <button disabled={acting} onClick={() => act('suspend')} className={btnGhost}>⏸️ Suspendre</button>}
        {st !== 'active' && <button disabled={acting} onClick={() => act('reactivate')} className={btnGhost}>▶️ Réactiver</button>}
        <button disabled={acting} onClick={() => act('renew')} className={btnGhost}>🔄 Nouveau QR</button>
        {st !== 'revoked' && <button disabled={acting} onClick={() => act('revoke')} className={btnDanger}>⛔ Révoquer</button>}
        {st === 'active' && qr && <button onClick={download} className={btnPrimary} style={{ background: GOLD }}>⬇️ PDF</button>}
        <Link href={`/dashboard/superadmin/dossiers/${studentId}`} className={btnGhost}>📁 Dossier</Link>
      </div>
      <div>
        <p className="text-white/60 text-sm mb-2">Historique de la carte</p>
        {detail.events.length === 0 ? <p className="text-white/40 text-xs">Aucun événement</p> : (
          <ul className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {detail.events.map((e) => (
              <li key={e.id} className="text-xs text-white/70 bg-white/[0.04] rounded-lg p-2">
                <span className="text-white/90">{EVENT_LABEL[e.action] || e.action}</span> · {formatDate(e.created_at, true)}
                {e.actor_name ? ` · par ${e.actor_name}` : e.actor_role === 'system' ? ' · automatique' : ''}
                {e.reason ? ` · ${e.reason}` : ''}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Glass>
  )
}

export default function CardsPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <CardsInner />
    </Suspense>
  )
}
