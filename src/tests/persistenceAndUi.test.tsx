import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '@/App'
import { db } from '@/services/storage/IndexedDBAdapter'
import { useAppStore } from '@/store/useAppStore'

describe('Clean Startup, IndexedDB Persistence, Snapshots & Partial Orders', () => {
  beforeEach(async () => {
    await Promise.all([
      db.customers.clear(),
      db.products.clear(),
      db.orders.clear(),
      db.invoices.clear(),
      db.payments.clear(),
      db.creditNotes.clear(),
      db.refunds.clear(),
      db.settings.clear(),
    ])
    useAppStore.setState({
      initialized: false,
      customers: [],
      products: [],
      orders: [],
      invoices: [],
      payments: [],
      creditNotes: [],
      refunds: [],
      toasts: [],
    })
  })

  it('starts completely clean with zero demo data and persists real customer, order, invoice & snapshots', async () => {
    await useAppStore.getState().initialize()

    expect(useAppStore.getState().customers).toHaveLength(0)
    expect(useAppStore.getState().invoices).toHaveLength(0)
    expect(useAppStore.getState().settings.isDemoMode).toBe(false)
    expect(useAppStore.getState().settings.nextInvoiceSequence).toBe(17)

    const customer = await useAppStore.getState().addCustomer({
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
      openingBalancePaise: 0,
      openingBalanceType: 'DR',
      openingBalanceDate: '2026-12-01',
      paymentTermsDays: 30,
      notes: '',
    })

    const product = await useAppStore.getState().addProduct({
      name: 'Packing material, 20X30, 30 X 50',
      description: 'Packing material, 20X30, 30 X 50',
      hsnCode: '39201012',
      unit: 'KG',
      sellingRatePaise: 16100,
      defaultGstRate: 18,
      trackInventory: false,
    })

    const order = await useAppStore.getState().createOrder({
      customerId: customer.id,
      orderDate: '2026-12-01',
      expectedDeliveryDate: '2026-12-20',
      status: 'CONFIRMED',
      items: [
        {
          productId: product.id,
          productName: product.name,
          description: product.description,
          hsnCode: product.hsnCode,
          unit: product.unit,
          orderedQty: 1000,
          ratePaise: 16100,
          gstRate: 18,
        },
      ],
      notes: '',
    })

    // Partial order invoicing: 400 KG of 1000 KG
    const firstInv = await useAppStore.getState().saveInvoice({
      customerId: customer.id,
      orderId: order.id,
      invoiceDate: '2026-12-10',
      placeOfSupply: 'BAHADURGARH',
      placeOfSupplyStateCode: '06',
      transport: 'SELF',
      vehicleNumber: 'N/A',
      station: 'BAHADURGARH',
      grNumber: '',
      grDate: '',
      taxTreatment: 'AUTO',
      items: [
        {
          id: 'l1',
          productId: product.id,
          orderItemId: order.items[0].id,
          description: product.description,
          hsnCode: product.hsnCode,
          quantity: 400,
          unit: 'KG',
          ratePaise: 16100,
          discountType: 'AMOUNT',
          discountValue: 0,
          gstRate: 18,
        },
      ],
      freightChargesPaise: 0,
      freightTaxable: false,
      packingChargesPaise: 0,
      packingTaxable: false,
      otherChargesPaise: 0,
      otherTaxable: false,
      additionalChargesGstRate: 18,
      invoiceDiscountPaise: 0,
      autoRoundOff: false,
      baseStatus: 'ISSUED',
      notes: '',
    })

    expect(firstInv.invoiceNumber).toBe('DBT/26/27-017')
    expect(useAppStore.getState().orders[0].status).toBe('PARTIALLY_INVOICED')
    expect(useAppStore.getState().orders[0].items[0].invoicedQty).toBe(400)

    // Over-invoicing (601 KG > 600 KG remaining) must fail
    await expect(
      useAppStore.getState().saveInvoice({
        customerId: customer.id,
        orderId: order.id,
        invoiceDate: '2026-12-11',
        placeOfSupply: 'BAHADURGARH',
        placeOfSupplyStateCode: '06',
        transport: 'SELF',
        vehicleNumber: 'N/A',
        station: 'BAHADURGARH',
        grNumber: '',
        grDate: '',
        taxTreatment: 'AUTO',
        items: [
          {
            id: 'l2',
            productId: product.id,
            orderItemId: order.items[0].id,
            description: product.description,
            hsnCode: product.hsnCode,
            quantity: 601,
            unit: 'KG',
            ratePaise: 16100,
            discountType: 'AMOUNT',
            discountValue: 0,
            gstRate: 18,
          },
        ],
        freightChargesPaise: 0,
        freightTaxable: false,
        packingChargesPaise: 0,
        packingTaxable: false,
        otherChargesPaise: 0,
        otherTaxable: false,
        additionalChargesGstRate: 18,
        invoiceDiscountPaise: 0,
        autoRoundOff: false,
        baseStatus: 'ISSUED',
        notes: '',
      }),
    ).rejects.toThrow(/exceeds remaining order quantity/i)

    // Edit business phone/bank settings and verify historical invoice snapshot stays unchanged
    expect(firstInv.sellerSnapshot.phone).toBe('9466073323')
    await useAppStore.getState().updateSettings({ phone: '9999999999', bankBranch: 'New Branch' })

    // Simulate closing and reopening browser
    useAppStore.setState({
      initialized: false,
      customers: [],
      products: [],
      orders: [],
      invoices: [],
      payments: [],
    })
    await useAppStore.getState().initialize()

    const reloadedInv = useAppStore
      .getState()
      .invoices.find((i) => i.invoiceNumber === 'DBT/26/27-017')!
    expect(reloadedInv.sellerSnapshot.phone).toBe('9466073323')
    expect(reloadedInv.sellerSnapshot.bankBranch).toBe('Jhajjar mode Bahadurgarh')
    expect(useAppStore.getState().settings.phone).toBe('9999999999')
    expect(useAppStore.getState().orders[0].items[0].invoicedQty).toBe(400)

    // Cancelling restores order invoicedQty back to 0 and preserves sequence number
    await useAppStore.getState().cancelInvoice(reloadedInv.id, 'Test cancel')
    expect(useAppStore.getState().orders[0].items[0].invoicedQty).toBe(0)
    expect(useAppStore.getState().orders[0].status).toBe('CONFIRMED')
    expect(useAppStore.getState().settings.nextInvoiceSequence).toBe(18)
  })

  it('renders clean DEVBHOOMI TRADERS dashboard with Getting Started guide and zero demo badges', async () => {
    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('Business Dashboard')).toBeInTheDocument()
    })

    expect(screen.getAllByText('DEVBHOOMI TRADERS').length).toBeGreaterThan(0)
    expect(screen.getByText('Get Started with DEVBHOOMI TRADERS')).toBeInTheDocument()
    expect(screen.queryByText(/DEMO DATA/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/STAR PACKAGING/i)).not.toBeInTheDocument()
  })
})
