// app/dashboard/superadmin/dossiers/[id]/page.tsx — dossier d'un étudiant (administration)
'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { dossierService, Dossier } from '@/services/dossierService'
import { DossierView } from '@/components/v3/DossierView'
import { PageShell, FullPageSpinner, ErrorBox, useRequireRole, apiError, btnGhost } from '@/components/v3/ui'

export default function AdminDossierPage() {
  const { user, loading } = useRequireRole('superadmin')
  const params = useParams<{ id: string }>()
  const id = Array.isArray(params?.id) ? params.id[0] : params?.id
  const [dossier, setDossier] = useState<Dossier | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    setError(null)
    try {
      setDossier(await dossierService.get(id))
    } catch (e) {
      setError(apiError(e, 'Impossible de charger ce dossier.'))
    }
  }, [id])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  if (loading || !user || (!dossier && !error)) return <FullPageSpinner />
  return (
    <PageShell
      title={dossier ? dossier.student.fullName : 'Dossier étudiant'}
      subtitle="Dossier numérique"
      backHref="/dashboard/superadmin/dossiers"
      maxWidth="max-w-6xl"
      actions={dossier && <Link href={`/dashboard/superadmin/cards?student=${dossier.student.id}`} className={btnGhost}>🪪 Carte</Link>}
    >
      {error ? <ErrorBox message={error} onRetry={load} /> : dossier && <DossierView dossier={dossier} admin />}
    </PageShell>
  )
}
