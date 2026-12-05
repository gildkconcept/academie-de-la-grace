// components/assistant/AssistantBubble.tsx
// Assistant IA en « bulle » flottante, visible sur toutes les pages de l'espace étudiant.
// - Un bouton rond en bas à droite ; un clic ouvre une fenêtre de conversation.
// - Sur téléphone, la fenêtre prend tout l'écran (plus simple à lire et à taper) ;
//   sur ordinateur, c'est une petite fenêtre en bas à droite.
// - La conversation en cours est gardée pendant la navigation et après un rechargement
//   (sessionStorage de l'onglet). L'historique complet reste sur /dashboard/student/assistant.
// - La bulle n'apparaît que si l'assistant est ouvert par l'administration.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { toast } from 'sonner'
import { ChatBubbleLeftRightIcon, XMarkIcon, PaperAirplaneIcon, PlusIcon } from '@heroicons/react/24/solid'
import { assistantService, AssistantMessage } from '@/services/v3Service'
import { apiError, GOLD } from '@/components/v3/ui'
import { Formatted } from './Formatted'

type Status = Awaited<ReturnType<typeof assistantService.status>>

const CONV_KEY = 'ag_assistant_conv'
const EXAMPLES = [
  'Explique-moi la parabole du fils prodigue',
  'Quelle est la différence entre la loi et la grâce ?',
  'Aide-moi à réviser le dernier cours',
]

function readConv(): string | null {
  try {
    return sessionStorage.getItem(CONV_KEY)
  } catch {
    return null
  }
}
function writeConv(id: string | null) {
  try {
    if (id) sessionStorage.setItem(CONV_KEY, id)
    else sessionStorage.removeItem(CONV_KEY)
  } catch {
    // stockage indisponible : la conversation repartira de zéro au rechargement
  }
}

export function AssistantBubble() {
  const pathname = usePathname()
  const [status, setStatus] = useState<Status | null>(null)
  const [open, setOpen] = useState(false)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AssistantMessage[]>([])
  const [loadingConv, setLoadingConv] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const loadedRef = useRef(false)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // L'assistant est-il ouvert ? (un seul appel au chargement de l'espace étudiant)
  useEffect(() => {
    assistantService.status().then(setStatus).catch(() => setStatus(null))
  }, [])

  // À la première ouverture, on reprend la conversation en cours de cet onglet
  const loadCurrent = useCallback(async () => {
    if (loadedRef.current) return
    loadedRef.current = true
    const id = readConv()
    if (!id) return
    setLoadingConv(true)
    try {
      const conv = await assistantService.conversation(id)
      setConversationId(conv.id)
      setMessages(conv.messages)
    } catch {
      writeConv(null) // conversation supprimée entre-temps : on repart de zéro
    } finally {
      setLoadingConv(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    loadCurrent()
    // Sur téléphone la fenêtre couvre l'écran : on bloque le défilement de la page derrière
    const small = window.matchMedia('(max-width: 639px)').matches
    const prev = document.body.style.overflow
    if (small) document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, loadCurrent])

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending, open])

  const send = async (text = input) => {
    const q = text.trim()
    if (!q || sending) return
    setInput('')
    setSending(true)
    const temp: AssistantMessage = { id: -Date.now(), role: 'user', content: q, sources: [], createdAt: new Date().toISOString() }
    setMessages((m) => [...m, temp])
    try {
      const r = await assistantService.ask(q, conversationId)
      setMessages((m) => [...m, r.message])
      if (r.conversationId !== conversationId) {
        setConversationId(r.conversationId)
        writeConv(r.conversationId)
      }
      setStatus((s) => (s ? { ...s, remainingToday: r.remainingToday } : s))
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== temp.id))
      setInput(q)
      toast.error(apiError(e, "L'assistant n'a pas pu répondre. Réessayez."))
    } finally {
      setSending(false)
    }
  }

  const newConversation = () => {
    setConversationId(null)
    setMessages([])
    writeConv(null)
    inputRef.current?.focus()
  }

  // Pas de bulle si l'assistant est fermé, ni sur la page de l'assistant elle-même
  if (!status?.enabled || pathname?.startsWith('/dashboard/student/assistant')) return null

  // Sur l'accueil étudiant, le bouton « Code de présence » occupe le bas de l'écran :
  // la bulle se place juste au-dessus pour ne pas le cacher.
  const lifted = pathname === '/dashboard/student'
  const noneLeft = status.remainingToday <= 0

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ouvrir l'assistant : posez votre question"
          className={`fixed right-4 sm:right-6 ${lifted ? 'bottom-20 sm:bottom-24 md:bottom-28' : 'bottom-5 sm:bottom-6'} z-[45] flex items-center gap-2 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.45)] text-[#0b1a5c] font-semibold active:scale-95 transition-transform pl-4 pr-5 py-3.5`}
          style={{ background: GOLD }}
        >
          <ChatBubbleLeftRightIcon className="w-6 h-6" />
          <span className="text-sm">Une question ?</span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Assistant pédagogique"
          className="fixed z-[70] inset-0 sm:inset-auto sm:right-6 sm:bottom-6 sm:w-[400px] sm:h-[min(620px,calc(100vh-3rem))] flex flex-col sm:rounded-2xl overflow-hidden border-0 sm:border border-white/[0.15] shadow-[0_32px_64px_rgba(0,0,0,0.55)]"
          style={{ background: 'linear-gradient(160deg, #0b1f6e 0%, #0a1a5a 60%, #071248 100%)' }}
        >
          {/* En-tête */}
          <div className="flex items-center gap-2 px-3 py-3 border-b border-white/[0.1] bg-[rgba(5,15,70,0.6)]">
            <div className="w-10 h-10 rounded-full flex items-center justify-center text-xl shrink-0" style={{ background: GOLD }}>🤖</div>
            <div className="min-w-0 flex-1">
              <p className="text-white font-semibold leading-tight">Assistant de l&apos;Académie</p>
              <p className="text-white/50 text-xs">{noneLeft ? 'Plus de questions pour aujourd’hui' : `${status.remainingToday} question(s) restante(s) aujourd'hui`}</p>
            </div>
            {messages.length > 0 && (
              <button type="button" onClick={newConversation} className="p-2 rounded-lg text-white/70 hover:bg-white/10" aria-label="Nouvelle conversation" title="Nouvelle conversation">
                <PlusIcon className="w-5 h-5" />
              </button>
            )}
            <button type="button" onClick={() => setOpen(false)} className="p-2 rounded-lg text-white/80 hover:bg-white/10" aria-label="Fermer l'assistant">
              <XMarkIcon className="w-6 h-6" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-3 py-4 space-y-3">
            {loadingConv && <p className="text-center text-white/50 text-sm">Chargement de la conversation…</p>}
            {!loadingConv && messages.length === 0 && !sending && (
              <div className="text-center pt-4">
                <p className="text-white/90">Bonjour 👋 Posez votre question sur vos cours, un passage de la Bible ou une notion vue en classe.</p>
                <p className="text-white/45 text-xs mt-2">En cas de doute, demandez à vos enseignants.</p>
                <p className="text-white/60 text-xs mt-5 mb-2">Par exemple :</p>
                <div className="flex flex-col gap-2">
                  {EXAMPLES.map((e) => (
                    <button key={e} type="button" disabled={noneLeft} onClick={() => send(e)} className="text-left text-sm text-white/85 bg-white/[0.07] border border-white/[0.12] rounded-xl px-3 py-2.5 hover:bg-white/[0.12] disabled:opacity-50">
                      {e}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${m.role === 'user' ? 'bg-white text-[#0b1a5c] rounded-br-md' : 'bg-white/[0.09] text-white/90 border border-white/[0.08] rounded-bl-md'}`}>
                  {m.role === 'assistant' ? <Formatted text={m.content} /> : <p className="whitespace-pre-wrap">{m.content}</p>}
                  {m.role === 'assistant' && m.sources.length > 0 && (
                    <p className="text-[11px] text-white/45 mt-2">Sources de l&apos;Académie : {m.sources.map((s) => s.title).join(' · ')}</p>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-md px-4 py-3 bg-white/[0.09] border border-white/[0.08] flex items-center gap-1.5" aria-label="L'assistant écrit">
                  <span className="w-2 h-2 rounded-full bg-white/70 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-2 h-2 rounded-full bg-white/70 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-2 h-2 rounded-full bg-white/70 animate-bounce" />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Saisie */}
          <div className="border-t border-white/[0.1] p-3 bg-[rgba(5,15,70,0.6)]" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            <div className="flex gap-2 items-end">
              <textarea
                ref={inputRef}
                className="flex-1 bg-white border border-white/[0.18] rounded-2xl px-3.5 py-2.5 text-base text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#e0b84a] resize-none max-h-32"
                rows={1}
                maxLength={4000}
                placeholder={noneLeft ? 'Revenez demain pour d’autres questions' : 'Écrivez votre question…'}
                disabled={noneLeft}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  // Entrée envoie sur ordinateur ; sur téléphone, on utilise le bouton
                  if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 640px)').matches) {
                    e.preventDefault()
                    send()
                  }
                }}
              />
              <button
                type="button"
                onClick={() => send()}
                disabled={sending || !input.trim() || noneLeft}
                className="w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-[#0b1a5c] disabled:opacity-40 active:scale-95 transition-transform"
                style={{ background: GOLD }}
                aria-label="Envoyer la question"
              >
                <PaperAirplaneIcon className="w-5 h-5" />
              </button>
            </div>
            <Link href="/dashboard/student/assistant" onClick={() => setOpen(false)} className="block text-center text-white/45 text-xs mt-2 hover:text-white/70">
              Voir mes anciennes conversations
            </Link>
          </div>
        </div>
      )}
    </>
  )
}
