import autoTable from 'jspdf-autotable'
import { createSellerSnapshot } from '@/constants/businessDefaults'
import type { BusinessTransactionEntry } from '@/services/accounting/ledgerCalculator'
import type {
  BusinessSalesSummary,
  CustomerSalesRankingRow,
  MonthlyReportRow,
  PaymentCollectionSummary,
} from '@/services/accounting/salesAndReportsCalculator'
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
import type { BusinessSettings, Customer, CustomerFinancialSummary } from '@/types/accounting'
import { PAYMENT_MODES } from '@/types/accounting'
import { formatDateDDMMYYYY, formatDateLedger } from '@/utils/formatters'

export function generateOutstandingReportPdf(
  customers: Customer[],
  balances: Map<string, CustomerFinancialSummary>,
  settings: BusinessSettings,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = createA4PortraitDoc()
  const margin = 10
  const seller = createSellerSnapshot(settings)
  const y = drawSellerHeader(doc, seller, 'ALL-CUSTOMER OUTSTANDING REPORT', 'Consolidated Receivables') + 3

  const sorted = [...customers].sort((a, b) => {
    const ba = balances.get(a.id)?.outstandingPayablePaise ?? 0
    const bb = balances.get(b.id)?.outstandingPayablePaise ?? 0
    return bb - ba
  })

  let totSales = 0
  let totRec = 0
  let totCn = 0
  let totRef = 0
  let totOut = 0
  let totAdv = 0

  const body = sorted.map((c) => {
    const s = balances.get(c.id)
    const sales = s?.totalSalesPaise ?? 0
    const rec = s?.totalPaymentsReceivedPaise ?? 0
    const cn = s?.totalCreditNotesPaise ?? 0
    const ref = s?.totalRefundsPaise ?? 0
    const out = s?.outstandingPayablePaise ?? 0
    const adv = s?.availableAdvanceAndCreditPaise ?? 0
    totSales += sales
    totRec += rec
    totCn += cn
    totRef += ref
    totOut += out
    totAdv += adv
    return [
      c.name,
      formatPdfINR(sales),
      formatPdfINR(rec),
      formatPdfINR(cn),
      formatPdfINR(ref),
      formatPdfINR(out),
      formatPdfINR(adv),
      s?.lastPaymentDate ? formatDateDDMMYYYY(s.lastPaymentDate) : '-',
    ]
  })

  body.push([
    'TOTAL',
    formatPdfINR(totSales),
    formatPdfINR(totRec),
    formatPdfINR(totCn),
    formatPdfINR(totRef),
    formatPdfINR(totOut),
    formatPdfINR(totAdv),
    '-',
  ])

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.3, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 36 },
      1: { cellWidth: 23, halign: 'right' },
      2: { cellWidth: 23, halign: 'right' },
      3: { cellWidth: 21, halign: 'right' },
      4: { cellWidth: 21, halign: 'right' },
      5: { cellWidth: 24, halign: 'right' },
      6: { cellWidth: 22, halign: 'right' },
      7: { cellWidth: 20, halign: 'center' },
    },
    head: [['Customer', 'Total Sales', 'Received', 'Credit Notes', 'Refunds', 'Outstanding', 'Advance', 'Last Pay']],
    body,
    didParseCell(hook) {
      if (hook.section === 'body' && hook.row.index === body.length - 1) {
        hook.cell.styles.fontStyle = 'bold'
        hook.cell.styles.fillColor = [241, 245, 249]
      }
    },
  })

  drawPageFooters(doc, `${seller.businessName} | All-Customer Outstanding Report`)
  return handlePdfOutput(doc, 'All_Customer_Outstanding_Report.pdf', action)
}

export function generateSalesReportPdf(
  summary: BusinessSalesSummary,
  customerRanking: CustomerSalesRankingRow[],
  fromDate: string,
  toDate: string,
  settings: BusinessSettings,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = createA4PortraitDoc()
  const margin = 10
  const seller = createSellerSnapshot(settings)
  const y =
    drawSellerHeader(
      doc,
      seller,
      'BUSINESS SALES & CUSTOMER-WISE REPORT',
      `${formatDateDDMMYYYY(fromDate)} to ${formatDateDDMMYYYY(toDate)}`,
    ) + 3

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [15, 23, 42] },
    columnStyles: { 0: { cellWidth: 110 }, 1: { cellWidth: 80, halign: 'right' } },
    head: [['Sales Metric', 'Amount']],
    body: [
      ['Total Active Invoices', String(summary.invoiceCount)],
      ['Total Taxable Sales', formatPdfINR(summary.totalTaxablePaise)],
      ['CGST Charged', formatPdfINR(summary.cgstPaise)],
      ['SGST Charged', formatPdfINR(summary.sgstPaise)],
      ['IGST Charged', formatPdfINR(summary.igstPaise)],
      ['Gross Invoice Value (Total Sales)', formatPdfINR(summary.grossSalesPaise)],
      ['Less: Credit Notes Issued', `-${formatPdfINR(summary.creditNotesTotalPaise)}`],
      ['Net Sales', formatPdfINR(summary.netSalesPaise)],
    ],
  })

  const nextY = getLastAutoTableY(doc, y + 40) + 6

  autoTable(doc, {
    startY: nextY,
    margin: { left: margin, right: margin, bottom: 18 },
    showHead: 'everyPage',
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 56 },
      1: { cellWidth: 20, halign: 'center' },
      2: { cellWidth: 29, halign: 'right' },
      3: { cellWidth: 29, halign: 'right' },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 28, halign: 'right' },
    },
    head: [['Customer Name', 'Invoices', 'Total Sales', 'Received', 'Outstanding', 'Avg. Invoice']],
    body: customerRanking.map((r) => [
      r.customerName,
      String(r.invoiceCount),
      formatPdfINR(r.totalSalesPaise),
      formatPdfINR(r.amountReceivedPaise),
      formatPdfINR(r.outstandingPaise),
      formatPdfINR(r.averageInvoiceValuePaise),
    ]),
  })

  drawPageFooters(doc, `${seller.businessName} | Business Sales Report`)
  return handlePdfOutput(doc, `Sales_Report_${fromDate}_to_${toDate}.pdf`, action)
}

export function generatePaymentCollectionReportPdf(
  summary: PaymentCollectionSummary,
  fromDate: string,
  toDate: string,
  settings: BusinessSettings,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = createA4PortraitDoc()
  const margin = 10
  const seller = createSellerSnapshot(settings)
  const y =
    drawSellerHeader(
      doc,
      seller,
      'PAYMENT COLLECTION REPORT',
      `${formatDateDDMMYYYY(fromDate)} to ${formatDateDDMMYYYY(toDate)}`,
    ) + 3

  const rows = [
    ...PAYMENT_MODES.map((m) => [`Collections via ${m}`, formatPdfINR(summary.byMode[m])]),
    ['Total Collections Received', formatPdfINR(summary.totalCollectionsPaise)],
    ['Less: Refunds Paid to Customers', `-${formatPdfINR(summary.totalRefundsPaise)}`],
    ['Net Cash / Bank Movement', formatPdfINR(summary.netMovementPaise)],
  ]

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 18 },
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [15, 23, 42] },
    columnStyles: { 0: { cellWidth: 115 }, 1: { cellWidth: 75, halign: 'right' } },
    head: [['Payment Mode / Summary Line', 'Amount']],
    body: rows,
    didParseCell(hook) {
      if (hook.section === 'body' && hook.row.index >= PAYMENT_MODES.length) {
        hook.cell.styles.fontStyle = 'bold'
        hook.cell.styles.fillColor = [241, 245, 249]
      }
    },
  })

  drawPageFooters(doc, `${seller.businessName} | Payment Collection Report`)
  return handlePdfOutput(doc, `Payment_Collection_Report_${fromDate}_to_${toDate}.pdf`, action)
}

export function generateGstSummaryPdf(
  summary: BusinessSalesSummary,
  fromDate: string,
  toDate: string,
  settings: BusinessSettings,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = createA4PortraitDoc()
  const margin = 10
  const seller = createSellerSnapshot(settings)
  const y =
    drawSellerHeader(
      doc,
      seller,
      'INTERNAL GST SUMMARY REPORT',
      `${formatDateDDMMYYYY(fromDate)} to ${formatDateDDMMYYYY(toDate)}`,
    ) + 3

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 70 },
      1: { cellWidth: 40, halign: 'right' },
      2: { cellWidth: 40, halign: 'right' },
      3: { cellWidth: 40, halign: 'right' },
    },
    head: [['Tax Component', 'Charged on Invoices', 'Credit Note Reversals', 'Net Tax Charged']],
    body: [
      [
        'Taxable Value',
        formatPdfINR(summary.totalTaxablePaise),
        formatPdfINR(summary.creditNotesTaxablePaise),
        formatPdfINR(summary.netTaxablePaise),
      ],
      [
        'CGST',
        formatPdfINR(summary.cgstPaise),
        formatPdfINR(summary.creditNoteCgstPaise),
        formatPdfINR(summary.netCgstPaise),
      ],
      [
        'SGST',
        formatPdfINR(summary.sgstPaise),
        formatPdfINR(summary.creditNoteSgstPaise),
        formatPdfINR(summary.netSgstPaise),
      ],
      [
        'IGST',
        formatPdfINR(summary.igstPaise),
        formatPdfINR(summary.creditNoteIgstPaise),
        formatPdfINR(summary.netIgstPaise),
      ],
      [
        'Total GST',
        formatPdfINR(summary.totalGstPaise),
        formatPdfINR(summary.creditNoteGstPaise),
        formatPdfINR(summary.netGstPaise),
      ],
    ],
  })

  const noteY = getLastAutoTableY(doc, y + 40) + 8
  doc.setFont('helvetica', 'italic')
  doc.setFontSize(8)
  doc.setTextColor(71, 85, 105)
  doc.text(
    'Note: This internal GST summary reflects tax charged on issued invoices net of credit notes. It does not track ITC claims or actual tax challan remittances to the Government.',
    margin,
    noteY,
    { maxWidth: 190 },
  )

  drawPageFooters(doc, `${seller.businessName} | Internal GST Summary`)
  return handlePdfOutput(doc, `GST_Summary_${fromDate}_to_${toDate}.pdf`, action)
}

export function generateBusinessTransactionsPdf(
  entries: BusinessTransactionEntry[],
  fromDate: string,
  toDate: string,
  settings: BusinessSettings,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = createA4PortraitDoc()
  const margin = 10
  const seller = createSellerSnapshot(settings)
  const y =
    drawSellerHeader(
      doc,
      seller,
      'COMPLETE BUSINESS TRANSACTION REPORT',
      `${formatDateDDMMYYYY(fromDate)} to ${formatDateDDMMYYYY(toDate)}`,
    ) + 3

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 18 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.2, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 19 },
      1: { cellWidth: 32 },
      2: { cellWidth: 39 },
      3: { cellWidth: 19 },
      4: { cellWidth: 23 },
      5: { cellWidth: 19, halign: 'right' },
      6: { cellWidth: 19, halign: 'right' },
      7: { cellWidth: 20, halign: 'right' },
    },
    head: [['Date', 'Customer', 'Particulars', 'Vch Type', 'Vch No.', 'Debit', 'Credit', 'Cust. Bal']],
    body: entries.map((e) => [
      formatDateLedger(e.date),
      e.customerName,
      e.particulars,
      e.voucherType,
      e.voucherNumber,
      e.debitPaise > 0 ? formatPdfINR(e.debitPaise) : '-',
      e.creditPaise > 0 ? formatPdfINR(e.creditPaise) : '-',
      formatPdfBalance(e.runningBalancePaise),
    ]),
  })

  drawPageFooters(doc, `${seller.businessName} | Business Transaction Report`)
  return handlePdfOutput(doc, `Business_Transactions_${fromDate}_to_${toDate}.pdf`, action)
}

export function generateMonthlyReportPdf(
  rows: MonthlyReportRow[],
  fromDate: string,
  toDate: string,
  settings: BusinessSettings,
  action: PdfOutputAction = 'download',
): string | void {
  const doc = createA4PortraitDoc()
  const margin = 10
  const seller = createSellerSnapshot(settings)
  const y =
    drawSellerHeader(
      doc,
      seller,
      'MONTHLY FINANCIAL SUMMARY REPORT',
      `${formatDateDDMMYYYY(fromDate)} to ${formatDateDDMMYYYY(toDate)}`,
    ) + 3

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin, bottom: 18 },
    showHead: 'everyPage',
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.8 },
    bodyStyles: { fontSize: 7.8, textColor: [15, 23, 42] },
    columnStyles: {
      0: { cellWidth: 26 },
      1: { cellWidth: 28, halign: 'right' },
      2: { cellWidth: 28, halign: 'right' },
      3: { cellWidth: 27, halign: 'right' },
      4: { cellWidth: 27, halign: 'right' },
      5: { cellWidth: 27, halign: 'right' },
      6: { cellWidth: 27, halign: 'right' },
    },
    head: [['Month', 'Gross Sales', 'Collections', 'Credit Notes', 'Refunds', 'GST Charged', 'Net Sales']],
    body: rows.map((r) => [
      r.monthLabel,
      formatPdfINR(r.salesPaise),
      formatPdfINR(r.collectionsPaise),
      formatPdfINR(r.creditNotesPaise),
      formatPdfINR(r.refundsPaise),
      formatPdfINR(r.gstChargedPaise),
      formatPdfINR(r.netSalesPaise),
    ]),
  })

  drawPageFooters(doc, `${seller.businessName} | Monthly Report`)
  return handlePdfOutput(doc, `Monthly_Report_${fromDate}_to_${toDate}.pdf`, action)
}
