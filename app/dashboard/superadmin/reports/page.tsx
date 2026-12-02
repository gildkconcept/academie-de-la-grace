// app/dashboard/superadmin/reports/page.tsx — rapports pour les responsables (phase 5)
'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { reportV3Service, Report, saveBlob } from '@/services/v3Service'
import { downloadReportPdf } from '@/lib/reportPdf'
import {
  PageShell, FullPageSpinner, Glass, Empty, Spinner, SectionTitle, Stat,
  useRequireRole, apiError, formatDate, btnGhost, btnPrimary, selectClass, GOLD,
} from '@/components/v3/ui'
import { ServiceSelect, LevelSelect } from '@/components/v3/Filters'

const TYPE_ICONS: Record<string, string> = { students: '👥', attendance: '✅', pedagogy: '📚', admin: '🗂️' }

function currentAcademicYear() {
  const d = new Date()
  const y = d.getMonth() + 1 >= 9 ? d.getFullYear() : d.getFullYear() - 1
  return `${y}-${y + 1}`
}
function monthStart() {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('en-CA')
}

export default function ReportsPage() {
  const { user, loading } = useRequireRole('superadmin')
  const [types, setTypes] = useState<Record<string, string>>({})
  const [type, setType] = useState('attendance')
  const [periodMode, setPeriodMode] = useState<'dates' | 'year'>('dates')
  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(new Date().toLocaleDateString('en-CA'))
  const [academicYear, setAcademicYear] = useState(currentAcademicYear())
  const [serviceId, setServiceId] = useState('all')
  const [level, setLevel] = useState('all')
  const [method, setMethod] = useState('')
  const [report, setReport] = useState<Report | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [generated, setGenerated] = useState<Awaited<ReturnType<typeof reportV3Service.generated>> | null>(null)

  useEffect(() => {
    if (!user) return
    reportV3Service.types().then(setTypes).catch(() => setTypes({ students: 'Étudiants', attendance: 'Présences', pedagogy: 'Pédagogie', admin: 'Administration' }))
    reportV3Service.generated().then(setGenerated).catch(() => undefined)
  }, [user])

  const params = () => ({
    ...(periodMode === 'year' ? { academicYear } : { from, to }),
    serviceId: serviceId === 'all' ? undefined : serviceId,
    level: level === 'all' ? undefined : level,
    method: method || undefined,
  })

  const build = async () => {
    setBusy('build')
    try {
      setReport(await reportV3Service.build(type, params()))
    } catch (e) {
      toast.error(apiError(e, 'Impossible de générer le rapport'))
    } finally {
      setBusy(null)
    }
  }
  const excel = async () => {
    setBusy('excel')
    try {
      saveBlob(await reportV3Service.excel(type, params()), `${type}-${periodMode === 'year' ? academicYear : `${from}_${to}`}.xlsx`)
    } catch (e) {
      toast.error(apiError(e, 'Export Excel impossible'))
    } finally {
      setBusy(null)
    }
  }
  const pdf = async (r: Report | null = report) => {
    if (!r) return
    setBusy('pdf')
    try {
      await downloadReportPdf(r)
    } catch {
      toast.error('Export PDF impossible')
    } finally {
      setBusy(null)
    }
  }
  const openGenerated = async (id: number) => {
    setBusy(`g${id}`)
    try {
      const g = await reportV3Service.getGenerated(id)
      const first = g.data[type] || Object.values(g.data)[0]
      if (first) setReport(first)
      toast.success(`Rapport ${g.title} ouvert`)
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setBusy(null)
    }
  }

  if (loading || !user) return <FullPageSpinner />
  return (
    <PageShell title="📊 Rapports" subtitle="Étudiants, présences, pédagogie, administration · PDF et Excel" backHref="/dashboard/superadmin">
      <Glass className="p-4 mb-4">
        <div className="flex flex-wrap gap-2 mb-3">
          {Object.entries(types).map(([k, label]) => (
            <button key={k} onClick={() => { setType(k); setReport(null) }} className={`px-3 py-2 rounded-lg text-sm ${type === k ? 'bg-white text-[#0b1a5c] font-semibold' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}>
              {TYPE_ICONS[k] || '📄'} {label}
            </button>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row flex-wrap gap-2 sm:items-center">
          <select className={selectClass} value={periodMode} onChange={(e) => setPeriodMode(e.target.value as 'dates' | 'year')}>
            <option value="dates">Entre deux dates</option>
            <option value="year">Année académique</option>
          </select>
          {periodMode === 'dates' ? (
            <>
              <input type="date" className={selectClass} value={from} onChange={(e) => setFrom(e.target.value)} />
              <input type="date" className={selectClass} value={to} onChange={(e) => setTo(e.target.value)} />
            </>
          ) : (
            <input className={selectClass} value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="2026-2027" />
          )}
          <ServiceSelect value={serviceId} onChange={setServiceId} />
          <LevelSelect value={level} onChange={setLevel} />
          {type === 'attendance' && (
            <select className={selectClass} value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="">Toutes méthodes</option>
              <option value="CODE">Code</option>
              <option value="QR_SCAN">Scan de carte</option>
              <option value="MANUEL">Manuel</option>
              <option value="AUTO">Automatique</option>
            </select>
          )}
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          <button className={btnPrimary} style={{ background: GOLD }} onClick={build} disabled={!!busy}>{busy === 'build' ? 'Calcul…' : 'Afficher le rapport'}</button>
          <button className={btnGhost} onClick={() => pdf()} disabled={!!busy || !report}>⬇️ PDF</button>
          <button className={btnGhost} onClick={excel} disabled={!!busy}>{busy === 'excel' ? 'Export…' : '⬇️ Excel'}</button>
          {busy && <Spinner />}
        </div>
      </Glass>

      {report && (
        <div className="space-y-4 mb-6">
          <div>
            <h2 className="text-white text-xl" style={{ fontFamily: "'Playfair Display', serif" }}>{report.title}</h2>
            <p className="text-white/50 text-xs">Du {formatDate(report.period.from)} au {formatDate(report.period.to)}{report.filters.length ? ` · ${report.filters.join(' · ')}` : ''}</p>
          </div>
          {report.sections.map((s, i) => (
            <Glass key={i} className="p-4">
              <SectionTitle>{s.title}</SectionTitle>
              {s.kpis && s.kpis.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
                  {s.kpis.map((k, j) => <Stat key={j} label={k.label} value={k.value ?? '—'} />)}
                </div>
              )}
              {(s.tables || []).map((t, j) => (
                <div key={j} className="mb-3">
                  <p className="text-white/70 text-sm mb-1">{t.title}</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-white/85">
                      <thead>
                        <tr>{t.columns.map((c) => <th key={c} className="text-left text-white/50 font-normal text-xs px-2 py-1 border-b border-white/10 whitespace-nowrap">{c}</th>)}</tr>
                      </thead>
                      <tbody>
                        {t.rows.length === 0 ? (
                          <tr><td colSpan={t.columns.length} className="px-2 py-3 text-white/40 text-center">Aucune donnée</td></tr>
                        ) : t.rows.slice(0, 200).map((r, k) => (
                          <tr key={k} className="border-b border-white/[0.05]">{r.map((c, m) => <td key={m} className="px-2 py-1 whitespace-nowrap">{c ?? '—'}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                    {t.rows.length > 200 && <p className="text-white/40 text-xs mt-1">200 premières lignes affichées · toutes les lignes sont dans les exports PDF et Excel</p>}
                  </div>
                </div>
              ))}
            </Glass>
          ))}
        </div>
      )}

      <Glass className="p-4">
        <SectionTitle>Rapports automatiques (hebdomadaires et mensuels)</SectionTitle>
        {!generated ? <Spinner /> : generated.items.length === 0 ? <Empty>Le premier rapport automatique sera généré en début de semaine prochaine</Empty> : (
          <div className="divide-y divide-white/[0.06]">
            {generated.items.map((g) => (
              <div key={g.id} className="py-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-white flex-1 min-w-[12rem]">{g.title}</span>
                <span className="text-white/40 text-xs">{formatDate(g.period_from)} → {formatDate(g.period_to)}</span>
                <button className={btnGhost} disabled={!!busy} onClick={() => openGenerated(g.id)}>Ouvrir</button>
                <button
                  className={btnGhost}
                  disabled={!!busy}
                  onClick={async () => {
                    try {
                      saveBlob(await reportV3Service.generatedExcel(g.id, type), `${type}-${g.period_key}.xlsx`)
                    } catch (e) {
                      toast.error(apiError(e))
                    }
                  }}
                >
                  Excel ({types[type] || type})
                </button>
              </div>
            ))}
          </div>
        )}
      </Glass>
    </PageShell>
  )
}
