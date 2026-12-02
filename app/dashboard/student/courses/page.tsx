// app/dashboard/student/courses/page.tsx — « Cours dispensés » côté étudiant (phase 4)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { courseService, StudentCourse } from '@/services/v3Service'
import { PageShell, FullPageSpinner, Glass, Empty, ErrorBox, SectionTitle, useRequireRole, apiError, formatDate, selectClass, Pill } from '@/components/v3/ui'

export default function StudentCoursesPage() {
  const { user, loading } = useRequireRole('student')
  const [year, setYear] = useState('')
  const [data, setData] = useState<{ items: StudentCourse[]; upcoming: StudentCourse[]; academicYears: string[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setData(await courseService.mine(year || undefined))
    } catch (e) {
      setError(apiError(e, 'Impossible de charger vos cours.'))
    }
  }, [year])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  if (loading || !user || (!data && !error)) return <FullPageSpinner />
  const hour = (c: StudentCourse) => (c.startsAt ? ` à ${new Date(c.startsAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '')
  return (
    <PageShell title="📖 Cours dispensés" subtitle="Les cours de votre niveau et de votre service" backHref="/dashboard/student" maxWidth="max-w-4xl">
      {error ? <ErrorBox message={error} onRetry={load} /> : data && (
        <div className="space-y-4">
          {data.upcoming.length > 0 && (
            <Glass className="p-4">
              <SectionTitle>📅 À venir</SectionTitle>
              <div className="space-y-2">
                {data.upcoming.map((c) => (
                  <div key={c.id} className="p-3 bg-blue-500/10 border border-blue-400/20 rounded-lg">
                    <p className="text-white">{c.title}</p>
                    <p className="text-white/50 text-xs">{formatDate(c.date)}{hour(c)}{c.teacher ? ` · ${c.teacher}` : ''}</p>
                  </div>
                ))}
              </div>
            </Glass>
          )}
          <Glass className="p-4">
            <SectionTitle
              right={
                data.academicYears.length > 1 && (
                  <select className={selectClass} value={year} onChange={(e) => setYear(e.target.value)}>
                    <option value="">Toutes les années</option>
                    {data.academicYears.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                )
              }
            >
              Cours suivis
            </SectionTitle>
            {data.items.length === 0 ? <Empty>Aucun cours enregistré pour le moment</Empty> : (
              <ol className="relative border-l border-white/15 ml-2 space-y-3">
                {data.items.map((c) => (
                  <li key={c.id} className="ml-4">
                    <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-[#e0b84a]" />
                    <p className="text-white">{c.title}</p>
                    <p className="text-white/50 text-xs">
                      {formatDate(c.date)}{hour(c)}{c.teacher ? ` · ${c.teacher}` : ''}
                      {c.documentTitle ? ` · 📄 ${c.documentTitle}` : ''}
                    </p>
                    {c.level !== null && <Pill tone="gray">Niveau {c.level}</Pill>}
                  </li>
                ))}
              </ol>
            )}
          </Glass>
        </div>
      )}
    </PageShell>
  )
}
