// components/v3/DossierView.tsx — affichage du dossier numérique (étudiant et administration)
'use client'

import { useState, type ReactNode } from 'react'
import { Dossier } from '@/services/dossierService'
import { Glass, Pill, SectionTitle, Stat, Empty, formatDate, GOLD } from './ui'

const METHOD_TONE: Record<string, string> = { CODE: 'blue', QR_SCAN: 'purple', MANUEL: 'amber', AUTO: 'gray' }
const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  present: { label: 'Présent', tone: 'green' },
  late: { label: 'Retard', tone: 'amber' },
  absent: { label: 'Absent', tone: 'red' },
}
const TABS = [
  { id: 'overview', label: 'Synthèse' },
  { id: 'attendance', label: 'Présences' },
  { id: 'academic', label: 'Parcours' },
  { id: 'timeline', label: 'Historique' },
] as const

export function DossierView({ dossier, admin = false }: { dossier: Dossier; admin?: boolean }) {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('overview')
  const { student, attendance, academic } = dossier
  const [showAll, setShowAll] = useState(false)

  return (
    <div className="space-y-4">
      {/* Identité */}
      <Glass className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
          <div className="w-20 h-24 rounded-lg overflow-hidden shrink-0 flex items-center justify-center bg-white/10 text-white/40 text-xs" style={{ border: `2px solid ${GOLD}` }}>
            {student.profileImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={student.profileImageUrl} alt={student.fullName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              'Photo'
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl text-white" style={{ fontFamily: "'Playfair Display', serif" }}>{student.fullName}</h2>
              <Pill tone={student.status === 'actif' ? 'green' : 'red'}>{student.status === 'actif' ? 'Actif' : 'Inactif'}</Pill>
              {dossier.difficulties.length > 0 && <Pill tone="amber">En difficulté</Pill>}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-1 mt-2 text-sm">
              <Info label="Matricule" value={student.matricule || '—'} gold />
              <Info label="Service" value={student.serviceName || '—'} />
              <Info label="Niveau actuel" value={student.level ?? '—'} />
              <Info label="Année académique" value={student.academicYear} />
              <Info label="Branche" value={student.branch || '—'} />
              <Info label="Maison de grâce" value={student.maisonGrace || '—'} />
              <Info label="Inscrit le" value={formatDate(student.registeredAt)} />
              {admin && <Info label="Téléphone" value={student.phone || '—'} />}
            </div>
          </div>
        </div>
        {dossier.difficulties.length > 0 && (
          <div className="mt-4 bg-amber-500/10 border border-amber-400/20 rounded-lg p-3 text-amber-100 text-sm">
            {admin ? 'Points de vigilance : ' : 'À surveiller : '}
            {dossier.difficulties.join(' · ')}
          </div>
        )}
      </Glass>

      <div className="flex gap-1 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${tab === t.id ? 'bg-white text-[#0b1a5c] font-semibold' : 'bg-white/10 text-white/70 hover:bg-white/20'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Taux de présence" value={attendance.attendanceRate !== null ? `${attendance.attendanceRate} %` : '—'} hint={`${attendance.totalSessions} séance(s)`} color="text-green-300" />
            <Stat label="Moyenne des évaluations" value={academic.average !== null ? `${academic.average} %` : '—'} hint={`${academic.evaluationsDone} évaluation(s)`} color="text-blue-300" />
            <Stat label="Progression du niveau" value={academic.progression.percent !== null ? `${academic.progression.percent} %` : '—'} hint={`${academic.progression.levelQuizzesDone}/${academic.progression.levelQuizzes} quiz du niveau`} color="text-purple-300" />
            <Stat label="Absences consécutives" value={attendance.consecutiveAbsences} hint={`${attendance.absent} absence(s) au total`} color={attendance.consecutiveAbsences >= 3 ? 'text-red-300' : 'text-white'} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Pointages par code" value={attendance.byMethod.CODE} />
            <Stat label="Pointages par carte" value={attendance.byMethod.QR_SCAN} />
            <Stat label="Pointages manuels" value={attendance.byMethod.MANUEL} />
          </div>
          {dossier.card && (
            <Glass className="p-4 text-sm text-white/80 flex flex-wrap gap-3 items-center">
              <span>Carte étudiante {dossier.card.cardNumber}</span>
              <Pill tone={dossier.card.status === 'active' ? 'green' : dossier.card.status === 'suspended' ? 'amber' : 'red'}>
                {dossier.card.status === 'active' ? 'Active' : dossier.card.status === 'suspended' ? 'Suspendue' : 'Révoquée'}
              </Pill>
              <span className="text-white/50">émise le {formatDate(dossier.card.issuedAt)}</span>
            </Glass>
          )}
          {admin && dossier.alerts.length > 0 && (
            <Glass className="p-4">
              <SectionTitle>Alertes</SectionTitle>
              <div className="space-y-2">
                {dossier.alerts.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center gap-2 text-sm text-white/80">
                    <Pill tone={a.severity === 'critical' ? 'red' : 'amber'}>{a.severity === 'critical' ? 'Critique' : 'Attention'}</Pill>
                    <span>{a.reason}</span>
                    <span className="text-white/40 text-xs">{formatDate(a.created_at)} · {a.status === 'resolved' ? 'résolue' : a.status === 'in_progress' ? 'en cours' : 'ouverte'}</span>
                  </div>
                ))}
              </div>
            </Glass>
          )}
        </div>
      )}

      {tab === 'attendance' && (
        <Glass className="p-3 sm:p-4">
          <SectionTitle>Historique des présences</SectionTitle>
          {attendance.history.length === 0 ? (
            <Empty>Aucune séance pour le moment</Empty>
          ) : (
            <div className="space-y-1.5">
              {(showAll ? attendance.history : attendance.history.slice(0, 40)).map((a) => {
                const st = STATUS_LABEL[a.status] || { label: a.status, tone: 'gray' }
                return (
                  <div key={a.id} className="flex flex-wrap items-center gap-2 p-2 bg-white/[0.04] rounded-lg border border-white/[0.06] text-sm">
                    <span className="text-white/80 w-28">{formatDate(a.date)}</span>
                    <Pill tone={st.tone}>{st.label}</Pill>
                    {a.method && <Pill tone={METHOD_TONE[a.method] || 'gray'}>{a.method}</Pill>}
                    {a.at && a.status !== 'absent' && <span className="text-white/50 text-xs">à {new Date(a.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>}
                    {a.session?.level !== null && a.session?.level !== undefined && <span className="text-white/40 text-xs">séance niveau {a.session.level}</span>}
                    {admin && a.recordedBy && <span className="text-white/40 text-xs">par {a.recordedBy}</span>}
                  </div>
                )
              })}
              {!showAll && attendance.history.length > 40 && (
                <button onClick={() => setShowAll(true)} className="w-full text-center text-white/50 text-xs py-2 hover:text-white">Afficher tout ({attendance.history.length})</button>
              )}
            </div>
          )}
        </Glass>
      )}

      {tab === 'academic' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Glass className="p-4">
            <SectionTitle>Résultats aux évaluations</SectionTitle>
            {academic.results.length === 0 ? <Empty>Aucun résultat</Empty> : (
              <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
                {academic.results.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 p-2 bg-white/[0.04] rounded-lg text-sm">
                    <div className="min-w-0">
                      <p className="text-white/90 truncate">{r.title}</p>
                      <p className="text-white/40 text-xs">{formatDate(r.at)}{r.level !== null ? ` · niveau ${r.level}` : ''}</p>
                    </div>
                    <Pill tone={r.percentage === null ? 'gray' : r.percentage >= 50 ? 'green' : 'red'}>{r.percentage !== null ? `${Math.round(r.percentage)} %` : r.score}</Pill>
                  </div>
                ))}
              </div>
            )}
          </Glass>
          <Glass className="p-4">
            <SectionTitle>Évolution du niveau</SectionTitle>
            {academic.levelHistory.length === 0 ? <Empty>Aucun changement de niveau</Empty> : (
              <div className="space-y-1.5">
                {academic.levelHistory.map((h, i) => (
                  <div key={i} className="p-2 bg-white/[0.04] rounded-lg text-sm text-white/80">
                    Niveau {h.from ?? '?'} → <b>{h.to}</b> <span className="text-white/40 text-xs">le {formatDate(h.at)}{h.reason ? ` · ${h.reason}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </Glass>
          <Glass className="p-4">
            <SectionTitle>Cours suivis</SectionTitle>
            {academic.coursesTaught.length === 0 ? <Empty>Aucun cours enregistré</Empty> : (
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {academic.coursesTaught.map((c) => (
                  <div key={c.id} className="p-2 bg-white/[0.04] rounded-lg text-sm text-white/80">
                    {c.title} <span className="text-white/40 text-xs">· {formatDate(c.date)}{c.teacher ? ` · ${c.teacher}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </Glass>
          <Glass className="p-4">
            <SectionTitle>Documents et leçons consultés</SectionTitle>
            {academic.documentsViewed.length === 0 ? <Empty>Aucun document consulté</Empty> : (
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {academic.documentsViewed.map((d) => (
                  <div key={d.id} className="p-2 bg-white/[0.04] rounded-lg text-sm text-white/80">
                    {d.title} <span className="text-white/40 text-xs">· {d.count} fois · dernière le {formatDate(d.lastAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </Glass>
          <Glass className="p-4 lg:col-span-2">
            <SectionTitle>Certificats et attestations</SectionTitle>
            {academic.certificates.length === 0 ? <Empty>Aucun certificat pour le moment</Empty> : (
              <div className="space-y-1.5">
                {academic.certificates.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center gap-2 p-2 bg-white/[0.04] rounded-lg text-sm text-white/80">
                    <span>{c.program_title}{c.level ? ` · niveau ${c.level}` : ''}</span>
                    <Pill tone={c.status === 'issued' ? 'green' : c.status === 'revoked' ? 'red' : 'amber'}>{c.status === 'issued' ? 'Délivré' : c.status === 'revoked' ? 'Révoqué' : c.status === 'pending' ? 'En attente' : c.status}</Pill>
                    <span className="text-white/40 text-xs">{c.number}{c.issued_at ? ` · ${formatDate(c.issued_at)}` : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </Glass>
        </div>
      )}

      {tab === 'timeline' && (
        <Glass className="p-4">
          <SectionTitle>Historique des activités</SectionTitle>
          {dossier.timeline.length === 0 ? <Empty>Aucune activité</Empty> : (
            <ol className="relative border-l border-white/15 ml-2 space-y-3">
              {dossier.timeline.map((e, i) => (
                <li key={i} className="ml-4">
                  <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full" style={{ background: GOLD }} />
                  <p className="text-white/90 text-sm">{e.label}</p>
                  <p className="text-white/40 text-xs">{formatDate(e.at, true)}{e.detail ? ` · ${e.detail}` : ''}</p>
                </li>
              ))}
            </ol>
          )}
        </Glass>
      )}
    </div>
  )
}

function Info({ label, value, gold = false }: { label: string; value: ReactNode; gold?: boolean }) {
  return (
    <div>
      <p className="text-white/40 text-[11px]">{label}</p>
      <p className={gold ? 'font-semibold' : 'text-white/90'} style={gold ? { color: GOLD } : undefined}>{value}</p>
    </div>
  )
}
