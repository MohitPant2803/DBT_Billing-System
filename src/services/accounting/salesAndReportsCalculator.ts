import {
  calculateOutstanding,
} from '@/services/accounting/outstandingCalculator'
import type {
  CreditNote,
  Customer,
  Invoice,
  Payment,
  PaymentMode,
  Refund,
} from '@/types/accounting'
import { PAYMENT_MODES } from '@/types/accounting'
import { todayISO } from '@/utils/formatters'

export interface DateRange {
  fromDate: string
  toDate: string
}

export interface BusinessSalesSummary {
  invoiceCount: number
  grossSalesPaise: number
  totalTaxablePaise: number
  cgstPaise: number
  sgstPaise: number
  igstPaise: number
  totalGstPaise: number
  creditNoteCount: number
  creditNotesTotalPaise: number
  creditNotesTaxablePaise: number
  creditNoteCgstPaise: number
  creditNoteSgstPaise: number
  creditNoteIgstPaise: number
  creditNoteGstPaise: number
  netSalesPaise: number
  netTaxablePaise: number
  netCgstPaise: number
  netSgstPaise: number
  netIgstPaise: number
  netGstPaise: number
}

export interface PaymentCollectionSummary {
  byMode: Record<PaymentMode, number>
  totalCollectionsPaise: number
  totalRefundsPaise: number
  netMovementPaise: number
  paymentCount: number
  refundCount: number
}

export interface CustomerSalesRankingRow {
  customerId: string
  customerName: string
  gstin: string
  invoiceCount: number
  totalSalesPaise: number
  amountReceivedPaise: number
  outstandingPaise: number
  averageInvoiceValuePaise: number
}

export interface MonthlyReportRow {
  monthKey: string // YYYY-MM
  monthLabel: string
  salesPaise: number
  collectionsPaise: number
  creditNotesPaise: number
  refundsPaise: number
  gstChargedPaise: number
  netSalesPaise: number
}

export interface RecentActivityItem {
  id: string
  date: string
  customerId: string
  customerName: string
  transactionType: 'Invoice' | 'Receipt' | 'Credit Note' | 'Refund'
  referenceNumber: string
  amountPaise: number
  status: string
}

function inRange(date: string, range?: DateRange): boolean {
  if (!range) return true
  return date >= range.fromDate && date <= range.toDate
}

export function calculateBusinessSales(
  invoices: Invoice[],
  creditNotes: CreditNote[],
  range?: DateRange,
): BusinessSalesSummary {
  const activeInvoices = invoices.filter(
    (i) => i.baseStatus === 'ISSUED' && inRange(i.invoiceDate, range),
  )
  const activeCreditNotes = creditNotes.filter(
    (c) => c.status === 'ACTIVE' && inRange(c.date, range),
  )

  const grossSalesPaise = activeInvoices.reduce((s, i) => s + i.grandTotalPaise, 0)
  const totalTaxablePaise = activeInvoices.reduce((s, i) => s + i.totalTaxablePaise, 0)
  const cgstPaise = activeInvoices.reduce((s, i) => s + i.cgstTotalPaise, 0)
  const sgstPaise = activeInvoices.reduce((s, i) => s + i.sgstTotalPaise, 0)
  const igstPaise = activeInvoices.reduce((s, i) => s + i.igstTotalPaise, 0)
  const totalGstPaise = activeInvoices.reduce((s, i) => s + i.totalGstPaise, 0)

  const creditNotesTotalPaise = activeCreditNotes.reduce((s, c) => s + c.grandTotalPaise, 0)
  const creditNotesTaxablePaise = activeCreditNotes.reduce((s, c) => s + c.taxableTotalPaise, 0)
  const creditNoteCgstPaise = activeCreditNotes.reduce((s, c) => s + c.cgstTotalPaise, 0)
  const creditNoteSgstPaise = activeCreditNotes.reduce((s, c) => s + c.sgstTotalPaise, 0)
  const creditNoteIgstPaise = activeCreditNotes.reduce((s, c) => s + c.igstTotalPaise, 0)
  const creditNoteGstPaise = activeCreditNotes.reduce((s, c) => s + c.totalGstPaise, 0)

  return {
    invoiceCount: activeInvoices.length,
    grossSalesPaise,
    totalTaxablePaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalGstPaise,
    creditNoteCount: activeCreditNotes.length,
    creditNotesTotalPaise,
    creditNotesTaxablePaise,
    creditNoteCgstPaise,
    creditNoteSgstPaise,
    creditNoteIgstPaise,
    creditNoteGstPaise,
    netSalesPaise: grossSalesPaise - creditNotesTotalPaise,
    netTaxablePaise: totalTaxablePaise - creditNotesTaxablePaise,
    netCgstPaise: cgstPaise - creditNoteCgstPaise,
    netSgstPaise: sgstPaise - creditNoteSgstPaise,
    netIgstPaise: igstPaise - creditNoteIgstPaise,
    netGstPaise: totalGstPaise - creditNoteGstPaise,
  }
}

export function calculatePaymentCollectionReport(
  payments: Payment[],
  refunds: Refund[],
  range?: DateRange,
): PaymentCollectionSummary {
  const byMode: Record<PaymentMode, number> = {
    CASH: 0,
    NEFT: 0,
    RTGS: 0,
    IMPS: 0,
    UPI: 0,
    CHEQUE: 0,
    OTHER: 0,
  }

  const activePayments = payments.filter(
    (p) => p.status === 'ACTIVE' && inRange(p.date, range),
  )
  const activeRefunds = refunds.filter(
    (r) => r.status === 'ACTIVE' && inRange(r.date, range),
  )

  for (const p of activePayments) {
    const mode = PAYMENT_MODES.includes(p.mode) ? p.mode : 'OTHER'
    byMode[mode] += p.amountPaise
  }

  const totalCollectionsPaise = activePayments.reduce((s, p) => s + p.amountPaise, 0)
  const totalRefundsPaise = activeRefunds.reduce((s, r) => s + r.amountPaise, 0)

  return {
    byMode,
    totalCollectionsPaise,
    totalRefundsPaise,
    netMovementPaise: totalCollectionsPaise - totalRefundsPaise,
    paymentCount: activePayments.length,
    refundCount: activeRefunds.length,
  }
}

export function calculateCustomerSalesReport(
  customers: Customer[],
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  refunds: Refund[],
  range?: DateRange,
): CustomerSalesRankingRow[] {
  const summaries = calculateOutstanding(customers, invoices, payments, creditNotes, refunds)

  const rows: CustomerSalesRankingRow[] = customers.map((customer) => {
    const periodInvoices = invoices.filter(
      (i) =>
        i.customerId === customer.id &&
        i.baseStatus === 'ISSUED' &&
        inRange(i.invoiceDate, range),
    )
    const periodPayments = payments.filter(
      (p) =>
        p.customerId === customer.id &&
        p.status === 'ACTIVE' &&
        inRange(p.date, range),
    )

    const totalSalesPaise = periodInvoices.reduce((s, i) => s + i.grandTotalPaise, 0)
    const amountReceivedPaise = periodPayments.reduce((s, p) => s + p.amountPaise, 0)
    const outstandingPaise = summaries.get(customer.id)?.outstandingPayablePaise ?? 0

    return {
      customerId: customer.id,
      customerName: customer.name,
      gstin: customer.gstin,
      invoiceCount: periodInvoices.length,
      totalSalesPaise,
      amountReceivedPaise,
      outstandingPaise,
      averageInvoiceValuePaise:
        periodInvoices.length > 0 ? Math.round(totalSalesPaise / periodInvoices.length) : 0,
    }
  })

  return rows.sort((a, b) => b.totalSalesPaise - a.totalSalesPaise)
}

export function calculateMonthlyReport(
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  refunds: Refund[],
  range?: DateRange,
): MonthlyReportRow[] {
  const buckets = new Map<string, MonthlyReportRow>()
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

  const ensureBucket = (date: string): MonthlyReportRow => {
    const key = date.slice(0, 7)
    const existing = buckets.get(key)
    if (existing) return existing
    const [y, m] = key.split('-')
    const label = `${months[Number(m) - 1] ?? m} ${y}`
    const row: MonthlyReportRow = {
      monthKey: key,
      monthLabel: label,
      salesPaise: 0,
      collectionsPaise: 0,
      creditNotesPaise: 0,
      refundsPaise: 0,
      gstChargedPaise: 0,
      netSalesPaise: 0,
    }
    buckets.set(key, row)
    return row
  }

  for (const inv of invoices) {
    if (inv.baseStatus !== 'ISSUED' || !inRange(inv.invoiceDate, range)) continue
    const b = ensureBucket(inv.invoiceDate)
    b.salesPaise += inv.grandTotalPaise
    b.gstChargedPaise += inv.totalGstPaise
  }

  for (const pay of payments) {
    if (pay.status !== 'ACTIVE' || !inRange(pay.date, range)) continue
    const b = ensureBucket(pay.date)
    b.collectionsPaise += pay.amountPaise
  }

  for (const cn of creditNotes) {
    if (cn.status !== 'ACTIVE' || !inRange(cn.date, range)) continue
    const b = ensureBucket(cn.date)
    b.creditNotesPaise += cn.grandTotalPaise
  }

  for (const rf of refunds) {
    if (rf.status !== 'ACTIVE' || !inRange(rf.date, range)) continue
    const b = ensureBucket(rf.date)
    b.refundsPaise += rf.amountPaise
  }

  return Array.from(buckets.values())
    .map((r) => ({ ...r, netSalesPaise: r.salesPaise - r.creditNotesPaise }))
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
}

export function calculateDashboardMetrics(params: {
  customers: Customer[]
  invoices: Invoice[]
  payments: Payment[]
  creditNotes: CreditNote[]
  refunds: Refund[]
  range?: DateRange
}) {
  const { customers, invoices, payments, creditNotes, refunds, range } = params

  const salesSummary = calculateBusinessSales(invoices, creditNotes, range)
  const collectionsSummary = calculatePaymentCollectionReport(payments, refunds, range)

  // Receivables & advances are current cumulative positions as of today
  const customerBalances = calculateOutstanding(
    customers,
    invoices,
    payments,
    creditNotes,
    refunds,
    todayISO(),
  )

  let totalOutstandingPaise = 0
  let totalAdvancesPaise = 0
  const outstandingByCustomer: Array<{ customerName: string; outstandingPaise: number }> = []

  for (const customer of customers) {
    const summary = customerBalances.get(customer.id)
    if (!summary) continue
    totalOutstandingPaise += summary.outstandingPayablePaise
    totalAdvancesPaise += summary.availableAdvanceAndCreditPaise
    if (summary.outstandingPayablePaise > 0) {
      outstandingByCustomer.push({
        customerName: customer.name,
        outstandingPaise: summary.outstandingPayablePaise,
      })
    }
  }
  outstandingByCustomer.sort((a, b) => b.outstandingPaise - a.outstandingPaise)

  const customerNameMap = new Map(customers.map((c) => [c.id, c.name]))
  const recentActivity: RecentActivityItem[] = [
    ...invoices
      .filter((i) => inRange(i.invoiceDate, range))
      .map((i) => ({
        id: i.id,
        date: i.invoiceDate,
        customerId: i.customerId,
        customerName: customerNameMap.get(i.customerId) ?? i.customerSnapshot.name,
        transactionType: 'Invoice' as const,
        referenceNumber: i.invoiceNumber,
        amountPaise: i.grandTotalPaise,
        status: i.baseStatus,
      })),
    ...payments
      .filter((p) => inRange(p.date, range))
      .map((p) => ({
        id: p.id,
        date: p.date,
        customerId: p.customerId,
        customerName: customerNameMap.get(p.customerId) ?? p.customerSnapshot.name,
        transactionType: 'Receipt' as const,
        referenceNumber: p.receiptNumber,
        amountPaise: p.amountPaise,
        status: p.status,
      })),
    ...creditNotes
      .filter((c) => inRange(c.date, range))
      .map((c) => ({
        id: c.id,
        date: c.date,
        customerId: c.customerId,
        customerName: customerNameMap.get(c.customerId) ?? c.customerSnapshot.name,
        transactionType: 'Credit Note' as const,
        referenceNumber: c.creditNoteNumber,
        amountPaise: c.grandTotalPaise,
        status: c.status,
      })),
    ...refunds
      .filter((r) => inRange(r.date, range))
      .map((r) => ({
        id: r.id,
        date: r.date,
        customerId: r.customerId,
        customerName: customerNameMap.get(r.customerId) ?? r.customerSnapshot.name,
        transactionType: 'Refund' as const,
        referenceNumber: r.refundNumber,
        amountPaise: r.amountPaise,
        status: r.status,
      })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.referenceNumber.localeCompare(a.referenceNumber))
    .slice(0, 15)

  const monthlySeries = calculateMonthlyReport(invoices, payments, creditNotes, refunds, range)
  const topCustomers = calculateCustomerSalesReport(
    customers,
    invoices,
    payments,
    creditNotes,
    refunds,
    range,
  ).slice(0, 6)

  return {
    cards: {
      grossSalesPaise: salesSummary.grossSalesPaise,
      netSalesPaise: salesSummary.netSalesPaise,
      totalReceivedPaise: collectionsSummary.totalCollectionsPaise,
      totalOutstandingPaise,
      totalGstChargedPaise: salesSummary.totalGstPaise,
      totalCustomers: customers.filter((c) => c.isActive).length,
      totalInvoices: salesSummary.invoiceCount,
      totalRefundsPaise: collectionsSummary.totalRefundsPaise,
      customerAdvancesPaise: totalAdvancesPaise,
    },
    salesSummary,
    collectionsSummary,
    monthlySeries,
    outstandingByCustomer: outstandingByCustomer.slice(0, 8),
    topCustomers,
    recentActivity,
  }
}
