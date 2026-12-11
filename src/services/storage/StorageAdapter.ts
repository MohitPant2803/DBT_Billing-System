import type {
  BusinessSettings,
  CreditNote,
  Customer,
  Invoice,
  LedgerEntry,
  Order,
  Payment,
  Product,
  Refund,
} from '@/types/accounting'

export interface ICustomerRepository {
  getAll(): Promise<Customer[]>
  getById(id: string): Promise<Customer | undefined>
  save(customer: Customer): Promise<Customer>
  bulkSave(customers: Customer[]): Promise<void>
  delete(id: string): Promise<void>
  clear(): Promise<void>
}

export interface IProductRepository {
  getAll(): Promise<Product[]>
  getById(id: string): Promise<Product | undefined>
  save(product: Product): Promise<Product>
  bulkSave(products: Product[]): Promise<void>
  delete(id: string): Promise<void>
  clear(): Promise<void>
}

export interface IOrderRepository {
  getAll(): Promise<Order[]>
  getById(id: string): Promise<Order | undefined>
  save(order: Order): Promise<Order>
  bulkSave(orders: Order[]): Promise<void>
  delete(id: string): Promise<void>
  clear(): Promise<void>
}

export interface IInvoiceRepository {
  getAll(): Promise<Invoice[]>
  getById(id: string): Promise<Invoice | undefined>
  save(invoice: Invoice): Promise<Invoice>
  bulkSave(invoices: Invoice[]): Promise<void>
  delete(id: string): Promise<void>
  clear(): Promise<void>
}

export interface IPaymentRepository {
  getAll(): Promise<Payment[]>
  getById(id: string): Promise<Payment | undefined>
  save(payment: Payment): Promise<Payment>
  bulkSave(payments: Payment[]): Promise<void>
  delete(id: string): Promise<void>
  clear(): Promise<void>
}

export interface ICreditNoteRepository {
  getAll(): Promise<CreditNote[]>
  getById(id: string): Promise<CreditNote | undefined>
  save(creditNote: CreditNote): Promise<CreditNote>
  bulkSave(creditNotes: CreditNote[]): Promise<void>
  delete(id: string): Promise<void>
  clear(): Promise<void>
}

export interface IRefundRepository {
  getAll(): Promise<Refund[]>
  getById(id: string): Promise<Refund | undefined>
  save(refund: Refund): Promise<Refund>
  bulkSave(refunds: Refund[]): Promise<void>
  delete(id: string): Promise<void>
  clear(): Promise<void>
}

export interface ILedgerRepository {
  getCustomerLedger(
    customerId: string,
    options?: { fromDate?: string; toDate?: string },
  ): Promise<LedgerEntry[]>
  getAllEntries(): Promise<LedgerEntry[]>
}

export interface ISettingsRepository {
  get(): Promise<BusinessSettings | undefined>
  save(settings: BusinessSettings): Promise<BusinessSettings>
}
