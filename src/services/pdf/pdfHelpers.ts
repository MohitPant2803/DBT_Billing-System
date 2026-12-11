import { jsPDF } from 'jspdf'
import type { SellerSnapshot } from '@/types/accounting'
import { formatDateDDMMYYYY, formatINR, todayISO } from '@/utils/formatters'

export type PdfOutputAction = 'download' | 'print' | 'blobUrl'

export function formatPdfINR(paise: number): string {
  const rounded = Math.round(paise)
  const neg = rounded < 0
  const formatted = formatINR(Math.abs(rounded), { showSymbol: false })
  return `${neg ? '-' : ''}Rs. ${formatted}`
}

export function formatPdfBalance(signedPaise: number): string {
  const abs = Math.abs(Math.round(signedPaise))
  if (abs === 0) return 'Rs. 0.00 Dr'
  return `${formatPdfINR(abs)} ${signedPaise >= 0 ? 'Dr' : 'Cr'}`
}

export function createA4PortraitDoc(): jsPDF {
  return new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  })
}

export function drawSellerHeader(
  doc: jsPDF,
  seller: SellerSnapshot,
  docTitle: string,
  copyLabel?: string,
): number {
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 10
  const contentWidth = pageWidth - margin * 2

  // Top title band
  doc.setFillColor(15, 23, 42)
  doc.rect(margin, margin, contentWidth, 9, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(docTitle, margin + 3, margin + 6)

  if (copyLabel) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.text(copyLabel, pageWidth - margin - 3, margin + 6, { align: 'right' })
  }

  // Seller details box
  const boxTop = margin + 9
  const boxHeight = 25
  doc.setDrawColor(203, 213, 225)
  doc.setLineWidth(0.3)
  doc.rect(margin, boxTop, contentWidth, boxHeight)

  let textX = margin + 3
  if (seller.logoDataUrl) {
    try {
      doc.addImage(seller.logoDataUrl, 'PNG', margin + 3, boxTop + 2.5, 19, 19)
      textX = margin + 25
    } catch {
      // Ignore invalid image data URLs cleanly
    }
  }

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text(seller.businessName.toUpperCase(), textX, boxTop + 6.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(51, 65, 85)
  const addrLines = [seller.addressLine1, seller.addressLine2].filter(Boolean).join(', ')
  const wrappedAddr = doc.splitTextToSize(addrLines, contentWidth - (textX - margin) - 55)
  doc.text(wrappedAddr, textX, boxTop + 11.5)

  const contactParts = [`Phone: ${seller.phone}`]
  if (seller.email) contactParts.push(`Email: ${seller.email}`)
  doc.text(contactParts.join('  |  '), textX, boxTop + 21)

  // Right aligned GSTIN & State badge
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(15, 23, 42)
  doc.text(`GSTIN: ${seller.gstin}`, pageWidth - margin - 3, boxTop + 7, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(71, 85, 105)
  doc.text(
    `State: ${seller.state} (${seller.stateCode})`,
    pageWidth - margin - 3,
    boxTop + 12.5,
    { align: 'right' },
  )

  return boxTop + boxHeight
}

export function drawPageFooters(doc: jsPDF, leftNote: string): void {
  const totalPages = doc.getNumberOfPages()
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 10
  const generatedStr = `Generated on ${formatDateDDMMYYYY(todayISO())}`

  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i)
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.25)
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(100, 116, 139)
    doc.text(leftNote, margin, pageHeight - 7.5)
    doc.text(
      `${generatedStr}  |  Page ${i} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 7.5,
      { align: 'right' },
    )
  }
}

export function getLastAutoTableY(doc: jsPDF, fallback: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY: number } }
  return withTable.lastAutoTable?.finalY ?? fallback
}

export function handlePdfOutput(
  doc: jsPDF,
  filename: string,
  action: PdfOutputAction = 'download',
): string | void {
  if (action === 'download') {
    doc.save(filename)
    return
  }
  const blob = doc.output('blob')
  const url = URL.createObjectURL(blob)
  if (action === 'print') {
    const win = window.open(url, '_blank')
    if (win) {
      win.addEventListener('load', () => {
        win.focus()
        win.print()
      })
    }
    return url
  }
  return url
}
