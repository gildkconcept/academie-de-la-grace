// app/dashboard/student/assistant/page.tsx — assistant pédagogique IA (phase 8)
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { assistantService, AssistantMessage } from '@/services/v3Service'
import { PageShell, FullPageSpinner, Glass, Spinner, useRequireRole, apiError, formatDate, btnPrimary, btnGhost, GOLD } from '@/components/v3/ui'

type Conv = { id: string; title: string | null; updatedAt: string }
const EXAMPLES = [
  'Explique-moi la parabole du fils prodigue',
  'Quelle est la différence entre la loi et la grâce ?',
  'Aide-moi à réviser le dernier cours',
]

// Mise en forme simple : paragraphes, listes et **gras**, sans interpréter de HTML
function Formatted({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {text.split(/\n{2,}/).map((block, i) => {
        const lines = block.split('\n')
        const isList = lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))
        const fmt = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, k) => (p.startsWith('**') && p.endsWith('**') ? <strong key={k}>{p.slice(2, -2)}</strong> : <span key={k}>{p}</span>))
        if (isList) return <ul key={i} className="list-disc pl-5 space-y-1">{lines.map((l, j) => <li key={j}>{fmt(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''))}</li>)}</ul>
        return <p key={i} className="whitespace-pre-wrap">{fmt(block.replace(/^#+\s*/, ''))}</p>
      })}
    </div>
  )
}

export default function AssistantPage() {
  const { user, loading } = useRequireRole('student')
  const [status, setStatus] = useState<Awaited<ReturnType<typeof assistantService.status>> | null>(null)
  const [convs, setConvs] = useState<Conv[]>([])
  const [current, setCurrent] = useState<string | null>(null)
  const [messages, setMessages] = useState<AssistantMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [showList, setShowList] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  const loadConvs = useCallback(() => assistantService.conversations().then((r) => setConvs(r.items)).catch(() => undefined), [])

  useEffect(() => {
    if (!user) return
    assistantService.status().then(setStatus).catch(() => setStatus({ enabled: false, reason: 'error', dailyLimit: 0, usedToday: 0, remainingToday: 0 }))
    loadConvs()
  }, [user, loadConvs])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const open = async (id: string) => {
    setShowList(false)
    setCurrent(id)
    setMessages([])
    try {
      setMessages((await assistantService.conversation(id)).messages)
    } catch (e) {
      toast.error(apiError(e))
    }
  }

  const send = async (text = input) => {
    const q = text.trim()
    if (!q || sending) return
    setInput('')
    setSending(true)
    const temp: AssistantMessage = { id: -Date.now(), role: 'user', content: q, sources: [], createdAt: new Date().toISOString() }
    setMessages((m) => [...m, temp])
    try {
      const r = await assistantService.ask(q, current)
      setMessages((m) => [...m, r.message])
      if (!current) {
        setCurrent(r.conversationId)
        loadConvs()
      }
      setStatus((s) => (s ? { ...s, remainingToday: r.remainingToday } : s))
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== temp.id))
      setInput(q)
      toast.error(apiError(e, "L'assistant n'a pas pu répondre"))
    } finally {
      setSending(false)
    }
  }

  const remove = async (id: string) => {
    if (!window.confirm('Supprimer cette conversation ?')) return
    await assistantService.deleteConversation(id).catch(() => undefined)
    if (current === id) {
      setCurrent(null)
      setMessages([])
    }
    loadConvs()
  }

  if (loading || !user || !status) return <FullPageSpinner />
  if (!status.enabled) {
    const why = status.reason === 'budget' ? "Le quota mensuel de l'assistant est atteint. Il sera de nouveau disponible le mois prochain." : "L'assistant pédagogique n'est pas encore ouvert. Revenez bientôt !"
    return (
      <PageShell title="🤖 Assistant pédagogique" backHref="/dashboard/student" maxWidth="max-w-3xl">
        <Glass className="p-6 text-center text-white/80">{why}</Glass>
      </PageShell>
    )
  }

  const ConvList = (
    <Glass className="p-3 space-y-1">
      <button className={`${btnGhost} w-full`} onClick={() => { setCurrent(null); setMessages([]); setShowList(false) }}>+ Nouvelle conversation</button>
      {convs.map((c) => (
        <div key={c.id} className={`flex items-center gap-1 rounded-lg ${current === c.id ? 'bg-white/[0.12]' : 'hover:bg-white/[0.06]'}`}>
          <button className="flex-1 text-left p-2 min-w-0" onClick={() => open(c.id)}>
            <p className="text-white/85 text-sm truncate">{c.title || 'Conversation'}</p>
            <p className="text-white/40 text-[11px]">{formatDate(c.updatedAt)}</p>
          </button>
          <button className="text-white/30 hover:text-red-300 px-2" onClick={() => remove(c.id)} aria-label="Supprimer">×</button>
        </div>
      ))}
    </Glass>
  )

  return (
    <PageShell
      title="🤖 Assistant pédagogique"
      subtitle={`${status.remainingToday} question(s) restante(s) aujourd'hui`}
      backHref="/dashboard/student"
      maxWidth="max-w-6xl"
      actions={<button className={`${btnGhost} lg:hidden`} onClick={() => setShowList(!showList)}>Historique</button>}
    >
      <div className="grid lg:grid-cols-[260px_1fr] gap-4">
        <div className={`${showList ? 'block' : 'hidden'} lg:block`}>{ConvList}</div>
        <Glass className="p-3 sm:p-4 flex flex-col min-h-[60vh]">
          <div className="flex-1 space-y-3 overflow-y-auto">
            {messages.length === 0 && !sending && (
              <div className="text-center py-8">
                <p className="text-white/80">Posez une question sur vos cours, un passage biblique ou une notion vue en classe.</p>
                <p className="text-white/40 text-xs mt-1">Les réponses s&apos;appuient d&apos;abord sur les documents de l&apos;Académie. En cas de doute, demandez à vos enseignants.</p>
                <div className="flex flex-wrap justify-center gap-2 mt-4">
                  {EXAMPLES.map((e) => <button key={e} className={btnGhost} onClick={() => send(e)}>{e}</button>)}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'bg-white text-[#0b1a5c]' : 'bg-white/[0.08] text-white/90 border border-white/[0.08]'}`}>
                  {m.role === 'assistant' ? <Formatted text={m.content} /> : <p className="whitespace-pre-wrap">{m.content}</p>}
                  {m.role === 'assistant' && m.sources.length > 0 && (
                    <p className="text-[11px] text-white/45 mt-2">Sources de l&apos;Académie : {m.sources.map((s) => s.title).join(' · ')}</p>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex items-center gap-2 text-white/60 text-sm"><Spinner className="w-4 h-4" /> L&apos;assistant réfléchit…</div>
            )}
            <div ref={endRef} />
          </div>
          <div className="mt-3 flex gap-2 items-end">
            <textarea
              className="flex-1 bg-white/[0.07] border border-white/[0.15] rounded-xl px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none focus:border-white/40 resize-none"
              rows={2}
              maxLength={4000}
              placeholder="Votre question…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
            />
            <button className={btnPrimary} style={{ background: GOLD }} disabled={sending || !input.trim() || status.remainingToday <= 0} onClick={() => send()}>Envoyer</button>
          </div>
        </Glass>
      </div>
    </PageShell>
  )
}
