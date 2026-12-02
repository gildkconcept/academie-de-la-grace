// app/dashboard/superadmin/dossiers/page.tsx — recherche des dossiers étudiants (phase 1)
'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { dossierService, DossierListItem } from '@/services/dossierService'
import { PageShell, FullPageSpinner, Glass, Pill, Empty, ErrorBox, Pagination, Spinner, useRequireRole, apiError, GOLD } from '@/components/v3/ui'
import { SearchInput, ServiceSelect, LevelSelect } from '@/components/v3/Filters'

export default function DossiersPage() {
  const { user, loading } = useRequireRole('superadmin')
  const [search, setSearch] = useState('')
  const [serviceId, setServiceId] = useState('all')
  const [level, setLevel] = useState('all')
  const [difficulty, setDifficulty] = useState(false)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{ items: DossierListItem[]; total: number; pageSize: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      setData(await dossierService.search({ search, serviceId, level, difficulty, page }))
    } catch (e) {
      setError(apiError(e, 'Impossible de charger les dossiers.'))
    } finally {
      setBusy(false)
    }
  }, [search, serviceId, level, difficulty, page])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  useEffect(() => setPage(1), [search, serviceId, level, difficulty])

  if (loading || !user) return <FullPageSpinner />
  return (
    <PageShell title="📁 Dossiers étudiants" subtitle={data ? `${data.total} étudiant(s)` : undefined} backHref="/dashboard/superadmin">
      <Glass className="p-3 mb-4 flex flex-col sm:flex-row flex-wrap gap-2 sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Nom, identifiant ou téléphone…" />
        <ServiceSelect value={serviceId} onChange={setServiceId} />
        <LevelSelect value={level} onChange={setLevel} />
        <label className="flex items-center gap-2 text-sm text-white/80 px-1">
          <input type="checkbox" checked={difficulty} onChange={(e) => setDifficulty(e.target.checked)} />
          En difficulté seulement
        </label>
        {busy && <Spinner className="ml-auto" />}
      </Glass>

      {error ? (
        <ErrorBox message={error} onRetry={load} />
      ) : !data ? null : data.items.length === 0 ? (
        <Glass><Empty>Aucun étudiant ne correspond à la recherche</Empty></Glass>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.items.map((s) => (
            <Link key={s.id} href={`/dashboard/superadmin/dossiers/${s.id}`}>
              <Glass className="p-3 hover:bg-white/[0.1] transition-colors h-full">
                <div className="flex gap-3 items-center">
                  <div className="w-11 h-11 rounded-full overflow-hidden bg-white/10 flex items-center justify-center text-white/60 shrink-0">
                    {s.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.photoUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      s.fullName.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-white truncate">{s.fullName}</p>
                    <p className="text-white/50 text-xs truncate">
                      {s.matricule && <span style={{ color: GOLD }}>{s.matricule} · </span>}
                      {s.serviceName || 'Sans service'} · niveau {s.level ?? '—'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <Pill tone={s.attendanceRate === null ? 'gray' : s.attendanceRate >= 60 ? 'green' : 'red'}>Présence {s.attendanceRate !== null ? `${s.attendanceRate} %` : '—'}</Pill>
                  <Pill tone={s.average === null ? 'gray' : s.average >= 50 ? 'blue' : 'red'}>Moyenne {s.average !== null ? `${s.average} %` : '—'}</Pill>
                  {s.inDifficulty && <Pill tone="amber">En difficulté</Pill>}
                </div>
              </Glass>
            </Link>
          ))}
        </div>
      )}
      {data && <Pagination page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </PageShell>
  )
}
