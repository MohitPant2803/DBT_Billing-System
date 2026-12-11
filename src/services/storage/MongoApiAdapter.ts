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

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      ...(init?.headers ?? {}),
    },
  })

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`
    try {
      const data = (await res.json()) as { error?: string }
      if (data?.error) errMsg = data.error
    } catch {
      // ignore non-json error body
    }
    throw new Error(errMsg)
  }

  return res.json() as Promise<T>
}

class MongoEntityRepository<T extends { id: string }> {
  private resource: string

  constructor(resource: string) {
    this.resource = resource
  }

  async getAll(): Promise<T[]> {
    return apiJson<T[]>(`/api/${this.resource}`)
  }

  async getById(id: string): Promise<T | undefined> {
    try {
      return await apiJson<T>(`/api/${this.resource}/${encodeURIComponent(id)}`)
    } catch {
      return undefined
    }
  }

  async save(item: T): Promise<T> {
    return apiJson<T>(`/api/${this.resource}/${encodeURIComponent(item.id)}`, {
      method: 'PUT',
      body: JSON.stringify(item),
    })
  }

  async bulkSave(items: T[]): Promise<void> {
    if (items.length === 0) return
    await apiJson(`/api/${this.resource}/bulk`, {
      method: 'POST',
      body: JSON.stringify(items),
    })
  }

  async delete(id: string): Promise<void> {
    await apiJson(`/api/${this.resource}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  }

  async clear(): Promise<void> {
    await apiJson(`/api/${this.resource}`, {
      method: 'DELETE',
    })
  }
}

export class MongoSettingsRepository implements ISettingsRepository {
  async get(): Promise<BusinessSettings | undefined> {
    return apiJson<BusinessSettings>('/api/settings')
  }

  async save(settings: BusinessSettings): Promise<BusinessSettings> {
    return apiJson<BusinessSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    })
  }
}

export class MongoLedgerRepository implements ILedgerRepository {
  private customers: MongoEntityRepository<Customer>
  private invoices: MongoEntityRepository<Invoice>
  private payments: MongoEntityRepository<Payment>
  private creditNotes: MongoEntityRepository<CreditNote>
  private refunds: MongoEntityRepository<Refund>

  constructor(
    customers: MongoEntityRepository<Customer>,
    invoices: MongoEntityRepository<Invoice>,
    payments: MongoEntityRepository<Payment>,
    creditNotes: MongoEntityRepository<CreditNote>,
    refunds: MongoEntityRepository<Refund>,
  ) {
    this.customers = customers
    this.invoices = invoices
    this.payments = payments
    this.creditNotes = creditNotes
    this.refunds = refunds
  }

  async getCustomerLedger(
    customerId: string,
    options?: { fromDate?: string; toDate?: string },
  ): Promise<LedgerEntry[]> {
    const [customer, allInvoices, allPayments, allCns, allRefunds] = await Promise.all([
      this.customers.getById(customerId),
      this.invoices.getAll(),
      this.payments.getAll(),
      this.creditNotes.getAll(),
      this.refunds.getAll(),
    ])
    if (!customer) return []
    return generateLedgerEntries(
      customer,
      allInvoices.filter((i) => i.customerId === customerId),
      allPayments.filter((p) => p.customerId === customerId),
      allCns.filter((c) => c.customerId === customerId),
      allRefunds.filter((r) => r.customerId === customerId),
      options,
    ).entries
  }

  async getAllEntries(): Promise<LedgerEntry[]> {
    const [allCustomers, allInvoices, allPayments, allCns, allRefunds] = await Promise.all([
      this.customers.getAll(),
      this.invoices.getAll(),
      this.payments.getAll(),
      this.creditNotes.getAll(),
      this.refunds.getAll(),
    ])
    const all: LedgerEntry[] = []
    for (const customer of allCustomers) {
      all.push(
        ...generateLedgerEntries(customer, allInvoices, allPayments, allCns, allRefunds).entries,
      )
    }
    return all.sort((a, b) => a.date.localeCompare(b.date) || a.sequenceOrder - b.sequenceOrder)
  }
}

export interface MongoBootstrapPayload {
  settings: BusinessSettings
  customers: Customer[]
  products: Product[]
  orders: Order[]
  invoices: Invoice[]
  payments: Payment[]
  creditNotes: CreditNote[]
  refunds: Refund[]
}

export async function bootstrapFromMongo(): Promise<MongoBootstrapPayload> {
  return apiJson<MongoBootstrapPayload>('/api/bootstrap')
}

export async function resetAllMongo(): Promise<{ ok: boolean; settings: BusinessSettings }> {
  return apiJson<{ ok: boolean; settings: BusinessSettings }>('/api/reset-all', {
    method: 'POST',
  })
}

export function createMongoRepositories(): {
  customers: ICustomerRepository
  products: IProductRepository
  orders: IOrderRepository
  invoices: IInvoiceRepository
  payments: IPaymentRepository
  creditNotes: ICreditNoteRepository
  refunds: IRefundRepository
  ledger: ILedgerRepository
  settings: ISettingsRepository
} {
  const customers = new MongoEntityRepository<Customer>('customers')
  const products = new MongoEntityRepository<Product>('products')
  const orders = new MongoEntityRepository<Order>('orders')
  const invoices = new MongoEntityRepository<Invoice>('invoices')
  const payments = new MongoEntityRepository<Payment>('payments')
  const creditNotes = new MongoEntityRepository<CreditNote>('credit-notes')
  const refunds = new MongoEntityRepository<Refund>('refunds')

  return {
    customers,
    products,
    orders,
    invoices,
    payments,
    creditNotes,
    refunds,
    ledger: new MongoLedgerRepository(customers, invoices, payments, creditNotes, refunds),
    settings: new MongoSettingsRepository(),
  }
}
