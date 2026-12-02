// app/dashboard/student/certificates/page.tsx — « Mes attestations » (phase 6)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { certificateService, Certificate } from '@/services/v3Service'
import { downloadCertificatePdf } from '@/lib/certificatePdf'
import { PageShell, FullPageSpinner, Glass, Empty, ErrorBox, Pill, useRequireRole, apiError, formatDate, btnPrimary, GOLD } from '@/components/v3/ui'

export default function MyCertificatesPage() {
  const { user, loading } = useRequireRole('student')
  const [items, setItems] = useState<Certificate[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setItems((await certificateService.mine()).items)
    } catch (e) {
      setError(apiError(e, 'Impossible de charger vos attestations.'))
    }
  }, [])
  useEffect(() => {
    if (user) load()
  }, [user, load])

  const download = async (c: Certificate) => {
    setBusy(c.id)
    try {
      await downloadCertificatePdf(await certificateService.get(c.id))
    } catch (e) {
      toast.error(apiError(e, 'Téléchargement impossible'))
    } finally {
      setBusy(null)
    }
  }

  if (loading || !user || (!items && !error)) return <FullPageSpinner />
  return (
    <PageShell title="🎓 Mes attestations" subtitle="Attestations et certificats délivrés par l'Académie" backHref="/dashboard/student" maxWidth="max-w-3xl">
      {error ? <ErrorBox message={error} onRetry={load} /> : items && items.length === 0 ? (
        <Glass><Empty>Vous n&apos;avez pas encore d&apos;attestation. Elle est délivrée à la fin de chaque niveau validé.</Empty></Glass>
      ) : (
        <div className="space-y-3">
          {items?.map((c) => (
            <Glass key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-white text-lg">{c.kindLabel}{c.level !== null ? ` — niveau ${c.level}` : ''}</p>
                  <Pill tone={c.status === 'issued' ? 'green' : 'red'}>{c.status === 'issued' ? 'Valide' : 'Révoqué'}</Pill>
                </div>
                <p className="text-white/60 text-sm">{c.programTitle}</p>
                <p className="text-white/40 text-xs">N° {c.number} · délivré le {formatDate(c.issuedAt)}{c.academicYear ? ` · ${c.academicYear}` : ''}</p>
              </div>
              {c.status === 'issued' && (
                <button className={btnPrimary} style={{ background: GOLD }} disabled={busy === c.id} onClick={() => download(c)}>
                  {busy === c.id ? 'Préparation…' : '⬇️ Télécharger (PDF)'}
                </button>
              )}
            </Glass>
          ))}
        </div>
      )}
    </PageShell>
  )
}
