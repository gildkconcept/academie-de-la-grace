// app/dashboard/student/dossier/page.tsx — « Mon dossier » (phase 1)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { dossierService, Dossier } from '@/services/dossierService'
import { DossierView } from '@/components/v3/DossierView'
import { PageShell, FullPageSpinner, ErrorBox, useRequireRole, apiError } from '@/components/v3/ui'

export default function MyDossierPage() {
  const { user, loading } = useRequireRole('student')
  const [dossier, setDossier] = useState<Dossier | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setDossier(await dossierService.me())
    } catch (e) {
      setError(apiError(e, 'Impossible de charger votre dossier.'))
    }
  }, [])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  if (loading || !user || (!dossier && !error)) return <FullPageSpinner />
  return (
    <PageShell title="📁 Mon dossier" subtitle="Votre parcours à l'Académie" backHref="/dashboard/student" maxWidth="max-w-5xl">
      {error ? <ErrorBox message={error} onRetry={load} /> : dossier && <DossierView dossier={dossier} />}
    </PageShell>
  )
}
