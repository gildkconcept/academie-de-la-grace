// components/v3/PushToggle.tsx — bouton « Recevoir les notifications sur ce téléphone »
'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BellAlertIcon } from '@heroicons/react/24/outline'
import { getPushState, enablePush, disablePush, sendTestPush, PushState } from '@/lib/pwa'
import { apiError } from './ui'

const HELP: Partial<Record<PushState, string>> = {
  'ios-needs-install': "Sur iPhone : ouvrez ce site dans Safari, touchez « Partager » puis « Sur l'écran d'accueil », ouvrez l'application depuis l'écran d'accueil et revenez ici (iOS 16.4 ou plus récent).",
  denied: 'Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur (cadenas à côté de l’adresse), puis réessayez.',
  unsupported: 'Ce navigateur ne permet pas les notifications. Utilisez Chrome (Android) ou Safari (iPhone, depuis l’écran d’accueil).',
  'server-off': "Les notifications ne sont pas encore activées sur le serveur de l'Académie.",
}

export function PushToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getPushState().then(setState).catch(() => setState('unsupported'))
  }, [])

  if (!state) return null
  const toggle = async () => {
    if (HELP[state] && state !== 'denied') {
      toast.info(HELP[state], { duration: 9000 })
      return
    }
    setBusy(true)
    try {
      const next = state === 'on' ? await disablePush() : await enablePush()
      setState(next)
      if (next === 'on') toast.success('Notifications activées sur ce téléphone')
      else if (HELP[next]) toast.info(HELP[next], { duration: 9000 })
    } catch (e) {
      toast.error(apiError(e, 'Activation impossible'))
    } finally {
      setBusy(false)
    }
  }

  if (compact) {
    return (
      <button onClick={toggle} disabled={busy} className="w-full flex items-center gap-3 px-3 py-2 text-sm text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
        <BellAlertIcon className="w-4 h-4" />
        <span>{state === 'on' ? 'Notifications activées ✓' : 'Activer les notifications'}</span>
      </button>
    )
  }
  return (
    <div className="bg-white/[0.06] backdrop-blur-2xl border border-white/[0.1] rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <BellAlertIcon className="w-6 h-6 text-[#e0b84a] shrink-0" />
      <div className="flex-1 text-sm">
        <p className="text-white">{state === 'on' ? 'Notifications activées sur ce téléphone' : 'Recevez les rappels de cours et d’examens sur votre téléphone'}</p>
        {state !== 'on' && state !== 'off' && HELP[state] && <p className="text-white/50 text-xs mt-0.5">{HELP[state]}</p>}
      </div>
      <div className="flex gap-2">
        {state === 'on' && (
          <button className="px-3 py-2 rounded-lg text-sm text-white bg-white/10 hover:bg-white/20" onClick={() => sendTestPush().then(() => toast.success('Notification de test envoyée')).catch((e) => toast.error(apiError(e)))}>
            Tester
          </button>
        )}
        <button onClick={toggle} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-semibold text-[#0b1a5c] disabled:opacity-50" style={{ background: '#e0b84a' }}>
          {busy ? '…' : state === 'on' ? 'Désactiver' : 'Activer'}
        </button>
      </div>
    </div>
  )
}
