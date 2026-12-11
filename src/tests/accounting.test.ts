import { describe, expect, it } from 'vitest'
import { DEFAULT_BUSINESS_SETTINGS, createSellerSnapshot } from '@/constants/businessDefaults'
import { createDemoDataset } from '@/tests/testFixtures'
import { generateLedgerEntries } from '@/services/accounting/ledgerCalculator'
import {
  calculateCustomerAdvances,
  calculateCustomerBalance,
  calculateInvoiceSettlements,
} from '@/services/accounting/outstandingCalculator'
import { calculateBusinessSales } from '@/services/accounting/salesAndReportsCalculator'
import type { CreditNote, Refund } from '@/types/accounting'

describe('Ledger, Credit Notes, Refunds & Reconciliation Engine', () => {
  it('reproduces exact Period 1 and Period 2 balances for ABR ENTERPRISES demo ledger', () => {
    const demo = createDemoDataset()
    const abr = demo.customers[0]

    // Period 1: 14-Mar-2026 to 31-Mar-2026
    const period1 = generateLedgerEntries(
      abr,
      demo.invoices,
      demo.payments,
      demo.creditNotes,
      demo.refunds,
      { fromDate: '2026-03-14', toDate: '2026-03-31' },
    )
    expect(period1.openingBalancePaise).toBe(38862696) // ₹3,88,626.96 Dr
    expect(period1.openingBalanceType).toBe('DR')
    expect(period1.entries).toHaveLength(3)
    expect(period1.totalDebitPaise).toBe(17305700)
    expect(period1.totalCreditPaise).toBe(0)
    expect(period1.closingBalancePaise).toBe(56168396) // ₹5,61,683.96 Dr
    expect(period1.closingBalanceType).toBe('DR')

    // Period 2: 01-Apr-2026 to 31-Aug-2026 (before DBT/26/27-016 on 09-Dec-2026)
    const period2 = generateLedgerEntries(
      abr,
      demo.invoices,
      demo.payments,
      demo.creditNotes,
      demo.refunds,
      { fromDate: '2026-04-01', toDate: '2026-08-31' },
    )
    expect(period2.openingBalancePaise).toBe(56168396) // ₹5,61,683.96 Dr
    expect(period2.entries).toHaveLength(8)
    expect(period2.totalDebitPaise).toBe(15684700)
    expect(period2.totalCreditPaise).toBe(40000000)
    expect(period2.closingBalancePaise).toBe(31853096) // ₹3,18,530.96 Dr
    expect(period2.closingBalanceType).toBe('DR')

    // Full period including DBT/26/27-016 on 09-12-2026 (appears once, never duplicated)
    const full = generateLedgerEntries(
      abr,
      demo.invoices,
      demo.payments,
      demo.creditNotes,
      demo.refunds,
      { fromDate: '2026-03-14', toDate: '2026-12-31' },
    )
    const dbtMatches = full.entries.filter((e) => e.voucherNumber === 'DBT/26/27-016')
    expect(dbtMatches).toHaveLength(1)
    expect(full.closingBalancePaise).toBe(31853096 + 4064174) // ₹3,59,172.70 Dr
  })

  it('handles credit notes and partial instalment refunds without double-subtraction', () => {
    const demo = createDemoDataset()
    const abr = demo.customers[0]
    const seller = createSellerSnapshot(DEFAULT_BUSINESS_SETTINGS)

    // Customer pays ₹20,000 advance
    const advPayment = {
      id: 'pay_adv_20k',
      receiptNumber: 'RCPT-ADV-1',
      customerId: abr.id,
      date: '2026-09-01',
      amountPaise: 2000000,
      mode: 'UPI' as const,
      accountName: 'KOTAK',
      referenceNumber: 'UPI1',
      remarks: '',
      allocations: [],
      sellerSnapshot: seller,
      customerSnapshot: demo.invoices[0].customerSnapshot,
      status: 'ACTIVE' as const,
      isDemo: false,
      createdAt: '2026-09-01T10:00:00Z',
      updatedAt: '2026-09-01T10:00:00Z',
    }

    const baseBalance = calculateCustomerBalance(abr, [], [advPayment], [], [])
    expect(baseBalance.availableAdvanceAndCreditPaise).toBe(2000000)

    // Partial refunds: ₹5,000 + ₹5,000 + ₹10,000
    const refunds: Refund[] = [
      {
        id: 'rf1',
        refundNumber: 'REF-1',
        customerId: abr.id,
        date: '2026-09-02',
        amountPaise: 500000,
        mode: 'NEFT',
        accountName: 'KOTAK',
        referenceNumber: 'R1',
        reason: 'Partial refund 1',
        refundSource: 'ADVANCE',
        relatedPaymentId: advPayment.id,
        remarks: '',
        sellerSnapshot: seller,
        customerSnapshot: demo.invoices[0].customerSnapshot,
        status: 'ACTIVE',
        isDemo: false,
        createdAt: '2026-09-02T10:00:00Z',
        updatedAt: '2026-09-02T10:00:00Z',
      },
      {
        id: 'rf2',
        refundNumber: 'REF-2',
        customerId: abr.id,
        date: '2026-09-09',
        amountPaise: 500000,
        mode: 'NEFT',
        accountName: 'KOTAK',
        referenceNumber: 'R2',
        reason: 'Partial refund 2',
        refundSource: 'ADVANCE',
        relatedPaymentId: advPayment.id,
        remarks: '',
        sellerSnapshot: seller,
        customerSnapshot: demo.invoices[0].customerSnapshot,
        status: 'ACTIVE',
        isDemo: false,
        createdAt: '2026-09-09T10:00:00Z',
        updatedAt: '2026-09-09T10:00:00Z',
      },
      {
        id: 'rf3',
        refundNumber: 'REF-3',
        customerId: abr.id,
        date: '2026-09-16',
        amountPaise: 1000000,
        mode: 'NEFT',
        accountName: 'KOTAK',
        referenceNumber: 'R3',
        reason: 'Final refund',
        refundSource: 'ADVANCE',
        relatedPaymentId: advPayment.id,
        remarks: '',
        sellerSnapshot: seller,
        customerSnapshot: demo.invoices[0].customerSnapshot,
        status: 'ACTIVE',
        isDemo: false,
        createdAt: '2026-09-16T10:00:00Z',
        updatedAt: '2026-09-16T10:00:00Z',
      },
    ]

    const afterTwoRefunds = calculateCustomerAdvances(
      abr,
      [],
      [advPayment],
      [],
      refunds.slice(0, 2),
    )
    expect(afterTwoRefunds.unallocatedAdvancePaise).toBe(1000000)

    const afterAllRefunds = calculateCustomerBalance(abr, [], [advPayment], [], refunds)
    expect(afterAllRefunds.availableAdvanceAndCreditPaise).toBe(0)
    expect(afterAllRefunds.totalRefundsPaise).toBe(2000000)
    // Opening ₹3,88,626.96 Dr + 0 sales - ₹20,000 receipt + ₹20,000 refund = ₹3,88,626.96 Dr
    expect(afterAllRefunds.netSignedBalancePaise).toBe(38862696)
  })

  it('reduces invoice outstanding on credit note and excludes cancelled invoices from active sales', () => {
    const demo = createDemoDataset()
    const abr = demo.customers[0]
    const dbtInvoice = demo.invoices.find((i) => i.invoiceNumber === 'DBT/26/27-016')!
    const seller = createSellerSnapshot(DEFAULT_BUSINESS_SETTINGS)

    const cn: CreditNote = {
      id: 'cn_1',
      creditNoteNumber: 'CN/26/27-001',
      customerId: abr.id,
      invoiceId: dbtInvoice.id,
      invoiceNumber: dbtInvoice.invoiceNumber,
      date: '2026-12-10',
      reason: 'Short weight adjustment',
      effectiveTaxMode: 'INTRA',
      items: [],
      taxableTotalPaise: 1000000,
      cgstTotalPaise: 90000,
      sgstTotalPaise: 90000,
      igstTotalPaise: 0,
      totalGstPaise: 180000,
      roundOffPaise: 0,
      grandTotalPaise: 1180000, // ₹11,800
      amountInWords: '',
      sellerSnapshot: seller,
      customerSnapshot: dbtInvoice.customerSnapshot,
      status: 'ACTIVE',
      isDemo: false,
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    }

    const settlements = calculateInvoiceSettlements([dbtInvoice], [], [cn])
    expect(settlements.get(dbtInvoice.id)?.outstandingPaise).toBe(4064174 - 1180000)

    const salesWithCn = calculateBusinessSales([dbtInvoice], [cn])
    expect(salesWithCn.grossSalesPaise).toBe(4064174)
    expect(salesWithCn.netSalesPaise).toBe(4064174 - 1180000)

    // Cancelled invoice must NOT be counted as active sales
    const cancelledInvoice = { ...dbtInvoice, baseStatus: 'CANCELLED' as const }
    const salesCancelled = calculateBusinessSales([cancelledInvoice], [])
    expect(salesCancelled.grossSalesPaise).toBe(0)
    expect(salesCancelled.invoiceCount).toBe(0)
  })
})
