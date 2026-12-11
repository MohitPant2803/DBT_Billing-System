import type {
  CreditNote,
  Customer,
  CustomerFinancialSummary,
  Invoice,
  InvoiceDerivedStatus,
  InvoiceSettlementInfo,
  Payment,
  Refund,
} from '@/types/accounting'
import { todayISO } from '@/utils/formatters'

export function calculateInvoiceSettlements(
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  referenceDate: string = todayISO(),
): Map<string, InvoiceSettlementInfo> {
  const allocatedByInvoice = new Map<string, number>()
  for (const payment of payments) {
    if (payment.status !== 'ACTIVE') continue
    for (const alloc of payment.allocations) {
      if (alloc.targetType === 'INVOICE' && alloc.invoiceId) {
        allocatedByInvoice.set(
          alloc.invoiceId,
          (allocatedByInvoice.get(alloc.invoiceId) ?? 0) + Math.max(0, alloc.amountPaise),
        )
      }
    }
  }

  const creditNotesByInvoice = new Map<string, number>()
  for (const cn of creditNotes) {
    if (cn.status !== 'ACTIVE' || !cn.invoiceId) continue
    creditNotesByInvoice.set(
      cn.invoiceId,
      (creditNotesByInvoice.get(cn.invoiceId) ?? 0) + Math.max(0, cn.grandTotalPaise),
    )
  }

  const result = new Map<string, InvoiceSettlementInfo>()
  for (const inv of invoices) {
    const grossTotalPaise = Math.max(0, inv.grandTotalPaise)
    const creditNoteAppliedPaise =
      inv.baseStatus === 'ISSUED' ? creditNotesByInvoice.get(inv.id) ?? 0 : 0
    const netInvoicePayablePaise = Math.max(0, grossTotalPaise - creditNoteAppliedPaise)
    const allocatedPaidPaise = inv.baseStatus === 'ISSUED' ? allocatedByInvoice.get(inv.id) ?? 0 : 0
    const effectivePaidPaise = Math.min(netInvoicePayablePaise, allocatedPaidPaise)
    const outstandingPaise =
      inv.baseStatus === 'ISSUED' ? Math.max(0, netInvoicePayablePaise - allocatedPaidPaise) : 0
    const overpaidCreditPaise =
      inv.baseStatus === 'ISSUED' ? Math.max(0, allocatedPaidPaise - netInvoicePayablePaise) : 0

    let derivedStatus: InvoiceDerivedStatus
    if (inv.baseStatus === 'DRAFT') {
      derivedStatus = 'DRAFT'
    } else if (inv.baseStatus === 'CANCELLED') {
      derivedStatus = 'CANCELLED'
    } else if (outstandingPaise === 0) {
      derivedStatus = 'PAID'
    } else if (allocatedPaidPaise > 0 || creditNoteAppliedPaise > 0) {
      derivedStatus = 'PARTIALLY_PAID'
    } else if (inv.dueDate && inv.dueDate < referenceDate) {
      derivedStatus = 'OVERDUE'
    } else {
      derivedStatus = 'UNPAID'
    }

    result.set(inv.id, {
      invoiceId: inv.id,
      grossTotalPaise,
      creditNoteAppliedPaise,
      netInvoicePayablePaise,
      allocatedPaidPaise,
      effectivePaidPaise,
      outstandingPaise,
      overpaidCreditPaise,
      derivedStatus,
    })
  }

  return result
}

export function getPaymentAllocatedTotal(payment: Payment): number {
  return payment.allocations.reduce((sum, alloc) => sum + Math.max(0, alloc.amountPaise), 0)
}

export function calculatePaymentRemainingAdvance(
  payment: Payment,
  refunds: Refund[],
): number {
  if (payment.status !== 'ACTIVE') return 0
  const allocated = getPaymentAllocatedTotal(payment)
  const refundedAgainstThisPayment = refunds
    .filter(
      (r) =>
        r.status === 'ACTIVE' &&
        r.relatedPaymentId === payment.id &&
        (r.refundSource === 'ADVANCE' || r.refundSource === 'PAYMENT_REVERSAL'),
    )
    .reduce((sum, r) => sum + Math.max(0, r.amountPaise), 0)

  return Math.max(0, payment.amountPaise - allocated - refundedAgainstThisPayment)
}

export function calculateCustomerAdvances(
  customer: Customer,
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  refunds: Refund[],
): {
  unallocatedAdvancePaise: number
  refundableCreditNotePaise: number
  availableAdvanceAndCreditPaise: number
} {
  const custInvoices = invoices.filter((i) => i.customerId === customer.id)
  const custPayments = payments.filter((p) => p.customerId === customer.id && p.status === 'ACTIVE')
  const custCreditNotes = creditNotes.filter(
    (c) => c.customerId === customer.id && c.status === 'ACTIVE',
  )
  const custRefunds = refunds.filter((r) => r.customerId === customer.id && r.status === 'ACTIVE')

  const settlements = calculateInvoiceSettlements(custInvoices, custPayments, custCreditNotes)

  // Unallocated payment advances (after per-payment linked refunds)
  const paymentAdvanceSum = custPayments.reduce(
    (sum, p) => sum + calculatePaymentRemainingAdvance(p, custRefunds),
    0,
  )

  // Unlinked ADVANCE refunds reduce general advance pool
  const unlinkedAdvanceRefunds = custRefunds
    .filter((r) => r.refundSource === 'ADVANCE' && !r.relatedPaymentId)
    .reduce((sum, r) => sum + Math.max(0, r.amountPaise), 0)

  // Refundable credit notes = excess paid above net invoice payable + standalone CNs not tied to an invoice
  let overpaidFromInvoices = 0
  for (const inv of custInvoices) {
    if (inv.baseStatus !== 'ISSUED') continue
    const info = settlements.get(inv.id)
    if (info) {
      overpaidFromInvoices += info.overpaidCreditPaise
    }
  }
  const standaloneCreditNotes = custCreditNotes
    .filter((cn) => !cn.invoiceId)
    .reduce((sum, cn) => sum + Math.max(0, cn.grandTotalPaise), 0)

  const creditNoteRefunds = custRefunds
    .filter((r) => r.refundSource === 'CREDIT_NOTE')
    .reduce((sum, r) => sum + Math.max(0, r.amountPaise), 0)

  const refundableCreditNotePaise = Math.max(
    0,
    overpaidFromInvoices + standaloneCreditNotes - creditNoteRefunds,
  )

  const openingCr = customer.openingBalanceType === 'CR' ? Math.max(0, customer.openingBalancePaise) : 0
  const unallocatedAdvancePaise = Math.max(0, openingCr + paymentAdvanceSum - unlinkedAdvanceRefunds)

  return {
    unallocatedAdvancePaise,
    refundableCreditNotePaise,
    availableAdvanceAndCreditPaise: unallocatedAdvancePaise + refundableCreditNotePaise,
  }
}

export function calculateCustomerBalance(
  customer: Customer,
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  refunds: Refund[],
  referenceDate: string = todayISO(),
): CustomerFinancialSummary {
  const custInvoices = invoices.filter((i) => i.customerId === customer.id)
  const activeInvoices = custInvoices.filter((i) => i.baseStatus === 'ISSUED')
  const custPayments = payments.filter((p) => p.customerId === customer.id && p.status === 'ACTIVE')
  const custCreditNotes = creditNotes.filter(
    (c) => c.customerId === customer.id && c.status === 'ACTIVE',
  )
  const custRefunds = refunds.filter((r) => r.customerId === customer.id && r.status === 'ACTIVE')

  const openingSignedPaise =
    customer.openingBalanceType === 'DR'
      ? Math.max(0, customer.openingBalancePaise)
      : -Math.max(0, customer.openingBalancePaise)

  const totalSalesPaise = activeInvoices.reduce((s, inv) => s + Math.max(0, inv.grandTotalPaise), 0)
  const totalPaymentsReceivedPaise = custPayments.reduce(
    (s, pay) => s + Math.max(0, pay.amountPaise),
    0,
  )
  const totalAllocatedToInvoicesPaise = custPayments.reduce(
    (s, pay) =>
      s +
      pay.allocations
        .filter((a) => a.targetType === 'INVOICE')
        .reduce((as, a) => as + Math.max(0, a.amountPaise), 0),
    0,
  )
  const totalCreditNotesPaise = custCreditNotes.reduce(
    (s, cn) => s + Math.max(0, cn.grandTotalPaise),
    0,
  )
  const totalRefundsPaise = custRefunds.reduce((s, rf) => s + Math.max(0, rf.amountPaise), 0)

  // Master accounting equation for customer receivables
  const netSignedBalancePaise =
    openingSignedPaise +
    totalSalesPaise -
    totalPaymentsReceivedPaise -
    totalCreditNotesPaise +
    totalRefundsPaise

  const settlements = calculateInvoiceSettlements(
    activeInvoices,
    custPayments,
    custCreditNotes,
    referenceDate,
  )
  let grossInvoiceOutstandingPaise = 0
  for (const inv of activeInvoices) {
    grossInvoiceOutstandingPaise += settlements.get(inv.id)?.outstandingPaise ?? 0
  }

  const openingAllocated = custPayments.reduce(
    (s, p) =>
      s +
      p.allocations
        .filter((a) => a.targetType === 'OPENING_BALANCE')
        .reduce((as, a) => as + Math.max(0, a.amountPaise), 0),
    0,
  )
  if (openingSignedPaise > 0) {
    grossInvoiceOutstandingPaise += Math.max(0, openingSignedPaise - openingAllocated)
  }

  const advances = calculateCustomerAdvances(
    customer,
    custInvoices,
    custPayments,
    custCreditNotes,
    custRefunds,
  )

  const allDates: string[] = [
    ...activeInvoices.map((i) => i.invoiceDate),
    ...custPayments.map((p) => p.date),
    ...custCreditNotes.map((c) => c.date),
    ...custRefunds.map((r) => r.date),
  ].sort()

  const paymentDates = custPayments.map((p) => p.date).sort()

  return {
    customerId: customer.id,
    openingSignedPaise,
    totalSalesPaise,
    totalPaymentsReceivedPaise,
    totalAllocatedToInvoicesPaise,
    totalCreditNotesPaise,
    totalRefundsPaise,
    unallocatedAdvancePaise: advances.unallocatedAdvancePaise,
    refundableCreditNotePaise: advances.refundableCreditNotePaise,
    availableAdvanceAndCreditPaise: advances.availableAdvanceAndCreditPaise,
    grossInvoiceOutstandingPaise,
    netSignedBalancePaise,
    netBalanceType: netSignedBalancePaise >= 0 ? 'DR' : 'CR',
    outstandingPayablePaise: Math.max(0, netSignedBalancePaise),
    advanceCreditBalancePaise: Math.max(0, -netSignedBalancePaise),
    lastTransactionDate: allDates.length > 0 ? allDates[allDates.length - 1] : undefined,
    lastPaymentDate: paymentDates.length > 0 ? paymentDates[paymentDates.length - 1] : undefined,
    invoiceCount: activeInvoices.length,
  }
}

export function calculateOutstanding(
  customers: Customer[],
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  refunds: Refund[],
  referenceDate: string = todayISO(),
): Map<string, CustomerFinancialSummary> {
  const map = new Map<string, CustomerFinancialSummary>()
  for (const customer of customers) {
    map.set(
      customer.id,
      calculateCustomerBalance(customer, invoices, payments, creditNotes, refunds, referenceDate),
    )
  }
  return map
}
