// lib/certificatePdf.ts — attestation / certificat PDF avec QR code de vérification (phase 6)
import QRCode from 'qrcode'
import type { Certificate } from '@/services/v3Service'
import { getCertificateVerifyUrl } from '@/services/v3Service'

const NAVY: [number, number, number] = [11, 26, 92]
const GOLD: [number, number, number] = [196, 154, 50]

async function loadLogo(): Promise<string | null> {
  try {
    const res = await fetch('/logo-academie.png')
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => resolve(null)
      r.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

function fr(iso: string | null) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export async function downloadCertificatePdf(c: Certificate) {
  if (!c.verifyToken) throw new Error('Certificat non délivré')
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const url = getCertificateVerifyUrl(c.verifyToken)
  const qr = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 500 })
  const logo = await loadLogo()

  doc.setProperties({ title: `${c.kindLabel} ${c.number}`, author: 'Académie de la Grâce' })

  // Cadres
  doc.setDrawColor(...NAVY)
  doc.setLineWidth(2.2)
  doc.rect(8, 8, W - 16, H - 16)
  doc.setDrawColor(...GOLD)
  doc.setLineWidth(0.7)
  doc.rect(12, 12, W - 24, H - 24)

  if (logo) doc.addImage(logo, 'PNG', W / 2 - 11, 17, 22, 22)
  doc.setTextColor(...NAVY)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text('ACADÉMIE DE LA GRÂCE', W / 2, logo ? 46 : 30, { align: 'center' })

  doc.setFont('times', 'bold')
  doc.setFontSize(34)
  doc.setTextColor(...GOLD)
  doc.text(c.kindLabel.toUpperCase(), W / 2, logo ? 62 : 50, { align: 'center' })

  doc.setFont('times', 'italic')
  doc.setFontSize(13)
  doc.setTextColor(60, 60, 60)
  const yBase = logo ? 76 : 66
  doc.text(c.kind === 'certificate' ? 'Nous certifions que' : 'Nous attestons que', W / 2, yBase, { align: 'center' })

  doc.setFont('times', 'bold')
  doc.setFontSize(26)
  doc.setTextColor(...NAVY)
  doc.text(c.student.fullName, W / 2, yBase + 14, { align: 'center' })
  doc.setDrawColor(...GOLD)
  doc.setLineWidth(0.4)
  doc.line(W / 2 - 70, yBase + 17, W / 2 + 70, yBase + 17)

  doc.setFont('times', 'normal')
  doc.setFontSize(13)
  doc.setTextColor(50, 50, 50)
  const details = [
    c.student.matricule ? `Matricule ${c.student.matricule}` : null,
    c.student.serviceName ? `Service ${c.student.serviceName}` : null,
  ].filter(Boolean).join(' · ')
  if (details) doc.text(details, W / 2, yBase + 25, { align: 'center' })
  const body = `a suivi avec succès ${c.programTitle}${c.level !== null ? `, niveau ${c.level}` : ''}${c.academicYear ? `, au titre de l'année académique ${c.academicYear}` : ''}.`
  doc.text(doc.splitTextToSize(body, W - 90), W / 2, yBase + 35, { align: 'center' })

  // Pied : date, signature, QR
  const yFoot = H - 48
  doc.setFontSize(11)
  doc.text(`Délivré le ${fr(c.issuedAt)}`, 30, yFoot + 8)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(110, 110, 110)
  doc.text(`N° ${c.number}`, 30, yFoot + 14)

  doc.setFont('times', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...NAVY)
  doc.text(c.signatory?.title || 'La Direction', W / 2, yFoot + 4, { align: 'center' })
  doc.setDrawColor(150, 150, 150)
  doc.line(W / 2 - 35, yFoot + 20, W / 2 + 35, yFoot + 20)
  if (c.signatory?.name) {
    doc.setFont('times', 'normal')
    doc.setFontSize(11)
    doc.text(c.signatory.name, W / 2, yFoot + 25, { align: 'center' })
  }

  doc.addImage(qr, 'PNG', W - 58, yFoot - 6, 32, 32)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(110, 110, 110)
  doc.text('Scannez pour vérifier', W - 42, yFoot + 29, { align: 'center' })
  doc.text("l'authenticité", W - 42, yFoot + 32, { align: 'center' })

  doc.save(`${c.kind}-${c.number}.pdf`)
}
