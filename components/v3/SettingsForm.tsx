// components/v3/SettingsForm.tsx — formulaire de réglages (seuils d'alerte, certificats, IA…)
'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { settingsService, SettingsSection } from '@/services/v3Service'
import { Spinner, apiError, btnPrimary, inputClass, selectClass, GOLD } from './ui'

export type FieldDef = { key: string; label: string; help?: string; type?: 'number' | 'boolean' | 'text' | 'textarea' | 'list' | 'select'; options?: { value: string; label: string }[] }

export function SettingsForm({ section, fields, onSaved }: { section: SettingsSection; fields: FieldDef[]; onSaved?: (v: Record<string, any>) => void }) {
  const [values, setValues] = useState<Record<string, any> | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    settingsService
      .getAll()
      .then((r) => setValues(r.settings[section] || {}))
      .catch((e) => toast.error(apiError(e, 'Réglages indisponibles')))
  }, [section])

  if (!values) return <div className="py-4 flex justify-center"><Spinner /></div>

  const set = (k: string, v: any) => setValues({ ...values, [k]: v })
  const save = async () => {
    setSaving(true)
    try {
      const out: Record<string, any> = {}
      for (const f of fields) {
        const v = values[f.key]
        out[f.key] = f.type === 'list' ? String(Array.isArray(v) ? v.join(',') : v || '').split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)) : v
      }
      const saved = await settingsService.save(section, out)
      setValues(saved)
      onSaved?.(saved)
      toast.success('Réglages enregistrés')
    } catch (e) {
      toast.error(apiError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        {fields.map((f) => {
          const type = f.type || (typeof values[f.key] === 'boolean' ? 'boolean' : typeof values[f.key] === 'number' ? 'number' : 'text')
          return (
            <label key={f.key} className={`block ${type === 'boolean' || type === 'textarea' ? 'sm:col-span-2' : ''}`}>
              {type === 'boolean' ? (
                <span className="flex items-start gap-2 text-sm text-white/85">
                  <input type="checkbox" className="mt-1" checked={!!values[f.key]} onChange={(e) => set(f.key, e.target.checked)} />
                  <span>
                    {f.label}
                    {f.help && <span className="block text-white/40 text-xs">{f.help}</span>}
                  </span>
                </span>
              ) : (
                <>
                  <span className="block text-xs text-white/60 mb-1">{f.label}</span>
                  {type === 'select' ? (
                    <select className={`${selectClass} w-full`} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>
                      {(f.options || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : type === 'textarea' ? (
                    <textarea className={`${inputClass} min-h-[96px]`} rows={4} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
                  ) : (
                    <input
                      className={inputClass}
                      type={type === 'number' ? 'number' : 'text'}
                      value={type === 'list' ? (Array.isArray(values[f.key]) ? values[f.key].join(', ') : values[f.key] ?? '') : values[f.key] ?? ''}
                      onChange={(e) => set(f.key, type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
                    />
                  )}
                  {f.help && <span className="block text-white/40 text-[11px] mt-1">{f.help}</span>}
                </>
              )}
            </label>
          )
        })}
      </div>
      <button className={btnPrimary} style={{ background: GOLD }} disabled={saving} onClick={save}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
    </div>
  )
}

export const ALERT_FIELDS: FieldDef[] = [
  { key: 'enabled', label: 'Analyse automatique activée (une fois par jour)' },
  { key: 'consecutiveAbsences', label: 'Absences consécutives avant alerte', type: 'number' },
  { key: 'criticalConsecutiveAbsences', label: 'Absences consécutives : alerte renforcée', type: 'number' },
  { key: 'minAttendanceRate', label: 'Taux de présence minimal (%)', type: 'number' },
  { key: 'minSessionsForRate', label: 'Séances minimum avant de juger le taux', type: 'number' },
  { key: 'lowGradeAverage', label: 'Moyenne en dessous de laquelle alerter (%)', type: 'number' },
  { key: 'minResultsForGrade', label: 'Évaluations minimum avant de juger la moyenne', type: 'number' },
  { key: 'notifyStudent', label: "Prévenir aussi l'étudiant (message bienveillant) en cas d'absences" },
  { key: 'relanceNumeros', label: "Numéros d'envoi de l'administration (un par ligne)", type: 'textarea', help: 'Ex. « Accueil 07 07 07 07 07 » puis « Direction 05 05 05 05 05 ». Choisis au moment de la relance et notés dans le suivi.' },
  { key: 'relanceAbsences', label: 'Message de relance WhatsApp / SMS : absences', type: 'textarea', help: 'Mots remplacés automatiquement : {nom} {prenom} {absences} {derniere_absence} {presence}' },
  { key: 'relanceResultats', label: 'Message de relance WhatsApp / SMS : résultats faibles', type: 'textarea', help: 'Mots remplacés automatiquement : {nom} {prenom} {moyenne}' },
]
