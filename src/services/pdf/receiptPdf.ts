import autoTable from 'jspdf-autotable'
import {
  createA4PortraitDoc,
  drawPageFooters,
  drawSellerHeader,
  formatPdfINR,
  getLastAutoTableY,
  handlePdfOutput,
  type PdfOutputAction,
} from '@/services/pdf/pdfHelpers'
import type { Payment } from '@/types/accounting'
import { amountInIndianWords, formatDateDDMMYYYY } from '@/utils/formatters'

export function buildReceiptPdfDoc(payment: Payment) {
  const doc = createA4PortraitDoc()
  const margin = 10
  const pageWidth = doc.internal.pageSize.getWidth()
  const contentWidth = pageWidth - margin * 2

  let y = drawSellerHeader(
    doc,
    payment.sellerSnapshot,
    'PAYMENT RECEIPT',
    payment.status === 'CANCELLED' ? 'CANCELLED' : 'Official Receipt',
  )

  y += 3
  doc.setDrawColor(203, 213, 225)
  doc.rect(margin, y, contentWidth, 34)
  doc.line(margin + contentWidth / 2, y, margin + contentWidth / 2, y + 34)

  const leftX = margin + 3
  const rightX = margin + contentWidth / 2 + 3
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(51, 65, 85)
  doc.text('RECEIVED FROM:', leftX, y + 5.5)
  doc.setFontSize(9.5)
  doc.setTextColor(15, 23, 42)
  doc.text(payment.customerSnapshot.name, leftX, y + 10.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(71, 85, 105)
  const addr = doc.splitTextToSize(
    [
      payment.customerSnapshot.billingAddress,
      payment.customerSnapshot.city,
      payment.customerSnapshot.state,
    ]
      .filter(Boolean)
      .join(', '),
    contentWidth / 2 - 6,
  )
  doc.text(addr, leftX, y + 15.5)
  doc.text(`GSTIN: ${payment.customerSnapshot.gstin || 'Unregistered'}`, leftX, y + 29)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(71, 85, 105)
  doc.text('Receipt No.:', rightX, y + 6)
  doc.setTextColor(15, 23, 42)
  doc.text(payment.receiptNumber, rightX + 34, y + 6)

  doc.setTextColor(71, 85, 105)
  doc.text('Receipt Date:', rightX, y + 12)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  doc.text(formatDateDDMMYYYY(payment.date), rightX + 34, y + 12)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(71, 85, 105)
  doc.text('Payment Mode:', rightX, y + 18)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  doc.text(payment.mode, rightX + 34, y + 18)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(71, 85, 105)
  doc.text('Account:', rightX, y + 24)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  doc.text(payment.accountName || '-', rightX + 34, y + 24)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(71, 85, 105)
  doc.text('Ref. Number:', rightX, y + 30)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  doc.text(payment.referenceNumber || '-', rightX + 34, y + 30)

  y += 38

  // Amount highlight band
  doc.setFillColor(241, 245, 249)
  doc.rect(margin, y, contentWidth, 16, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(15, 23, 42)
  doc.text('Amount Received:', margin + 4, y + 6.5)
  doc.setFontSize(12)
  doc.setTextColor(55, 48, 163)
  doc.text(formatPdfINR(payment.amountPaise), pageWidth - margin - 4, y + 6.5, { align: 'right' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(51, 65, 85)
  doc.text(`In Words: ${amountInIndianWords(payment.amountPaise)}`, margin + 4, y + 12.5)

  y += 21

  // Allocation breakdown
  const allocatedSum = payment.allocations.reduce((s, a) => s + a.amountPaise, 0)
  const unallocated = Math.max(0, payment.amountPaise - allocatedSum)

  const allocRows = payment.allocations.map((a, idx) => [
    String(idx + 1),
    a.targetType === 'OPENING_BALANCE' ? 'Opening Receivable Balance' : `Invoice ${a.invoiceNumber ?? a.invoiceId}`,
    a.targetType === 'OPENING_BALANCE' ? 'Opening Balance' : 'Sales Invoice',
    formatPdfINR(a.amountPaise),
  ])
  if (unallocated > 0) {
    allocRows.push([
      String(allocRows.length + 1),
      'Unallocated Customer Advance (Credit Balance)',
      'Customer Advance',
      formatPdfINR(unallocated),
    ])
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: 94 },
      2: { cellWidth: 44 },
      3: { cellWidth: 40, halign: 'right' },
    },
    head: [['#', 'Particulars / Against Reference', 'Allocation Type', 'Amount']],
    body: allocRows,
  })

  const afterY = getLastAutoTableY(doc, y + 25) + 8

  if (payment.remarks) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(51, 65, 85)
    doc.text('Remarks:', margin, afterY)
    doc.setFont('helvetica', 'normal')
    doc.text(doc.splitTextToSize(payment.remarks, contentWidth - 20), margin + 18, afterY)
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(15, 23, 42)
  doc.text(`FOR ${payment.sellerSnapshot.businessName}`, pageWidth - margin, afterY + 18, {
    align: 'right',
  })
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(71, 85, 105)
  doc.text('Authorised Signatory', pageWidth - margin, afterY + 30, { align: 'right' })

  drawPageFooters(doc, `${payment.sellerSnapshot.businessName} | Official Payment Receipt`)
  return doc
}

export function generateReceiptPdf(
  payment: Payment,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = buildReceiptPdfDoc(payment)
  const safeNo = payment.receiptNumber.replace(/[^\w.-]+/g, '_')
  return handlePdfOutput(doc, `Receipt_${safeNo}.pdf`, action)
}
