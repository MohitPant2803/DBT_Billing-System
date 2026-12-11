import autoTable from 'jspdf-autotable'
import {
  createA4PortraitDoc,
  drawPageFooters,
  formatPdfINR,
  getLastAutoTableY,
  handlePdfOutput,
  type PdfOutputAction,
} from '@/services/pdf/pdfHelpers'
import type { Invoice } from '@/types/accounting'
import { formatDateDDMMYYYY, formatQuantityFixed3 } from '@/utils/formatters'

function getUniformTaxRateLabel(invoice: Invoice): {
  cgstLabel: string
  sgstLabel: string
  igstLabel: string
} {
  const rates = Array.from(new Set(invoice.items.map((i) => i.gstRate)))
  const singleRate = rates.length === 1 ? rates[0] : null

  if (invoice.effectiveTaxMode === 'INTRA') {
    const half = singleRate !== null ? singleRate / 2 : null
    return {
      cgstLabel: half !== null ? `CGST ${half}%` : 'CGST',
      sgstLabel: half !== null ? `SGST ${half}%` : 'SGST',
      igstLabel: 'IGST',
    }
  }
  return {
    cgstLabel: 'CGST',
    sgstLabel: 'SGST',
    igstLabel: singleRate !== null ? `IGST ${singleRate}%` : 'IGST',
  }
}

export function buildInvoicePdfDoc(invoice: Invoice) {
  const doc = createA4PortraitDoc()
  const margin = 10
  const pageWidth = doc.internal.pageSize.getWidth()
  const contentWidth = pageWidth - margin * 2
  const seller = invoice.sellerSnapshot
  const cust = invoice.customerSnapshot

  const copyLabel =
    invoice.baseStatus === 'CANCELLED'
      ? 'CANCELLED INVOICE'
      : invoice.baseStatus === 'DRAFT'
        ? 'DRAFT PREVIEW'
        : 'Original for Recipient'

  // Top labels above outer border (exact match to GST bill)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(15, 23, 42)
  doc.text('GST INVOICE', margin + 28, margin + 4)
  doc.text(copyLabel, pageWidth - margin - 24, margin + 4, { align: 'right' })

  let y = margin + 6

  // Centered Seller Header Box
  const headerHeight = 25
  doc.setDrawColor(51, 65, 85)
  doc.setLineWidth(0.35)
  doc.rect(margin, y, contentWidth, headerHeight)

  if (seller.logoDataUrl) {
    try {
      doc.addImage(seller.logoDataUrl, 'PNG', margin + 3, y + 3, 18, 18)
    } catch {
      // Ignore invalid logo data URL
    }
  }

  const centerX = pageWidth / 2
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.setTextColor(15, 23, 42)
  doc.text(seller.businessName.toUpperCase(), centerX, y + 6.5, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(30, 41, 59)
  if (seller.addressLine1) {
    doc.text(seller.addressLine1, centerX, y + 11.5, { align: 'center' })
  }
  if (seller.addressLine2) {
    doc.text(seller.addressLine2, centerX, y + 16, { align: 'center' })
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(15, 23, 42)
  doc.text(
    `GSTIN NO. - ${seller.gstin} ,   PHONE NO. ${seller.phone}`,
    centerX,
    y + 21.5,
    { align: 'center' },
  )

  y += headerHeight

  // Invoice Meta & Dispatch Grid (exact 5 left fields, 3 right fields from GST bill)
  const metaHeight = 27
  doc.rect(margin, y, contentWidth, metaHeight)

  const leftLabelX = margin + 12
  const leftValX = margin + 50
  const rightLabelX = margin + contentWidth * 0.56
  const rightValX = margin + contentWidth * 0.78

  const drawMeta = (lx: number, vx: number, rowY: number, label: string, val: string, bold = false) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.2)
    doc.setTextColor(30, 41, 59)
    doc.text(label, lx, rowY)
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setTextColor(15, 23, 42)
    doc.text(val || '-', vx, rowY)
  }

  drawMeta(leftLabelX, leftValX, y + 5.5, 'Invoice No.', invoice.invoiceNumber, true)
  drawMeta(leftLabelX, leftValX, y + 10.5, 'Invoice Date', formatDateDDMMYYYY(invoice.invoiceDate))
  drawMeta(leftLabelX, leftValX, y + 15.5, 'Place of Supply', invoice.placeOfSupply || '-')
  drawMeta(leftLabelX, leftValX, y + 20.5, 'GR / NO.', invoice.grNumber || '-')
  drawMeta(
    leftLabelX,
    leftValX,
    y + 25,
    'GR Date',
    invoice.grDate ? formatDateDDMMYYYY(invoice.grDate) : '-',
  )

  drawMeta(rightLabelX, rightValX, y + 6.5, 'TRANSPORT', invoice.transport || 'SELF')
  drawMeta(rightLabelX, rightValX, y + 13, 'VEHICLE NO.', invoice.vehicleNumber || 'N/A')
  drawMeta(rightLabelX, rightValX, y + 19.5, 'STATION', invoice.station || '-')

  y += metaHeight

  // Customer Details Block (Bill To & Ship To)
  const hasSeparateShipTo =
    Boolean(cust.shippingAddress) &&
    cust.shippingAddress.trim() !== cust.billingAddress.trim()

  const partyHeight = hasSeparateShipTo ? 32 : 26
  doc.rect(margin, y, contentWidth, partyHeight)

  if (!hasSeparateShipTo) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(30, 41, 59)
    doc.text('BILL TO & SHIP TO :-', margin + 12, y + 6.5)
    doc.text('GSTIN NO. :-', margin + 12, y + 22)

    const partyX = margin + 62
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(15, 23, 42)
    doc.text(cust.name, partyX, y + 6.5)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.2)
    doc.setTextColor(30, 41, 59)
    const addr = doc.splitTextToSize(cust.billingAddress || '-', contentWidth - 66).slice(0, 2)
    doc.text(addr, partyX, y + 11.5)
    doc.text(
      [cust.city, `${cust.state}${cust.pinCode ? `-${cust.pinCode}` : ''}`]
        .filter(Boolean)
        .join(', '),
      partyX,
      y + 17,
    )

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.8)
    doc.setTextColor(15, 23, 42)
    doc.text(cust.gstin || 'Unregistered', partyX, y + 22)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text(`State Code: ${cust.stateCode || '-'}`, pageWidth - margin - 4, y + 22, {
      align: 'right',
    })
  } else {
    doc.line(margin + contentWidth / 2, y, margin + contentWidth / 2, y + partyHeight)
    const drawParty = (x: number, title: string, address: string) => {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.8)
      doc.setTextColor(51, 65, 85)
      doc.text(title, x, y + 5)
      doc.setFontSize(8.8)
      doc.setTextColor(15, 23, 42)
      doc.text(cust.name, x, y + 10)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      const wrapped = doc
        .splitTextToSize(
          [address, [cust.city, cust.state, cust.pinCode].filter(Boolean).join(', ')]
            .filter(Boolean)
            .join(', '),
          contentWidth / 2 - 6,
        )
        .slice(0, 2)
      doc.text(wrapped, x, y + 14.5)
      doc.setFont('helvetica', 'bold')
      doc.text(
        `GSTIN: ${cust.gstin || 'Unregistered'} (${cust.stateCode || '-'})`,
        x,
        y + 28,
      )
    }
    drawParty(margin + 3, 'BILL TO :-', cust.billingAddress)
    drawParty(margin + contentWidth / 2 + 3, 'SHIP TO :-', cust.shippingAddress)
  }

  y += partyHeight

  // Product Table (6 exact columns, padded to at least 6 visual rows for commercial look)
  const itemRows = invoice.items.map((item) => [
    item.description,
    item.hsnCode || '-',
    formatQuantityFixed3(item.quantity),
    item.unit,
    formatPdfINR(item.ratePaise),
    formatPdfINR(item.taxablePaise),
  ])

  const minVisualRows = 6
  const paddedRows = [...itemRows]
  while (paddedRows.length < minVisualRows) {
    paddedRows.push(['', '', '', '', '', ''])
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 2.2,
      lineColor: [51, 65, 85],
      lineWidth: 0.3,
    },
    bodyStyles: {
      fontSize: 8.2,
      textColor: [15, 23, 42],
      cellPadding: 2.2,
      minCellHeight: 6.2,
      lineColor: [100, 116, 139],
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: 78, halign: 'left' },
      1: { cellWidth: 23, halign: 'center' },
      2: { cellWidth: 22, halign: 'right' },
      3: { cellWidth: 15, halign: 'center' },
      4: { cellWidth: 25, halign: 'right' },
      5: { cellWidth: 27, halign: 'right' },
    },
    head: [['DESCRIPTION OF GOODS', 'HSN CODE', 'QTY.', 'UNIT', 'RATE/ UNIT', 'Amt. (Rs)']],
    body: paddedRows,
    didParseCell(hookData) {
      if (hookData.section === 'head') {
        if ([2, 4, 5].includes(hookData.column.index)) {
          hookData.cell.styles.halign = 'right'
        } else if ([0, 1, 3].includes(hookData.column.index)) {
          hookData.cell.styles.halign = 'center'
        }
      }
    },
  })

  let afterTableY = getLastAutoTableY(doc, y + 40)

  const pageHeight = doc.internal.pageSize.getHeight()
  const bottomBlockHeight = 86
  if (afterTableY + bottomBlockHeight > pageHeight - 14) {
    doc.addPage()
    afterTableY = margin + 4
  }

  // Unified Bottom Commercial Block (Terms & Totals, then Bank Details & Words/Signatory)
  const taxLabels = getUniformTaxRateLabel(invoice)
  const summaryRows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'TOTAL Amount Before GST', value: formatPdfINR(invoice.itemsTaxablePaise), bold: true },
    { label: 'FREIGHT CHARGES', value: formatPdfINR(invoice.freightChargesPaise) },
    {
      label: taxLabels.cgstLabel,
      value: invoice.effectiveTaxMode === 'INTRA' ? formatPdfINR(invoice.cgstTotalPaise) : '-',
    },
    {
      label: taxLabels.sgstLabel,
      value: invoice.effectiveTaxMode === 'INTRA' ? formatPdfINR(invoice.sgstTotalPaise) : '-',
    },
    {
      label: taxLabels.igstLabel,
      value: invoice.effectiveTaxMode === 'INTER' ? formatPdfINR(invoice.igstTotalPaise) : '-',
    },
  ]

  if (invoice.roundOffPaise !== 0) {
    summaryRows.push({ label: 'Round Off', value: formatPdfINR(invoice.roundOffPaise) })
  }
  summaryRows.push({
    label: 'TOTAL Amount After GST',
    value: formatPdfINR(invoice.grandTotalPaise),
    bold: true,
  })

  const rowH = 5.8
  const totalsHeight = summaryRows.length * rowH
  const leftWidth = 102
  const labelColWidth = 61
  const valColWidth = contentWidth - leftWidth - labelColWidth
  const rightX = margin + leftWidth
  const valX = rightX + labelColWidth

  const totalBottomHeight = totalsHeight + 36

  // Outer unified container
  doc.setDrawColor(51, 65, 85)
  doc.setLineWidth(0.35)
  doc.rect(margin, afterTableY, contentWidth, totalBottomHeight)

  // Left Upper: Terms & Conditions
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.8)
  doc.setTextColor(15, 23, 42)
  doc.text('Terms & Conditions:', margin + 2.5, afterTableY + 5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.2)
  doc.setTextColor(30, 41, 59)
  let termY = afterTableY + 9.5
  seller.termsAndConditions.slice(0, 4).forEach((clause, idx) => {
    const wrapped = doc.splitTextToSize(`${idx + 1}) ${clause}`, leftWidth - 5)
    doc.text(wrapped, margin + 2.5, termY)
    termY += wrapped.length * 3.4 + 1
  })

  // Right Upper: Tax & Totals Rows
  summaryRows.forEach((r, idx) => {
    const ry = afterTableY + idx * rowH
    const isFinal = idx === summaryRows.length - 1
    if (isFinal) {
      doc.setFillColor(241, 245, 249)
      doc.rect(rightX, ry, labelColWidth + valColWidth, rowH, 'F')
    }
    doc.setDrawColor(100, 116, 139)
    doc.setLineWidth(0.25)
    doc.rect(rightX, ry, labelColWidth, rowH)
    doc.rect(valX, ry, valColWidth, rowH)

    doc.setFont('helvetica', r.bold ? 'bold' : 'normal')
    doc.setFontSize(isFinal ? 8.3 : 7.8)
    doc.setTextColor(15, 23, 42)
    doc.text(r.label, rightX + labelColWidth / 2, ry + 4, { align: 'center' })
    doc.setFont('helvetica', 'bold')
    doc.text(r.value, valX + valColWidth - 2.5, ry + 4, { align: 'right' })
  })

  // Lower Row Divider (Bank Details on Left, Words + Authorised Signatory on Right)
  const lowerY = afterTableY + totalsHeight
  const lowerH = 36
  doc.setDrawColor(51, 65, 85)
  doc.setLineWidth(0.3)
  doc.line(margin, lowerY, margin + contentWidth, lowerY)
  doc.line(margin + 68, lowerY, margin + 68, lowerY + lowerH)

  // Bank Details (Bottom Left)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.2)
  doc.setTextColor(15, 23, 42)
  doc.text('Bank Details', margin + 2.5, lowerY + 5.5)
  doc.text(seller.bankName, margin + 2.5, lowerY + 11.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(seller.bankBranch, margin + 2.5, lowerY + 17)
  doc.text(`A/C  ${seller.accountNumber}`, margin + 2.5, lowerY + 22.5)
  doc.text(`IFSC ${seller.ifscCode}`, margin + 2.5, lowerY + 28)

  // Words + Authorised Signatory (Bottom Center/Right)
  const rightAreaX = margin + 70.5
  const rightAreaW = contentWidth - 73
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.4)
  doc.setTextColor(15, 23, 42)
  const wordsWrapped = doc.splitTextToSize(invoice.amountInWords, rightAreaW)
  doc.text(wordsWrapped, rightAreaX, lowerY + 5.5)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text(`FOR ${seller.businessName.toUpperCase()}`, pageWidth - margin - 4, lowerY + 18, {
    align: 'right',
  })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.2)
  doc.text('Authorised Signatory', pageWidth - margin - 4, lowerY + 31, { align: 'right' })

  drawPageFooters(
    doc,
    `${seller.businessName} | GSTIN: ${seller.gstin} | Subject to Bahadurgarh Jurisdiction`,
  )
  return doc
}

export function generateInvoicePdf(
  invoice: Invoice,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = buildInvoicePdfDoc(invoice)
  const safeNo = invoice.invoiceNumber.replace(/[^\w.-]+/g, '_')
  return handlePdfOutput(doc, `Invoice_${safeNo}.pdf`, action)
}
