import {
  calculateInvoiceSettlements,
  calculatePaymentRemainingAdvance,
  getPaymentAllocatedTotal,
} from '@/services/accounting/outstandingCalculator'
import type {
  CreditNote,
  Customer,
  Invoice,
  Payment,
  PaymentAllocation,
  Refund,
} from '@/types/accounting'
import { createId } from '@/utils/formatters'

export interface AllocationValidationResult {
  valid: boolean
  error?: string
  totalAllocatedPaise: number
  unallocatedAdvancePaise: number
}

/**
 * Validates that proposed allocations do not exceed the payment amount
 * and do not over-allocate any individual invoice or opening balance.
 */
export function allocatePayment(params: {
  paymentAmountPaise: number
  allocations: PaymentAllocation[]
  customer: Customer
  invoices: Invoice[]
  existingPayments: Payment[]
  creditNotes: CreditNote[]
  excludePaymentId?: string
}): AllocationValidationResult {
  const {
    paymentAmountPaise,
    allocations,
    customer,
    invoices,
    existingPayments,
    creditNotes,
    excludePaymentId,
  } = params

  if (paymentAmountPaise <= 0) {
    return {
      valid: false,
      error: 'Payment amount must be greater than zero.',
      totalAllocatedPaise: 0,
      unallocatedAdvancePaise: 0,
    }
  }

  let totalAllocatedPaise = 0
  const seenInvoices = new Set<string>()
  let openingAllocSum = 0

  const otherPayments = existingPayments.filter((p) => p.id !== excludePaymentId)
  const settlements = calculateInvoiceSettlements(
    invoices.filter((i) => i.customerId === customer.id),
    otherPayments,
    creditNotes,
  )

  for (const alloc of allocations) {
    if (alloc.amountPaise < 0) {
      return {
        valid: false,
        error: 'Allocation amount cannot be negative.',
        totalAllocatedPaise: 0,
        unallocatedAdvancePaise: 0,
      }
    }
    if (alloc.amountPaise === 0) continue

    totalAllocatedPaise += alloc.amountPaise

    if (alloc.targetType === 'OPENING_BALANCE') {
      openingAllocSum += alloc.amountPaise
      const openingAllocatedPreviously = otherPayments
        .filter((p) => p.customerId === customer.id && p.status === 'ACTIVE')
        .reduce(
          (s, p) =>
            s +
            p.allocations
              .filter((a) => a.targetType === 'OPENING_BALANCE')
              .reduce((as, a) => as + a.amountPaise, 0),
          0,
        )
      const openingRemaining =
        customer.openingBalanceType === 'DR'
          ? Math.max(0, customer.openingBalancePaise - openingAllocatedPreviously)
          : 0

      if (openingAllocSum > openingRemaining) {
        return {
          valid: false,
          error: 'Allocation to opening balance exceeds remaining opening balance due.',
          totalAllocatedPaise,
          unallocatedAdvancePaise: 0,
        }
      }
    } else if (alloc.targetType === 'INVOICE' && alloc.invoiceId) {
      if (seenInvoices.has(alloc.invoiceId)) {
        return {
          valid: false,
          error: 'Duplicate invoice allocation in the same payment is not allowed.',
          totalAllocatedPaise,
          unallocatedAdvancePaise: 0,
        }
      }
      seenInvoices.add(alloc.invoiceId)
      const info = settlements.get(alloc.invoiceId)
      if (!info) {
        return {
          valid: false,
          error: 'Referenced invoice was not found or does not belong to this customer.',
          totalAllocatedPaise,
          unallocatedAdvancePaise: 0,
        }
      }
      if (alloc.amountPaise > info.outstandingPaise) {
        return {
          valid: false,
          error: `Allocation to ${alloc.invoiceNumber ?? alloc.invoiceId} exceeds its outstanding balance.`,
          totalAllocatedPaise,
          unallocatedAdvancePaise: 0,
        }
      }
    }
  }

  if (totalAllocatedPaise > paymentAmountPaise) {
    return {
      valid: false,
      error: 'Total allocated amount cannot exceed payment received.',
      totalAllocatedPaise,
      unallocatedAdvancePaise: 0,
    }
  }

  return {
    valid: true,
    totalAllocatedPaise,
    unallocatedAdvancePaise: paymentAmountPaise - totalAllocatedPaise,
  }
}

/**
 * Generates FIFO allocation suggestions across opening Dr balance and unpaid/partially-paid invoices.
 */
export function suggestFifoAllocations(params: {
  paymentAmountPaise: number
  customer: Customer
  invoices: Invoice[]
  existingPayments: Payment[]
  creditNotes: CreditNote[]
}): PaymentAllocation[] {
  const { paymentAmountPaise, customer, invoices, existingPayments, creditNotes } = params
  let remaining = Math.max(0, Math.round(paymentAmountPaise))
  if (remaining === 0) return []

  const allocations: PaymentAllocation[] = []

  if (customer.openingBalanceType === 'DR' && customer.openingBalancePaise > 0) {
    const prevOpeningPaid = existingPayments
      .filter((p) => p.customerId === customer.id && p.status === 'ACTIVE')
      .reduce(
        (s, p) =>
          s +
          p.allocations
            .filter((a) => a.targetType === 'OPENING_BALANCE')
            .reduce((as, a) => as + a.amountPaise, 0),
        0,
      )
    const openingDue = Math.max(0, customer.openingBalancePaise - prevOpeningPaid)
    if (openingDue > 0) {
      const apply = Math.min(remaining, openingDue)
      allocations.push({
        id: createId('alloc'),
        targetType: 'OPENING_BALANCE',
        amountPaise: apply,
      })
      remaining -= apply
    }
  }

  if (remaining === 0) return allocations

  const custInvoices = invoices
    .filter((i) => i.customerId === customer.id && i.baseStatus === 'ISSUED')
    .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate) || a.sequenceNumber - b.sequenceNumber)

  const settlements = calculateInvoiceSettlements(custInvoices, existingPayments, creditNotes)

  for (const inv of custInvoices) {
    if (remaining <= 0) break
    const info = settlements.get(inv.id)
    if (!info || info.outstandingPaise <= 0) continue
    const apply = Math.min(remaining, info.outstandingPaise)
    allocations.push({
      id: createId('alloc'),
      targetType: 'INVOICE',
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      amountPaise: apply,
    })
    remaining -= apply
  }

  return allocations
}

/**
 * Applies existing unallocated customer advances from prior payments against an invoice
 * without creating any duplicate Payment receipt.
 */
export function applyAvailableAdvanceToInvoice(params: {
  invoice: Invoice
  amountToApplyPaise: number
  payments: Payment[]
  refunds: Refund[]
}): { updatedPayments: Payment[]; appliedPaise: number } {
  const { invoice, amountToApplyPaise, payments, refunds } = params
  let remainingNeeded = Math.max(0, Math.round(amountToApplyPaise))
  if (remainingNeeded === 0) {
    return { updatedPayments: [], appliedPaise: 0 }
  }

  const candidatePayments = payments
    .filter((p) => p.customerId === invoice.customerId && p.status === 'ACTIVE')
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))

  const updatedPayments: Payment[] = []
  let appliedPaise = 0

  for (const payment of candidatePayments) {
    if (remainingNeeded <= 0) break
    const availableOnPayment = calculatePaymentRemainingAdvance(payment, refunds)
    if (availableOnPayment <= 0) continue

    const take = Math.min(remainingNeeded, availableOnPayment)
    const existingAlloc = payment.allocations.find(
      (a) => a.targetType === 'INVOICE' && a.invoiceId === invoice.id,
    )

    let nextAllocations: PaymentAllocation[]
    if (existingAlloc) {
      nextAllocations = payment.allocations.map((a) =>
        a.id === existingAlloc.id ? { ...a, amountPaise: a.amountPaise + take } : a,
      )
    } else {
      nextAllocations = [
        ...payment.allocations,
        {
          id: createId('alloc'),
          targetType: 'INVOICE',
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          amountPaise: take,
        },
      ]
    }

    // Safety guard: never exceed payment amount
    const nextTotal = getPaymentAllocatedTotal({ ...payment, allocations: nextAllocations })
    if (nextTotal <= payment.amountPaise) {
      updatedPayments.push({
        ...payment,
        allocations: nextAllocations,
        updatedAt: new Date().toISOString(),
      })
      remainingNeeded -= take
      appliedPaise += take
    }
  }

  return { updatedPayments, appliedPaise }
}
