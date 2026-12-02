// components/v3/PwaSetup.tsx — enregistre le service worker (push + hors ligne) au chargement du site
'use client'

import { useEffect } from 'react'
import { registerServiceWorker } from '@/lib/pwa'

export function PwaSetup() {
  useEffect(() => {
    // Après le chargement, pour ne pas ralentir l'affichage
    const t = setTimeout(() => {
      registerServiceWorker()
    }, 3000)
    return () => clearTimeout(t)
  }, [])
  return null
}
