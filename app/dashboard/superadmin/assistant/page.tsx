// app/dashboard/superadmin/assistant/page.tsx — réglages de l'assistant IA : sources autorisées, limites, consommation (phase 8)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import axiosInstance from '@/lib/axios'
import { assistantService, AssistantSource } from '@/services/v3Service'
import {
  PageShell, FullPageSpinner, Glass, Pill, Empty, Spinner, SectionTitle, Stat,
  useRequireRole, apiError, formatDate, btnGhost, btnPrimary, btnDanger, selectClass, inputClass, GOLD,
} from '@/components/v3/ui'
import { LevelSelect } from '@/components/v3/Filters'
import { SettingsForm } from '@/components/v3/SettingsForm'

const KIND_LABEL: Record<string, string> = { text: 'Texte', document: 'Document', bible: 'Passage biblique', lesson: 'Leçon' }

export default function AssistantAdminPage() {
  const { user, loading } = useRequireRole('superadmin')
  const [usage, setUsage] = useState<any>(null)
  const [sources, setSources] = useState<AssistantSource[] | null>(null)
  const [adding, setAdding] = useState(false)

  const load = useCallback(() => {
    assistantService.usage().then(setUsage).catch((e) => toast.error(apiError(e)))
    assistantService.sources().then((r) => setSources(r.items)).catch((e) => toast.error(apiError(e)))
  }, [])
  useEffect(() => {
    if (user) load()
  }, [user, load])

  const toggle = async (s: AssistantSource) => {
    try {
      await assistantService.updateSource(s.id, { enabled: !s.enabled })
      load()
    } catch (e) {
      toast.error(apiError(e))
    }
  }
  const remove = async (s: AssistantSource) => {
    if (!window.confirm(`Retirer la source « ${s.title} » ?`)) return
    try {
      await assistantService.deleteSource(s.id)
      load()
    } catch (e) {
      toast.error(apiError(e))
    }
  }
  const reindex = async (s: AssistantSource) => {
    try {
      await assistantService.reindexSource(s.id)
      toast.success('Document relu')
      load()
    } catch (e) {
      toast.error(apiError(e))
    }
  }

  if (loading || !user) return <FullPageSpinner />
  return (
    <PageShell title="🤖 Assistant pédagogique IA" subtitle="Sources autorisées, limites et consommation" backHref="/dashboard/superadmin">
      {usage && (
        <div className="space-y-4 mb-4">
          {!usage.config.configured && (
            <Glass className="p-4 text-amber-100 text-sm bg-amber-500/10">Aucune clé d&apos;IA (GEMINI_API_KEY ou ANTHROPIC_API_KEY) n&apos;est renseignée sur le serveur : l&apos;assistant reste fermé aux étudiants.</Glass>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="État" value={usage.config.enabled && usage.config.configured ? 'Ouvert' : 'Fermé'} color={usage.config.enabled && usage.config.configured ? 'text-green-300' : 'text-amber-300'} hint={!usage.config.enabled ? "Cochez « Ouvrir l'assistant aux étudiants » puis Enregistrer" : !usage.config.configured ? "Clé d'IA manquante sur le serveur" : 'Visible par les étudiants'} />
            <Stat label="Coût ce mois-ci" value={`${usage.month.costUsd} $`} hint={`budget ${usage.month.budgetUsd} $ (${usage.month.percent ?? 0} %)`} />
            <Stat label={`Questions (${usage.period.days} j)`} value={usage.period.questions} hint={`${usage.period.students} étudiant(s)`} />
            <Stat label="Modèle" value={<span className="text-base">{usage.config.model}</span>} hint={`réflexion : ${usage.config.effort}`} />
          </div>
          <Glass className="p-4">
            <SectionTitle>Réglages</SectionTitle>
            <SettingsForm
              section="assistant"
              onSaved={load}
              fields={[
                { key: 'enabled', label: "Ouvrir l'assistant aux étudiants" },
                { key: 'model', label: 'Modèle', type: 'select', options: (usage.models as string[]).map((m) => ({ value: m, label: m === 'gemini-flash-latest' ? 'Gemini Flash (gratuit, recommandé)' : m === 'gemini-flash-lite-latest' ? 'Gemini Flash-Lite (gratuit, plus rapide)' : m === 'claude-opus-5-5' ? 'Claude Opus 5.5 (meilleure qualité)' : m === 'claude-sonnet-5-5' ? 'Claude Sonnet 5.5 (équilibré, 2× moins cher)' : 'Claude Haiku 5.5 (rapide, le moins cher)' })) },
                { key: 'effort', label: 'Profondeur de réflexion', type: 'select', options: [{ value: 'low', label: 'Faible (rapide, économique)' }, { value: 'medium', label: 'Moyenne (recommandé)' }, { value: 'high', label: 'Élevée (plus lent, plus cher)' }] },
                { key: 'dailyMessagesPerStudent', label: 'Questions par étudiant et par jour', type: 'number' },
                { key: 'monthlyBudgetUsd', label: 'Budget mensuel maximum (dollars)', type: 'number', help: "Au-delà, l'assistant se ferme jusqu'au mois suivant." },
                { key: 'maxOutputTokens', label: 'Longueur maximale des réponses (jetons)', type: 'number', help: 'Entre 1000 et 16000 ; inclut la réflexion du modèle.' },
              ]}
            />
          </Glass>
          {usage.topStudents.length > 0 && (
            <Glass className="p-4">
              <SectionTitle>Étudiants les plus actifs ({usage.period.days} derniers jours)</SectionTitle>
              <div className="grid sm:grid-cols-2 gap-1 text-sm">
                {usage.topStudents.map((s: any) => (
                  <div key={s.id} className="flex justify-between bg-white/[0.04] rounded-lg px-3 py-1.5 text-white/80">
                    <span>{s.fullName}{s.level !== null ? ` · niv. ${s.level}` : ''}</span>
                    <span>{s.questions}</span>
                  </div>
                ))}
              </div>
            </Glass>
          )}
        </div>
      )}

      <Glass className="p-4">
        <SectionTitle right={<button className={btnPrimary} style={{ background: GOLD }} onClick={() => setAdding(true)}>+ Ajouter une source</button>}>
          Sources autorisées
        </SectionTitle>
        <p className="text-white/50 text-xs mb-3">L&apos;assistant s&apos;appuie en priorité sur ces contenus. Un niveau limite la source aux étudiants de ce niveau.</p>
        {adding && <AddSource onClose={() => setAdding(false)} onAdded={() => { setAdding(false); load() }} />}
        {!sources ? <Spinner /> : sources.length === 0 ? <Empty>Aucune source : ajoutez vos cours, leçons ou documents PDF</Empty> : (
          <div className="divide-y divide-white/[0.06]">
            {sources.map((s) => (
              <div key={s.id} className="py-2 flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-white">{s.title}</span>
                    <Pill tone="blue">{KIND_LABEL[s.kind] || s.kind}</Pill>
                    {s.level !== null && <Pill>Niveau {s.level}</Pill>}
                    {s.status === 'error' && <Pill tone="red">Erreur</Pill>}
                    {!s.enabled && <Pill tone="amber">Désactivée</Pill>}
                  </div>
                  <p className="text-white/40 text-xs">{Math.round(s.contentChars / 1000)} k caractères · ajoutée le {formatDate(s.createdAt)}{s.error ? ` · ${s.error}` : ''}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button className={btnGhost} onClick={() => toggle(s)}>{s.enabled ? 'Désactiver' : 'Activer'}</button>
                  {s.kind === 'document' && <button className={btnGhost} onClick={() => reindex(s)}>Relire</button>}
                  <button className={btnDanger} onClick={() => remove(s)}>Retirer</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Glass>
    </PageShell>
  )
}

function AddSource({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [kind, setKind] = useState('text')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [level, setLevel] = useState('all')
  const [documentId, setDocumentId] = useState('')
  const [documents, setDocuments] = useState<{ id: string; title: string }[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (kind !== 'document' || documents.length) return
    axiosInstance
      .get('/documents')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : data?.documents || data?.data || []
        setDocuments(list.map((d: any) => ({ id: d.id, title: d.title })))
      })
      .catch(() => toast.error('Liste des documents indisponible'))
  }, [kind, documents.length])

  const save = async () => {
    setSaving(true)
    try {
      await assistantService.createSource({ kind, title, text: kind === 'document' ? undefined : text, documentId: kind === 'document' ? documentId : undefined, level })
      toast.success('Source ajoutée')
      onAdded()
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white/[0.04] rounded-xl p-3 mb-3 space-y-3">
      <div className="grid sm:grid-cols-3 gap-3">
        <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="text">Texte (cours, notes)</option>
          <option value="lesson">Leçon</option>
          <option value="bible">Passage biblique</option>
          <option value="document">Document PDF de la bibliothèque</option>
        </select>
        <input className={inputClass} placeholder={kind === 'document' ? 'Titre (facultatif)' : 'Titre *'} value={title} onChange={(e) => setTitle(e.target.value)} />
        <LevelSelect value={level} onChange={setLevel} />
      </div>
      {kind === 'document' ? (
        <select className={`${selectClass} w-full`} value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
          <option value="">Choisir un document…</option>
          {documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
        </select>
      ) : (
        <textarea className={`${inputClass} min-h-[160px]`} placeholder="Collez ici le texte du cours ou du passage…" value={text} onChange={(e) => setText(e.target.value)} />
      )}
      <div className="flex gap-2">
        <button className={btnPrimary} style={{ background: GOLD }} disabled={saving || (kind === 'document' ? !documentId : text.trim().length < 20 || title.trim().length < 2)} onClick={save}>
          {saving ? 'Analyse…' : 'Ajouter'}
        </button>
        <button className={btnGhost} onClick={onClose}>Annuler</button>
      </div>
    </div>
  )
}
