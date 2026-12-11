import type { BusinessSettings, Customer, CustomerSnapshot, SellerSnapshot } from '@/types/accounting'

export interface IndianStateOption {
  name: string
  code: string
}

export const INDIAN_STATES: IndianStateOption[] = [
  { name: 'JAMMU AND KASHMIR', code: '01' },
  { name: 'HIMACHAL PRADESH', code: '02' },
  { name: 'PUNJAB', code: '03' },
  { name: 'CHANDIGARH', code: '04' },
  { name: 'UTTARAKHAND', code: '05' },
  { name: 'HARYANA', code: '06' },
  { name: 'DELHI', code: '07' },
  { name: 'RAJASTHAN', code: '08' },
  { name: 'UTTAR PRADESH', code: '09' },
  { name: 'BIHAR', code: '10' },
  { name: 'SIKKIM', code: '11' },
  { name: 'ARUNACHAL PRADESH', code: '12' },
  { name: 'NAGALAND', code: '13' },
  { name: 'MANIPUR', code: '14' },
  { name: 'MIZORAM', code: '15' },
  { name: 'TRIPURA', code: '16' },
  { name: 'MEGHALAYA', code: '17' },
  { name: 'ASSAM', code: '18' },
  { name: 'WEST BENGAL', code: '19' },
  { name: 'JHARKHAND', code: '20' },
  { name: 'ODISHA', code: '21' },
  { name: 'CHHATTISGARH', code: '22' },
  { name: 'MADHYA PRADESH', code: '23' },
  { name: 'GUJARAT', code: '24' },
  { name: 'DADRA AND NAGAR HAVELI AND DAMAN AND DIU', code: '26' },
  { name: 'MAHARASHTRA', code: '27' },
  { name: 'KARNATAKA', code: '29' },
  { name: 'GOA', code: '30' },
  { name: 'LAKSHADWEEP', code: '31' },
  { name: 'KERALA', code: '32' },
  { name: 'TAMIL NADU', code: '33' },
  { name: 'PUDUCHERRY', code: '34' },
  { name: 'ANDAMAN AND NICOBAR ISLANDS', code: '35' },
  { name: 'TELANGANA', code: '36' },
  { name: 'ANDHRA PRADESH', code: '37' },
  { name: 'LADAKH', code: '38' },
]

export const DEFAULT_TERMS_AND_CONDITIONS: string[] = [
  'Our motto is to deliver exceptional quality and services, ensuring satisfaction of our esteemed customers.',
  'All disputes will be subject to Bahadurgarh jurisdiction.',
  'Goods once sold will not be taken back.',
  'Interest @18% will be charged if payment is not made within 30 days.',
]

export const DEFAULT_GST_RATES = [0, 5, 12, 18, 28]

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  id: 'default-business',
  businessName: 'DEVBHOOMI TRADERS',
  addressLine1: '1680 GF HBC Sector-9, Bahadurgarh (HR)',
  addressLine2: 'JHAJJAR, 124507 HARYANA',
  city: 'Bahadurgarh',
  state: 'HARYANA',
  stateCode: '06',
  pinCode: '124507',
  gstin: '06ASAPP8857G1ZE',
  phone: '9466073323',
  email: '',
  logoDataUrl: undefined,
  bankName: 'KOTAK Mahindra BANK',
  bankBranch: 'Jhajjar mode Bahadurgarh',
  accountNumber: '6450824548',
  ifscCode: 'KKBK0004385',
  termsAndConditions: [...DEFAULT_TERMS_AND_CONDITIONS],
  invoicePrefix: 'DBT',
  financialYear: '26/27',
  startingInvoiceNumber: 17,
  nextInvoiceSequence: 17,
  nextOrderSequence: 1,
  nextReceiptSequence: 1,
  nextCreditNoteSequence: 1,
  nextRefundSequence: 1,
  defaultGstRate: 18,
  defaultTransport: 'SELF',
  defaultFreightPaise: 0,
  defaultFreightTaxable: false,
  defaultAutoRoundOff: false,
  statementHeader: 'CUSTOMER LEDGER STATEMENT',
  statementFooter:
    'This is a computer-generated statement from DEVBHOOMI TRADERS.',
  defaultStatementFormat: 'DETAILED',
  dashboardDatePreset: 'THIS_FY',
  isDemoMode: false,
  updatedAt: '2026-12-11T00:00:00.000Z',
}

export function createCustomerSnapshot(customer: Customer): CustomerSnapshot {
  return {
    id: customer.id,
    name: customer.name,
    gstin: customer.gstin,
    billingAddress: customer.billingAddress,
    shippingAddress: customer.shippingAddress || customer.billingAddress,
    city: customer.city,
    state: customer.state,
    stateCode: customer.stateCode,
    pinCode: customer.pinCode,
    contactPerson: customer.contactPerson,
    phone: customer.phone,
    email: customer.email,
  }
}

export function createSellerSnapshot(settings: BusinessSettings): SellerSnapshot {
  return {
    businessName: settings.businessName,
    addressLine1: settings.addressLine1,
    addressLine2: settings.addressLine2,
    city: settings.city,
    state: settings.state,
    stateCode: settings.stateCode,
    pinCode: settings.pinCode,
    gstin: settings.gstin,
    phone: settings.phone,
    email: settings.email,
    logoDataUrl: settings.logoDataUrl,
    bankName: settings.bankName,
    bankBranch: settings.bankBranch,
    accountNumber: settings.accountNumber,
    ifscCode: settings.ifscCode,
    termsAndConditions: [...settings.termsAndConditions],
  }
}

export function findStateByCode(code: string): IndianStateOption | undefined {
  return INDIAN_STATES.find((s) => s.code === code.trim())
}
