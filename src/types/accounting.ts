export const UNIT_OPTIONS = ['KG', 'PCS', 'BOX', 'MTR', 'LTR', 'NOS', 'OTHER'] as const
export type StandardUnit = (typeof UNIT_OPTIONS)[number]

export const PAYMENT_MODES = ['CASH', 'NEFT', 'RTGS', 'IMPS', 'UPI', 'CHEQUE', 'OTHER'] as const
export type PaymentMode = (typeof PAYMENT_MODES)[number]

export const ORDER_STATUSES = [
  'DRAFT',
  'CONFIRMED',
  'PROCESSING',
  'PARTIALLY_INVOICED',
  'INVOICED',
  'CANCELLED',
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const INVOICE_BASE_STATUSES = ['DRAFT', 'ISSUED', 'CANCELLED'] as const
export type InvoiceBaseStatus = (typeof INVOICE_BASE_STATUSES)[number]

export const INVOICE_DERIVED_STATUSES = [
  'DRAFT',
  'UNPAID',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
  'CANCELLED',
] as const
export type InvoiceDerivedStatus = (typeof INVOICE_DERIVED_STATUSES)[number]

export type TaxTreatment = 'AUTO' | 'INTRA' | 'INTER'
export type EffectiveTaxMode = 'INTRA' | 'INTER'
export type BalanceType = 'DR' | 'CR'
export type DiscountType = 'AMOUNT' | 'PERCENT'

export interface SellerSnapshot {
  businessName: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  stateCode: string
  pinCode: string
  gstin: string
  phone: string
  email: string
  logoDataUrl?: string
  bankName: string
  bankBranch: string
  accountNumber: string
  ifscCode: string
  termsAndConditions: string[]
}

export interface BusinessSettings extends SellerSnapshot {
  id: string
  invoicePrefix: string
  financialYear: string
  startingInvoiceNumber: number
  nextInvoiceSequence: number
  nextOrderSequence: number
  nextReceiptSequence: number
  nextCreditNoteSequence: number
  nextRefundSequence: number
  defaultGstRate: number
  defaultTransport: string
  defaultFreightPaise: number
  defaultFreightTaxable: boolean
  defaultAutoRoundOff: boolean
  statementHeader: string
  statementFooter: string
  defaultStatementFormat: 'DETAILED' | 'SUMMARY'
  dashboardDatePreset?: 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'THIS_FY' | 'PREV_FY' | 'CUSTOM'
  customFromDate?: string
  customToDate?: string
  isDemoMode: boolean
  updatedAt: string
}

export interface CustomerSnapshot {
  id: string
  name: string
  gstin: string
  billingAddress: string
  shippingAddress: string
  city: string
  state: string
  stateCode: string
  pinCode: string
  contactPerson: string
  phone: string
  email: string
}

export interface Customer {
  id: string
  name: string
  gstin: string
  billingAddress: string
  shippingAddress: string
  city: string
  state: string
  stateCode: string
  pinCode: string
  contactPerson: string
  phone: string
  email: string
  openingBalancePaise: number
  openingBalanceType: BalanceType
  openingBalanceDate: string
  paymentTermsDays: number
  notes: string
  isActive: boolean
  isDemo: boolean
  createdAt: string
  updatedAt: string
}

export interface Product {
  id: string
  name: string
  description: string
  hsnCode: string
  unit: string
  sellingRatePaise: number
  defaultGstRate: number
  purchasePricePaise?: number
  stockQuantity?: number
  trackInventory: boolean
  isActive: boolean
  isDemo: boolean
  createdAt: string
  updatedAt: string
}

export interface OrderItem {
  id: string
  productId?: string
  productName: string
  description: string
  hsnCode: string
  unit: string
  orderedQty: number
  invoicedQty: number
  ratePaise: number
  gstRate: number
}

export interface Order {
  id: string
  orderNumber: string
  customerId: string
  customerNameSnapshot: string
  orderDate: string
  expectedDeliveryDate: string
  status: OrderStatus
  items: OrderItem[]
  notes: string
  isDemo: boolean
  createdAt: string
  updatedAt: string
}

export interface InvoiceLineInput {
  id: string
  productId?: string
  orderItemId?: string
  description: string
  hsnCode: string
  quantity: number
  unit: string
  ratePaise: number
  discountType: DiscountType
  discountValue: number
  gstRate: number
}

export interface InvoiceItem extends InvoiceLineInput {
  grossPaise: number
  discountPaise: number
  taxablePaise: number
  cgstRate: number
  sgstRate: number
  igstRate: number
  cgstPaise: number
  sgstPaise: number
  igstPaise: number
  totalTaxPaise: number
  totalPaise: number
}

export interface InvoiceCalculationInput {
  items: InvoiceLineInput[]
  effectiveTaxMode: EffectiveTaxMode
  freightChargesPaise: number
  freightTaxable: boolean
  packingChargesPaise: number
  packingTaxable: boolean
  otherChargesPaise: number
  otherTaxable: boolean
  additionalChargesGstRate: number
  invoiceDiscountPaise: number
  autoRoundOff: boolean
  manualRoundOffPaise?: number
}

export interface InvoiceCalculationResult {
  items: InvoiceItem[]
  itemsGrossPaise: number
  itemsDiscountPaise: number
  itemsTaxablePaise: number
  taxableChargesPaise: number
  nonTaxableChargesPaise: number
  totalTaxablePaise: number
  chargesCgstPaise: number
  chargesSgstPaise: number
  chargesIgstPaise: number
  cgstTotalPaise: number
  sgstTotalPaise: number
  igstTotalPaise: number
  totalGstPaise: number
  freightChargesPaise: number
  packingChargesPaise: number
  otherChargesPaise: number
  invoiceDiscountPaise: number
  subtotalBeforeRoundOffPaise: number
  roundOffPaise: number
  grandTotalPaise: number
  amountInWords: string
}

export interface Invoice {
  id: string
  invoiceNumber: string
  sequenceNumber: number
  financialYear: string
  customerId: string
  orderId?: string
  invoiceDate: string
  dueDate: string
  placeOfSupply: string
  placeOfSupplyStateCode: string
  transport: string
  vehicleNumber: string
  station: string
  grNumber: string
  grDate: string
  taxTreatment: TaxTreatment
  effectiveTaxMode: EffectiveTaxMode
  sellerSnapshot: SellerSnapshot
  customerSnapshot: CustomerSnapshot
  items: InvoiceItem[]
  freightChargesPaise: number
  freightTaxable: boolean
  packingChargesPaise: number
  packingTaxable: boolean
  otherChargesPaise: number
  otherTaxable: boolean
  additionalChargesGstRate: number
  invoiceDiscountPaise: number
  autoRoundOff: boolean
  manualRoundOffPaise?: number
  itemsTaxablePaise: number
  taxableChargesPaise: number
  nonTaxableChargesPaise: number
  totalTaxablePaise: number
  cgstTotalPaise: number
  sgstTotalPaise: number
  igstTotalPaise: number
  totalGstPaise: number
  roundOffPaise: number
  grandTotalPaise: number
  amountInWords: string
  baseStatus: InvoiceBaseStatus
  notes: string
  isDemo: boolean
  isHistoricalReference?: boolean
  referencePrintedTotalPaise?: number
  referenceDiscrepancyNote?: string
  cancelledAt?: string
  cancellationReason?: string
  createdAt: string
  updatedAt: string
}

export type PaymentAllocationTarget = 'INVOICE' | 'OPENING_BALANCE'

export interface PaymentAllocation {
  id: string
  targetType: PaymentAllocationTarget
  invoiceId?: string
  invoiceNumber?: string
  amountPaise: number
}

export interface Payment {
  id: string
  receiptNumber: string
  customerId: string
  date: string
  amountPaise: number
  mode: PaymentMode
  accountName: string
  referenceNumber: string
  remarks: string
  allocations: PaymentAllocation[]
  sellerSnapshot: SellerSnapshot
  customerSnapshot: CustomerSnapshot
  status: 'ACTIVE' | 'CANCELLED'
  isDemo: boolean
  createdAt: string
  updatedAt: string
}

export interface CreditNoteItem {
  id: string
  invoiceItemId?: string
  productId?: string
  description: string
  hsnCode: string
  returnedQty: number
  unit: string
  ratePaise: number
  taxablePaise: number
  gstRate: number
  cgstPaise: number
  sgstPaise: number
  igstPaise: number
  totalTaxPaise: number
  totalPaise: number
}

export interface CreditNote {
  id: string
  creditNoteNumber: string
  customerId: string
  invoiceId: string
  invoiceNumber: string
  date: string
  reason: string
  effectiveTaxMode: EffectiveTaxMode
  items: CreditNoteItem[]
  taxableTotalPaise: number
  cgstTotalPaise: number
  sgstTotalPaise: number
  igstTotalPaise: number
  totalGstPaise: number
  roundOffPaise: number
  grandTotalPaise: number
  amountInWords: string
  sellerSnapshot: SellerSnapshot
  customerSnapshot: CustomerSnapshot
  status: 'ACTIVE' | 'CANCELLED'
  isDemo: boolean
  createdAt: string
  updatedAt: string
}

export type RefundSource = 'ADVANCE' | 'CREDIT_NOTE' | 'PAYMENT_REVERSAL'

export interface Refund {
  id: string
  refundNumber: string
  customerId: string
  date: string
  amountPaise: number
  mode: PaymentMode
  accountName: string
  referenceNumber: string
  reason: string
  refundSource: RefundSource
  relatedCreditNoteId?: string
  relatedCreditNoteNumber?: string
  relatedPaymentId?: string
  relatedReceiptNumber?: string
  remarks: string
  sellerSnapshot: SellerSnapshot
  customerSnapshot: CustomerSnapshot
  status: 'ACTIVE' | 'CANCELLED'
  isDemo: boolean
  createdAt: string
  updatedAt: string
}

export type LedgerVoucherType =
  | 'Opening Balance'
  | 'Sales'
  | 'Receipt'
  | 'Credit Note'
  | 'Refund'
  | 'Cancellation Reversal'

export type LedgerSourceType = 'OPENING' | 'INVOICE' | 'PAYMENT' | 'CREDIT_NOTE' | 'REFUND' | 'REVERSAL'

export interface LedgerEntry {
  id: string
  customerId: string
  customerName: string
  date: string
  sequenceOrder: number
  particulars: string
  voucherType: LedgerVoucherType
  voucherNumber: string
  sourceType: LedgerSourceType
  sourceId: string
  debitPaise: number
  creditPaise: number
  runningBalancePaise: number
  balanceType: BalanceType
  status: 'ACTIVE' | 'CANCELLED'
}

export interface CustomerStatementResult {
  customer: Customer
  fromDate: string
  toDate: string
  openingBalancePaise: number
  openingBalanceType: BalanceType
  openingSignedPaise: number
  entries: LedgerEntry[]
  totalDebitPaise: number
  totalCreditPaise: number
  closingBalancePaise: number
  closingBalanceType: BalanceType
  closingSignedPaise: number
}

export interface InvoiceSettlementInfo {
  invoiceId: string
  grossTotalPaise: number
  creditNoteAppliedPaise: number
  netInvoicePayablePaise: number
  allocatedPaidPaise: number
  effectivePaidPaise: number
  outstandingPaise: number
  overpaidCreditPaise: number
  derivedStatus: InvoiceDerivedStatus
}

export interface CustomerFinancialSummary {
  customerId: string
  openingSignedPaise: number
  totalSalesPaise: number
  totalPaymentsReceivedPaise: number
  totalAllocatedToInvoicesPaise: number
  totalCreditNotesPaise: number
  totalRefundsPaise: number
  unallocatedAdvancePaise: number
  refundableCreditNotePaise: number
  availableAdvanceAndCreditPaise: number
  grossInvoiceOutstandingPaise: number
  netSignedBalancePaise: number
  netBalanceType: BalanceType
  outstandingPayablePaise: number
  advanceCreditBalancePaise: number
  lastTransactionDate?: string
  lastPaymentDate?: string
  invoiceCount: number
}
