// app/dashboard/superadmin/courses/page.tsx — Pédagogie → Cours dispensés (phase 4)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { courseService, TaughtCourse, CourseRegistrant } from '@/services/v3Service'
import {
  PageShell, FullPageSpinner, Glass, Pill, Empty, ErrorBox, Pagination, Spinner, SectionTitle,
  useRequireRole, apiError, formatDate, btnGhost, btnPrimary, btnDanger, selectClass, inputClass, GOLD,
} from '@/components/v3/ui'
import { SearchInput, ServiceSelect, LevelSelect } from '@/components/v3/Filters'

const STATUS: Record<string, { label: string; tone: string }> = {
  planned: { label: 'Planifié', tone: 'blue' },
  done: { label: 'Dispensé', tone: 'green' },
  cancelled: { label: 'Annulé', tone: 'red' },
}
const today = () => new Date().toISOString().slice(0, 10)
const EMPTY = { title: '', date: today(), time: '', status: 'done', level: 'all', serviceId: 'all', teacher: '', notes: '', documentId: '', registrationEnabled: false, capacity: '' }

export default function CoursesAdminPage() {
  const { user, loading } = useRequireRole('superadmin')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [serviceId, setServiceId] = useState('all')
  const [level, setLevel] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{ items: TaughtCourse[]; total: number; pageSize: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<TaughtCourse | 'new' | null>(null)
  const [viewing, setViewing] = useState<TaughtCourse | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      setData(await courseService.list({ search, status: status || undefined, serviceId, level, from: from || undefined, to: to || undefined, page }))
    } catch (e) {
      setError(apiError(e, 'Impossible de charger les cours.'))
    } finally {
      setBusy(false)
    }
  }, [search, status, serviceId, level, from, to, page])

  useEffect(() => {
    if (user) load()
  }, [user, load])
  useEffect(() => setPage(1), [search, status, serviceId, level, from, to])

  const remove = async (c: TaughtCourse) => {
    if (!window.confirm(`Supprimer le cours « ${c.title} » du ${formatDate(c.date)} ?`)) return
    try {
      await courseService.remove(c.id)
      toast.success('Cours supprimé')
      load()
    } catch (e) {
      toast.error(apiError(e))
    }
  }

  if (loading || !user) return <FullPageSpinner />
  return (
    <PageShell
      title="📖 Cours dispensés"
      subtitle="Pédagogie · ce qui a été enseigné, par date, niveau et service"
      backHref="/dashboard/superadmin"
      actions={<button className={btnPrimary} style={{ background: GOLD }} onClick={() => setEditing('new')}>+ Ajouter</button>}
    >
      {viewing && <RegistrationsPanel course={viewing} onClose={() => setViewing(null)} onChanged={load} />}
      {editing && <CourseForm course={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}

      <Glass className="p-3 mb-4 flex flex-col sm:flex-row flex-wrap gap-2 sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Intitulé du cours…" />
        <select className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tous les statuts</option>
          <option value="done">Dispensés</option>
          <option value="planned">Planifiés</option>
          <option value="cancelled">Annulés</option>
        </select>
        <ServiceSelect value={serviceId} onChange={setServiceId} />
        <LevelSelect value={level} onChange={setLevel} />
        <input type="date" className={selectClass} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Du" />
        <input type="date" className={selectClass} value={to} onChange={(e) => setTo(e.target.value)} aria-label="Au" />
        {busy && <Spinner className="ml-auto" />}
      </Glass>

      {error ? <ErrorBox message={error} onRetry={load} /> : !data ? null : data.items.length === 0 ? (
        <Glass><Empty>Aucun cours enregistré pour ces filtres</Empty></Glass>
      ) : (
        <Glass className="divide-y divide-white/[0.06]">
          {data.items.map((c) => (
            <div key={c.id} className="p-3 flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="w-28 text-white/80 text-sm shrink-0">
                {formatDate(c.date)}
                {c.startsAt && <span className="block text-white/40 text-xs">{new Date(c.startsAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white">{c.title}</p>
                <p className="text-white/50 text-xs">
                  {c.level !== null ? `Niveau ${c.level}` : 'Tous niveaux'} · {c.serviceName || 'Tous services'}
                  {c.teacher ? ` · ${c.teacher}` : ''}
                  {c.documentTitle ? ` · 📄 ${c.documentTitle}` : ''}
                </p>
                {c.notes && <p className="text-white/40 text-xs mt-0.5">{c.notes}</p>}
                {c.registrationEnabled && (
                  <p className="text-xs mt-0.5" style={{ color: GOLD }}>
                    Inscrits : {c.registrations?.registered ?? 0}{c.capacity ? ` / ${c.capacity}` : ''}
                    {(c.registrations?.waitlist ?? 0) > 0 ? ` · ${c.registrations!.waitlist} en liste d'attente` : ''}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Pill tone={STATUS[c.status]?.tone}>{STATUS[c.status]?.label}</Pill>
                {c.registrationEnabled && <button className={btnGhost} onClick={() => setViewing(c)}>Inscrits</button>}
                <button className={btnGhost} onClick={() => setEditing(c)}>Modifier</button>
                <button className={btnDanger} onClick={() => remove(c)}>Suppr.</button>
              </div>
            </div>
          ))}
        </Glass>
      )}
      {data && <Pagination page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </PageShell>
  )
}

function CourseForm({ course, onClose, onSaved }: { course: TaughtCourse | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(() =>
    course
      ? {
          title: course.title,
          date: course.date,
          time: course.startsAt ? new Date(course.startsAt).toTimeString().slice(0, 5) : '',
          status: course.status,
          level: course.level === null ? 'all' : String(course.level),
          serviceId: course.serviceId || 'all',
          teacher: course.teacher || '',
          notes: course.notes || '',
          documentId: course.documentId || '',
          registrationEnabled: !!course.registrationEnabled,
          capacity: course.capacity ? String(course.capacity) : '',
        }
      : { ...EMPTY }
  )
  const [suggest, setSuggest] = useState<{ documents: { id: string; title: string; level: number | null }[]; titles: string[] }>({ documents: [], titles: [] })
  const [saving, setSaving] = useState(false)
  const set = (k: string, v: string | boolean) => setF((p) => ({ ...p, [k]: v }))

  useEffect(() => {
    const t = setTimeout(() => {
      courseService.suggestions(f.title).then(setSuggest).catch(() => undefined)
    }, 300)
    return () => clearTimeout(t)
  }, [f.title])

  const save = async () => {
    setSaving(true)
    try {
      const payload: any = {
        title: f.title,
        date: f.date,
        startsAt: f.time ? new Date(`${f.date}T${f.time}:00`).toISOString() : null,
        status: f.status,
        level: f.level,
        serviceId: f.serviceId,
        teacher: f.teacher,
        notes: f.notes,
        documentId: f.documentId || null,
        registrationEnabled: f.status === 'planned' ? f.registrationEnabled : course?.registrationEnabled ?? false,
        capacity: f.capacity.trim() === '' ? null : Number(f.capacity),
      }
      if (course) await courseService.update(course.id, payload)
      else await courseService.create(payload)
      toast.success(f.status === 'planned' && f.time ? 'Cours planifié : les étudiants recevront un rappel' : 'Cours enregistré')
      onSaved()
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Glass className="p-4 mb-4">
      <SectionTitle right={<button className="text-white/50 hover:text-white text-sm" onClick={onClose}>Fermer</button>}>
        {course ? 'Modifier le cours' : 'Nouveau cours'}
      </SectionTitle>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="sm:col-span-2">
          <span className="block text-xs text-white/60 mb-1">Intitulé du cours *</span>
          <input className={inputClass} list="course-titles" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex. Les épîtres de Paul — introduction" />
          <datalist id="course-titles">
            {suggest.titles.map((t) => <option key={t} value={t} />)}
            {suggest.documents.map((d) => <option key={d.id} value={d.title} />)}
          </datalist>
        </label>
        <label>
          <span className="block text-xs text-white/60 mb-1">Date *</span>
          <input type="date" className={inputClass} value={f.date} onChange={(e) => set('date', e.target.value)} />
        </label>
        <label>
          <span className="block text-xs text-white/60 mb-1">Heure (pour les rappels)</span>
          <input type="time" className={inputClass} value={f.time} onChange={(e) => set('time', e.target.value)} />
        </label>
        <label>
          <span className="block text-xs text-white/60 mb-1">Statut</span>
          <select className={`${selectClass} w-full`} value={f.status} onChange={(e) => set('status', e.target.value)}>
            <option value="done">Dispensé</option>
            <option value="planned">Planifié (à venir)</option>
            <option value="cancelled">Annulé</option>
          </select>
        </label>
        <label>
          <span className="block text-xs text-white/60 mb-1">Niveau</span>
          <LevelSelect value={f.level} onChange={(v) => set('level', v)} />
        </label>
        <label>
          <span className="block text-xs text-white/60 mb-1">Service</span>
          <ServiceSelect value={f.serviceId} onChange={(v) => set('serviceId', v)} />
        </label>
        <label>
          <span className="block text-xs text-white/60 mb-1">Enseignant</span>
          <input className={inputClass} value={f.teacher} onChange={(e) => set('teacher', e.target.value)} />
        </label>
        <label className="sm:col-span-2">
          <span className="block text-xs text-white/60 mb-1">Document de la bibliothèque (facultatif)</span>
          <select className={`${selectClass} w-full`} value={f.documentId} onChange={(e) => set('documentId', e.target.value)}>
            <option value="">Aucun</option>
            {course?.documentId && !suggest.documents.some((d) => d.id === course.documentId) && <option value={course.documentId}>{course.documentTitle || 'Document actuel'}</option>}
            {suggest.documents.map((d) => <option key={d.id} value={d.id}>{d.title}{d.level ? ` (niveau ${d.level})` : ''}</option>)}
          </select>
        </label>
        <label className="sm:col-span-2">
          <span className="block text-xs text-white/60 mb-1">Notes</span>
          <input className={inputClass} value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        </label>
        {f.status === 'planned' && (
          <>
            <label className="sm:col-span-2 flex items-center gap-2 text-sm text-white/80 self-end pb-2">
              <input type="checkbox" checked={f.registrationEnabled} onChange={(e) => set('registrationEnabled', e.target.checked)} />
              Ouvrir les inscriptions (les étudiants s'inscrivent en un clic)
            </label>
            {f.registrationEnabled && (
              <label>
                <span className="block text-xs text-white/60 mb-1">Nombre de places (vide = illimité)</span>
                <input type="number" min={1} className={inputClass} value={f.capacity} onChange={(e) => set('capacity', e.target.value)} placeholder="Ex. 40" />
              </label>
            )}
          </>
        )}
      </div>
      {f.status === 'planned' && f.registrationEnabled && (
        <p className="text-white/40 text-xs mt-2">Quand c'est complet, les suivants vont en liste d'attente et prennent automatiquement les places qui se libèrent (ils sont prévenus dans la cloche). Seuls les inscrits reçoivent le rappel du cours.</p>
      )}
      <div className="mt-3 flex gap-2">
        <button className={btnPrimary} style={{ background: GOLD }} disabled={saving || f.title.trim().length < 2} onClick={save}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
        <button className={btnGhost} onClick={onClose}>Annuler</button>
      </div>
    </Glass>
  )
}

// Inscrits et liste d'attente d'un cours
function RegistrationsPanel({ course, onClose, onChanged }: { course: TaughtCourse; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof courseService.registrations>> | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setData(await courseService.registrations(course.id))
    } catch (e) {
      setError(apiError(e, 'Impossible de charger les inscrits.'))
    }
  }, [course.id])
  useEffect(() => {
    load()
  }, [load])

  const remove = async (r: CourseRegistrant) => {
    const what = r.status === 'waitlist' ? "de la liste d'attente" : 'des inscrits (la personne suivante prendra sa place)'
    if (!window.confirm(`Retirer ${r.fullName} ${what} ?`)) return
    try {
      await courseService.removeRegistration(course.id, r.studentId)
      toast.success('Étudiant retiré')
      load()
      onChanged()
    } catch (e) {
      toast.error(apiError(e))
    }
  }

  const row = (r: CourseRegistrant) => (
    <div key={r.studentId} className="py-2 flex items-center gap-2">
      {r.position && <span className="w-7 text-white/50 text-xs">n° {r.position}</span>}
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm">{r.fullName}</p>
        <p className="text-white/40 text-xs">
          {r.level !== null ? `Niveau ${r.level}` : ''}{r.serviceName ? ` · ${r.serviceName}` : ''}{r.phone ? ` · ${r.phone}` : ''}
          {' · '}inscrit le {formatDate(r.requestedAt, true)}{r.promotedAt ? ' · venu de la liste d\'attente' : ''}
        </p>
      </div>
      <button className={btnDanger} onClick={() => remove(r)}>Retirer</button>
    </div>
  )

  return (
    <Glass className="p-4 mb-4">
      <SectionTitle right={<button className="text-white/50 hover:text-white text-sm" onClick={onClose}>Fermer</button>}>
        Inscrits · {course.title} ({formatDate(course.date)})
      </SectionTitle>
      {error ? <ErrorBox message={error} onRetry={load} /> : !data ? <Spinner /> : (
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <p className="text-white/70 text-sm mb-1">
              Inscrits : {data.registered.length}{data.course.capacity ? ` / ${data.course.capacity}` : ''}
            </p>
            {data.registered.length === 0 ? <Empty>Personne pour le moment</Empty> : <div className="divide-y divide-white/[0.06]">{data.registered.map(row)}</div>}
          </div>
          <div>
            <p className="text-white/70 text-sm mb-1">Liste d'attente : {data.waitlist.length}</p>
            {data.waitlist.length === 0 ? <Empty>Liste d'attente vide</Empty> : <div className="divide-y divide-white/[0.06]">{data.waitlist.map(row)}</div>}
          </div>
        </div>
      )}
    </Glass>
  )
}
