import Dexie, { type Table } from 'dexie'
import { generateLedgerEntries } from '@/services/accounting/ledgerCalculator'
import type {
  ICreditNoteRepository,
  ICustomerRepository,
  IInvoiceRepository,
  ILedgerRepository,
  IOrderRepository,
  IPaymentRepository,
  IProductRepository,
  IRefundRepository,
  ISettingsRepository,
} from '@/services/storage/StorageAdapter'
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

export class DevbhoomiTradersDB extends Dexie {
  customers!: Table<Customer, string>
  products!: Table<Product, string>
  orders!: Table<Order, string>
  invoices!: Table<Invoice, string>
  payments!: Table<Payment, string>
  creditNotes!: Table<CreditNote, string>
  refunds!: Table<Refund, string>
  settings!: Table<BusinessSettings, string>

  constructor(dbName: string = 'DevbhoomiTradersDB') {
    super(dbName)
    this.version(1).stores({
      customers: 'id, name, gstin, isActive, createdAt',
      products: 'id, name, hsnCode, isActive',
      orders: 'id, orderNumber, customerId, orderDate, status',
      invoices: 'id, invoiceNumber, sequenceNumber, customerId, invoiceDate, baseStatus, orderId',
      payments: 'id, receiptNumber, customerId, date, mode, status',
      creditNotes: 'id, creditNoteNumber, customerId, invoiceId, date, status',
      refunds: 'id, refundNumber, customerId, date, refundSource, status',
      settings: 'id',
    })

    // Upgrade existing browsers cleanly: strip previously seeded demo records while preserving any user records
    this.version(2)
      .stores({
        customers: 'id, name, gstin, isActive, createdAt',
        products: 'id, name, hsnCode, isActive',
        orders: 'id, orderNumber, customerId, orderDate, status',
        invoices: 'id, invoiceNumber, sequenceNumber, customerId, invoiceDate, baseStatus, orderId',
        payments: 'id, receiptNumber, customerId, date, mode, status',
        creditNotes: 'id, creditNoteNumber, customerId, invoiceId, date, status',
        refunds: 'id, refundNumber, customerId, date, refundSource, status',
        settings: 'id',
      })
      .upgrade(async (tx) => {
        const removeDemo = async <T extends { id: string; isDemo?: boolean }>(table: Table<T, string>) => {
          const all = await table.toArray()
          const demoIds = all.filter((r) => r.isDemo).map((r) => r.id)
          if (demoIds.length > 0) {
            await table.bulkDelete(demoIds)
          }
        }
        await Promise.all([
          removeDemo(tx.table('customers')),
          removeDemo(tx.table('products')),
          removeDemo(tx.table('orders')),
          removeDemo(tx.table('invoices')),
          removeDemo(tx.table('payments')),
          removeDemo(tx.table('creditNotes')),
          removeDemo(tx.table('refunds')),
        ])

        const settingsTable = tx.table<BusinessSettings, string>('settings')
        const existingSettings = await settingsTable.get('default-business')
        if (existingSettings && existingSettings.isDemoMode) {
          const realInvoices = await tx.table<Invoice, string>('invoices').count()
          await settingsTable.put({
            ...existingSettings,
            isDemoMode: false,
            startingInvoiceNumber: realInvoices === 0 ? 1 : existingSettings.startingInvoiceNumber,
            nextInvoiceSequence: realInvoices === 0 ? 1 : existingSettings.nextInvoiceSequence,
            nextOrderSequence: (await tx.table('orders').count()) === 0 ? 1 : existingSettings.nextOrderSequence,
            nextReceiptSequence: (await tx.table('payments').count()) === 0 ? 1 : existingSettings.nextReceiptSequence,
            nextCreditNoteSequence:
              (await tx.table('creditNotes').count()) === 0 ? 1 : existingSettings.nextCreditNoteSequence,
            nextRefundSequence: (await tx.table('refunds').count()) === 0 ? 1 : existingSettings.nextRefundSequence,
          })
        }
      })
  }
}

export const db = new DevbhoomiTradersDB()

export class LocalCustomerRepository implements ICustomerRepository {
  private database: DevbhoomiTradersDB
  constructor(database: DevbhoomiTradersDB = db) {
    this.database = database
  }
  async getAll(): Promise<Customer[]> {
    return this.database.customers.toArray()
  }
  async getById(id: string): Promise<Customer | undefined> {
    return this.database.customers.get(id)
  }
  async save(customer: Customer): Promise<Customer> {
    await this.database.customers.put(customer)
    return customer
  }
  async bulkSave(customers: Customer[]): Promise<void> {
    await this.database.customers.bulkPut(customers)
  }
  async delete(id: string): Promise<void> {
    await this.database.customers.delete(id)
  }
  async clear(): Promise<void> {
    await this.database.customers.clear()
  }
}

export class LocalProductRepository implements IProductRepository {
  private database: DevbhoomiTradersDB
  constructor(database: DevbhoomiTradersDB = db) {
    this.database = database
  }
  async getAll(): Promise<Product[]> {
    return this.database.products.toArray()
  }
  async getById(id: string): Promise<Product | undefined> {
    return this.database.products.get(id)
  }
  async save(product: Product): Promise<Product> {
    await this.database.products.put(product)
    return product
  }
  async bulkSave(products: Product[]): Promise<void> {
    await this.database.products.bulkPut(products)
  }
  async delete(id: string): Promise<void> {
    await this.database.products.delete(id)
  }
  async clear(): Promise<void> {
    await this.database.products.clear()
  }
}

export class LocalOrderRepository implements IOrderRepository {
  private database: DevbhoomiTradersDB
  constructor(database: DevbhoomiTradersDB = db) {
    this.database = database
  }
  async getAll(): Promise<Order[]> {
    return this.database.orders.toArray()
  }
  async getById(id: string): Promise<Order | undefined> {
    return this.database.orders.get(id)
  }
  async save(order: Order): Promise<Order> {
    await this.database.orders.put(order)
    return order
  }
  async bulkSave(orders: Order[]): Promise<void> {
    await this.database.orders.bulkPut(orders)
  }
  async delete(id: string): Promise<void> {
    await this.database.orders.delete(id)
  }
  async clear(): Promise<void> {
    await this.database.orders.clear()
  }
}

export class LocalInvoiceRepository implements IInvoiceRepository {
  private database: DevbhoomiTradersDB
  constructor(database: DevbhoomiTradersDB = db) {
    this.database = database
  }
  async getAll(): Promise<Invoice[]> {
    return this.database.invoices.toArray()
  }
  async getById(id: string): Promise<Invoice | undefined> {
    return this.database.invoices.get(id)
  }
  async save(invoice: Invoice): Promise<Invoice> {
    await this.database.invoices.put(invoice)
    return invoice
  }
  async bulkSave(invoices: Invoice[]): Promise<void> {
    await this.database.invoices.bulkPut(invoices)
  }
  async delete(id: string): Promise<void> {
    await this.database.invoices.delete(id)
  }
  async clear(): Promise<void> {
    await this.database.invoices.clear()
  }
}

export class LocalPaymentRepository implements IPaymentRepository {
  private database: DevbhoomiTradersDB
  constructor(database: DevbhoomiTradersDB = db) {
    this.database = database
  }
  async getAll(): Promise<Payment[]> {
    return this.database.payments.toArray()
  }
  async getById(id: string): Promise<Payment | undefined> {
    return this.database.payments.get(id)
  }
  async save(payment: Payment): Promise<Payment> {
    await this.database.payments.put(payment)
    return payment
  }
  async bulkSave(payments: Payment[]): Promise<void> {
    await this.database.payments.bulkPut(payments)
  }
  async delete(id: string): Promise<void> {
    await this.database.payments.delete(id)
  }
  async clear(): Promise<void> {
    await this.database.payments.clear()
  }
}

export class LocalCreditNoteRepository implements ICreditNoteRepository {
  private database: DevbhoomiTradersDB
  constructor(database: DevbhoomiTradersDB = db) {
    this.database = database
  }
  async getAll(): Promise<CreditNote[]> {
    return this.database.creditNotes.toArray()
  }
  async getById(id: string): Promise<CreditNote | undefined> {
    return this.database.creditNotes.get(id)
  }
  async save(creditNote: CreditNote): Promise<CreditNote> {
    await this.database.creditNotes.put(creditNote)
    return creditNote
  }
  async bulkSave(creditNotes: CreditNote[]): Promise<void> {
    await this.database.creditNotes.bulkPut(creditNotes)
  }
  async delete(id: string): Promise<void> {
    await this.database.creditNotes.delete(id)
  }
  async clear(): Promise<void> {
    await this.database.creditNotes.clear()
  }
}

export class LocalRefundRepository implements IRefundRepository {
  private database: DevbhoomiTradersDB
  constructor(database: DevbhoomiTradersDB = db) {
    this.database = database
  }
  async getAll(): Promise<Refund[]> {
    return this.database.refunds.toArray()
  }
  async getById(id: string): Promise<Refund | undefined> {
    return this.database.refunds.get(id)
  }
  async save(refund: Refund): Promise<Refund> {
    await this.database.refunds.put(refund)
    return refund
  }
  async bulkSave(refunds: Refund[]): Promise<void> {
    await this.database.refunds.bulkPut(refunds)
  }
  async delete(id: string): Promise<void> {
    await this.database.refunds.delete(id)
  }
  async clear(): Promise<void> {
    await this.database.refunds.clear()
  }
}

export class LocalSettingsRepository implements ISettingsRepository {
  private database: DevbhoomiTradersDB
  constructor(database: DevbhoomiTradersDB = db) {
    this.database = database
  }
  async get(): Promise<BusinessSettings | undefined> {
    return this.database.settings.get('default-business')
  }
  async save(settings: BusinessSettings): Promise<BusinessSettings> {
    await this.database.settings.put(settings)
    return settings
  }
}

/**
 * Ledger repository derives deterministic ledger entries directly from source transactions
 * stored in IndexedDB so the ledger is always reproducible and never drifts.
 */
export class LocalLedgerRepository implements ILedgerRepository {
  private database: DevbhoomiTradersDB
  constructor(database: DevbhoomiTradersDB = db) {
    this.database = database
  }

  async getCustomerLedger(
    customerId: string,
    options?: { fromDate?: string; toDate?: string },
  ): Promise<LedgerEntry[]> {
    const [customer, invoices, payments, creditNotes, refunds] = await Promise.all([
      this.database.customers.get(customerId),
      this.database.invoices.where('customerId').equals(customerId).toArray(),
      this.database.payments.where('customerId').equals(customerId).toArray(),
      this.database.creditNotes.where('customerId').equals(customerId).toArray(),
      this.database.refunds.where('customerId').equals(customerId).toArray(),
    ])
    if (!customer) return []
    return generateLedgerEntries(customer, invoices, payments, creditNotes, refunds, options)
      .entries
  }

  async getAllEntries(): Promise<LedgerEntry[]> {
    const [customers, invoices, payments, creditNotes, refunds] = await Promise.all([
      this.database.customers.toArray(),
      this.database.invoices.toArray(),
      this.database.payments.toArray(),
      this.database.creditNotes.toArray(),
      this.database.refunds.toArray(),
    ])
    const all: LedgerEntry[] = []
    for (const customer of customers) {
      all.push(
        ...generateLedgerEntries(customer, invoices, payments, creditNotes, refunds).entries,
      )
    }
    return all.sort((a, b) => a.date.localeCompare(b.date) || a.sequenceOrder - b.sequenceOrder)
  }
}

export function createLocalRepositories(database: DevbhoomiTradersDB = db) {
  return {
    customers: new LocalCustomerRepository(database),
    products: new LocalProductRepository(database),
    orders: new LocalOrderRepository(database),
    invoices: new LocalInvoiceRepository(database),
    payments: new LocalPaymentRepository(database),
    creditNotes: new LocalCreditNoteRepository(database),
    refunds: new LocalRefundRepository(database),
    ledger: new LocalLedgerRepository(database),
    settings: new LocalSettingsRepository(database),
  }
}
