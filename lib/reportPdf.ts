// lib/reportPdf.ts — export PDF d'un rapport v3 (mise en page sobre, en-tête de l'Académie)
import type { Report } from '@/services/v3Service'

const NAVY: [number, number, number] = [11, 26, 92]
const GOLD: [number, number, number] = [224, 184, 74]

function fr(d: string) {
  const x = new Date(d.length === 10 ? `${d}T12:00:00` : d)
  return isNaN(x.getTime()) ? d : x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
}

export async function downloadReportPdf(report: Report) {
  const { jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()

  // En-tête
  doc.setFillColor(...NAVY)
  doc.rect(0, 0, W, 28, 'F')
  doc.setTextColor(...GOLD)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(report.academy.toUpperCase(), 14, 11)
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(16)
  doc.text(report.title, 14, 20)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.text(`Période : du ${fr(report.period.from)} au ${fr(report.period.to)}`, W - 14, 11, { align: 'right' })
  doc.text(`Généré le ${new Date(report.generatedAt).toLocaleString('fr-FR')}`, W - 14, 16, { align: 'right' })

  let y = 36
  doc.setTextColor(60, 60, 60)
  if (report.filters.length) {
    doc.setFontSize(9)
    doc.text(`Filtres : ${report.filters.join(' · ')}`, 14, y)
    y += 6
  }

  for (const section of report.sections) {
    if (y > 260) {
      doc.addPage()
      y = 18
    }
    doc.setTextColor(...NAVY)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text(section.title, 14, y)
    y += 3
    if (section.kpis?.length) {
      autoTable(doc, {
        startY: y,
        head: [section.kpis.map((k) => k.label)],
        body: [section.kpis.map((k) => (k.value === null || k.value === undefined ? '—' : String(k.value)))],
        theme: 'grid',
        styles: { fontSize: 8, halign: 'center' },
        headStyles: { fillColor: [235, 238, 250], textColor: NAVY, fontStyle: 'bold' },
        bodyStyles: { fontSize: 11, fontStyle: 'bold' },
        margin: { left: 14, right: 14 },
      })
      y = (doc as any).lastAutoTable.finalY + 5
    }
    for (const table of section.tables || []) {
      if (y > 265) {
        doc.addPage()
        y = 18
      }
      doc.setTextColor(40, 40, 40)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.5)
      doc.text(table.title, 14, y + 2)
      autoTable(doc, {
        startY: y + 4,
        head: [table.columns],
        body: table.rows.length ? table.rows.map((r) => r.map((c) => (c === null || c === undefined ? '—' : String(c)))) : [[{ content: 'Aucune donnée', colSpan: table.columns.length }]],
        theme: 'striped',
        styles: { fontSize: 8, cellPadding: 1.6 },
        headStyles: { fillColor: NAVY, textColor: 255 },
        margin: { left: 14, right: 14 },
      })
      y = (doc as any).lastAutoTable.finalY + 7
    }
    y += 2
  }

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFontSize(7.5)
    doc.setTextColor(140, 140, 140)
    doc.text(`${report.academy} · ${report.title} · page ${i}/${pages}`, W / 2, 290, { align: 'center' })
  }
  doc.save(`${report.type}-${report.period.from}_${report.period.to}.pdf`)
}
