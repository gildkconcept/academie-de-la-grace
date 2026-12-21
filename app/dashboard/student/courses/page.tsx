// app/dashboard/student/courses/page.tsx — « Cours dispensés » côté étudiant (phase 4)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { courseService, StudentCourse } from '@/services/v3Service'
import { PageShell, FullPageSpinner, Glass, Empty, ErrorBox, SectionTitle, useRequireRole, apiError, formatDate, selectClass, Pill, btnPrimary, btnGhost, GOLD } from '@/components/v3/ui'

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
                  <div key={c.id} className="p-3 bg-blue-500/10 border border-blue-400/20 rounded-lg flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-white">{c.title}</p>
                      <p className="text-white/50 text-xs">{formatDate(c.date)}{hour(c)}{c.teacher ? ` · ${c.teacher}` : ''}</p>
                    </div>
                    {c.registration && <RegistrationAction course={c} onChange={load} />}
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

// Inscription en un clic ; liste d'attente automatique quand il n'y a plus de place
function RegistrationAction({ course, onChange }: { course: StudentCourse; onChange: () => void }) {
  const r = course.registration!
  const [busy, setBusy] = useState(false)

  const register = async () => {
    setBusy(true)
    try {
      const res = await courseService.register(course.id)
      if (res.status === 'registered') toast.success('Vous êtes inscrit à ce cours')
      else toast.info(`Le cours est complet : vous êtes n° ${res.waitlistPosition ?? '?'} sur la liste d'attente. Vous serez prévenu si une place se libère.`)
      onChange()
    } catch (e) {
      toast.error(apiError(e, "Impossible de vous inscrire pour l'instant."))
    } finally {
      setBusy(false)
    }
  }
  const unregister = async () => {
    const msg = r.myStatus === 'waitlist' ? "Quitter la liste d'attente de ce cours ?" : 'Annuler votre inscription ? Votre place sera donnée à la personne suivante.'
    if (!window.confirm(msg)) return
    setBusy(true)
    try {
      await courseService.unregister(course.id)
      toast.success(r.myStatus === 'waitlist' ? "Vous avez quitté la liste d'attente" : 'Inscription annulée')
      onChange()
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setBusy(false)
    }
  }

  const places = r.capacity === null ? null : r.spotsLeft === 0 ? 'Complet' : `${r.spotsLeft} place${r.spotsLeft! > 1 ? 's' : ''} restante${r.spotsLeft! > 1 ? 's' : ''}`

  if (r.myStatus === 'registered') {
    return (
      <div className="flex items-center gap-2 shrink-0">
        <Pill tone="green">✓ Inscrit</Pill>
        {r.open && <button className={btnGhost} disabled={busy} onClick={unregister}>Se désinscrire</button>}
      </div>
    )
  }
  if (r.myStatus === 'waitlist') {
    return (
      <div className="flex items-center gap-2 shrink-0">
        <Pill tone="amber">Liste d'attente · n° {r.myPosition}</Pill>
        {r.open && <button className={btnGhost} disabled={busy} onClick={unregister}>Quitter</button>}
      </div>
    )
  }
  if (!r.open) return <Pill tone="gray">Inscriptions fermées</Pill>
  return (
    <div className="flex items-center gap-2 shrink-0">
      {places && <span className={`text-xs ${r.spotsLeft === 0 ? 'text-amber-200' : 'text-white/60'}`}>{places}</span>}
      <button className={btnPrimary} style={{ background: GOLD }} disabled={busy} onClick={register}>
        {busy ? '…' : r.spotsLeft === 0 ? "Liste d'attente" : "S'inscrire"}
      </button>
    </div>
  )
}
