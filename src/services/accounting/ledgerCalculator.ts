import type {
  BalanceType,
  CreditNote,
  Customer,
  CustomerStatementResult,
  Invoice,
  LedgerEntry,
  LedgerVoucherType,
  Payment,
  Refund,
} from '@/types/accounting'

export type LedgerFilterType =
  | 'ALL'
  | 'SALES'
  | 'PAYMENTS'
  | 'CREDIT_NOTES'
  | 'REFUNDS'

export interface GenerateLedgerOptions {
  fromDate?: string
  toDate?: string
  filterType?: LedgerFilterType
  includeCancelled?: boolean
}

interface RawLedgerTx {
  id: string
  customerId: string
  customerName: string
  date: string
  priority: number
  createdAt: string
  particulars: string
  voucherType: LedgerVoucherType
  voucherNumber: string
  sourceType: LedgerEntry['sourceType']
  sourceId: string
  debitPaise: number
  creditPaise: number
  status: 'ACTIVE' | 'CANCELLED'
}

function buildCustomerRawTransactions(
  customer: Customer,
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  refunds: Refund[],
  includeCancelled: boolean,
): RawLedgerTx[] {
  const rows: RawLedgerTx[] = []

  // Sales Invoices (never include drafts; cancelled excluded unless includeCancelled, and if included paired with reversal)
  for (const inv of invoices) {
    if (inv.customerId !== customer.id || inv.baseStatus === 'DRAFT') continue
    if (inv.baseStatus === 'CANCELLED' && !includeCancelled) continue

    const isHistorical = Boolean(inv.isHistoricalReference)
    const particulars = isHistorical
      ? 'Local Sales'
      : `Local Sales (${inv.effectiveTaxMode === 'INTRA' ? 'CGST+SGST' : 'IGST'})`

    rows.push({
      id: `led_inv_${inv.id}`,
      customerId: customer.id,
      customerName: customer.name,
      date: inv.invoiceDate,
      priority: 1,
      createdAt: inv.createdAt,
      particulars,
      voucherType: 'Sales',
      voucherNumber: inv.invoiceNumber,
      sourceType: 'INVOICE',
      sourceId: inv.id,
      debitPaise: inv.grandTotalPaise,
      creditPaise: 0,
      status: inv.baseStatus === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE',
    })

    if (inv.baseStatus === 'CANCELLED' && includeCancelled) {
      rows.push({
        id: `led_inv_rev_${inv.id}`,
        customerId: customer.id,
        customerName: customer.name,
        date: inv.cancelledAt ? inv.cancelledAt.slice(0, 10) : inv.invoiceDate,
        priority: 5,
        createdAt: inv.updatedAt,
        particulars: `Cancelled Invoice Reversal (${inv.invoiceNumber})`,
        voucherType: 'Cancellation Reversal',
        voucherNumber: inv.invoiceNumber,
        sourceType: 'REVERSAL',
        sourceId: inv.id,
        debitPaise: 0,
        creditPaise: inv.grandTotalPaise,
        status: 'CANCELLED',
      })
    }
  }

  // Payments / Receipts
  for (const pay of payments) {
    if (pay.customerId !== customer.id) continue
    if (pay.status === 'CANCELLED' && !includeCancelled) continue

    const particulars = pay.accountName
      ? `${pay.accountName}${pay.referenceNumber ? ` (${pay.referenceNumber})` : ''}`
      : `Payment Received (${pay.mode})`

    rows.push({
      id: `led_pay_${pay.id}`,
      customerId: customer.id,
      customerName: customer.name,
      date: pay.date,
      priority: 3,
      createdAt: pay.createdAt,
      particulars,
      voucherType: 'Receipt',
      voucherNumber: pay.receiptNumber,
      sourceType: 'PAYMENT',
      sourceId: pay.id,
      debitPaise: 0,
      creditPaise: pay.amountPaise,
      status: pay.status,
    })

    if (pay.status === 'CANCELLED' && includeCancelled) {
      rows.push({
        id: `led_pay_rev_${pay.id}`,
        customerId: customer.id,
        customerName: customer.name,
        date: pay.date,
        priority: 5,
        createdAt: pay.updatedAt,
        particulars: `Cancelled Receipt Reversal (${pay.receiptNumber})`,
        voucherType: 'Cancellation Reversal',
        voucherNumber: pay.receiptNumber,
        sourceType: 'REVERSAL',
        sourceId: pay.id,
        debitPaise: pay.amountPaise,
        creditPaise: 0,
        status: 'CANCELLED',
      })
    }
  }

  // Credit Notes
  for (const cn of creditNotes) {
    if (cn.customerId !== customer.id) continue
    if (cn.status === 'CANCELLED' && !includeCancelled) continue

    rows.push({
      id: `led_cn_${cn.id}`,
      customerId: customer.id,
      customerName: customer.name,
      date: cn.date,
      priority: 2,
      createdAt: cn.createdAt,
      particulars: `Credit Note agst ${cn.invoiceNumber || 'Account'}${cn.reason ? ` - ${cn.reason}` : ''}`,
      voucherType: 'Credit Note',
      voucherNumber: cn.creditNoteNumber,
      sourceType: 'CREDIT_NOTE',
      sourceId: cn.id,
      debitPaise: 0,
      creditPaise: cn.grandTotalPaise,
      status: cn.status,
    })

    if (cn.status === 'CANCELLED' && includeCancelled) {
      rows.push({
        id: `led_cn_rev_${cn.id}`,
        customerId: customer.id,
        customerName: customer.name,
        date: cn.date,
        priority: 5,
        createdAt: cn.updatedAt,
        particulars: `Cancelled Credit Note Reversal (${cn.creditNoteNumber})`,
        voucherType: 'Cancellation Reversal',
        voucherNumber: cn.creditNoteNumber,
        sourceType: 'REVERSAL',
        sourceId: cn.id,
        debitPaise: cn.grandTotalPaise,
        creditPaise: 0,
        status: 'CANCELLED',
      })
    }
  }

  // Refunds Paid to Customer (Debit entry: reduces customer's credit balance)
  for (const rf of refunds) {
    if (rf.customerId !== customer.id) continue
    if (rf.status === 'CANCELLED' && !includeCancelled) continue

    const particulars = `Refund (${rf.mode})${rf.accountName ? ` - ${rf.accountName}` : ''}${
      rf.reason ? ` — ${rf.reason}` : ''
    }`

    rows.push({
      id: `led_rf_${rf.id}`,
      customerId: customer.id,
      customerName: customer.name,
      date: rf.date,
      priority: 4,
      createdAt: rf.createdAt,
      particulars,
      voucherType: 'Refund',
      voucherNumber: rf.refundNumber,
      sourceType: 'REFUND',
      sourceId: rf.id,
      debitPaise: rf.amountPaise,
      creditPaise: 0,
      status: rf.status,
    })

    if (rf.status === 'CANCELLED' && includeCancelled) {
      rows.push({
        id: `led_rf_rev_${rf.id}`,
        customerId: customer.id,
        customerName: customer.name,
        date: rf.date,
        priority: 5,
        createdAt: rf.updatedAt,
        particulars: `Cancelled Refund Reversal (${rf.refundNumber})`,
        voucherType: 'Cancellation Reversal',
        voucherNumber: rf.refundNumber,
        sourceType: 'REVERSAL',
        sourceId: rf.id,
        debitPaise: 0,
        creditPaise: rf.amountPaise,
        status: 'CANCELLED',
      })
    }
  }

  return rows.sort((a, b) => {
    const d = a.date.localeCompare(b.date)
    if (d !== 0) return d
    const p = a.priority - b.priority
    if (p !== 0) return p
    const c = a.createdAt.localeCompare(b.createdAt)
    if (c !== 0) return c
    return a.voucherNumber.localeCompare(b.voucherNumber)
  })
}

export function calculateOpeningBalance(
  customer: Customer,
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  refunds: Refund[],
  asOfDate: string,
): { amountPaise: number; balanceType: BalanceType; signedPaise: number } {
  const baseOpening =
    customer.openingBalanceType === 'DR'
      ? Math.max(0, customer.openingBalancePaise)
      : -Math.max(0, customer.openingBalancePaise)

  const rawRows = buildCustomerRawTransactions(
    customer,
    invoices,
    payments,
    creditNotes,
    refunds,
    false,
  )

  let runningSigned =
    customer.openingBalanceDate <= asOfDate ? baseOpening : 0

  for (const row of rawRows) {
    if (row.date < asOfDate) {
      runningSigned += row.debitPaise - row.creditPaise
    }
  }

  return {
    amountPaise: Math.abs(runningSigned),
    balanceType: runningSigned >= 0 ? 'DR' : 'CR',
    signedPaise: runningSigned,
  }
}

export function calculateClosingBalance(
  openingSignedPaise: number,
  totalDebitPaise: number,
  totalCreditPaise: number,
): { amountPaise: number; balanceType: BalanceType; signedPaise: number } {
  const closingSigned = openingSignedPaise + totalDebitPaise - totalCreditPaise
  return {
    amountPaise: Math.abs(closingSigned),
    balanceType: closingSigned >= 0 ? 'DR' : 'CR',
    signedPaise: closingSigned,
  }
}

function matchesFilter(row: RawLedgerTx, filterType: LedgerFilterType): boolean {
  if (filterType === 'ALL') return true
  if (filterType === 'SALES') return row.sourceType === 'INVOICE'
  if (filterType === 'PAYMENTS') return row.sourceType === 'PAYMENT'
  if (filterType === 'CREDIT_NOTES') return row.sourceType === 'CREDIT_NOTE'
  if (filterType === 'REFUNDS') return row.sourceType === 'REFUND'
  return true
}

export function generateLedgerEntries(
  customer: Customer,
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  refunds: Refund[],
  options: GenerateLedgerOptions = {},
): CustomerStatementResult {
  const fromDate = options.fromDate || customer.openingBalanceDate || '2000-01-01'
  const toDate = options.toDate || '2099-12-31'
  const filterType = options.filterType ?? 'ALL'
  const includeCancelled = options.includeCancelled ?? false

  const rawRows = buildCustomerRawTransactions(
    customer,
    invoices,
    payments,
    creditNotes,
    refunds,
    includeCancelled,
  )

  const baseOpening =
    customer.openingBalanceType === 'DR'
      ? Math.max(0, customer.openingBalancePaise)
      : -Math.max(0, customer.openingBalancePaise)

  // Compute opening balance strictly before fromDate
  let openingSigned = customer.openingBalanceDate <= fromDate ? baseOpening : 0
  for (const row of rawRows) {
    if (row.date < fromDate) {
      openingSigned += row.debitPaise - row.creditPaise
    }
  }

  let runningSigned = openingSigned
  let seq = 0
  const periodEntries: LedgerEntry[] = []

  // If fromDate < customer.openingBalanceDate <= toDate and customer has non-zero opening balance,
  // inject the opening balance entry on openingBalanceDate
  let openingInjectedInPeriod = customer.openingBalanceDate <= fromDate

  for (const row of rawRows) {
    if (row.date < fromDate || row.date > toDate) continue

    if (!openingInjectedInPeriod && row.date >= customer.openingBalanceDate && baseOpening !== 0) {
      openingInjectedInPeriod = true
      runningSigned += baseOpening
      seq += 1
      periodEntries.push({
        id: `led_open_${customer.id}`,
        customerId: customer.id,
        customerName: customer.name,
        date: customer.openingBalanceDate,
        sequenceOrder: seq,
        particulars: 'Opening Balance',
        voucherType: 'Opening Balance',
        voucherNumber: '-',
        sourceType: 'OPENING',
        sourceId: customer.id,
        debitPaise: baseOpening > 0 ? baseOpening : 0,
        creditPaise: baseOpening < 0 ? Math.abs(baseOpening) : 0,
        runningBalancePaise: runningSigned,
        balanceType: runningSigned >= 0 ? 'DR' : 'CR',
        status: 'ACTIVE',
      })
    }

    runningSigned += row.debitPaise - row.creditPaise
    seq += 1

    if (matchesFilter(row, filterType)) {
      periodEntries.push({
        id: row.id,
        customerId: row.customerId,
        customerName: row.customerName,
        date: row.date,
        sequenceOrder: seq,
        particulars: row.particulars,
        voucherType: row.voucherType,
        voucherNumber: row.voucherNumber,
        sourceType: row.sourceType,
        sourceId: row.sourceId,
        debitPaise: row.debitPaise,
        creditPaise: row.creditPaise,
        runningBalancePaise: runningSigned,
        balanceType: runningSigned >= 0 ? 'DR' : 'CR',
        status: row.status,
      })
    }
  }

  // If openingBalanceDate is inside (fromDate, toDate] and no transactions happened after it
  if (
    !openingInjectedInPeriod &&
    customer.openingBalanceDate > fromDate &&
    customer.openingBalanceDate <= toDate &&
    baseOpening !== 0
  ) {
    runningSigned += baseOpening
    seq += 1
    periodEntries.push({
      id: `led_open_${customer.id}`,
      customerId: customer.id,
      customerName: customer.name,
      date: customer.openingBalanceDate,
      sequenceOrder: seq,
      particulars: 'Opening Balance',
      voucherType: 'Opening Balance',
      voucherNumber: '-',
      sourceType: 'OPENING',
      sourceId: customer.id,
      debitPaise: baseOpening > 0 ? baseOpening : 0,
      creditPaise: baseOpening < 0 ? Math.abs(baseOpening) : 0,
      runningBalancePaise: runningSigned,
      balanceType: runningSigned >= 0 ? 'DR' : 'CR',
      status: 'ACTIVE',
    })
  }

  const totalDebitPaise = periodEntries.reduce((s, e) => s + e.debitPaise, 0)
  const totalCreditPaise = periodEntries.reduce((s, e) => s + e.creditPaise, 0)

  const closingSigned = filterType === 'ALL' ? runningSigned : runningSigned

  return {
    customer,
    fromDate,
    toDate,
    openingBalancePaise: Math.abs(openingSigned),
    openingBalanceType: openingSigned >= 0 ? 'DR' : 'CR',
    openingSignedPaise: openingSigned,
    entries: periodEntries,
    totalDebitPaise,
    totalCreditPaise,
    closingBalancePaise: Math.abs(closingSigned),
    closingBalanceType: closingSigned >= 0 ? 'DR' : 'CR',
    closingSignedPaise: closingSigned,
  }
}

export interface BusinessTransactionEntry extends LedgerEntry {
  particularsWithCustomer: string
}

export function generateAllBusinessTransactions(
  customers: Customer[],
  invoices: Invoice[],
  payments: Payment[],
  creditNotes: CreditNote[],
  refunds: Refund[],
  options: { fromDate?: string; toDate?: string } = {},
): BusinessTransactionEntry[] {
  const fromDate = options.fromDate || '2000-01-01'
  const toDate = options.toDate || '2099-12-31'

  const allEntries: BusinessTransactionEntry[] = []
  for (const customer of customers) {
    const statement = generateLedgerEntries(customer, invoices, payments, creditNotes, refunds, {
      fromDate,
      toDate,
      filterType: 'ALL',
      includeCancelled: false,
    })
    for (const entry of statement.entries) {
      allEntries.push({
        ...entry,
        particularsWithCustomer: `${customer.name} — ${entry.particulars}`,
      })
    }
  }

  return allEntries.sort((a, b) => {
    const d = a.date.localeCompare(b.date)
    if (d !== 0) return d
    const s = a.sequenceOrder - b.sequenceOrder
    if (s !== 0) return s
    return a.voucherNumber.localeCompare(b.voucherNumber)
  })
}
