// app/dashboard/superadmin/certificates/page.tsx — attestations et certificats (phase 6)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { certificateService, Certificate, CertificateCriteria } from '@/services/v3Service'
import { downloadCertificatePdf } from '@/lib/certificatePdf'
import { dossierService, DossierListItem } from '@/services/dossierService'
import {
  PageShell, FullPageSpinner, Glass, Pill, Empty, ErrorBox, Pagination, Spinner, SectionTitle,
  useRequireRole, apiError, formatDate, btnGhost, btnPrimary, btnDanger, selectClass, inputClass, GOLD,
} from '@/components/v3/ui'
import { SearchInput, LevelSelect } from '@/components/v3/Filters'
import { SettingsForm } from '@/components/v3/SettingsForm'

const STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: 'À valider', tone: 'amber' },
  issued: { label: 'Délivré', tone: 'green' },
  revoked: { label: 'Révoqué', tone: 'red' },
  rejected: { label: 'Refusé', tone: 'gray' },
}

export default function CertificatesAdminPage() {
  const { user, loading } = useRequireRole('superadmin')
  const [status, setStatus] = useState('all')
  const [level, setLevel] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Awaited<ReturnType<typeof certificateService.list>> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [showSettings, setShowSettings] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setData(await certificateService.list({ status, level, search, page }))
    } catch (e) {
      setError(apiError(e, 'Impossible de charger les certificats.'))
    }
  }, [status, level, search, page])
  useEffect(() => {
    if (user) load()
  }, [user, load])
  useEffect(() => setPage(1), [status, level, search])

  const act = async (c: Certificate, action: 'approve' | 'reject' | 'revoke' | 'pdf') => {
    let reason: string | undefined
    if (action === 'reject' || action === 'revoke') {
      const r = window.prompt(action === 'revoke' ? 'Motif de la révocation :' : 'Motif du refus (facultatif) :')
      if (r === null) return
      reason = r
    }
    setBusy(c.id)
    try {
      if (action === 'approve') await certificateService.approve(c.id)
      if (action === 'reject') await certificateService.reject(c.id, reason)
      if (action === 'revoke') await certificateService.revoke(c.id, reason)
      if (action === 'pdf') await downloadCertificatePdf(await certificateService.get(c.id))
      if (action !== 'pdf') {
        toast.success('Certificat mis à jour')
        load()
      }
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setBusy(null)
    }
  }

  if (loading || !user) return <FullPageSpinner />
  const counts = data?.counts || {}
  return (
    <PageShell
      title="🎓 Attestations et certificats"
      subtitle={`${counts.pending || 0} à valider · ${counts.issued || 0} délivré(s) · ${counts.revoked || 0} révoqué(s)`}
      backHref="/dashboard/superadmin"
      actions={
        <>
          <button className={btnGhost} onClick={() => setShowSettings(!showSettings)}>⚙️ Règles</button>
          <button className={btnPrimary} style={{ background: GOLD }} onClick={() => setCreating(true)}>+ Délivrer</button>
        </>
      }
    >
      {showSettings && (
        <Glass className="p-4 mb-4">
          <SectionTitle>Règles de délivrance</SectionTitle>
          <SettingsForm
            section="certificates"
            fields={[
              { key: 'autoOnPromotion', label: "Préparer automatiquement une attestation quand un étudiant passe au niveau suivant" },
              { key: 'requireApproval', label: 'Les attestations automatiques doivent être validées par un superadmin avant délivrance' },
              { key: 'minAttendanceRate', label: 'Taux de présence minimal sur le niveau (%)', type: 'number' },
              { key: 'minQuizAverage', label: 'Moyenne minimale aux évaluations du niveau (%)', type: 'number' },
              { key: 'programTitle', label: 'Intitulé de la formation', type: 'text' },
              { key: 'signatoryName', label: 'Nom du signataire', type: 'text' },
              { key: 'signatoryTitle', label: 'Fonction du signataire', type: 'text' },
            ]}
          />
        </Glass>
      )}
      {creating && <CreateCertificate onClose={() => setCreating(false)} onCreated={() => { setCreating(false); load() }} />}

      <Glass className="p-3 mb-4 flex flex-col sm:flex-row flex-wrap gap-2 sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Nom de l'étudiant ou numéro AG-CERT…" />
        <select className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Tous</option>
          <option value="pending">À valider</option>
          <option value="issued">Délivrés</option>
          <option value="revoked">Révoqués</option>
          <option value="rejected">Refusés</option>
        </select>
        <LevelSelect value={level} onChange={setLevel} />
      </Glass>

      {error ? <ErrorBox message={error} onRetry={load} /> : !data ? <Spinner /> : data.items.length === 0 ? (
        <Glass><Empty>Aucun certificat</Empty></Glass>
      ) : (
        <Glass className="divide-y divide-white/[0.06]">
          {data.items.map((c) => (
            <div key={c.id} className="p-3 flex flex-col md:flex-row md:items-center gap-2">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-white">{c.student.fullName}</span>
                  <Pill tone={STATUS[c.status]?.tone}>{STATUS[c.status]?.label}</Pill>
                  <span className="text-white/40 text-xs">{c.number}</span>
                </div>
                <p className="text-white/60 text-xs">
                  {c.kindLabel} · {c.programTitle}{c.level !== null ? ` · niveau ${c.level}` : ''}{c.academicYear ? ` · ${c.academicYear}` : ''}
                  {c.issuedAt ? ` · délivré le ${formatDate(c.issuedAt)}` : ` · créé le ${formatDate(c.createdAt)}`}
                </p>
                {c.criteria?.checks && (
                  <p className="text-white/40 text-[11px] mt-0.5">
                    {c.criteria.checks.map((k: any) => `${k.ok ? '✔' : '✘'} ${k.label} (${k.value})`).join(' · ')}
                  </p>
                )}
                {c.revokedReason && <p className="text-red-200/70 text-[11px]">Motif : {c.revokedReason}</p>}
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {c.status === 'pending' && <button disabled={busy === c.id} className={btnPrimary} style={{ background: GOLD }} onClick={() => act(c, 'approve')}>Valider</button>}
                {c.status === 'pending' && <button disabled={busy === c.id} className={btnGhost} onClick={() => act(c, 'reject')}>Refuser</button>}
                {c.status === 'issued' && <button disabled={busy === c.id} className={btnGhost} onClick={() => act(c, 'pdf')}>⬇️ PDF</button>}
                {c.status === 'issued' && <button disabled={busy === c.id} className={btnDanger} onClick={() => act(c, 'revoke')}>Révoquer</button>}
              </div>
            </div>
          ))}
        </Glass>
      )}
      {data && <Pagination page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </PageShell>
  )
}

function CreateCertificate({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<DossierListItem[]>([])
  const [student, setStudent] = useState<DossierListItem | null>(null)
  const [level, setLevel] = useState('')
  const [kind, setKind] = useState('attestation')
  const [programTitle, setProgramTitle] = useState('')
  const [criteria, setCriteria] = useState<CertificateCriteria | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (search.trim().length < 2) {
      setResults([])
      return
    }
    const t = setTimeout(() => dossierService.search({ search, page: 1 }).then((r) => setResults(r.items.slice(0, 8))).catch(() => undefined), 300)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    if (!student) return
    setCriteria(null)
    certificateService.criteria(student.id, level ? Number(level) : undefined).then(setCriteria).catch((e) => toast.error(apiError(e)))
  }, [student, level])

  const create = async (force = false) => {
    if (!student) return
    setSaving(true)
    try {
      await certificateService.create({ studentId: student.id, level: level ? Number(level) : undefined, kind, programTitle: programTitle || undefined, force })
      toast.success('Document délivré')
      onCreated()
    } catch (e: any) {
      if (e?.response?.status === 422 && window.confirm("Les conditions ne sont pas remplies. Délivrer quand même (décision de l'administration) ?")) {
        setSaving(false)
        return create(true)
      }
      toast.error(apiError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Glass className="p-4 mb-4">
      <SectionTitle right={<button className="text-white/50 hover:text-white text-sm" onClick={onClose}>Fermer</button>}>Délivrer une attestation</SectionTitle>
      {!student ? (
        <div>
          <input className={inputClass} placeholder="Rechercher l'étudiant (nom, identifiant, téléphone)…" value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
          <div className="mt-2 space-y-1">
            {results.map((s) => (
              <button key={s.id} className="w-full text-left p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-sm text-white/85" onClick={() => { setStudent(s); setLevel(String(s.level ?? '')) }}>
                {s.fullName} <span className="text-white/40 text-xs">· {s.serviceName || ''} · niveau {s.level ?? '—'} {s.matricule ? `· ${s.matricule}` : ''}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-white">{student.fullName} <button className="text-white/50 text-xs ml-2 hover:text-white" onClick={() => setStudent(null)}>changer</button></p>
          <div className="grid sm:grid-cols-3 gap-3">
            <label>
              <span className="block text-xs text-white/60 mb-1">Niveau validé</span>
              <LevelSelect value={level || 'all'} onChange={(v) => setLevel(v === 'all' ? '' : v)} allLabel="Niveau actuel" />
            </label>
            <label>
              <span className="block text-xs text-white/60 mb-1">Type</span>
              <select className={`${selectClass} w-full`} value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="attestation">Attestation</option>
                <option value="certificate">Certificat</option>
              </select>
            </label>
            <label>
              <span className="block text-xs text-white/60 mb-1">Intitulé (facultatif)</span>
              <input className={inputClass} value={programTitle} onChange={(e) => setProgramTitle(e.target.value)} placeholder="Par défaut : réglages" />
            </label>
          </div>
          <div className="bg-white/[0.04] rounded-lg p-3 text-sm">
            {!criteria ? <Spinner /> : (
              <>
                <p className={criteria.eligible ? 'text-green-300' : 'text-amber-200'}>{criteria.eligible ? 'Conditions remplies' : 'Conditions non remplies'}</p>
                <ul className="text-white/70 text-xs mt-1 space-y-0.5">
                  {criteria.checks.map((k) => <li key={k.label}>{k.ok ? '✔' : '✘'} {k.label} : {k.value}</li>)}
                </ul>
              </>
            )}
          </div>
          <button className={btnPrimary} style={{ background: GOLD }} disabled={saving} onClick={() => create(false)}>{saving ? 'Délivrance…' : 'Délivrer'}</button>
        </div>
      )}
    </Glass>
  )
}
