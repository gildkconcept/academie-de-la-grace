// app/dashboard/superadmin/tableau-de-bord/page.tsx
// Tableau de bord de suivi : présence par semaine, étudiants en baisse, quiz les plus ratés, export Excel.
'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { dashboardService, DashboardData } from '@/services/dashboardService'
import { saveBlob } from '@/services/v3Service'
import {
  PageShell, FullPageSpinner, Glass, Empty, Spinner, SectionTitle, Stat, Pill, ErrorBox,
  useRequireRole, apiError, formatDate, btnGhost, btnPrimary, selectClass, GOLD,
} from '@/components/v3/ui'

const fmt = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v} %`)
const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })

export default function SuiviDashboardPage() {
  const { user, loading } = useRequireRole('superadmin')
  const [weeks, setWeeks] = useState(12)
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'load' | 'excel' | null>(null)
  const [showAll, setShowAll] = useState(false)

  const load = useCallback(async () => {
    setBusy('load')
    setError(null)
    try {
      setData(await dashboardService.get(weeks))
    } catch (e) {
      setError(apiError(e, 'Impossible de charger le tableau de bord'))
    } finally {
      setBusy(null)
    }
  }, [weeks])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  const excel = async () => {
    setBusy('excel')
    try {
      saveBlob(await dashboardService.excel(weeks), `tableau-de-bord-${new Date().toLocaleDateString('en-CA')}.xlsx`)
    } catch (e) {
      toast.error(apiError(e, 'Export Excel impossible'))
    } finally {
      setBusy(null)
    }
  }

  if (loading || !user) return <FullPageSpinner />

  const s = data?.summary
  const trend = s && s.lastWeekRate !== null && s.previousWeekRate !== null ? Math.round((s.lastWeekRate - s.previousWeekRate) * 10) / 10 : null
  const chart = (data?.weekly || []).map((w) => ({ ...w, label: shortDate(w.start), rateValue: w.rate ?? 0 }))
  const declining = showAll ? data?.declining || [] : (data?.declining || []).slice(0, 10)

  return (
    <PageShell
      title="Tableau de bord de suivi"
      subtitle={data ? `Du ${formatDate(data.period.from)} au ${formatDate(data.period.to)}` : 'Présence, décrochage et quiz'}
      backHref="/dashboard/superadmin"
      actions={
        <>
          <select className={selectClass} value={weeks} onChange={(e) => setWeeks(parseInt(e.target.value, 10))} aria-label="Période">
            <option value={8}>8 semaines</option>
            <option value={12}>12 semaines</option>
            <option value={26}>6 mois</option>
          </select>
          <button className={btnPrimary} style={{ background: GOLD }} onClick={excel} disabled={!!busy}>
            {busy === 'excel' ? <Spinner className="w-4 h-4" /> : '⬇'} <span className="hidden sm:inline">Excel</span>
          </button>
        </>
      }
    >
      {error && <ErrorBox message={error} onRetry={load} />}
      {!data && !error && <div className="flex justify-center py-16"><Spinner /></div>}

      {data && s && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Étudiants actifs" value={s.activeStudents} />
            <Stat label={`Présence sur ${data.period.weeks} semaines`} value={fmt(s.attendanceRate)} />
            <Stat
              label="Présence cette semaine"
              value={fmt(s.lastWeekRate)}
              hint={trend === null ? undefined : `${trend >= 0 ? '+' : ''}${trend} pts par rapport à la semaine dernière`}
              color={trend !== null && trend < 0 ? 'text-red-300' : 'text-white'}
            />
            <Stat label="Étudiants en baisse" value={s.decliningCount} color={s.decliningCount ? 'text-amber-200' : 'text-white'} hint="Présence en recul de 20 points ou plus" />
          </div>

          <Glass className="p-4">
            <SectionTitle>Présence par semaine</SectionTitle>
            {data.weekly.every((w) => w.total === 0) ? (
              <Empty>Aucun pointage sur la période.</Empty>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 11 }} unit="%" />
                    <Tooltip
                      contentStyle={{ background: '#0f2366', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 8, color: '#fff' }}
                      formatter={(_v: any, _n: any, p: any) => [`${fmt(p.payload.rate)} (${p.payload.attended} présents sur ${p.payload.total})`, 'Présence']}
                      labelFormatter={(l: any) => `Semaine du ${l}`}
                    />
                    <Bar dataKey="rateValue" fill={GOLD} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Glass>

          <Glass className="p-4">
            <SectionTitle right={<span className="text-white/40 text-xs">4 dernières semaines contre les 4 d&apos;avant</span>}>Étudiants en baisse</SectionTitle>
            {data.declining.length === 0 ? (
              <Empty>Aucun étudiant en baisse nette.</Empty>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-white/80">
                    <thead>
                      <tr className="text-left text-white/50 text-xs border-b border-white/10">
                        <th className="py-2 pr-3">Étudiant</th>
                        <th className="py-2 pr-3 hidden sm:table-cell">Niveau</th>
                        <th className="py-2 pr-3 hidden md:table-cell">Service</th>
                        <th className="py-2 pr-3 text-right">Avant</th>
                        <th className="py-2 pr-3 text-right">Maintenant</th>
                        <th className="py-2 text-right">Baisse</th>
                      </tr>
                    </thead>
                    <tbody>
                      {declining.map((d) => (
                        <tr key={d.studentId} className="border-b border-white/5">
                          <td className="py-2 pr-3">
                            <Link className="hover:underline" href={`/dashboard/superadmin/dossiers/${d.studentId}`}>{d.fullName}</Link>
                          </td>
                          <td className="py-2 pr-3 hidden sm:table-cell">{d.level ?? '—'}</td>
                          <td className="py-2 pr-3 hidden md:table-cell">{d.service || '—'}</td>
                          <td className="py-2 pr-3 text-right">{fmt(d.before)}</td>
                          <td className="py-2 pr-3 text-right">{fmt(d.now)}</td>
                          <td className="py-2 text-right"><Pill tone={d.drop >= 50 ? 'red' : 'amber'}>-{d.drop} pts</Pill></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.declining.length > 10 && (
                  <button className={`${btnGhost} mt-3`} onClick={() => setShowAll((v) => !v)}>
                    {showAll ? 'Voir moins' : `Voir les ${data.declining.length}`}
                  </button>
                )}
              </>
            )}
          </Glass>

          <Glass className="p-4">
            <SectionTitle right={<span className="text-white/40 text-xs">Échec = moins de {data.failThreshold} %</span>}>Quiz les plus ratés</SectionTitle>
            {data.quizzes.length === 0 ? (
              <Empty>Pas assez de résultats de quiz sur la période (3 participations minimum par quiz).</Empty>
            ) : (
              <div className="space-y-3">
                {data.quizzes.map((q) => (
                  <div key={q.quizId}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-white truncate">{q.title}{q.level !== null && <span className="text-white/40"> · niveau {q.level}</span>}</span>
                      <span className="text-white/60 text-xs whitespace-nowrap">{q.failed}/{q.attempts} échecs · moyenne {q.average} %</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 mt-1 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${q.failRate}%`, background: q.failRate >= 50 ? '#f87171' : GOLD }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Glass>

          <div className="flex items-center justify-between text-white/40 text-xs">
            <span>Calculé le {formatDate(data.generatedAt, true)} (mis à jour toutes les 5 minutes)</span>
            <button className={btnGhost} onClick={load} disabled={!!busy}>{busy === 'load' ? <Spinner className="w-4 h-4" /> : 'Actualiser'}</button>
          </div>
        </div>
      )}
    </PageShell>
  )
}
