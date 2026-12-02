// app/dashboard/superadmin/monitoring/page.tsx — centre de surveillance technique + journal des modifications (phase 7)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { monitoringService, MonitoringOverview, AuditEntry, SystemEvent } from '@/services/v3Service'
import {
  PageShell, FullPageSpinner, Glass, Pill, Empty, ErrorBox, Pagination, Spinner, SectionTitle, Stat,
  useRequireRole, apiError, formatDate, btnGhost, inputClass,
} from '@/components/v3/ui'

const OVERALL = {
  ok: { label: 'Tout fonctionne', tone: 'green', icon: '🟢' },
  degraded: { label: 'Fonctionnement dégradé', tone: 'amber', icon: '🟠' },
  down: { label: 'Panne', tone: 'red', icon: '🔴' },
} as const
const SEVERITY_TONE: Record<string, string> = { info: 'blue', warning: 'amber', error: 'red', critical: 'red' }
const EVENT_LABEL: Record<string, string> = {
  server_error: 'Erreur serveur',
  job_failure: 'Tâche automatique en échec',
  db_down: 'Base de données injoignable',
  service_down: 'Service indisponible',
  error_spike: "Pic d'erreurs",
  slow: 'Lenteur',
  backup: 'Sauvegarde',
}
const JOB_LABEL: Record<string, string> = {
  mark_absents: 'Marquage des absents',
  online_cleanup: 'Nettoyage des connectés',
  secure_card_tokens: 'Sécurisation des cartes',
  health_probe: 'Test de santé',
  dropout_alerts: 'Alertes de décrochage',
  reminders: 'Rappels push',
  scheduled_reports: 'Rapports automatiques',
  housekeeping: 'Ménage',
  db_backup: 'Sauvegarde de la base',
}

function uptime(s: number) {
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  return d ? `${d} j ${h} h` : h ? `${h} h ${m} min` : `${m} min`
}

export default function MonitoringPage() {
  const { user, loading } = useRequireRole('superadmin')
  const [tab, setTab] = useState<'health' | 'events' | 'audit' | 'backups'>('health')

  if (loading || !user) return <FullPageSpinner />
  return (
    <PageShell title="🛰️ Surveillance technique" subtitle="Santé du site, erreurs, sauvegardes, journal des modifications" backHref="/dashboard/superadmin">
      <div className="flex gap-1 overflow-x-auto pb-1 mb-4">
        {[
          ['health', 'État du système'],
          ['events', 'Incidents'],
          ['audit', 'Journal des modifications'],
          ['backups', 'Sauvegardes'],
        ].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id as typeof tab)} className={`px-4 py-2 rounded-lg text-sm whitespace-nowrap ${tab === id ? 'bg-white text-[#0b1a5c] font-semibold' : 'bg-white/10 text-white/70 hover:bg-white/20'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'health' && <Health />}
      {tab === 'events' && <Events />}
      {tab === 'audit' && <Audit />}
      {tab === 'backups' && <Backups />}
    </PageShell>
  )
}

function Health() {
  const [data, setData] = useState<MonitoringOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    try {
      setData(await monitoringService.overview())
      setError(null)
    } catch (e) {
      setError(apiError(e, 'Le serveur ne répond pas.'))
    }
  }, [])
  useEffect(() => {
    load()
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 60000)
    return () => clearInterval(t)
  }, [load])

  if (error) return <ErrorBox message={error} onRetry={load} />
  if (!data) return <Spinner />
  const o = OVERALL[data.overall] || OVERALL.degraded
  const maxReq = Math.max(1, ...data.series.map((s) => s.requests))
  return (
    <div className="space-y-4">
      <Glass className="p-4 flex flex-wrap items-center gap-3">
        <span className="text-2xl">{o.icon}</span>
        <div className="flex-1">
          <p className="text-white text-lg">{o.label}</p>
          <p className="text-white/50 text-xs">Serveur démarré depuis {uptime(data.uptimeSeconds)} · {data.last15min.processes || 1} processus actif(s) · mis à jour chaque minute</p>
        </div>
        <button className={btnGhost} onClick={load}>Actualiser</button>
      </Glass>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label="Requêtes (15 min)" value={data.last15min.requests} />
        <Stat label="Temps de réponse moyen" value={`${data.last15min.avgMs} ms`} color={data.last15min.avgMs > 1500 ? 'text-amber-300' : 'text-white'} />
        <Stat label="Erreurs serveur (15 min)" value={data.last15min.status5xx} color={data.last15min.status5xx ? 'text-red-300' : 'text-green-300'} />
        <Stat label="Connexions refusées (15 min)" value={data.last15min.authFailures} />
        <Stat label="Incidents (24 h)" value={data.errors24h} color={data.errors24h ? 'text-amber-300' : 'text-green-300'} />
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Glass className="p-4">
          <SectionTitle>Services</SectionTitle>
          <div className="space-y-2">
            {data.services.map((s) => (
              <div key={s.name} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-white/85">{s.name}</span>
                <span className="flex items-center gap-2">
                  {s.ms !== undefined && s.ms > 0 && <span className="text-white/40 text-xs">{s.ms} ms</span>}
                  {s.configured === false ? <Pill>Non configuré</Pill> : <Pill tone={s.ok ? 'green' : 'red'}>{s.ok ? 'OK' : 'En panne'}</Pill>}
                </span>
              </div>
            ))}
          </div>
        </Glass>
        <Glass className="p-4">
          <SectionTitle>Activité (requêtes par minute)</SectionTitle>
          {data.series.length === 0 ? <Empty>Pas encore de mesures</Empty> : (
            <div className="flex items-end gap-1 h-32">
              {data.series.map((s) => (
                <div key={s.minute} className="flex-1 flex flex-col justify-end" title={`${s.minute.slice(11)} · ${s.requests} requêtes · ${s.avgMs} ms · ${s.errors} erreur(s)`}>
                  <div className={`${s.errors ? 'bg-red-400/70' : 'bg-blue-300/60'} rounded-t`} style={{ height: `${Math.max(3, (s.requests / maxReq) * 100)}%` }} />
                </div>
              ))}
            </div>
          )}
        </Glass>
      </div>
      <Glass className="p-4">
        <SectionTitle>Tâches automatiques</SectionTitle>
        {data.jobs.length === 0 ? <Empty>Aucune tâche enregistrée</Empty> : (
          <div className="divide-y divide-white/[0.06]">
            {data.jobs.map((j) => (
              <div key={j.job} className="py-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-white/85 flex-1 min-w-[10rem]">{JOB_LABEL[j.job] || j.job}</span>
                <span className="text-white/40 text-xs">{j.everyMinutes ? `toutes les ${j.everyMinutes} min · ` : ''}dernier passage {formatDate(j.lastRunAt, true)}</span>
                <Pill tone={j.consecutiveFailures ? 'red' : 'green'}>{j.consecutiveFailures ? `${j.consecutiveFailures} échec(s)` : 'OK'}</Pill>
                {j.error && <span className="w-full text-red-200/70 text-xs">{j.error}</span>}
              </div>
            ))}
          </div>
        )}
      </Glass>
    </div>
  )
}

function EventRow({ e }: { e: SystemEvent }) {
  return (
    <div className="py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={SEVERITY_TONE[e.severity] || 'gray'}>{e.severity}</Pill>
        <span className="text-white/85">{EVENT_LABEL[e.type] || e.type}</span>
        {e.service && <span className="text-white/40 text-xs">{e.service}</span>}
        <span className="text-white/40 text-xs ml-auto">{formatDate(e.created_at, true)}</span>
      </div>
      {e.message && <p className="text-white/60 text-xs mt-0.5 break-words">{e.message}</p>}
    </div>
  )
}

function Events() {
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Awaited<ReturnType<typeof monitoringService.events>> | null>(null)
  useEffect(() => {
    monitoringService.events({ page }).then(setData).catch(() => setData({ items: [], total: 0, page: 1, pageSize: 50 }))
  }, [page])
  if (!data) return <Spinner />
  return (
    <Glass className="p-4">
      {data.items.length === 0 ? <Empty>Aucun incident 👍</Empty> : <div className="divide-y divide-white/[0.06]">{data.items.map((e) => <EventRow key={e.id} e={e} />)}</div>}
      <Pagination page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
    </Glass>
  )
}

function Audit() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [data, setData] = useState<{ items: AuditEntry[]; total: number; pageSize: number } | null>(null)
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      monitoringService.audit({ page, search: search || undefined, from: from || undefined, to: to || undefined }).then(setData).catch(() => setData({ items: [], total: 0, pageSize: 50 }))
    }, 300)
    return () => clearTimeout(t)
  }, [page, search, from, to])
  useEffect(() => setPage(1), [search, from, to])

  return (
    <div className="space-y-3">
      <Glass className="p-3 flex flex-col sm:flex-row gap-2">
        <input className={`${inputClass} sm:max-w-xs`} placeholder="Action ou nom (ex. card, Gildas)…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <input type="date" className={`${inputClass} sm:max-w-[11rem]`} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" className={`${inputClass} sm:max-w-[11rem]`} value={to} onChange={(e) => setTo(e.target.value)} />
      </Glass>
      <Glass className="p-4">
        {!data ? <Spinner /> : data.items.length === 0 ? <Empty>Aucune modification enregistrée</Empty> : (
          <div className="divide-y divide-white/[0.06]">
            {data.items.map((a) => (
              <div key={a.id} className="py-2 text-sm">
                <button className="w-full text-left" onClick={() => setOpen(open === a.id ? null : a.id)}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-white/40 text-xs w-36">{formatDate(a.created_at, true)}</span>
                    <span className="text-white/90">{a.actor_name || a.actor_role || 'Système'}</span>
                    <Pill tone="blue">{a.action}</Pill>
                    {a.summary && <span className="text-white/60 text-xs">{a.summary}</span>}
                    {a.status && a.status >= 400 && <Pill tone="red">{a.status}</Pill>}
                  </div>
                </button>
                {open === a.id && (
                  <pre className="mt-2 text-[11px] text-white/70 bg-black/20 rounded-lg p-2 overflow-x-auto whitespace-pre-wrap break-all">
                    {JSON.stringify({ entité: a.entity, id: a.entity_id, requête: a.method && `${a.method} ${a.path}`, changements: a.changes }, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
        {data && <Pagination page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
      </Glass>
    </div>
  )
}

function Backups() {
  const [items, setItems] = useState<Awaited<ReturnType<typeof monitoringService.backups>>['items'] | null>(null)
  useEffect(() => {
    monitoringService.backups().then((r) => setItems(r.items)).catch(() => setItems([]))
  }, [])
  if (!items) return <Spinner />
  return (
    <Glass className="p-4">
      <SectionTitle>Sauvegardes de la base (chaque nuit vers 2 h)</SectionTitle>
      {items.length === 0 ? (
        <Empty>Aucune sauvegarde enregistrée. Vérifiez que SUPABASE_DB_URL est renseigné sur le serveur et que pg_dump est installé.</Empty>
      ) : (
        <div className="divide-y divide-white/[0.06]">
          {items.map((b, i) => (
            <div key={i} className="py-2 flex flex-wrap items-center gap-2 text-sm">
              <Pill tone={b.severity === 'info' ? 'green' : 'red'}>{b.severity === 'info' ? 'Réussie' : 'Échec'}</Pill>
              <span className="text-white/85">{b.message}</span>
              <span className="text-white/40 text-xs ml-auto">{formatDate(b.created_at, true)}</span>
            </div>
          ))}
        </div>
      )}
    </Glass>
  )
}
