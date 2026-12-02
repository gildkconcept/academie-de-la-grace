// app/verify-certificate/[token]/page.tsx — vérification PUBLIQUE d'une attestation (QR code)
'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { certificateService } from '@/services/v3Service'

function fr(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
}

const VIEW: Record<string, { icon: string; title: string; text: string; color: string; bg: string }> = {
  valid: { icon: '✅', title: 'Document authentique', text: "Ce document a bien été délivré par l'Académie de la Grâce.", color: '#86efac', bg: 'rgba(34,197,94,0.12)' },
  revoked: { icon: '⛔', title: 'Document révoqué', text: "Ce document a été annulé par l'Académie. Il n'est plus valable.", color: '#fca5a5', bg: 'rgba(239,68,68,0.14)' },
  unknown: { icon: '❓', title: 'Document inconnu', text: "Aucun document ne correspond à ce QR code. Il peut s'agir d'une contrefaçon.", color: '#fcd34d', bg: 'rgba(245,158,11,0.14)' },
  rate_limited: { icon: '⏳', title: 'Trop de vérifications', text: 'Patientez une minute puis réessayez.', color: '#cbd5e1', bg: 'rgba(148,163,184,0.14)' },
  error: { icon: '📡', title: 'Vérification impossible', text: 'Impossible de contacter le serveur. Réessayez.', color: '#cbd5e1', bg: 'rgba(148,163,184,0.14)' },
}

export default function VerifyCertificatePage() {
  const params = useParams<{ token: string }>()
  const token = Array.isArray(params?.token) ? params.token[0] : params?.token
  const [result, setResult] = useState<any>(null)

  const verify = useCallback(async () => {
    setResult(null)
    setResult(token ? await certificateService.verify(token) : { valid: false, status: 'unknown' })
  }, [token])
  useEffect(() => {
    verify()
  }, [verify])

  const isValid = result?.valid === true && result?.status === 'valid'
  const view = VIEW[isValid ? 'valid' : VIEW[result?.status] && result?.status !== 'valid' ? result.status : 'error']

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8" style={{ background: 'linear-gradient(135deg, #0a1a5a 0%, #0f2d82 50%, #0a1e64 100%)', fontFamily: "'Crimson Text', Georgia, serif" }}>
      <div className="w-full max-w-md">
        <div className="text-center mb-5">
          <p className="text-xs uppercase tracking-[0.2em]" style={{ color: '#e0b84a' }}>Académie de la Grâce</p>
          <h1 className="text-2xl text-white mt-1" style={{ fontFamily: "'Playfair Display', serif" }}>Vérification d&apos;attestation</h1>
        </div>
        <div className="bg-white/[0.07] backdrop-blur-2xl border border-white/[0.12] rounded-2xl p-6 text-center">
          {!result ? (
            <div className="py-10"><div className="w-10 h-10 border-2 border-white border-t-transparent rounded-full animate-spin mx-auto" /></div>
          ) : (
            <>
              <div className="rounded-xl py-4 px-3 mb-5" style={{ background: view.bg }}>
                <div className="text-4xl mb-1">{view.icon}</div>
                <p className="text-xl font-semibold" style={{ color: view.color }}>{view.title}</p>
                <p className="text-white/70 text-sm mt-1">{view.text}</p>
              </div>
              {isValid && (
                <div className="text-left space-y-2 text-sm">
                  <Row label="Document" value={`${result.kind} n° ${result.number}`} />
                  <Row label="Titulaire" value={result.student?.fullName} />
                  {result.student?.matricule && <Row label="Matricule" value={result.student.matricule} />}
                  <Row label="Formation" value={`${result.programTitle}${result.level !== null && result.level !== undefined ? ` — niveau ${result.level}` : ''}`} />
                  {result.academicYear && <Row label="Année académique" value={result.academicYear} />}
                  <Row label="Délivré le" value={fr(result.issuedAt)} />
                </div>
              )}
              {!isValid && result?.number && <p className="text-white/50 text-sm">Document n° {result.number}{result.revokedAt ? ` · révoqué le ${fr(result.revokedAt)}` : ''}</p>}
              {(result?.status === 'error' || result?.status === 'rate_limited') && (
                <button onClick={verify} className="mt-4 px-4 py-2 rounded-lg text-sm text-white bg-white/10 hover:bg-white/20">Réessayer</button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-white/[0.06] pb-1.5">
      <span className="text-white/50">{label}</span>
      <span className="text-white text-right">{value || '—'}</span>
    </div>
  )
}
