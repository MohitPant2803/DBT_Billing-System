import autoTable from 'jspdf-autotable'
import { createSellerSnapshot } from '@/constants/businessDefaults'
import {
  createA4PortraitDoc,
  drawPageFooters,
  drawSellerHeader,
  formatPdfBalance,
  formatPdfINR,
  getLastAutoTableY,
  handlePdfOutput,
  type PdfOutputAction,
} from '@/services/pdf/pdfHelpers'
import type { BusinessSettings, CustomerStatementResult } from '@/types/accounting'
import { formatDateDDMMYYYY, formatDateLedger } from '@/utils/formatters'

export function buildCustomerStatementPdfDoc(
  statement: CustomerStatementResult,
  settings: BusinessSettings,
) {
  const doc = createA4PortraitDoc()
  const margin = 10
  const pageWidth = doc.internal.pageSize.getWidth()
  const contentWidth = pageWidth - margin * 2
  const seller = createSellerSnapshot(settings)

  let y = drawSellerHeader(
    doc,
    seller,
    settings.statementHeader || 'CUSTOMER LEDGER STATEMENT',
    `Period: ${formatDateDDMMYYYY(statement.fromDate)} to ${formatDateDDMMYYYY(statement.toDate)}`,
  )

  y += 2
  const cust = statement.customer
  doc.setDrawColor(203, 213, 225)
  doc.rect(margin, y, contentWidth, 24)
  doc.line(margin + contentWidth * 0.62, y, margin + contentWidth * 0.62, y + 24)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)
  doc.text('LEDGER ACCOUNT:', margin + 3, y + 5.5)
  doc.setFontSize(10)
  doc.setTextColor(15, 23, 42)
  doc.text(cust.name, margin + 3, y + 10.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(71, 85, 105)
  const fullAddr = [cust.billingAddress, cust.city, cust.state, cust.pinCode]
    .filter(Boolean)
    .join(', ')
  doc.text(doc.splitTextToSize(fullAddr, contentWidth * 0.62 - 6).slice(0, 2), margin + 3, y + 15)
  doc.text(`GSTIN: ${cust.gstin || 'Unregistered'}`, margin + 3, y + 22)

  const rightX = margin + contentWidth * 0.62 + 3
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(71, 85, 105)
  doc.text('From Date:', rightX, y + 6)
  doc.setTextColor(15, 23, 42)
  doc.text(formatDateDDMMYYYY(statement.fromDate), pageWidth - margin - 3, y + 6, { align: 'right' })

  doc.setTextColor(71, 85, 105)
  doc.text('To Date:', rightX, y + 11.5)
  doc.setTextColor(15, 23, 42)
  doc.text(formatDateDDMMYYYY(statement.toDate), pageWidth - margin - 3, y + 11.5, { align: 'right' })

  doc.setTextColor(71, 85, 105)
  doc.text('Opening Balance:', rightX, y + 17)
  doc.setTextColor(15, 23, 42)
  doc.text(formatPdfBalance(statement.openingSignedPaise), pageWidth - margin - 3, y + 17, {
    align: 'right',
  })

  doc.setTextColor(71, 85, 105)
  doc.text('Closing Balance:', rightX, y + 22)
  doc.setTextColor(55, 48, 163)
  doc.text(formatPdfBalance(statement.closingSignedPaise), pageWidth - margin - 3, y + 22, {
    align: 'right',
  })

  y += 27

  const rows: string[][] = [
    [
      formatDateLedger(statement.fromDate),
      'Opening Balance',
      '-',
      '-',
      statement.openingSignedPaise > 0 ? formatPdfINR(statement.openingBalancePaise) : '-',
      statement.openingSignedPaise < 0 ? formatPdfINR(statement.openingBalancePaise) : '-',
      formatPdfBalance(statement.openingSignedPaise),
    ],
    ...statement.entries.map((entry) => [
      formatDateLedger(entry.date),
      entry.particulars,
      entry.voucherType,
      entry.voucherNumber,
      entry.debitPaise > 0 ? formatPdfINR(entry.debitPaise) : '-',
      entry.creditPaise > 0 ? formatPdfINR(entry.creditPaise) : '-',
      formatPdfBalance(entry.runningBalancePaise),
    ]),
  ]

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 2,
    },
    bodyStyles: {
      fontSize: 7.8,
      textColor: [15, 23, 42],
      cellPadding: 2,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 21, halign: 'left' },
      1: { cellWidth: 51, halign: 'left' },
      2: { cellWidth: 21, halign: 'left' },
      3: { cellWidth: 25, halign: 'left' },
      4: { cellWidth: 23, halign: 'right' },
      5: { cellWidth: 23, halign: 'right' },
      6: { cellWidth: 26, halign: 'right' },
    },
    head: [['Date', 'Particulars', 'Vch Type', 'Vch No.', 'Debit', 'Credit', 'Balance']],
    body: rows,
    didParseCell(hookData) {
      if (hookData.section === 'head' && [4, 5, 6].includes(hookData.column.index)) {
        hookData.cell.styles.halign = 'right'
      }
      if (hookData.section === 'body' && hookData.row.index === 0) {
        hookData.cell.styles.fillColor = [248, 250, 252]
        hookData.cell.styles.fontStyle = 'bold'
      }
    },
  })

  let footerY = getLastAutoTableY(doc, y + 30) + 4
  const pageHeight = doc.internal.pageSize.getHeight()
  if (footerY + 30 > pageHeight - 14) {
    doc.addPage()
    footerY = margin + 4
  }

  // Totals & Closing Summary Box
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(203, 213, 225)
  doc.rect(margin, footerY, contentWidth, 24, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(15, 23, 42)
  doc.text(`Opening Balance: ${formatPdfBalance(statement.openingSignedPaise)}`, margin + 4, footerY + 6.5)
  doc.text(`Total Debit: ${formatPdfINR(statement.totalDebitPaise)}`, margin + 74, footerY + 6.5)
  doc.text(`Total Credit: ${formatPdfINR(statement.totalCreditPaise)}`, margin + 132, footerY + 6.5)

  doc.setFillColor(15, 23, 42)
  doc.rect(margin, footerY + 12, contentWidth, 12, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(9.5)
  doc.text('CLOSING BALANCE', margin + 4, footerY + 19.5)
  doc.text(formatPdfBalance(statement.closingSignedPaise), pageWidth - margin - 4, footerY + 19.5, {
    align: 'right',
  })

  drawPageFooters(
    doc,
    settings.statementFooter || `${seller.businessName} | Customer Statement`,
  )
  return doc
}

export function generateCustomerStatementPdf(
  statement: CustomerStatementResult,
  settings: BusinessSettings,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = buildCustomerStatementPdfDoc(statement, settings)
  const safeName = statement.customer.name.replace(/[^\w.-]+/g, '_')
  return handlePdfOutput(doc, `Statement_${safeName}_${statement.fromDate}_to_${statement.toDate}.pdf`, action)
}
