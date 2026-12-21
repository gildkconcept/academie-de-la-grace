// app/dashboard/superadmin/alerts/page.tsx — alertes d'absentéisme et de décrochage (phase 3)
'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { alertService, StudentAlert } from '@/services/v3Service'
import {
  PageShell, FullPageSpinner, Glass, Pill, Empty, ErrorBox, Pagination, Spinner, SectionTitle,
  useRequireRole, apiError, formatDate, btnGhost, btnPrimary, selectClass, inputClass, GOLD,
} from '@/components/v3/ui'
import { SearchInput, ServiceSelect, LevelSelect } from '@/components/v3/Filters'
import { SettingsForm, ALERT_FIELDS } from '@/components/v3/SettingsForm'
import { RelancePanel, RelanceQueue, RelanceBadge, useRelanceTemplates, RelanceTemplates } from '@/components/alerts/Relance'

const STATUS: Record<string, { label: string; tone: string }> = {
  open: { label: 'Ouverte', tone: 'red' },
  in_progress: { label: 'En cours', tone: 'amber' },
  resolved: { label: 'Résolue', tone: 'green' },
}

export default function AlertsPage() {
  const { user, loading } = useRequireRole('superadmin')
  const [status, setStatus] = useState('')
  const [kind, setKind] = useState('')
  const [severity, setSeverity] = useState('')
  const [serviceId, setServiceId] = useState('all')
  const [level, setLevel] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Awaited<ReturnType<typeof alertService.list>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showQueue, setShowQueue] = useState(false)
  const templates = useRelanceTemplates()

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      setData(await alertService.list({ status: status || undefined, kind: kind || undefined, severity: severity || undefined, serviceId, level, search, page }))
    } catch (e) {
      setError(apiError(e, 'Impossible de charger les alertes.'))
    } finally {
      setBusy(false)
    }
  }, [status, kind, severity, serviceId, level, search, page])

  useEffect(() => {
    if (user) load()
  }, [user, load])
  useEffect(() => setPage(1), [status, kind, severity, serviceId, level, search])

  const run = async () => {
    setRunning(true)
    try {
      const r = await alertService.run()
      if (r.skipped) toast.info("L'analyse automatique est désactivée dans les réglages")
      else toast.success(`${r.analyzed} étudiants analysés · ${r.created} nouvelle(s) alerte(s) · ${r.escalated} renforcée(s)`)
      load()
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setRunning(false)
    }
  }

  if (loading || !user) return <FullPageSpinner />
  const c = data?.counts || {}
  return (
    <PageShell
      title="🚨 Alertes de décrochage"
      subtitle={`${c.open || 0} ouverte(s) · ${c.in_progress || 0} en cours · ${c.resolved || 0} résolue(s)`}
      backHref="/dashboard/superadmin"
      actions={
        <>
          <button className={btnGhost} onClick={() => setShowSettings(!showSettings)}>⚙️ Seuils et messages</button>
          <button className={btnGhost} onClick={() => setShowQueue(true)} disabled={!data?.items.length}>📲 Relancer la liste</button>
          <button className={btnPrimary} style={{ background: GOLD }} onClick={run} disabled={running}>{running ? 'Analyse…' : 'Analyser maintenant'}</button>
        </>
      }
    >
      {showSettings && (
        <Glass className="p-4 mb-4">
          <SectionTitle>Seuils de détection et messages de relance</SectionTitle>
          <SettingsForm section="alerts" fields={ALERT_FIELDS} />
        </Glass>
      )}

      <Glass className="p-3 mb-4 flex flex-col sm:flex-row flex-wrap gap-2 sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Nom de l'étudiant…" />
        <select className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">À traiter (ouvertes + en cours)</option>
          <option value="open">Ouvertes</option>
          <option value="in_progress">En cours</option>
          <option value="resolved">Résolues</option>
          <option value="all">Toutes</option>
        </select>
        <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Tous les types</option>
          <option value="consecutive_absences">Absences consécutives</option>
          <option value="low_attendance">Taux de présence faible</option>
          <option value="low_grades">Résultats faibles</option>
        </select>
        <select className={selectClass} value={severity} onChange={(e) => setSeverity(e.target.value)}>
          <option value="">Toutes gravités</option>
          <option value="critical">Critiques</option>
          <option value="warning">Avertissements</option>
        </select>
        <ServiceSelect value={serviceId} onChange={setServiceId} />
        <LevelSelect value={level} onChange={setLevel} />
        {busy && <Spinner className="ml-auto" />}
      </Glass>

      <div className="grid lg:grid-cols-[1fr_minmax(0,420px)] gap-4 items-start">
        <div>
          {error ? <ErrorBox message={error} onRetry={load} /> : !data ? null : data.items.length === 0 ? (
            <Glass><Empty>Aucune alerte 🎉</Empty></Glass>
          ) : (
            <div className="space-y-2">
              {data.items.map((a) => (
                <button key={a.id} onClick={() => setSelected(a.id)} className="w-full text-left">
                  <Glass className={`p-3 hover:bg-white/[0.1] ${selected === a.id ? 'ring-1 ring-white/30' : ''}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={a.severity === 'critical' ? 'red' : 'amber'}>{a.severity === 'critical' ? 'Critique' : 'Attention'}</Pill>
                      <Pill tone={STATUS[a.status]?.tone}>{STATUS[a.status]?.label}</Pill>
                      <span className="text-white">{a.student.fullName}</span>
                      <span className="text-white/40 text-xs">{a.student.serviceName || ''} · niveau {a.student.level ?? '—'}</span>
                      <RelanceBadge alert={a} />
                    </div>
                    <p className="text-white/80 text-sm mt-1">{a.kindLabel} : {a.reason}</p>
                    <p className="text-white/40 text-xs mt-0.5">Détectée le {formatDate(a.createdAt)}{a.lastAbsenceDate ? ` · dernière absence ${formatDate(a.lastAbsenceDate)}` : ''}</p>
                  </Glass>
                </button>
              ))}
            </div>
          )}
          {data && <Pagination page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
        </div>
        <div className="lg:sticky lg:top-24">
          {selected ? <AlertDetail id={selected} onChanged={load} templates={templates} /> : (
            <Glass className="p-6 hidden lg:block"><Empty>Choisissez une alerte pour la suivre</Empty></Glass>
          )}
        </div>
      </div>
      {showQueue && data && <RelanceQueue items={data.items} templates={templates} onClose={() => { setShowQueue(false); load() }} onSent={() => {}} />}
    </PageShell>
  )
}

function AlertDetail({ id, onChanged, templates }: { id: string; onChanged: () => void; templates: RelanceTemplates }) {
  const [alert, setAlert] = useState<StudentAlert | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setAlert(null)
    alertService.get(id).then(setAlert).catch((e) => toast.error(apiError(e)))
  }, [id])

  const setStatus = async (s: StudentAlert['status']) => {
    setBusy(true)
    try {
      setAlert(await alertService.setStatus(id, s))
      onChanged()
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setBusy(false)
    }
  }
  const addNote = async () => {
    if (!note.trim()) return
    setBusy(true)
    try {
      setAlert(await alertService.addNote(id, note))
      setNote('')
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setBusy(false)
    }
  }

  if (!alert) return <Glass className="p-6 flex justify-center"><Spinner /></Glass>
  return (
    <Glass className="p-4 space-y-3">
      <SectionTitle right={<Link className="text-xs text-white/60 hover:text-white" href={`/dashboard/superadmin/dossiers/${alert.student.id}`}>Voir le dossier →</Link>}>
        {alert.student.fullName}
      </SectionTitle>
      <p className="text-white/80 text-sm">{alert.kindLabel} : {alert.reason}</p>
      <div className="grid grid-cols-2 gap-2 text-xs text-white/70">
        <div className="bg-white/[0.04] rounded-lg p-2">Absences : <b className="text-white">{alert.absencesCount}</b></div>
        <div className="bg-white/[0.04] rounded-lg p-2">Consécutives : <b className="text-white">{alert.consecutiveAbsences}</b></div>
        <div className="bg-white/[0.04] rounded-lg p-2">Présence : <b className="text-white">{alert.attendanceRate !== null ? `${alert.attendanceRate} %` : '—'}</b></div>
        <div className="bg-white/[0.04] rounded-lg p-2">Moyenne : <b className="text-white">{alert.gradeAverage !== null ? `${alert.gradeAverage} %` : '—'}</b></div>
      </div>
      <RelancePanel alert={alert} templates={templates} onSent={(a) => { setAlert(a); onChanged() }} />
      <div className="flex flex-wrap gap-2">
        {alert.status !== 'in_progress' && <button disabled={busy} className={btnGhost} onClick={() => setStatus('in_progress')}>Prendre en charge</button>}
        {alert.status !== 'resolved' && <button disabled={busy} className={btnGhost} onClick={() => setStatus('resolved')}>✅ Marquer résolue</button>}
        {alert.status === 'resolved' && <button disabled={busy} className={btnGhost} onClick={() => setStatus('open')}>Rouvrir</button>}
      </div>
      <div>
        <p className="text-white/60 text-sm mb-1">Observations et actions</p>
        <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {(alert.notes || []).length === 0 && <li className="text-white/40 text-xs">Aucune observation</li>}
          {(alert.notes || []).map((n) => (
            <li key={n.id} className="bg-white/[0.04] rounded-lg p-2 text-sm text-white/85">
              {n.note}
              <span className="block text-white/40 text-[11px] mt-0.5">{n.author_name || 'Administrateur'} · {formatDate(n.created_at, true)}</span>
            </li>
          ))}
        </ul>
        <div className="flex gap-2 mt-2">
          <input className={inputClass} placeholder="Ex. appelé le 12/12, rendez-vous fixé…" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNote()} />
          <button disabled={busy || !note.trim()} className={btnGhost} onClick={addNote}>Ajouter</button>
        </div>
      </div>
    </Glass>
  )
}
