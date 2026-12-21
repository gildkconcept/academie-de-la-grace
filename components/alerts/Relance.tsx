// components/alerts/Relance.tsx — relancer un étudiant en décrochage par WhatsApp ou SMS,
// depuis le téléphone (ou WhatsApp Web) de l'administrateur. Aucun service payant :
// le lien ouvre WhatsApp / l'application SMS avec le message déjà écrit, l'admin n'a qu'à envoyer.
'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { alertService, settingsService, StudentAlert } from '@/services/v3Service'
import { Glass, Pill, apiError, formatDate, btnGhost, inputClass, selectClass } from '@/components/v3/ui'

export type RelanceTemplates = { absences: string; resultats: string; senders: string[] }

const FALLBACK: RelanceTemplates = {
  absences: "Bonjour {nom}, ici l'Académie de la Grâce. Nous avons remarqué votre absence aux dernières séances ({absences} de suite). Tout va bien ? Nous serions heureux de vous revoir à la prochaine séance. Si vous rencontrez une difficulté, répondez simplement à ce message. Que Dieu vous bénisse !",
  resultats: "Bonjour {nom}, ici l'Académie de la Grâce. Nous voyons que les derniers quiz ont été difficiles. Ne vous découragez pas : nous sommes là pour vous aider. Répondez à ce message si vous souhaitez en parler. Que Dieu vous bénisse !",
  senders: [],
}

// Numéro saisi → format international sans « + » (Côte d'Ivoire : 10 chiffres), ou null
export function normalizePhone(raw: string): string | null {
  let d = String(raw || '').replace(/[^0-9+]/g, '')
  if (!d) return null
  if (d.startsWith('+')) d = d.slice(1)
  else if (d.startsWith('00')) d = d.slice(2)
  else if (d.length === 10) d = `225${d}`
  d = d.replace(/\+/g, '')
  if (d.startsWith('225')) return d.length === 13 ? d : null
  return d.length >= 10 && d.length <= 15 ? d : null
}

// Numéro d'envoi choisi (gardé sur cet appareil)
const SENDER_KEY = 'relance.sender'
function useSender(senders: string[]): [string, (v: string) => void] {
  const [sender, setSenderState] = useState('')
  useEffect(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem(SENDER_KEY) || '' : ''
    setSenderState(senders.includes(saved) ? saved : senders[0] || '')
  }, [senders])
  const setSender = (v: string) => {
    setSenderState(v)
    try { window.localStorage.setItem(SENDER_KEY, v) } catch { /* navigation privée */ }
  }
  return [sender, setSender]
}

// Choix du numéro d'envoi + numéro du destinataire modifiable
function Numbers({ senders, sender, setSender, to, setTo }: { senders: string[]; sender: string; setSender: (v: string) => void; to: string; setTo: (v: string) => void }) {
  const ok = !!normalizePhone(to)
  return (
    <div className="grid sm:grid-cols-2 gap-2">
      <label className="block">
        <span className="block text-xs text-white/60 mb-1">Envoyer depuis</span>
        {senders.length ? (
          <select className={`${selectClass} w-full`} value={sender} onChange={(e) => setSender(e.target.value)}>
            {senders.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        ) : (
          <input className={inputClass} placeholder="Votre numéro (ex. 07 07 07 07 07)" value={sender} onChange={(e) => setSender(e.target.value)} />
        )}
      </label>
      <label className="block">
        <span className="block text-xs text-white/60 mb-1">Numéro de l&apos;étudiant</span>
        <input className={inputClass} inputMode="tel" placeholder="07 07 07 07 07" value={to} onChange={(e) => setTo(e.target.value)} />
        {!ok && to.trim() !== '' && <span className="block text-amber-200/90 text-[11px] mt-1">Numéro incomplet : 10 chiffres attendus (ex. 07 07 07 07 07)</span>}
      </label>
    </div>
  )
}

function SenderHint({ sender }: { sender: string }) {
  return (
    <p className="text-white/35 text-[11px]">
      WhatsApp ou l&apos;application SMS s&apos;ouvre avec le message prêt : appuyez sur « Envoyer ».
      {sender ? <> Le téléphone envoie depuis le compte WhatsApp ou la puce SIM ouverts sur l&apos;appareil : vérifiez que c&apos;est bien <b className="text-white/60">{sender}</b> (sur un téléphone à deux puces, il vous demandera laquelle utiliser pour le SMS).</> : null}
      {' '}Le SMS est facturé par votre opérateur comme un SMS normal.
    </p>
  )
}

export function useRelanceTemplates(): RelanceTemplates {
  const [t, setT] = useState<RelanceTemplates>(FALLBACK)
  useEffect(() => {
    settingsService
      .getAll()
      .then((r) => {
        const a = r.settings.alerts || {}
        const senders = String(a.relanceNumeros || '').split(/\r?\n|;/).map((x: string) => x.trim()).filter(Boolean)
        setT({ absences: a.relanceAbsences || FALLBACK.absences, resultats: a.relanceResultats || FALLBACK.resultats, senders })
      })
      .catch(() => { /* on garde les messages par défaut */ })
  }, [])
  return t
}

// « KOUDOU Gildas » → « Gildas » ; « Gildas Koudou » → « Gildas »
function firstName(fullName: string): string {
  const words = String(fullName || '').trim().split(/\s+/).filter(Boolean)
  if (words.length < 2) return words[0] || ''
  const rest = words.filter((w) => !(w.length > 1 && w === w.toUpperCase() && /[A-Z]/.test(w)))
  return rest.length && rest.length < words.length ? rest.join(' ') : words[0]
}

export function buildRelanceMessage(alert: StudentAlert, t: RelanceTemplates): string {
  const tpl = alert.kind === 'low_grades' ? t.resultats : t.absences
  const vars: Record<string, string> = {
    nom: alert.student.fullName || '',
    prenom: firstName(alert.student.fullName),
    absences: String(alert.consecutiveAbsences || alert.absencesCount || ''),
    derniere_absence: alert.lastAbsenceDate ? formatDate(alert.lastAbsenceDate) : '',
    presence: alert.attendanceRate !== null && alert.attendanceRate !== undefined ? `${alert.attendanceRate} %` : '',
    moyenne: alert.gradeAverage !== null && alert.gradeAverage !== undefined ? `${alert.gradeAverage} %` : '',
  }
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m))
}

export const whatsappLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`
// « ?&body= » est compris à la fois par Android et par iPhone
export const smsLink = (number: string, text: string) => `sms:+${number}?&body=${encodeURIComponent(text)}`

const asLocal = (n?: string | null) => (n ? (n.startsWith('225') && n.length === 13 ? n.slice(3).replace(/(\d{2})(?=\d)/g, '$1 ') : `+${n}`) : '')

const PHONE_ISSUE: Record<string, string> = {
  missing: "Pas de numéro de téléphone dans son profil.",
  old_format: 'Ancien numéro à 8 chiffres : à mettre à jour (10 chiffres) dans son profil.',
  invalid: 'Numéro de téléphone incorrect dans son profil.',
}

export function RelanceBadge({ alert }: { alert: StudentAlert }) {
  if (!alert.lastRelance) return null
  return <Pill tone="green">📲 Relancé le {formatDate(alert.lastRelance.at)}</Pill>
}

// Bloc « Relancer » du détail d'une alerte : message modifiable + boutons WhatsApp et SMS
export function RelancePanel({ alert, templates, onSent }: { alert: StudentAlert; templates: RelanceTemplates; onSent: (a: StudentAlert) => void }) {
  const initial = useMemo(() => buildRelanceMessage(alert, templates), [alert.id, templates]) // eslint-disable-line react-hooks/exhaustive-deps
  const [text, setText] = useState(initial)
  useEffect(() => setText(initial), [initial])
  const [sender, setSender] = useSender(templates.senders)
  const [to, setTo] = useState(asLocal(alert.student.whatsappNumber))
  useEffect(() => setTo(asLocal(alert.student.whatsappNumber)), [alert.id, alert.student.whatsappNumber])
  const number = normalizePhone(to)

  const record = async (channel: 'whatsapp' | 'sms') => {
    try {
      onSent(await alertService.relance(alert.id, channel, { to: number ? `+${number}` : undefined, from: sender || undefined }))
      toast.success(channel === 'whatsapp' ? 'Relance WhatsApp notée dans le suivi' : 'Relance SMS notée dans le suivi')
    } catch (e) {
      toast.error(apiError(e, "La relance n'a pas pu être notée"))
    }
  }

  return (
    <div className="bg-white/[0.04] rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-white/80 text-sm font-medium">📲 Relancer l&apos;étudiant</p>
        {alert.lastRelance && <span className="text-white/40 text-[11px]">Dernière relance : {formatDate(alert.lastRelance.at, true)} ({alert.lastRelance.channel === 'sms' ? 'SMS' : 'WhatsApp'})</span>}
      </div>
      {!alert.student.whatsappNumber && <p className="text-amber-200/90 text-xs">{PHONE_ISSUE[alert.student.phoneIssue || 'missing']} Vous pouvez saisir un numéro ci-dessous.</p>}
      <Numbers senders={templates.senders} sender={sender} setSender={setSender} to={to} setTo={setTo} />
      {number && (
        <>
          <p className="text-white/40 text-xs">Vous pouvez modifier le message avant l&apos;envoi.</p>
          <textarea className={`${inputClass} min-h-[110px]`} rows={5} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <a
              href={whatsappLink(number, text)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => record('whatsapp')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#25D366] hover:opacity-90"
            >
              Relancer sur WhatsApp
            </a>
            <a href={smsLink(number, text)} onClick={() => record('sms')} className={btnGhost}>
              Envoyer par SMS
            </a>
          </div>
          <SenderHint sender={sender} />
        </>
      )}
    </div>
  )
}

// Relance en série : passe d'un étudiant à l'autre (alertes affichées à l'écran, non résolues)
export function RelanceQueue({ items, templates, onClose, onSent }: { items: StudentAlert[]; templates: RelanceTemplates; onClose: () => void; onSent: () => void }) {
  const [sender, setSender] = useSender(templates.senders)
  const queue = useMemo(() => items.filter((a) => a.status !== 'resolved' && a.student.whatsappNumber), [items])
  const withoutNumber = items.filter((a) => a.status !== 'resolved' && !a.student.whatsappNumber)
  const [index, setIndex] = useState(0)
  const [done, setDone] = useState(0)
  const current = queue[index]
  const [text, setText] = useState('')
  const [to, setTo] = useState('')
  useEffect(() => {
    if (!current) return
    setText(buildRelanceMessage(current, templates))
    setTo(asLocal(current.student.whatsappNumber))
  }, [current, templates])
  const number = normalizePhone(to)

  const send = async (channel: 'whatsapp' | 'sms') => {
    if (!current) return
    try {
      await alertService.relance(current.id, channel, { to: number ? `+${number}` : undefined, from: sender || undefined })
      setDone((d) => d + 1)
      onSent()
    } catch (e) {
      toast.error(apiError(e, "La relance n'a pas pu être notée"))
    }
    setIndex((i) => i + 1)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
        <Glass className="p-4 space-y-3 bg-[#0f2366]">
          <div className="flex items-center justify-between">
            <p className="text-white font-semibold">📲 Relance en série</p>
            <button className="text-white/60 hover:text-white text-sm" onClick={onClose}>Fermer ✕</button>
          </div>
          {queue.length === 0 ? (
            <p className="text-white/70 text-sm">Aucun étudiant de cette liste n&apos;a de numéro utilisable.</p>
          ) : !current ? (
            <p className="text-white/80 text-sm">Terminé : {done} relance(s) envoyée(s) sur {queue.length}. 🙏</p>
          ) : (
            <>
              <p className="text-white/50 text-xs">Étudiant {index + 1} sur {queue.length} · {done} relance(s) faite(s)</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-white">{current.student.fullName}</span>
                <RelanceBadge alert={current} />
              </div>
              <p className="text-white/60 text-xs">{current.kindLabel} : {current.reason}</p>
              <Numbers senders={templates.senders} sender={sender} setSender={setSender} to={to} setTo={setTo} />
              <textarea className={`${inputClass} min-h-[110px]`} rows={5} value={text} onChange={(e) => setText(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                {number && <><a
                  href={whatsappLink(number, text)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => send('whatsapp')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#25D366] hover:opacity-90"
                >
                  WhatsApp
                </a>
                <a href={smsLink(number, text)} onClick={() => send('sms')} className={btnGhost}>SMS</a></>}
                <button className={btnGhost} onClick={() => setIndex((i) => i + 1)}>Passer</button>
              </div>
              <SenderHint sender={sender} />
            </>
          )}
          {withoutNumber.length > 0 && (
            <p className="text-amber-200/80 text-[11px]">
              {withoutNumber.length} étudiant(s) sans numéro utilisable : {withoutNumber.slice(0, 5).map((a) => a.student.fullName).join(', ')}{withoutNumber.length > 5 ? '…' : ''}
            </p>
          )}
        </Glass>
      </div>
    </div>
  )
}
