import {
  DEFAULT_BUSINESS_SETTINGS,
  createCustomerSnapshot,
  createSellerSnapshot,
} from '@/constants/businessDefaults'
import { calculateInvoiceTotal } from '@/services/accounting/invoiceCalculator'
import type {
  BusinessSettings,
  CreditNote,
  Customer,
  Invoice,
  Order,
  Payment,
  Product,
  Refund,
} from '@/types/accounting'
import { amountInIndianWords } from '@/utils/formatters'

export interface DemoDataset {
  settings: BusinessSettings
  customers: Customer[]
  products: Product[]
  orders: Order[]
  invoices: Invoice[]
  payments: Payment[]
  creditNotes: CreditNote[]
  refunds: Refund[]
}

export function createDemoDataset(): DemoDataset {
  const settings: BusinessSettings = {
    ...DEFAULT_BUSINESS_SETTINGS,
    nextInvoiceSequence: 17,
    nextOrderSequence: 2,
    nextReceiptSequence: 4,
    nextCreditNoteSequence: 1,
    nextRefundSequence: 1,
    isDemoMode: true,
    updatedAt: '2026-12-09T10:00:00.000Z',
  }

  const sellerSnapshot = createSellerSnapshot(settings)

  const abrCustomer: Customer = {
    id: 'cust_abr_enterprises',
    name: 'ABR ENTERPRISES',
    gstin: '06BGMPD7809M3ZX',
    billingAddress: 'Plot No. 560 MIE part-A, Bahadurgarh (HR)',
    shippingAddress: 'Plot No. 560 MIE part-A, Bahadurgarh (HR)',
    city: 'Bahadurgarh',
    state: 'HARYANA',
    stateCode: '06',
    pinCode: '124507',
    contactPerson: '',
    phone: '',
    email: '',
    openingBalancePaise: 38862696, // ₹3,88,626.96 Dr as of 14-Mar-2026
    openingBalanceType: 'DR',
    openingBalanceDate: '2026-03-14',
    paymentTermsDays: 30,
    notes: 'Demo customer populated from reference invoice & historical ledger records.',
    isActive: true,
    isDemo: true,
    createdAt: '2026-03-14T09:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
  }

  const customerSnapshot = createCustomerSnapshot(abrCustomer)

  const packingProduct: Product = {
    id: 'prod_packing_material_20x30',
    name: 'Packing material, 20X30, 30 X 50',
    description: 'Packing material, 20X30, 30 X 50',
    hsnCode: '39201012',
    unit: 'KG',
    sellingRatePaise: 16100, // ₹161.00
    defaultGstRate: 18,
    purchasePricePaise: undefined,
    stockQuantity: undefined,
    trackInventory: false,
    isActive: true,
    isDemo: true,
    createdAt: '2026-03-14T09:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
  }

  // Reference Invoice DBT/26/27-016 (09-12-2026) calculated via the Accounting Engine
  const sampleCalc = calculateInvoiceTotal({
    items: [
      {
        id: 'item_demo_016_1',
        productId: packingProduct.id,
        description: 'Packing material, 20X30, 30 X 50',
        hsnCode: '39201012',
        quantity: 213.4,
        unit: 'KG',
        ratePaise: 16100,
        discountType: 'AMOUNT',
        discountValue: 0,
        gstRate: 18,
      },
    ],
    effectiveTaxMode: 'INTRA',
    freightChargesPaise: 10000, // ₹100.00
    freightTaxable: false,
    packingChargesPaise: 0,
    packingTaxable: false,
    otherChargesPaise: 0,
    otherTaxable: false,
    additionalChargesGstRate: 18,
    invoiceDiscountPaise: 0,
    autoRoundOff: false,
  })

  const sampleInvoice016: Invoice = {
    id: 'inv_demo_dbt_26_27_016',
    invoiceNumber: 'DBT/26/27-016',
    sequenceNumber: 16,
    financialYear: '26/27',
    customerId: abrCustomer.id,
    invoiceDate: '2026-12-09',
    dueDate: '2027-01-08',
    placeOfSupply: 'BAHADURGARH',
    placeOfSupplyStateCode: '06',
    transport: 'SELF',
    vehicleNumber: 'N/A',
    station: 'BAHADURGARH',
    grNumber: '',
    grDate: '',
    taxTreatment: 'AUTO',
    effectiveTaxMode: 'INTRA',
    sellerSnapshot,
    customerSnapshot,
    items: sampleCalc.items,
    freightChargesPaise: sampleCalc.freightChargesPaise,
    freightTaxable: false,
    packingChargesPaise: 0,
    packingTaxable: false,
    otherChargesPaise: 0,
    otherTaxable: false,
    additionalChargesGstRate: 18,
    invoiceDiscountPaise: 0,
    autoRoundOff: false,
    itemsTaxablePaise: sampleCalc.itemsTaxablePaise,
    taxableChargesPaise: sampleCalc.taxableChargesPaise,
    nonTaxableChargesPaise: sampleCalc.nonTaxableChargesPaise,
    totalTaxablePaise: sampleCalc.totalTaxablePaise,
    cgstTotalPaise: sampleCalc.cgstTotalPaise,
    sgstTotalPaise: sampleCalc.sgstTotalPaise,
    igstTotalPaise: sampleCalc.igstTotalPaise,
    totalGstPaise: sampleCalc.totalGstPaise,
    roundOffPaise: sampleCalc.roundOffPaise,
    grandTotalPaise: sampleCalc.grandTotalPaise,
    amountInWords: sampleCalc.amountInWords,
    baseStatus: 'ISSUED',
    notes: 'Demo reference GST invoice (DBT/26/27-016).',
    isDemo: true,
    isHistoricalReference: false,
    referencePrintedTotalPaise: 4064173,
    referenceDiscrepancyNote:
      'Reference PDF printed ₹40,641.73 using unrounded CGST/SGST (₹3,092.166 × 2 + ₹34,357.40 + ₹100.00 = ₹40,641.732). Accounting engine computes ₹40,641.74 from displayed rounded components (₹34,357.40 + ₹3,092.17 CGST + ₹3,092.17 SGST + ₹100.00 Freight).',
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
  }

  // Historical Ledger Reference Sales (March 2026 - August 2026) — independent of DBT/26/27-016
  const makeHistoricalSale = (
    id: string,
    invoiceNumber: string,
    seq: number,
    fy: string,
    date: string,
    amountPaise: number,
  ): Invoice => ({
    id,
    invoiceNumber,
    sequenceNumber: seq,
    financialYear: fy,
    customerId: abrCustomer.id,
    invoiceDate: date,
    dueDate: date,
    placeOfSupply: 'BAHADURGARH',
    placeOfSupplyStateCode: '06',
    transport: 'SELF',
    vehicleNumber: 'N/A',
    station: 'BAHADURGARH',
    grNumber: '',
    grDate: '',
    taxTreatment: 'AUTO',
    effectiveTaxMode: 'INTRA',
    sellerSnapshot,
    customerSnapshot,
    items: [
      {
        id: `${id}_line1`,
        description: 'Local Sales (Historical Ledger Reference)',
        hsnCode: '39201012',
        quantity: 1,
        unit: 'LOT',
        ratePaise: amountPaise,
        discountType: 'AMOUNT',
        discountValue: 0,
        gstRate: 0,
        grossPaise: amountPaise,
        discountPaise: 0,
        taxablePaise: amountPaise,
        cgstRate: 0,
        sgstRate: 0,
        igstRate: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        totalTaxPaise: 0,
        totalPaise: amountPaise,
      },
    ],
    freightChargesPaise: 0,
    freightTaxable: false,
    packingChargesPaise: 0,
    packingTaxable: false,
    otherChargesPaise: 0,
    otherTaxable: false,
    additionalChargesGstRate: 0,
    invoiceDiscountPaise: 0,
    autoRoundOff: false,
    itemsTaxablePaise: amountPaise,
    taxableChargesPaise: 0,
    nonTaxableChargesPaise: 0,
    totalTaxablePaise: amountPaise,
    cgstTotalPaise: 0,
    sgstTotalPaise: 0,
    igstTotalPaise: 0,
    totalGstPaise: 0,
    roundOffPaise: 0,
    grandTotalPaise: amountPaise,
    amountInWords: amountInIndianWords(amountPaise),
    baseStatus: 'ISSUED',
    notes: 'Historical ledger reference transaction from sample customer statement.',
    isDemo: true,
    isHistoricalReference: true,
    createdAt: `${date}T10:00:00.000Z`,
    updatedAt: `${date}T10:00:00.000Z`,
  })

  const historicalInvoices: Invoice[] = [
    makeHistoricalSale('inv_hist_1', 'LS/25-26/001', 1, '25/26', '2026-03-14', 5244300),
    makeHistoricalSale('inv_hist_2', 'LS/25-26/002', 2, '25/26', '2026-03-18', 1575300),
    makeHistoricalSale('inv_hist_3', 'LS/25-26/003', 3, '25/26', '2026-03-26', 10486100),
    makeHistoricalSale('inv_hist_4', 'LS/26-27/001', 1, '26/27', '2026-04-04', 744400),
    makeHistoricalSale('inv_hist_5', 'LS/26-27/002', 2, '26/27', '2026-06-09', 4400200),
    makeHistoricalSale('inv_hist_6', 'LS/26-27/003', 3, '26/27', '2026-07-01', 5491500),
    makeHistoricalSale('inv_hist_7', 'LS/26-27/004', 4, '26/27', '2026-07-02', 4028900),
    makeHistoricalSale('inv_hist_8', 'LS/26-27/005', 5, '26/27', '2026-08-20', 1019700),
  ]

  // Historical Receipts (₹4,00,000 total: settles ₹3,88,626.96 opening balance + ₹11,373.04 of LS/25-26/001)
  const demoPayments: Payment[] = [
    {
      id: 'pay_hist_1',
      receiptNumber: 'RCPT/26/27-001',
      customerId: abrCustomer.id,
      date: '2026-04-10',
      amountPaise: 20000000, // ₹2,00,000.00
      mode: 'NEFT',
      accountName: 'Bank of Baroda CC A/C No.61',
      referenceNumber: 'HIST-BOB-0410',
      remarks: 'Historical ledger receipt',
      allocations: [
        {
          id: 'alloc_hist_1',
          targetType: 'OPENING_BALANCE',
          amountPaise: 20000000,
        },
      ],
      sellerSnapshot,
      customerSnapshot,
      status: 'ACTIVE',
      isDemo: true,
      createdAt: '2026-04-10T11:00:00.000Z',
      updatedAt: '2026-04-10T11:00:00.000Z',
    },
    {
      id: 'pay_hist_2',
      receiptNumber: 'RCPT/26/27-002',
      customerId: abrCustomer.id,
      date: '2026-05-16',
      amountPaise: 10000000, // ₹1,00,000.00
      mode: 'NEFT',
      accountName: 'Bank of Baroda CC A/C No.61',
      referenceNumber: 'HIST-BOB-0516',
      remarks: 'Historical ledger receipt',
      allocations: [
        {
          id: 'alloc_hist_2',
          targetType: 'OPENING_BALANCE',
          amountPaise: 10000000,
        },
      ],
      sellerSnapshot,
      customerSnapshot,
      status: 'ACTIVE',
      isDemo: true,
      createdAt: '2026-05-16T11:00:00.000Z',
      updatedAt: '2026-05-16T11:00:00.000Z',
    },
    {
      id: 'pay_hist_3',
      receiptNumber: 'RCPT/26/27-003',
      customerId: abrCustomer.id,
      date: '2026-06-29',
      amountPaise: 10000000, // ₹1,00,000.00
      mode: 'NEFT',
      accountName: 'Bank of Baroda CC A/C No.61',
      referenceNumber: 'HIST-BOB-0629',
      remarks: 'Historical ledger receipt',
      allocations: [
        {
          id: 'alloc_hist_3a',
          targetType: 'OPENING_BALANCE',
          amountPaise: 8862696, // settles remaining ₹88,626.96 of ₹3,88,626.96 opening balance
        },
        {
          id: 'alloc_hist_3b',
          targetType: 'INVOICE',
          invoiceId: 'inv_hist_1',
          invoiceNumber: 'LS/25-26/001',
          amountPaise: 1137304, // ₹11,373.04 against ₹52,443.00 -> ₹41,069.96 remaining
        },
      ],
      sellerSnapshot,
      customerSnapshot,
      status: 'ACTIVE',
      isDemo: true,
      createdAt: '2026-06-29T11:00:00.000Z',
      updatedAt: '2026-06-29T11:00:00.000Z',
    },
  ]

  // Sample Confirmed Order (ready to demonstrate partial order invoicing workflow)
  const sampleOrder: Order = {
    id: 'ord_demo_001',
    orderNumber: 'ORD/26/27-001',
    customerId: abrCustomer.id,
    customerNameSnapshot: abrCustomer.name,
    orderDate: '2026-12-01',
    expectedDeliveryDate: '2026-12-20',
    status: 'CONFIRMED',
    items: [
      {
        id: 'ord_item_1',
        productId: packingProduct.id,
        productName: packingProduct.name,
        description: packingProduct.description,
        hsnCode: packingProduct.hsnCode,
        unit: packingProduct.unit,
        orderedQty: 1000,
        invoicedQty: 0,
        ratePaise: 16100,
        gstRate: 18,
      },
    ],
    notes: 'Demo purchase order — ready for full or partial invoicing.',
    isDemo: true,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  }

  return {
    settings,
    customers: [abrCustomer],
    products: [packingProduct],
    orders: [sampleOrder],
    invoices: [...historicalInvoices, sampleInvoice016],
    payments: demoPayments,
    creditNotes: [],
    refunds: [],
  }
}
