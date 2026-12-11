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
import type { CreditNote } from '@/types/accounting'
import { formatDateDDMMYYYY, formatQuantityFixed3 } from '@/utils/formatters'

export function buildCreditNotePdfDoc(cn: CreditNote) {
  const doc = createA4PortraitDoc()
  const margin = 10
  const pageWidth = doc.internal.pageSize.getWidth()
  const contentWidth = pageWidth - margin * 2

  let y = drawSellerHeader(
    doc,
    cn.sellerSnapshot,
    'CREDIT NOTE (GST)',
    cn.status === 'CANCELLED' ? 'CANCELLED' : 'Original for Recipient',
  )

  y += 2
  doc.setDrawColor(203, 213, 225)
  doc.rect(margin, y, contentWidth, 26)
  doc.line(margin + contentWidth / 2, y, margin + contentWidth / 2, y + 26)

  const leftX = margin + 3
  const rightX = margin + contentWidth / 2 + 3
  doc.setFontSize(8.3)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(15, 23, 42)
  doc.text(`Party: ${cn.customerSnapshot.name}`, leftX, y + 6)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(71, 85, 105)
  doc.text(
    doc.splitTextToSize(cn.customerSnapshot.billingAddress || '-', contentWidth / 2 - 6),
    leftX,
    y + 11,
  )
  doc.text(`GSTIN: ${cn.customerSnapshot.gstin || 'Unregistered'}`, leftX, y + 22)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(71, 85, 105)
  doc.text('Credit Note No.:', rightX, y + 6)
  doc.setTextColor(15, 23, 42)
  doc.text(cn.creditNoteNumber, rightX + 34, y + 6)

  doc.setTextColor(71, 85, 105)
  doc.text('Date:', rightX, y + 11.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  doc.text(formatDateDDMMYYYY(cn.date), rightX + 34, y + 11.5)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(71, 85, 105)
  doc.text('Against Invoice:', rightX, y + 17)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  doc.text(cn.invoiceNumber, rightX + 34, y + 17)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(71, 85, 105)
  doc.text('Reason:', rightX, y + 22.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  doc.text(cn.reason || '-', rightX + 34, y + 22.5)

  y += 30

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    showHead: 'everyPage',
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 62 },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 20, halign: 'right' },
      4: { cellWidth: 13, halign: 'center' },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 20, halign: 'right' },
      7: { cellWidth: 24, halign: 'right' },
    },
    head: [['#', 'Returned Goods', 'HSN', 'Qty.', 'Unit', 'Rate', 'Taxable', 'Total (incl. GST)']],
    body: cn.items.map((item, idx) => [
      String(idx + 1),
      item.description,
      item.hsnCode || '-',
      formatQuantityFixed3(item.returnedQty),
      item.unit,
      formatPdfINR(item.ratePaise),
      formatPdfINR(item.taxablePaise),
      formatPdfINR(item.totalPaise),
    ]),
  })

  const afterY = getLastAutoTableY(doc, y + 25) + 6

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text(`Taxable Value: ${formatPdfINR(cn.taxableTotalPaise)}`, pageWidth - margin, afterY, {
    align: 'right',
  })
  if (cn.effectiveTaxMode === 'INTRA') {
    doc.text(`CGST: ${formatPdfINR(cn.cgstTotalPaise)}`, pageWidth - margin, afterY + 5, {
      align: 'right',
    })
    doc.text(`SGST: ${formatPdfINR(cn.sgstTotalPaise)}`, pageWidth - margin, afterY + 10, {
      align: 'right',
    })
  } else {
    doc.text(`IGST: ${formatPdfINR(cn.igstTotalPaise)}`, pageWidth - margin, afterY + 5, {
      align: 'right',
    })
  }
  doc.setFontSize(10)
  doc.setTextColor(55, 48, 163)
  doc.text(
    `Credit Note Total: ${formatPdfINR(cn.grandTotalPaise)}`,
    pageWidth - margin,
    afterY + 16.5,
    { align: 'right' },
  )

  doc.setFontSize(8)
  doc.setTextColor(15, 23, 42)
  doc.text(`In Words: ${cn.amountInWords}`, margin, afterY + 6)

  doc.text(`FOR ${cn.sellerSnapshot.businessName}`, pageWidth - margin, afterY + 32, {
    align: 'right',
  })
  doc.setFont('helvetica', 'normal')
  doc.text('Authorised Signatory', pageWidth - margin, afterY + 44, { align: 'right' })

  drawPageFooters(doc, `${cn.sellerSnapshot.businessName} | GST Credit Note`)
  return doc
}

export function generateCreditNotePdf(
  cn: CreditNote,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = buildCreditNotePdfDoc(cn)
  const safeNo = cn.creditNoteNumber.replace(/[^\w.-]+/g, '_')
  return handlePdfOutput(doc, `CreditNote_${safeNo}.pdf`, action)
}
