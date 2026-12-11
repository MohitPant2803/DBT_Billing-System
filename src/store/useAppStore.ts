import { create } from 'zustand'
import {
  DEFAULT_BUSINESS_SETTINGS,
  createCustomerSnapshot,
  createSellerSnapshot,
} from '@/constants/businessDefaults'
import { calculateCreditNoteTotal, type CreditNoteLineInput } from '@/services/accounting/creditNoteCalculator'
import { resolveEffectiveTaxMode } from '@/services/accounting/gstCalculator'
import { calculateInvoiceTotal } from '@/services/accounting/invoiceCalculator'
import {
  calculateCustomerAdvances,
  calculateInvoiceSettlements,
} from '@/services/accounting/outstandingCalculator'
import {
  allocatePayment,
  applyAvailableAdvanceToInvoice,
} from '@/services/accounting/paymentAllocator'
import { createLocalRepositories } from '@/services/storage/IndexedDBAdapter'
import {
  bootstrapFromMongo,
  createMongoRepositories,
  resetAllMongo,
} from '@/services/storage/MongoApiAdapter'
import type {
  BalanceType,
  BusinessSettings,
  CreditNote,
  Customer,
  Invoice,
  InvoiceBaseStatus,
  InvoiceLineInput,
  Order,
  OrderItem,
  OrderStatus,
  Payment,
  PaymentAllocation,
  PaymentMode,
  Product,
  Refund,
  RefundSource,
  TaxTreatment,
} from '@/types/accounting'
import {
  addDaysISO,
  createId,
  formatDocNumber,
  formatInvoiceNumber,
  todayISO,
} from '@/utils/formatters'

export interface ToastMessage {
  id: string
  type: 'success' | 'error' | 'info'
  message: string
}

export interface CustomerFormInput {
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
}

export interface ProductFormInput {
  name: string
  description: string
  hsnCode: string
  unit: string
  sellingRatePaise: number
  defaultGstRate: number
  purchasePricePaise?: number
  stockQuantity?: number
  trackInventory: boolean
}

export interface OrderFormInput {
  customerId: string
  orderDate: string
  expectedDeliveryDate: string
  status: OrderStatus
  items: Array<{
    id?: string
    productId?: string
    productName: string
    description: string
    hsnCode: string
    unit: string
    orderedQty: number
    ratePaise: number
    gstRate: number
  }>
  notes: string
}

export interface InvoiceFormInput {
  id?: string
  customerId: string
  orderId?: string
  invoiceNumber?: string
  invoiceDate: string
  dueDate?: string
  placeOfSupply: string
  placeOfSupplyStateCode: string
  transport: string
  vehicleNumber: string
  station: string
  grNumber: string
  grDate: string
  taxTreatment: TaxTreatment
  items: InvoiceLineInput[]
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
  baseStatus: 'DRAFT' | 'ISSUED'
  advanceToApplyPaise?: number
  shippingAddressOverride?: string
  notes: string
}

export interface PaymentFormInput {
  customerId: string
  date: string
  amountPaise: number
  mode: PaymentMode
  accountName: string
  referenceNumber: string
  remarks: string
  allocations: PaymentAllocation[]
}

export interface CreditNoteFormInput {
  customerId: string
  invoiceId: string
  date: string
  reason: string
  items: CreditNoteLineInput[]
  autoRoundOff?: boolean
}

export interface RefundFormInput {
  customerId: string
  date: string
  amountPaise: number
  mode: PaymentMode
  accountName: string
  referenceNumber: string
  reason: string
  refundSource: RefundSource
  relatedCreditNoteId?: string
  relatedPaymentId?: string
  remarks: string
}

interface AppState {
  initialized: boolean
  loading: boolean
  syncing: boolean
  lastSyncedAt: string | null
  storageMode: 'mongodb' | 'indexeddb'
  dbError: string | null
  settings: BusinessSettings
  customers: Customer[]
  products: Product[]
  orders: Order[]
  invoices: Invoice[]
  payments: Payment[]
  creditNotes: CreditNote[]
  refunds: Refund[]
  toasts: ToastMessage[]

  pushToast: (type: ToastMessage['type'], message: string) => void
  dismissToast: (id: string) => void

  initialize: () => Promise<void>
  refreshFromDatabase: (silent?: boolean) => Promise<void>
  clearAllData: () => Promise<void>
  syncLocalBrowserDataToMongo: () => Promise<void>

  updateSettings: (
    patch: Partial<BusinessSettings>,
    options?: { silent?: boolean },
  ) => Promise<BusinessSettings>

  addCustomer: (input: CustomerFormInput) => Promise<Customer>
  updateCustomer: (id: string, input: Partial<CustomerFormInput> & { isActive?: boolean }) => Promise<Customer>
  toggleCustomerActive: (id: string) => Promise<void>

  addProduct: (input: ProductFormInput) => Promise<Product>
  updateProduct: (id: string, input: Partial<ProductFormInput> & { isActive?: boolean }) => Promise<Product>
  toggleProductActive: (id: string) => Promise<void>

  createOrder: (input: OrderFormInput) => Promise<Order>
  updateOrder: (id: string, input: OrderFormInput) => Promise<Order>
  updateOrderStatus: (id: string, status: OrderStatus) => Promise<void>

  saveInvoice: (input: InvoiceFormInput) => Promise<Invoice>
  issueDraftInvoice: (id: string) => Promise<Invoice>
  cancelInvoice: (id: string, reason: string) => Promise<void>

  recordPayment: (input: PaymentFormInput) => Promise<Payment>
  allocateExistingPayment: (paymentId: string, allocations: PaymentAllocation[]) => Promise<Payment>
  cancelPayment: (id: string) => Promise<void>

  createCreditNote: (input: CreditNoteFormInput) => Promise<CreditNote>
  cancelCreditNote: (id: string) => Promise<void>

  recordRefund: (input: RefundFormInput) => Promise<Refund>
  cancelRefund: (id: string) => Promise<void>
}

const isTestEnv = import.meta.env.MODE === 'test'
const repos = isTestEnv ? createLocalRepositories() : createMongoRepositories()

function deriveOrderStatus(order: Order): OrderStatus {
  if (order.status === 'CANCELLED') return 'CANCELLED'
  if (order.status === 'DRAFT') return 'DRAFT'
  const totalOrdered = order.items.reduce((s, item) => s + item.orderedQty, 0)
  const totalInvoiced = order.items.reduce((s, item) => s + item.invoicedQty, 0)
  if (totalInvoiced <= 0) {
    return order.status === 'PARTIALLY_INVOICED' || order.status === 'INVOICED'
      ? 'CONFIRMED'
      : order.status
  }
  const allComplete = order.items.every((item) => item.invoicedQty >= item.orderedQty - 0.0001)
  if (allComplete && totalOrdered > 0) return 'INVOICED'
  return 'PARTIALLY_INVOICED'
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  loading: true,
  syncing: false,
  lastSyncedAt: null,
  storageMode: isTestEnv ? 'indexeddb' : 'mongodb',
  dbError: null,
  settings: DEFAULT_BUSINESS_SETTINGS,
  customers: [],
  products: [],
  orders: [],
  invoices: [],
  payments: [],
  creditNotes: [],
  refunds: [],
  toasts: [],

  pushToast(type, message) {
    const id = createId('toast')
    set((state) => ({ toasts: [...state.toasts, { id, type, message }] }))
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }))
    }, 4500)
  },

  dismissToast(id) {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }))
  },

  async initialize() {
    set({ loading: true, dbError: null })
    try {
      if (!isTestEnv) {
        const data = await bootstrapFromMongo()
        set({
          initialized: true,
          loading: false,
          lastSyncedAt: new Date().toISOString(),
          storageMode: 'mongodb',
          dbError: null,
          settings: data.settings,
          customers: data.customers,
          products: data.products,
          orders: data.orders,
          invoices: data.invoices,
          payments: data.payments,
          creditNotes: data.creditNotes,
          refunds: data.refunds,
        })
        return
      }

      const existingSettings = await repos.settings.get()
      if (!existingSettings) {
        await repos.settings.save(DEFAULT_BUSINESS_SETTINGS)
        set({
          initialized: true,
          loading: false,
          settings: DEFAULT_BUSINESS_SETTINGS,
          customers: [],
          products: [],
          orders: [],
          invoices: [],
          payments: [],
          creditNotes: [],
          refunds: [],
        })
        return
      }

      const [customers, products, orders, invoices, payments, creditNotes, refunds] =
        await Promise.all([
          repos.customers.getAll(),
          repos.products.getAll(),
          repos.orders.getAll(),
          repos.invoices.getAll(),
          repos.payments.getAll(),
          repos.creditNotes.getAll(),
          repos.refunds.getAll(),
        ])

      set({
        initialized: true,
        loading: false,
        settings: existingSettings.isDemoMode
          ? { ...existingSettings, isDemoMode: false }
          : existingSettings,
        customers,
        products,
        orders,
        invoices,
        payments,
        creditNotes,
        refunds,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to connect to database.'
      console.error('Failed to initialize store:', err)
      set({ initialized: true, loading: false, dbError: msg })
      get().pushToast('error', `Database error: ${msg}`)
    }
  },

  async refreshFromDatabase(silent = true) {
    if (isTestEnv || get().syncing) return
    set({ syncing: true })
    try {
      const data = await bootstrapFromMongo()
      set({
        syncing: false,
        lastSyncedAt: new Date().toISOString(),
        dbError: null,
        settings: data.settings,
        customers: data.customers,
        products: data.products,
        orders: data.orders,
        invoices: data.invoices,
        payments: data.payments,
        creditNotes: data.creditNotes,
        refunds: data.refunds,
      })
      if (!silent) {
        get().pushToast('success', 'Synced latest changes from MongoDB Atlas.')
      }
    } catch (err) {
      set({ syncing: false })
      if (!silent) {
        const msg = err instanceof Error ? err.message : 'Sync failed.'
        get().pushToast('error', `Sync failed: ${msg}`)
      }
    }
  },

  async clearAllData() {
    if (!isTestEnv) {
      const res = await resetAllMongo()
      set({
        settings: res.settings,
        customers: [],
        products: [],
        orders: [],
        invoices: [],
        payments: [],
        creditNotes: [],
        refunds: [],
      })
      get().pushToast(
        'success',
        `All MongoDB records cleared. Invoice numbering starts from ${res.settings.nextInvoiceSequence}.`,
      )
      return
    }

    const currentSettings = get().settings
    const startSeq = Math.max(17, currentSettings.startingInvoiceNumber || 17)
    const cleanSettings: BusinessSettings = {
      ...currentSettings,
      startingInvoiceNumber: startSeq,
      nextInvoiceSequence: startSeq,
      nextOrderSequence: 1,
      nextReceiptSequence: 1,
      nextCreditNoteSequence: 1,
      nextRefundSequence: 1,
      isDemoMode: false,
      updatedAt: new Date().toISOString(),
    }
    await Promise.all([
      repos.customers.clear(),
      repos.products.clear(),
      repos.orders.clear(),
      repos.invoices.clear(),
      repos.payments.clear(),
      repos.creditNotes.clear(),
      repos.refunds.clear(),
      repos.settings.save(cleanSettings),
    ])
    set({
      settings: cleanSettings,
      customers: [],
      products: [],
      orders: [],
      invoices: [],
      payments: [],
      creditNotes: [],
      refunds: [],
    })
    get().pushToast(
      'success',
      `All records cleared. Invoice numbering starts from ${startSeq}.`,
    )
  },

  async syncLocalBrowserDataToMongo() {
    if (isTestEnv) return
    const local = createLocalRepositories()
    const [customers, products, orders, invoices, payments, creditNotes, refunds] =
      await Promise.all([
        local.customers.getAll(),
        local.products.getAll(),
        local.orders.getAll(),
        local.invoices.getAll(),
        local.payments.getAll(),
        local.creditNotes.getAll(),
        local.refunds.getAll(),
      ])

    const realCustomers = customers.filter((c) => !c.isDemo)
    const realProducts = products.filter((p) => !p.isDemo)
    const realOrders = orders.filter((o) => !o.isDemo)
    const realInvoices = invoices.filter((i) => !i.isDemo)
    const realPayments = payments.filter((p) => !p.isDemo)
    const realCreditNotes = creditNotes.filter((c) => !c.isDemo)
    const realRefunds = refunds.filter((r) => !r.isDemo)

    const totalFound =
      realCustomers.length +
      realProducts.length +
      realOrders.length +
      realInvoices.length +
      realPayments.length +
      realCreditNotes.length +
      realRefunds.length

    if (totalFound === 0) {
      get().pushToast('info', 'No unsynced browser records found in local storage.')
      return
    }

    await Promise.all([
      repos.customers.bulkSave(realCustomers),
      repos.products.bulkSave(realProducts),
      repos.orders.bulkSave(realOrders),
      repos.invoices.bulkSave(realInvoices),
      repos.payments.bulkSave(realPayments),
      repos.creditNotes.bulkSave(realCreditNotes),
      repos.refunds.bulkSave(realRefunds),
    ])

    await get().initialize()
    get().pushToast('success', `Synced ${totalFound} local record(s) into MongoDB Atlas.`)
  },

  async updateSettings(patch, options) {
    const baseSettings = !isTestEnv ? (await repos.settings.get()) ?? get().settings : get().settings
    const next: BusinessSettings = {
      ...baseSettings,
      ...patch,
      businessName: patch.businessName?.trim() || baseSettings.businessName,
      updatedAt: new Date().toISOString(),
    }
    await repos.settings.save(next)
    set({ settings: next, lastSyncedAt: new Date().toISOString() })
    if (!options?.silent) {
      get().pushToast('success', 'Business settings saved. Historical issued invoices remain preserved.')
    }
    return next
  },

  async addCustomer(input) {
    const existing = get().customers
    const normalizedGstin = input.gstin.trim().toUpperCase()
    const normalizedName = input.name.trim().toLowerCase()

    if (normalizedGstin) {
      const dupGstin = existing.find(
        (c) => c.gstin.trim().toUpperCase() === normalizedGstin,
      )
      if (dupGstin) {
        throw new Error(`Customer "${dupGstin.name}" already exists with GSTIN ${normalizedGstin}.`)
      }
    } else {
      const dupNamePhone = existing.find(
        (c) =>
          c.name.trim().toLowerCase() === normalizedName &&
          (input.phone.trim() === '' || c.phone.trim() === input.phone.trim()),
      )
      if (dupNamePhone) {
        throw new Error(`Customer "${dupNamePhone.name}" already exists.`)
      }
    }

    const now = new Date().toISOString()
    const customer: Customer = {
      id: createId('cust'),
      name: input.name.trim(),
      gstin: normalizedGstin,
      billingAddress: input.billingAddress.trim(),
      shippingAddress: (input.shippingAddress || input.billingAddress).trim(),
      city: input.city.trim(),
      state: input.state.trim().toUpperCase(),
      stateCode: input.stateCode.trim().padStart(2, '0'),
      pinCode: input.pinCode.trim(),
      contactPerson: input.contactPerson.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      openingBalancePaise: Math.max(0, Math.round(input.openingBalancePaise || 0)),
      openingBalanceType: input.openingBalanceType,
      openingBalanceDate: input.openingBalanceDate || todayISO(),
      paymentTermsDays: Math.max(0, Math.round(input.paymentTermsDays || 30)),
      notes: input.notes.trim(),
      isActive: true,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    }

    await repos.customers.save(customer)
    set((s) => ({ customers: [...s.customers, customer] }))
    get().pushToast('success', `Customer "${customer.name}" added.`)
    return customer
  },

  async updateCustomer(id, patch) {
    const existing = get().customers.find((c) => c.id === id)
    if (!existing) throw new Error('Customer not found.')

    if (patch.gstin !== undefined) {
      const normalizedGstin = patch.gstin.trim().toUpperCase()
      if (normalizedGstin) {
        const dup = get().customers.find(
          (c) => c.id !== id && c.gstin.trim().toUpperCase() === normalizedGstin,
        )
        if (dup) {
          throw new Error(`Another customer "${dup.name}" already uses GSTIN ${normalizedGstin}.`)
        }
      }
    }

    const updated: Customer = {
      ...existing,
      ...patch,
      gstin: patch.gstin !== undefined ? patch.gstin.trim().toUpperCase() : existing.gstin,
      updatedAt: new Date().toISOString(),
    }
    await repos.customers.save(updated)
    set((s) => ({
      customers: s.customers.map((c) => (c.id === id ? updated : c)),
    }))
    get().pushToast('success', `Customer "${updated.name}" updated.`)
    return updated
  },

  async toggleCustomerActive(id) {
    const existing = get().customers.find((c) => c.id === id)
    if (!existing) return
    const updated: Customer = {
      ...existing,
      isActive: !existing.isActive,
      updatedAt: new Date().toISOString(),
    }
    await repos.customers.save(updated)
    set((s) => ({
      customers: s.customers.map((c) => (c.id === id ? updated : c)),
    }))
    get().pushToast(
      'info',
      `Customer "${updated.name}" marked ${updated.isActive ? 'Active' : 'Inactive'}.`,
    )
  },

  async addProduct(input) {
    const now = new Date().toISOString()
    const product: Product = {
      id: createId('prod'),
      name: input.name.trim(),
      description: (input.description || input.name).trim(),
      hsnCode: input.hsnCode.trim(),
      unit: input.unit.trim().toUpperCase() || 'PCS',
      sellingRatePaise: Math.max(0, Math.round(input.sellingRatePaise)),
      defaultGstRate: Math.max(0, Number(input.defaultGstRate)),
      purchasePricePaise:
        input.purchasePricePaise !== undefined ? Math.round(input.purchasePricePaise) : undefined,
      stockQuantity:
        input.trackInventory && input.stockQuantity !== undefined
          ? Number(input.stockQuantity)
          : undefined,
      trackInventory: Boolean(input.trackInventory),
      isActive: true,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    }
    await repos.products.save(product)
    set((s) => ({ products: [...s.products, product] }))
    get().pushToast('success', `Product "${product.name}" added.`)
    return product
  },

  async updateProduct(id, patch) {
    const existing = get().products.find((p) => p.id === id)
    if (!existing) throw new Error('Product not found.')
    const updated: Product = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    }
    await repos.products.save(updated)
    set((s) => ({
      products: s.products.map((p) => (p.id === id ? updated : p)),
    }))
    get().pushToast('success', `Product "${updated.name}" updated.`)
    return updated
  },

  async toggleProductActive(id) {
    const existing = get().products.find((p) => p.id === id)
    if (!existing) return
    const updated: Product = {
      ...existing,
      isActive: !existing.isActive,
      updatedAt: new Date().toISOString(),
    }
    await repos.products.save(updated)
    set((s) => ({
      products: s.products.map((p) => (p.id === id ? updated : p)),
    }))
  },

  async createOrder(input) {
    const customer = get().customers.find((c) => c.id === input.customerId)
    if (!customer) throw new Error('Select a valid customer for this order.')

    const settings = !isTestEnv ? ((await repos.settings.get()) ?? get().settings) : get().settings
    const seq = settings.nextOrderSequence
    const orderNumber = formatDocNumber('ORD', settings.financialYear, seq)
    const now = new Date().toISOString()

    const items: OrderItem[] = input.items.map((item) => ({
      id: item.id || createId('ord_item'),
      productId: item.productId,
      productName: item.productName.trim(),
      description: item.description.trim() || item.productName.trim(),
      hsnCode: item.hsnCode.trim(),
      unit: item.unit.trim().toUpperCase(),
      orderedQty: Number(item.orderedQty),
      invoicedQty: 0,
      ratePaise: Math.round(item.ratePaise),
      gstRate: Number(item.gstRate),
    }))

    const order: Order = {
      id: createId('ord'),
      orderNumber,
      customerId: customer.id,
      customerNameSnapshot: customer.name,
      orderDate: input.orderDate,
      expectedDeliveryDate: input.expectedDeliveryDate,
      status: input.status,
      items,
      notes: input.notes.trim(),
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    }

    const nextSettings: BusinessSettings = {
      ...settings,
      nextOrderSequence: seq + 1,
      updatedAt: now,
    }

    await Promise.all([repos.orders.save(order), repos.settings.save(nextSettings)])
    set((s) => ({
      orders: [...s.orders, order],
      settings: nextSettings,
    }))
    get().pushToast('success', `Order ${orderNumber} created.`)
    return order
  },

  async updateOrder(id, input) {
    const existing = get().orders.find((o) => o.id === id)
    if (!existing) throw new Error('Order not found.')
    const customer = get().customers.find((c) => c.id === input.customerId)
    if (!customer) throw new Error('Customer not found.')

    const existingQtyMap = new Map(existing.items.map((i) => [i.id, i.invoicedQty]))
    const items: OrderItem[] = input.items.map((item) => {
      const prevInvoiced = item.id ? existingQtyMap.get(item.id) ?? 0 : 0
      if (item.orderedQty < prevInvoiced) {
        throw new Error(
          `Ordered quantity for "${item.productName}" cannot be less than already invoiced quantity (${prevInvoiced}).`,
        )
      }
      return {
        id: item.id || createId('ord_item'),
        productId: item.productId,
        productName: item.productName.trim(),
        description: item.description.trim() || item.productName.trim(),
        hsnCode: item.hsnCode.trim(),
        unit: item.unit.trim().toUpperCase(),
        orderedQty: Number(item.orderedQty),
        invoicedQty: prevInvoiced,
        ratePaise: Math.round(item.ratePaise),
        gstRate: Number(item.gstRate),
      }
    })

    const draftOrder: Order = {
      ...existing,
      customerId: customer.id,
      customerNameSnapshot: customer.name,
      orderDate: input.orderDate,
      expectedDeliveryDate: input.expectedDeliveryDate,
      status: input.status,
      items,
      notes: input.notes.trim(),
      updatedAt: new Date().toISOString(),
    }
    const updated: Order = {
      ...draftOrder,
      status: deriveOrderStatus(draftOrder),
    }

    await repos.orders.save(updated)
    set((s) => ({ orders: s.orders.map((o) => (o.id === id ? updated : o)) }))
    get().pushToast('success', `Order ${updated.orderNumber} updated.`)
    return updated
  },

  async updateOrderStatus(id, status) {
    const existing = get().orders.find((o) => o.id === id)
    if (!existing) return
    const updated: Order = {
      ...existing,
      status,
      updatedAt: new Date().toISOString(),
    }
    await repos.orders.save(updated)
    set((s) => ({ orders: s.orders.map((o) => (o.id === id ? updated : o)) }))
    get().pushToast('info', `Order ${updated.orderNumber} marked ${status.replace('_', ' ')}.`)
  },

  async saveInvoice(input) {
    const state = get()
    const customer = state.customers.find((c) => c.id === input.customerId)
    if (!customer) throw new Error('Please select a customer.')
    if (input.items.length === 0) throw new Error('Add at least one product line item.')

    const settings = !isTestEnv ? ((await repos.settings.get()) ?? state.settings) : state.settings
    const latestInvoices = !isTestEnv ? await repos.invoices.getAll() : state.invoices
    const existingInvoice = input.id ? latestInvoices.find((i) => i.id === input.id) : undefined

    if (existingInvoice && existingInvoice.baseStatus !== 'DRAFT') {
      throw new Error('Issued or cancelled invoices cannot be edited directly.')
    }

    // Validate order quantities if linked to an order and issuing
    let linkedOrder: Order | undefined
    if (input.orderId) {
      linkedOrder = state.orders.find((o) => o.id === input.orderId)
      if (!linkedOrder) throw new Error('Referenced order not found.')
      if (linkedOrder.status === 'CANCELLED') {
        throw new Error('Cannot invoice a cancelled order.')
      }
      if (input.baseStatus === 'ISSUED') {
        for (const line of input.items) {
          if (!line.orderItemId) continue
          const ordItem = linkedOrder.items.find((oi) => oi.id === line.orderItemId)
          if (!ordItem) continue
          const remaining = Math.max(0, ordItem.orderedQty - ordItem.invoicedQty)
          if (line.quantity > remaining + 0.0001) {
            throw new Error(
              `Quantity (${line.quantity}) for "${line.description}" exceeds remaining order quantity (${remaining}).`,
            )
          }
        }
      }
    }

    const effectiveTaxMode = resolveEffectiveTaxMode(
      settings.stateCode,
      input.placeOfSupplyStateCode || customer.stateCode,
      input.taxTreatment,
    )

    const calc = calculateInvoiceTotal({
      items: input.items,
      effectiveTaxMode,
      freightChargesPaise: input.freightChargesPaise,
      freightTaxable: input.freightTaxable,
      packingChargesPaise: input.packingChargesPaise,
      packingTaxable: input.packingTaxable,
      otherChargesPaise: input.otherChargesPaise,
      otherTaxable: input.otherTaxable,
      additionalChargesGstRate: input.additionalChargesGstRate,
      invoiceDiscountPaise: input.invoiceDiscountPaise,
      autoRoundOff: input.autoRoundOff,
      manualRoundOffPaise: input.manualRoundOffPaise,
    })

    const now = new Date().toISOString()

    // Ensure sequential invoice numbers are never reused once assigned
    let sequenceNumber = existingInvoice?.sequenceNumber ?? settings.nextInvoiceSequence
    let invoiceNumber =
      existingInvoice?.invoiceNumber ||
      input.invoiceNumber?.trim() ||
      formatInvoiceNumber(settings.invoicePrefix, settings.financialYear, sequenceNumber)

    const duplicateNumber = latestInvoices.find(
      (i) => i.id !== existingInvoice?.id && i.invoiceNumber === invoiceNumber,
    )
    if (duplicateNumber) {
      sequenceNumber = Math.max(
        settings.nextInvoiceSequence,
        ...latestInvoices
          .filter((i) => i.financialYear === settings.financialYear)
          .map((i) => i.sequenceNumber + 1),
      )
      invoiceNumber = formatInvoiceNumber(
        settings.invoicePrefix,
        settings.financialYear,
        sequenceNumber,
      )
    }

    const sellerSnapshot = createSellerSnapshot(settings)
    const baseCustomerSnapshot = createCustomerSnapshot(customer)
    const customerSnapshot =
      input.shippingAddressOverride !== undefined && input.shippingAddressOverride.trim()
        ? { ...baseCustomerSnapshot, shippingAddress: input.shippingAddressOverride.trim() }
        : baseCustomerSnapshot

    const invoice: Invoice = {
      id: existingInvoice?.id ?? createId('inv'),
      invoiceNumber,
      sequenceNumber,
      financialYear: existingInvoice?.financialYear ?? settings.financialYear,
      customerId: customer.id,
      orderId: input.orderId,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate || addDaysISO(input.invoiceDate, customer.paymentTermsDays || 30),
      placeOfSupply: input.placeOfSupply.trim() || customer.city || customer.state,
      placeOfSupplyStateCode: (input.placeOfSupplyStateCode || customer.stateCode || settings.stateCode).padStart(2, '0'),
      transport: input.transport.trim() || 'SELF',
      vehicleNumber: input.vehicleNumber.trim() || 'N/A',
      station: input.station.trim() || customer.city || '',
      grNumber: input.grNumber.trim(),
      grDate: input.grDate,
      taxTreatment: input.taxTreatment,
      effectiveTaxMode,
      sellerSnapshot,
      customerSnapshot,
      items: calc.items,
      freightChargesPaise: calc.freightChargesPaise,
      freightTaxable: input.freightTaxable,
      packingChargesPaise: calc.packingChargesPaise,
      packingTaxable: input.packingTaxable,
      otherChargesPaise: calc.otherChargesPaise,
      otherTaxable: input.otherTaxable,
      additionalChargesGstRate: input.additionalChargesGstRate,
      invoiceDiscountPaise: calc.invoiceDiscountPaise,
      autoRoundOff: input.autoRoundOff,
      manualRoundOffPaise: input.manualRoundOffPaise,
      itemsTaxablePaise: calc.itemsTaxablePaise,
      taxableChargesPaise: calc.taxableChargesPaise,
      nonTaxableChargesPaise: calc.nonTaxableChargesPaise,
      totalTaxablePaise: calc.totalTaxablePaise,
      cgstTotalPaise: calc.cgstTotalPaise,
      sgstTotalPaise: calc.sgstTotalPaise,
      igstTotalPaise: calc.igstTotalPaise,
      totalGstPaise: calc.totalGstPaise,
      roundOffPaise: calc.roundOffPaise,
      grandTotalPaise: calc.grandTotalPaise,
      amountInWords: calc.amountInWords,
      baseStatus: input.baseStatus as InvoiceBaseStatus,
      notes: input.notes.trim(),
      isDemo: false,
      isHistoricalReference: false,
      createdAt: existingInvoice?.createdAt ?? now,
      updatedAt: now,
    }

    const nextSeq = existingInvoice
      ? settings.nextInvoiceSequence
      : Math.max(settings.nextInvoiceSequence, sequenceNumber + 1)

    const nextSettings: BusinessSettings = {
      ...settings,
      nextInvoiceSequence: nextSeq,
      updatedAt: now,
    }

    const saveTasks: Promise<unknown>[] = [
      repos.invoices.save(invoice),
      repos.settings.save(nextSettings),
    ]

    // Update linked order if issuing
    let updatedOrders = state.orders
    if (linkedOrder && invoice.baseStatus === 'ISSUED') {
      const updatedItems = linkedOrder.items.map((oi) => {
        const matchedQty = invoice.items
          .filter((li) => li.orderItemId === oi.id)
          .reduce((s, li) => s + li.quantity, 0)
        return matchedQty > 0 ? { ...oi, invoicedQty: oi.invoicedQty + matchedQty } : oi
      })
      const interimOrder: Order = { ...linkedOrder, items: updatedItems, updatedAt: now }
      const updatedOrder: Order = { ...interimOrder, status: deriveOrderStatus(interimOrder) }
      saveTasks.push(repos.orders.save(updatedOrder))
      updatedOrders = state.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
    }

    // Update optional product inventory if issuing
    let updatedProducts = state.products
    if (invoice.baseStatus === 'ISSUED') {
      const qtyByProduct = new Map<string, number>()
      for (const line of invoice.items) {
        if (line.productId) {
          qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) ?? 0) + line.quantity)
        }
      }
      if (qtyByProduct.size > 0) {
        const changedProducts: Product[] = []
        updatedProducts = state.products.map((p) => {
          const used = qtyByProduct.get(p.id)
          if (used && p.trackInventory && p.stockQuantity !== undefined) {
            const nextP: Product = {
              ...p,
              stockQuantity: Math.max(0, Number((p.stockQuantity - used).toFixed(3))),
              updatedAt: now,
            }
            changedProducts.push(nextP)
            return nextP
          }
          return p
        })
        if (changedProducts.length > 0) {
          saveTasks.push(repos.products.bulkSave(changedProducts))
        }
      }
    }

    // Apply existing customer advance if requested while issuing
    let updatedPayments = state.payments
    if (
      invoice.baseStatus === 'ISSUED' &&
      input.advanceToApplyPaise &&
      input.advanceToApplyPaise > 0
    ) {
      const targetAmount = Math.min(invoice.grandTotalPaise, input.advanceToApplyPaise)
      const { updatedPayments: modifiedPayments } = applyAvailableAdvanceToInvoice({
        invoice,
        amountToApplyPaise: targetAmount,
        payments: state.payments,
        refunds: state.refunds,
      })
      if (modifiedPayments.length > 0) {
        saveTasks.push(repos.payments.bulkSave(modifiedPayments))
        const modMap = new Map(modifiedPayments.map((p) => [p.id, p]))
        updatedPayments = state.payments.map((p) => modMap.get(p.id) ?? p)
      }
    }

    await Promise.all(saveTasks)

    set((s) => {
      const exists = s.invoices.some((i) => i.id === invoice.id)
      return {
        invoices: exists
          ? s.invoices.map((i) => (i.id === invoice.id ? invoice : i))
          : [...s.invoices, invoice],
        orders: updatedOrders,
        products: updatedProducts,
        payments: updatedPayments,
        settings: nextSettings,
      }
    })

    get().pushToast(
      'success',
      invoice.baseStatus === 'DRAFT'
        ? `Draft invoice ${invoice.invoiceNumber} saved.`
        : `Invoice ${invoice.invoiceNumber} issued successfully.`,
    )
    return invoice
  },

  async issueDraftInvoice(id) {
    const draft = get().invoices.find((i) => i.id === id)
    if (!draft) throw new Error('Draft invoice not found.')
    if (draft.baseStatus !== 'DRAFT') throw new Error('Only drafts can be issued.')
    return get().saveInvoice({
      id: draft.id,
      customerId: draft.customerId,
      orderId: draft.orderId,
      invoiceNumber: draft.invoiceNumber,
      invoiceDate: draft.invoiceDate,
      dueDate: draft.dueDate,
      placeOfSupply: draft.placeOfSupply,
      placeOfSupplyStateCode: draft.placeOfSupplyStateCode,
      transport: draft.transport,
      vehicleNumber: draft.vehicleNumber,
      station: draft.station,
      grNumber: draft.grNumber,
      grDate: draft.grDate,
      taxTreatment: draft.taxTreatment,
      items: draft.items,
      freightChargesPaise: draft.freightChargesPaise,
      freightTaxable: draft.freightTaxable,
      packingChargesPaise: draft.packingChargesPaise,
      packingTaxable: draft.packingTaxable,
      otherChargesPaise: draft.otherChargesPaise,
      otherTaxable: draft.otherTaxable,
      additionalChargesGstRate: draft.additionalChargesGstRate,
      invoiceDiscountPaise: draft.invoiceDiscountPaise,
      autoRoundOff: draft.autoRoundOff,
      manualRoundOffPaise: draft.manualRoundOffPaise,
      baseStatus: 'ISSUED',
      notes: draft.notes,
    })
  },

  async cancelInvoice(id, reason) {
    const state = get()
    const existing = state.invoices.find((i) => i.id === id)
    if (!existing) throw new Error('Invoice not found.')
    if (existing.baseStatus === 'CANCELLED') return

    const activeCnOnInvoice = state.creditNotes.some(
      (cn) => cn.status === 'ACTIVE' && cn.invoiceId === id,
    )
    if (activeCnOnInvoice) {
      throw new Error('Cancel linked credit notes before cancelling this invoice.')
    }

    const now = new Date().toISOString()
    const cancelled: Invoice = {
      ...existing,
      baseStatus: 'CANCELLED',
      cancelledAt: now,
      cancellationReason: reason.trim() || 'Cancelled by user',
      updatedAt: now,
    }

    const tasks: Promise<unknown>[] = [repos.invoices.save(cancelled)]

    // Release any payment allocations referencing this cancelled invoice back to unallocated advance
    const touchedPayments: Payment[] = []
    const nextPayments = state.payments.map((p) => {
      if (p.allocations.some((a) => a.targetType === 'INVOICE' && a.invoiceId === id)) {
        const nextP: Payment = {
          ...p,
          allocations: p.allocations.filter((a) => !(a.targetType === 'INVOICE' && a.invoiceId === id)),
          updatedAt: now,
        }
        touchedPayments.push(nextP)
        return nextP
      }
      return p
    })
    if (touchedPayments.length > 0) {
      tasks.push(repos.payments.bulkSave(touchedPayments))
    }

    // Reverse linked order invoicedQty if invoice was ISSUED
    let nextOrders = state.orders
    if (existing.baseStatus === 'ISSUED' && existing.orderId) {
      const ord = state.orders.find((o) => o.id === existing.orderId)
      if (ord) {
        const nextItems = ord.items.map((oi) => {
          const matchedQty = existing.items
            .filter((li) => li.orderItemId === oi.id)
            .reduce((s, li) => s + li.quantity, 0)
          return matchedQty > 0
            ? { ...oi, invoicedQty: Math.max(0, oi.invoicedQty - matchedQty) }
            : oi
        })
        const interim: Order = { ...ord, items: nextItems, updatedAt: now }
        const updatedOrder: Order = { ...interim, status: deriveOrderStatus(interim) }
        tasks.push(repos.orders.save(updatedOrder))
        nextOrders = state.orders.map((o) => (o.id === ord.id ? updatedOrder : o))
      }
    }

    // Restore tracked inventory if invoice was ISSUED
    let nextProducts = state.products
    if (existing.baseStatus === 'ISSUED') {
      const qtyByProduct = new Map<string, number>()
      for (const line of existing.items) {
        if (line.productId) {
          qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) ?? 0) + line.quantity)
        }
      }
      if (qtyByProduct.size > 0) {
        const changedProducts: Product[] = []
        nextProducts = state.products.map((p) => {
          const qty = qtyByProduct.get(p.id)
          if (qty && p.trackInventory && p.stockQuantity !== undefined) {
            const nextP = { ...p, stockQuantity: Number((p.stockQuantity + qty).toFixed(3)), updatedAt: now }
            changedProducts.push(nextP)
            return nextP
          }
          return p
        })
        if (changedProducts.length > 0) tasks.push(repos.products.bulkSave(changedProducts))
      }
    }

    await Promise.all(tasks)
    set((s) => ({
      invoices: s.invoices.map((i) => (i.id === id ? cancelled : i)),
      payments: nextPayments,
      orders: nextOrders,
      products: nextProducts,
    }))
    get().pushToast(
      'info',
      `Invoice ${cancelled.invoiceNumber} cancelled. Invoice sequence remains preserved.`,
    )
  },

  async recordPayment(input) {
    const state = get()
    const customer = state.customers.find((c) => c.id === input.customerId)
    if (!customer) throw new Error('Customer not found.')

    const validation = allocatePayment({
      paymentAmountPaise: input.amountPaise,
      allocations: input.allocations,
      customer,
      invoices: state.invoices,
      existingPayments: state.payments,
      creditNotes: state.creditNotes,
    })

    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid payment allocation.')
    }

    const settings = !isTestEnv ? ((await repos.settings.get()) ?? state.settings) : state.settings
    const seq = settings.nextReceiptSequence
    const receiptNumber = formatDocNumber('RCPT', settings.financialYear, seq)
    const now = new Date().toISOString()

    const payment: Payment = {
      id: createId('pay'),
      receiptNumber,
      customerId: customer.id,
      date: input.date,
      amountPaise: Math.round(input.amountPaise),
      mode: input.mode,
      accountName: input.accountName.trim(),
      referenceNumber: input.referenceNumber.trim(),
      remarks: input.remarks.trim(),
      allocations: input.allocations.filter((a) => a.amountPaise > 0),
      sellerSnapshot: createSellerSnapshot(settings),
      customerSnapshot: createCustomerSnapshot(customer),
      status: 'ACTIVE',
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    }

    const nextSettings: BusinessSettings = {
      ...settings,
      nextReceiptSequence: seq + 1,
      updatedAt: now,
    }

    await Promise.all([repos.payments.save(payment), repos.settings.save(nextSettings)])
    set((s) => ({
      payments: [...s.payments, payment],
      settings: nextSettings,
    }))
    get().pushToast('success', `Receipt ${receiptNumber} recorded.`)
    return payment
  },

  async allocateExistingPayment(paymentId, newAllocations) {
    const state = get()
    const payment = state.payments.find((p) => p.id === paymentId)
    if (!payment || payment.status !== 'ACTIVE') {
      throw new Error('Active payment record not found.')
    }
    const customer = state.customers.find((c) => c.id === payment.customerId)
    if (!customer) throw new Error('Customer not found.')

    const combinedAllocations = [...payment.allocations]
    for (const incoming of newAllocations) {
      if (incoming.amountPaise <= 0) continue
      const match = combinedAllocations.find(
        (a) => a.targetType === incoming.targetType && a.invoiceId === incoming.invoiceId,
      )
      if (match) {
        match.amountPaise += incoming.amountPaise
      } else {
        combinedAllocations.push({ ...incoming, id: incoming.id || createId('alloc') })
      }
    }

    const validation = allocatePayment({
      paymentAmountPaise: payment.amountPaise,
      allocations: combinedAllocations,
      customer,
      invoices: state.invoices,
      existingPayments: state.payments,
      creditNotes: state.creditNotes,
      excludePaymentId: payment.id,
    })

    if (!validation.valid) {
      throw new Error(validation.error || 'Allocation exceeds payment or invoice balance.')
    }

    const refundedOnThisPayment = state.refunds
      .filter((r) => r.status === 'ACTIVE' && r.relatedPaymentId === payment.id)
      .reduce((s, r) => s + r.amountPaise, 0)

    if (validation.totalAllocatedPaise + refundedOnThisPayment > payment.amountPaise) {
      throw new Error('Cannot allocate funds that have already been refunded.')
    }

    const updated: Payment = {
      ...payment,
      allocations: combinedAllocations.filter((a) => a.amountPaise > 0),
      updatedAt: new Date().toISOString(),
    }

    await repos.payments.save(updated)
    set((s) => ({
      payments: s.payments.map((p) => (p.id === paymentId ? updated : p)),
    }))
    get().pushToast('success', `Advance from ${payment.receiptNumber} allocated.`)
    return updated
  },

  async cancelPayment(id) {
    const state = get()
    const payment = state.payments.find((p) => p.id === id)
    if (!payment || payment.status === 'CANCELLED') return
    const hasActiveRefund = state.refunds.some(
      (r) => r.status === 'ACTIVE' && r.relatedPaymentId === id,
    )
    if (hasActiveRefund) {
      throw new Error('Cancel linked refunds before cancelling this receipt.')
    }
    const updated: Payment = {
      ...payment,
      status: 'CANCELLED',
      allocations: [],
      updatedAt: new Date().toISOString(),
    }
    await repos.payments.save(updated)
    set((s) => ({ payments: s.payments.map((p) => (p.id === id ? updated : p)) }))
    get().pushToast('info', `Receipt ${updated.receiptNumber} cancelled.`)
  },

  async createCreditNote(input) {
    const state = get()
    const customer = state.customers.find((c) => c.id === input.customerId)
    if (!customer) throw new Error('Customer not found.')

    const invoice = state.invoices.find(
      (i) => i.id === input.invoiceId && i.customerId === customer.id && i.baseStatus === 'ISSUED',
    )
    if (!invoice) throw new Error('Select a valid issued invoice for this credit note.')

    const activeLines = input.items.filter((item) => item.returnedQty > 0)
    if (activeLines.length === 0) {
      throw new Error('Enter return quantity greater than zero for at least one item.')
    }

    // Prevent over-returning above invoice quantity minus prior active credit notes
    const priorCns = state.creditNotes.filter(
      (c) => c.status === 'ACTIVE' && c.invoiceId === invoice.id,
    )
    for (const line of activeLines) {
      const invItem = invoice.items.find((ii) => ii.id === line.invoiceItemId)
      if (!invItem) continue
      const alreadyReturned = priorCns.reduce(
        (s, cn) =>
          s +
          cn.items
            .filter((ci) => ci.invoiceItemId === invItem.id)
            .reduce((is, ci) => is + ci.returnedQty, 0),
        0,
      )
      const remainingQty = Math.max(0, invItem.quantity - alreadyReturned)
      if (line.returnedQty > remainingQty + 0.0001) {
        throw new Error(
          `Returned qty (${line.returnedQty}) for "${line.description}" exceeds remaining invoice qty (${remainingQty}).`,
        )
      }
    }

    const calc = calculateCreditNoteTotal(
      activeLines,
      invoice.effectiveTaxMode,
      input.autoRoundOff ?? false,
    )

    const settings = !isTestEnv ? ((await repos.settings.get()) ?? state.settings) : state.settings
    const seq = settings.nextCreditNoteSequence
    const creditNoteNumber = formatDocNumber('CN', settings.financialYear, seq)
    const now = new Date().toISOString()

    const creditNote: CreditNote = {
      id: createId('cn'),
      creditNoteNumber,
      customerId: customer.id,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      date: input.date,
      reason: input.reason.trim(),
      effectiveTaxMode: invoice.effectiveTaxMode,
      items: calc.items,
      taxableTotalPaise: calc.taxableTotalPaise,
      cgstTotalPaise: calc.cgstTotalPaise,
      sgstTotalPaise: calc.sgstTotalPaise,
      igstTotalPaise: calc.igstTotalPaise,
      totalGstPaise: calc.totalGstPaise,
      roundOffPaise: calc.roundOffPaise,
      grandTotalPaise: calc.grandTotalPaise,
      amountInWords: calc.amountInWords,
      sellerSnapshot: createSellerSnapshot(settings),
      customerSnapshot: createCustomerSnapshot(customer),
      status: 'ACTIVE',
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    }

    const nextSettings: BusinessSettings = {
      ...settings,
      nextCreditNoteSequence: seq + 1,
      updatedAt: now,
    }

    await Promise.all([repos.creditNotes.save(creditNote), repos.settings.save(nextSettings)])
    set((s) => ({
      creditNotes: [...s.creditNotes, creditNote],
      settings: nextSettings,
    }))
    get().pushToast('success', `Credit Note ${creditNoteNumber} generated.`)
    return creditNote
  },

  async cancelCreditNote(id) {
    const state = get()
    const cn = state.creditNotes.find((c) => c.id === id)
    if (!cn || cn.status === 'CANCELLED') return
    const hasLinkedRefund = state.refunds.some(
      (r) => r.status === 'ACTIVE' && r.relatedCreditNoteId === id,
    )
    if (hasLinkedRefund) {
      throw new Error('Cancel linked refunds before cancelling this credit note.')
    }
    const updated: CreditNote = { ...cn, status: 'CANCELLED', updatedAt: new Date().toISOString() }
    await repos.creditNotes.save(updated)
    set((s) => ({ creditNotes: s.creditNotes.map((c) => (c.id === id ? updated : c)) }))
    get().pushToast('info', `Credit Note ${updated.creditNoteNumber} cancelled.`)
  },

  async recordRefund(input) {
    const state = get()
    const customer = state.customers.find((c) => c.id === input.customerId)
    if (!customer) throw new Error('Customer not found.')
    if (input.amountPaise <= 0) throw new Error('Refund amount must be greater than zero.')

    const advances = calculateCustomerAdvances(
      customer,
      state.invoices,
      state.payments,
      state.creditNotes,
      state.refunds,
    )

    let relatedCreditNoteNumber: string | undefined
    let relatedReceiptNumber: string | undefined
    let updatedPaymentToSave: Payment | undefined

    if (input.refundSource === 'CREDIT_NOTE') {
      if (input.relatedCreditNoteId) {
        const cn = state.creditNotes.find(
          (c) => c.id === input.relatedCreditNoteId && c.customerId === customer.id && c.status === 'ACTIVE',
        )
        if (!cn) throw new Error('Selected credit note not found.')
        relatedCreditNoteNumber = cn.creditNoteNumber

        // Determine refundable amount specifically available from the linked invoice's overpayment or standalone CN
        const settlements = calculateInvoiceSettlements(
          state.invoices.filter((i) => i.customerId === customer.id),
          state.payments,
          state.creditNotes,
        )
        const invInfo = cn.invoiceId ? settlements.get(cn.invoiceId) : undefined
        const maxFromInvoice = invInfo ? invInfo.overpaidCreditPaise : cn.grandTotalPaise
        const priorRefundsOnCn = state.refunds
          .filter((r) => r.status === 'ACTIVE' && r.relatedCreditNoteId === cn.id)
          .reduce((s, r) => s + r.amountPaise, 0)
        const remainingCnRefundable = Math.max(
          0,
          Math.min(cn.grandTotalPaise, maxFromInvoice) - priorRefundsOnCn,
        )
        if (input.amountPaise > remainingCnRefundable) {
          throw new Error(
            `Refund exceeds refundable balance on ${cn.creditNoteNumber} (available: ₹${(
              remainingCnRefundable / 100
            ).toFixed(2)}).`,
          )
        }
      } else if (input.amountPaise > advances.refundableCreditNotePaise) {
        throw new Error('Refund exceeds customer refundable credit note balance.')
      }
    } else if (input.refundSource === 'ADVANCE') {
      if (input.relatedPaymentId) {
        const pay = state.payments.find(
          (p) => p.id === input.relatedPaymentId && p.customerId === customer.id && p.status === 'ACTIVE',
        )
        if (!pay) throw new Error('Selected advance payment not found.')
        relatedReceiptNumber = pay.receiptNumber
        const allocated = pay.allocations.reduce((s, a) => s + a.amountPaise, 0)
        const prevRefunded = state.refunds
          .filter((r) => r.status === 'ACTIVE' && r.relatedPaymentId === pay.id)
          .reduce((s, r) => s + r.amountPaise, 0)
        const remaining = Math.max(0, pay.amountPaise - allocated - prevRefunded)
        if (input.amountPaise > remaining) {
          throw new Error(
            `Refund exceeds unallocated advance on ${pay.receiptNumber} (available: ₹${(
              remaining / 100
            ).toFixed(2)}).`,
          )
        }
      } else if (input.amountPaise > advances.unallocatedAdvancePaise) {
        throw new Error('Refund exceeds available customer advance balance.')
      }
    } else if (input.refundSource === 'PAYMENT_REVERSAL') {
      const pay = state.payments.find(
        (p) => p.id === input.relatedPaymentId && p.customerId === customer.id && p.status === 'ACTIVE',
      )
      if (!pay) throw new Error('Select the receipt to reverse/refund.')
      relatedReceiptNumber = pay.receiptNumber
      const prevRefunded = state.refunds
        .filter((r) => r.status === 'ACTIVE' && r.relatedPaymentId === pay.id)
        .reduce((s, r) => s + r.amountPaise, 0)
      const refundableMax = Math.max(0, pay.amountPaise - prevRefunded)
      if (input.amountPaise > refundableMax) {
        throw new Error('Refund exceeds remaining refundable amount on this receipt.')
      }

      // If reversal reduces below allocated amount, trim allocations proportionally/LIFO so invoice outstandings update accurately
      const allocatedSum = pay.allocations.reduce((s, a) => s + a.amountPaise, 0)
      const maxAllowedAllocated = pay.amountPaise - prevRefunded - input.amountPaise
      if (allocatedSum > maxAllowedAllocated) {
        let excessToTrim = allocatedSum - maxAllowedAllocated
        const reversedAllocs = [...pay.allocations].reverse().map((a) => {
          if (excessToTrim <= 0) return a
          const cut = Math.min(a.amountPaise, excessToTrim)
          excessToTrim -= cut
          return { ...a, amountPaise: a.amountPaise - cut }
        })
        updatedPaymentToSave = {
          ...pay,
          allocations: reversedAllocs.reverse().filter((a) => a.amountPaise > 0),
          updatedAt: new Date().toISOString(),
        }
      }
    }

    const settings = !isTestEnv ? ((await repos.settings.get()) ?? state.settings) : state.settings
    const seq = settings.nextRefundSequence
    const refundNumber = formatDocNumber('REF', settings.financialYear, seq)
    const now = new Date().toISOString()

    const refund: Refund = {
      id: createId('ref'),
      refundNumber,
      customerId: customer.id,
      date: input.date,
      amountPaise: Math.round(input.amountPaise),
      mode: input.mode,
      accountName: input.accountName.trim(),
      referenceNumber: input.referenceNumber.trim(),
      reason: input.reason.trim(),
      refundSource: input.refundSource,
      relatedCreditNoteId: input.relatedCreditNoteId || undefined,
      relatedCreditNoteNumber,
      relatedPaymentId: input.relatedPaymentId || undefined,
      relatedReceiptNumber,
      remarks: input.remarks.trim(),
      sellerSnapshot: createSellerSnapshot(settings),
      customerSnapshot: createCustomerSnapshot(customer),
      status: 'ACTIVE',
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    }

    const nextSettings: BusinessSettings = {
      ...settings,
      nextRefundSequence: seq + 1,
      updatedAt: now,
    }

    const tasks: Promise<unknown>[] = [
      repos.refunds.save(refund),
      repos.settings.save(nextSettings),
    ]
    if (updatedPaymentToSave) {
      tasks.push(repos.payments.save(updatedPaymentToSave))
    }

    await Promise.all(tasks)
    set((s) => ({
      refunds: [...s.refunds, refund],
      payments: updatedPaymentToSave
        ? s.payments.map((p) => (p.id === updatedPaymentToSave.id ? updatedPaymentToSave : p))
        : s.payments,
      settings: nextSettings,
    }))
    get().pushToast('success', `Refund ${refundNumber} recorded.`)
    return refund
  },

  async cancelRefund(id) {
    const existing = get().refunds.find((r) => r.id === id)
    if (!existing || existing.status === 'CANCELLED') return
    const updated: Refund = { ...existing, status: 'CANCELLED', updatedAt: new Date().toISOString() }
    await repos.refunds.save(updated)
    set((s) => ({ refunds: s.refunds.map((r) => (r.id === id ? updated : r)) }))
    get().pushToast('info', `Refund ${updated.refundNumber} cancelled.`)
  },
}))
