import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BUSINESS_SETTINGS,
  createCustomerSnapshot,
  createSellerSnapshot,
} from '@/constants/businessDefaults'
import {
  calculateCustomerAdvances,
  calculateCustomerBalance,
  calculateInvoiceSettlements,
} from '@/services/accounting/outstandingCalculator'
import {
  allocatePayment,
  applyAvailableAdvanceToInvoice,
  suggestFifoAllocations,
} from '@/services/accounting/paymentAllocator'
import type { Customer, Invoice, Payment } from '@/types/accounting'

const seller = createSellerSnapshot(DEFAULT_BUSINESS_SETTINGS)
const testCustomer: Customer = {
  id: 'cust_1',
  name: 'Test Customer',
  gstin: '',
  billingAddress: 'Bahadurgarh',
  shippingAddress: 'Bahadurgarh',
  city: 'Bahadurgarh',
  state: 'HARYANA',
  stateCode: '06',
  pinCode: '124507',
  contactPerson: '',
  phone: '',
  email: '',
  openingBalancePaise: 0,
  openingBalanceType: 'DR',
  openingBalanceDate: '2026-04-01',
  paymentTermsDays: 30,
  notes: '',
  isActive: true,
  isDemo: false,
  createdAt: '2026-04-01T00:00:00Z',
  updatedAt: '2026-04-01T00:00:00Z',
}

function makeInvoice(id: string, num: string, date: string, totalPaise: number): Invoice {
  return {
    id,
    invoiceNumber: num,
    sequenceNumber: 1,
    financialYear: '26/27',
    customerId: testCustomer.id,
    invoiceDate: date,
    dueDate: '2026-05-01',
    placeOfSupply: 'Bahadurgarh',
    placeOfSupplyStateCode: '06',
    transport: 'SELF',
    vehicleNumber: 'N/A',
    station: 'Bahadurgarh',
    grNumber: '',
    grDate: '',
    taxTreatment: 'AUTO',
    effectiveTaxMode: 'INTRA',
    sellerSnapshot: seller,
    customerSnapshot: createCustomerSnapshot(testCustomer),
    items: [],
    freightChargesPaise: 0,
    freightTaxable: false,
    packingChargesPaise: 0,
    packingTaxable: false,
    otherChargesPaise: 0,
    otherTaxable: false,
    additionalChargesGstRate: 18,
    invoiceDiscountPaise: 0,
    autoRoundOff: false,
    itemsTaxablePaise: totalPaise,
    taxableChargesPaise: 0,
    nonTaxableChargesPaise: 0,
    totalTaxablePaise: totalPaise,
    cgstTotalPaise: 0,
    sgstTotalPaise: 0,
    igstTotalPaise: 0,
    totalGstPaise: 0,
    roundOffPaise: 0,
    grandTotalPaise: totalPaise,
    amountInWords: '',
    baseStatus: 'ISSUED',
    notes: '',
    isDemo: false,
    createdAt: `${date}T10:00:00Z`,
    updatedAt: `${date}T10:00:00Z`,
  }
}

function makePayment(
  id: string,
  date: string,
  amountPaise: number,
  allocations: Payment['allocations'],
): Payment {
  return {
    id,
    receiptNumber: `RCPT-${id}`,
    customerId: testCustomer.id,
    date,
    amountPaise,
    mode: 'NEFT',
    accountName: 'KOTAK',
    referenceNumber: id,
    remarks: '',
    allocations,
    sellerSnapshot: seller,
    customerSnapshot: createCustomerSnapshot(testCustomer),
    status: 'ACTIVE',
    isDemo: false,
    createdAt: `${date}T10:00:00Z`,
    updatedAt: `${date}T10:00:00Z`,
  }
}

describe('Payment Allocations & Customer Advances', () => {
  it('handles multiple partial payments against a ₹1,00,000 invoice accurately', () => {
    const inv = makeInvoice('inv1', 'DBT/26/27-001', '2026-04-01', 10000000) // ₹1,00,000

    const pay1 = makePayment('p1', '2026-04-01', 2000000, [
      { id: 'a1', targetType: 'INVOICE', invoiceId: 'inv1', invoiceNumber: 'DBT/26/27-001', amountPaise: 2000000 },
    ])
    const pay2 = makePayment('p2', '2026-04-08', 3000000, [
      { id: 'a2', targetType: 'INVOICE', invoiceId: 'inv1', invoiceNumber: 'DBT/26/27-001', amountPaise: 3000000 },
    ])
    const pay3 = makePayment('p3', '2026-04-15', 2500000, [
      { id: 'a3', targetType: 'INVOICE', invoiceId: 'inv1', invoiceNumber: 'DBT/26/27-001', amountPaise: 2500000 },
    ])

    const partialMap = calculateInvoiceSettlements([inv], [pay1, pay2, pay3], [], '2026-04-20')
    expect(partialMap.get('inv1')?.effectivePaidPaise).toBe(7500000)
    expect(partialMap.get('inv1')?.outstandingPaise).toBe(2500000)
    expect(partialMap.get('inv1')?.derivedStatus).toBe('PARTIALLY_PAID')

    const pay4 = makePayment('p4', '2026-04-22', 2500000, [
      { id: 'a4', targetType: 'INVOICE', invoiceId: 'inv1', invoiceNumber: 'DBT/26/27-001', amountPaise: 2500000 },
    ])
    const fullMap = calculateInvoiceSettlements([inv], [pay1, pay2, pay3, pay4], [], '2026-04-22')
    expect(fullMap.get('inv1')?.effectivePaidPaise).toBe(10000000)
    expect(fullMap.get('inv1')?.outstandingPaise).toBe(0)
    expect(fullMap.get('inv1')?.derivedStatus).toBe('PAID')
  })

  it('allocates one payment across multiple invoices FIFO and prevents over-allocation', () => {
    const inv1 = makeInvoice('inv1', 'DBT/26/27-001', '2026-04-01', 3000000)
    const inv2 = makeInvoice('inv2', 'DBT/26/27-002', '2026-04-05', 5000000)

    const suggested = suggestFifoAllocations({
      paymentAmountPaise: 6000000, // ₹60,000
      customer: testCustomer,
      invoices: [inv1, inv2],
      existingPayments: [],
      creditNotes: [],
    })

    expect(suggested).toHaveLength(2)
    expect(suggested[0].invoiceId).toBe('inv1')
    expect(suggested[0].amountPaise).toBe(3000000)
    expect(suggested[1].invoiceId).toBe('inv2')
    expect(suggested[1].amountPaise).toBe(3000000)

    const checkValid = allocatePayment({
      paymentAmountPaise: 6000000,
      allocations: suggested,
      customer: testCustomer,
      invoices: [inv1, inv2],
      existingPayments: [],
      creditNotes: [],
    })
    expect(checkValid.valid).toBe(true)

    const checkOver = allocatePayment({
      paymentAmountPaise: 6000000,
      allocations: [
        { id: 'x', targetType: 'INVOICE', invoiceId: 'inv1', amountPaise: 4000000 },
      ],
      customer: testCustomer,
      invoices: [inv1, inv2],
      existingPayments: [],
      creditNotes: [],
    })
    expect(checkOver.valid).toBe(false)
  })

  it('stores customer advance and allocates against new invoice without losing remaining credit', () => {
    const advancePay = makePayment('adv1', '2026-04-01', 5000000, []) // ₹50,000 advance
    const beforeInv = calculateCustomerAdvances(testCustomer, [], [advancePay], [], [])
    expect(beforeInv.unallocatedAdvancePaise).toBe(5000000)

    const inv = makeInvoice('inv1', 'DBT/26/27-001', '2026-04-10', 3000000) // ₹30,000
    const { updatedPayments, appliedPaise } = applyAvailableAdvanceToInvoice({
      invoice: inv,
      amountToApplyPaise: 3000000,
      payments: [advancePay],
      refunds: [],
    })

    expect(appliedPaise).toBe(3000000)
    expect(updatedPayments).toHaveLength(1)

    const afterInvBalance = calculateCustomerBalance(
      testCustomer,
      [inv],
      updatedPayments,
      [],
      [],
    )
    expect(afterInvBalance.grossInvoiceOutstandingPaise).toBe(0)
    expect(afterInvBalance.unallocatedAdvancePaise).toBe(2000000) // ₹20,000 credit remaining
    expect(afterInvBalance.netSignedBalancePaise).toBe(-2000000)
    expect(afterInvBalance.netBalanceType).toBe('CR')
  })
})
