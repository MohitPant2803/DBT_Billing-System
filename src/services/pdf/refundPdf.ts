import {
  createA4PortraitDoc,
  drawPageFooters,
  drawSellerHeader,
  formatPdfINR,
  handlePdfOutput,
  type PdfOutputAction,
} from '@/services/pdf/pdfHelpers'
import type { Refund } from '@/types/accounting'
import { amountInIndianWords, formatDateDDMMYYYY } from '@/utils/formatters'

export function buildRefundPdfDoc(refund: Refund) {
  const doc = createA4PortraitDoc()
  const margin = 10
  const pageWidth = doc.internal.pageSize.getWidth()
  const contentWidth = pageWidth - margin * 2

  let y = drawSellerHeader(
    doc,
    refund.sellerSnapshot,
    'REFUND VOUCHER / RECEIPT',
    refund.status === 'CANCELLED' ? 'CANCELLED' : 'Customer Refund',
  )

  y += 3
  doc.setDrawColor(203, 213, 225)
  doc.rect(margin, y, contentWidth, 38)
  doc.line(margin + contentWidth / 2, y, margin + contentWidth / 2, y + 38)

  const leftX = margin + 3
  const rightX = margin + contentWidth / 2 + 3
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(51, 65, 85)
  doc.text('REFUNDED TO:', leftX, y + 6)
  doc.setFontSize(9.5)
  doc.setTextColor(15, 23, 42)
  doc.text(refund.customerSnapshot.name, leftX, y + 11.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(71, 85, 105)
  doc.text(
    doc.splitTextToSize(refund.customerSnapshot.billingAddress || '-', contentWidth / 2 - 6),
    leftX,
    y + 16.5,
  )
  doc.text(`GSTIN: ${refund.customerSnapshot.gstin || 'Unregistered'}`, leftX, y + 31)

  const sourceLabel =
    refund.refundSource === 'ADVANCE'
      ? 'Unallocated Advance Refund'
      : refund.refundSource === 'CREDIT_NOTE'
        ? `Credit Note Settlement (${refund.relatedCreditNoteNumber ?? '-'})`
        : `Payment Reversal (${refund.relatedReceiptNumber ?? '-'})`

  const rows: Array<[string, string]> = [
    ['Refund No.:', refund.refundNumber],
    ['Refund Date:', formatDateDDMMYYYY(refund.date)],
    ['Payment Mode:', refund.mode],
    ['Paid From A/C:', refund.accountName || '-'],
    ['Ref. Number:', refund.referenceNumber || '-'],
    ['Refund Type:', sourceLabel],
  ]

  rows.forEach(([lbl, val], idx) => {
    const ry = y + 6 + idx * 5.5
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(71, 85, 105)
    doc.text(lbl, rightX, ry)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(val, rightX + 30, ry)
  })

  y += 44
  doc.setFillColor(241, 245, 249)
  doc.rect(margin, y, contentWidth, 18, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(15, 23, 42)
  doc.text('Refund Amount Paid:', margin + 4, y + 7)
  doc.setFontSize(12)
  doc.setTextColor(190, 18, 60)
  doc.text(formatPdfINR(refund.amountPaise), pageWidth - margin - 4, y + 7, { align: 'right' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(51, 65, 85)
  doc.text(`In Words: ${amountInIndianWords(refund.amountPaise)}`, margin + 4, y + 13.5)

  y += 26
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(15, 23, 42)
  doc.text('Reason / Remarks:', margin, y)
  doc.setFont('helvetica', 'normal')
  doc.text(
    doc.splitTextToSize([refund.reason, refund.remarks].filter(Boolean).join(' — ') || '-', contentWidth),
    margin,
    y + 5,
  )

  doc.setFont('helvetica', 'bold')
  doc.text(`FOR ${refund.sellerSnapshot.businessName}`, pageWidth - margin, y + 26, {
    align: 'right',
  })
  doc.setFont('helvetica', 'normal')
  doc.text('Authorised Signatory', pageWidth - margin, y + 38, { align: 'right' })

  drawPageFooters(doc, `${refund.sellerSnapshot.businessName} | Official Refund Voucher`)
  return doc
}

export function generateRefundPdf(
  refund: Refund,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = buildRefundPdfDoc(refund)
  const safeNo = refund.refundNumber.replace(/[^\w.-]+/g, '_')
  return handlePdfOutput(doc, `Refund_${safeNo}.pdf`, action)
}
