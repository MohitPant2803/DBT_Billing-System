import { Router, type Request, type Response } from 'express'
import type { Model } from 'mongoose'
import { getMongoConnectionState } from '../db.js'
import {
  BusinessSettingsModel,
  CreditNoteModel,
  CustomerModel,
  InvoiceModel,
  OrderModel,
  PaymentModel,
  ProductModel,
  RefundModel,
} from '../models.js'

export const SERVER_DEFAULT_SETTINGS = {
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
  termsAndConditions: [
    'Our motto is to deliver exceptional quality & services, ensuring satisfaction of our esteemed customers.',
    'All disputes will be subject to Bahadurgarh jurisdiction.',
    'Goods once sold will not be taken back.',
    'Interest @18% will be charged if payment is not made within 30 days.',
  ],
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
  statementFooter: 'This is a computer-generated statement from DEVBHOOMI TRADERS.',
  defaultStatementFormat: 'DETAILED',
  dashboardDatePreset: 'THIS_FY',
  isDemoMode: false,
  updatedAt: new Date().toISOString(),
}

function stripMongoInternal<T extends Record<string, unknown>>(doc: T | null): Omit<T, '_id' | '__v'> | null {
  if (!doc) return null
  const clone = { ...doc }
  delete clone._id
  delete clone.__v
  return clone
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function registerEntityRoutes(router: Router, path: string, model: Model<any>) {
  router.get(`/${path}`, async (_req: Request, res: Response) => {
    try {
      const docs = await model.find({}, { _id: 0, __v: 0 }).lean()
      res.json(docs)
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database read failed' })
    }
  })

  router.get(`/${path}/:id`, async (req: Request, res: Response) => {
    try {
      const doc = await model.findOne({ id: req.params.id }, { _id: 0, __v: 0 }).lean()
      if (!doc) {
        res.status(404).json({ error: 'Record not found' })
        return
      }
      res.json(doc)
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database read failed' })
    }
  })

  router.put(`/${path}/:id`, async (req: Request, res: Response) => {
    try {
      const payload = { ...req.body, id: req.params.id }
      delete payload._id
      delete payload.__v
      const saved = await model
        .findOneAndUpdate({ id: req.params.id }, payload, {
          upsert: true,
          new: true,
          lean: true,
          setDefaultsOnInsert: true,
        })
      res.json(stripMongoInternal(saved as Record<string, unknown>))
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Database write failed' })
    }
  })

  router.post(`/${path}/bulk`, async (req: Request, res: Response) => {
    try {
      const items = Array.isArray(req.body) ? req.body : []
      if (items.length === 0) {
        res.json({ ok: true, count: 0 })
        return
      }
      const ops = items.map((item: Record<string, unknown>) => {
        const clean = { ...item }
        delete clean._id
        delete clean.__v
        return {
          updateOne: {
            filter: { id: clean.id },
            update: { $set: clean },
            upsert: true,
          },
        }
      })
      await model.bulkWrite(ops)
      res.json({ ok: true, count: items.length })
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk write failed' })
    }
  })

  router.delete(`/${path}/:id`, async (req: Request, res: Response) => {
    try {
      await model.deleteOne({ id: req.params.id })
      res.json({ ok: true })
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Delete failed' })
    }
  })

  router.delete(`/${path}`, async (_req: Request, res: Response) => {
    try {
      await model.deleteMany({})
      res.json({ ok: true })
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Clear failed' })
    }
  })
}

export const apiRouter = Router()

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({
    ok: getMongoConnectionState() === 'connected',
    database: 'mongodb',
    state: getMongoConnectionState(),
  })
})

apiRouter.get('/bootstrap', async (_req: Request, res: Response) => {
  try {
    let settings = await BusinessSettingsModel.findOne(
      { id: 'default-business' },
      { _id: 0, __v: 0 },
    ).lean<Record<string, unknown>>()

    const invoiceCount = await InvoiceModel.countDocuments()

    if (!settings) {
      const initialSettings: Record<string, unknown> = {
        ...SERVER_DEFAULT_SETTINGS,
        updatedAt: new Date().toISOString(),
      }
      await BusinessSettingsModel.create(initialSettings)
      settings = initialSettings
    } else if (invoiceCount === 0 && Number(settings.nextInvoiceSequence ?? 0) < 17) {
      // Ensure invoices start from 17 when no invoices have been issued yet
      const updated = await BusinessSettingsModel.findOneAndUpdate(
        { id: 'default-business' },
        {
          $set: {
            startingInvoiceNumber: 17,
            nextInvoiceSequence: 17,
            isDemoMode: false,
            updatedAt: new Date().toISOString(),
          },
        },
        { new: true, lean: true },
      )
      settings = stripMongoInternal(updated as Record<string, unknown>) ?? settings
    }

    const [customers, products, orders, invoices, payments, creditNotes, refunds] =
      await Promise.all([
        CustomerModel.find({}, { _id: 0, __v: 0 }).lean(),
        ProductModel.find({}, { _id: 0, __v: 0 }).lean(),
        OrderModel.find({}, { _id: 0, __v: 0 }).lean(),
        InvoiceModel.find({}, { _id: 0, __v: 0 }).lean(),
        PaymentModel.find({}, { _id: 0, __v: 0 }).lean(),
        CreditNoteModel.find({}, { _id: 0, __v: 0 }).lean(),
        RefundModel.find({}, { _id: 0, __v: 0 }).lean(),
      ])

    res.json({
      settings,
      customers,
      products,
      orders,
      invoices,
      payments,
      creditNotes,
      refunds,
    })
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Bootstrap failed' })
  }
})

apiRouter.get('/settings', async (_req: Request, res: Response) => {
  try {
    const doc = await BusinessSettingsModel.findOne(
      { id: 'default-business' },
      { _id: 0, __v: 0 },
    ).lean()
    res.json(doc ?? SERVER_DEFAULT_SETTINGS)
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load settings' })
  }
})

apiRouter.put('/settings', async (req: Request, res: Response) => {
  try {
    const payload = { ...req.body, id: 'default-business', isDemoMode: false }
    delete payload._id
    delete payload.__v
    const saved = await BusinessSettingsModel.findOneAndUpdate(
      { id: 'default-business' },
      payload,
      { upsert: true, new: true, lean: true },
    )
    res.json(stripMongoInternal(saved as Record<string, unknown>))
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save settings' })
  }
})

apiRouter.post('/reset-all', async (_req: Request, res: Response) => {
  try {
    await Promise.all([
      CustomerModel.deleteMany({}),
      ProductModel.deleteMany({}),
      OrderModel.deleteMany({}),
      InvoiceModel.deleteMany({}),
      PaymentModel.deleteMany({}),
      CreditNoteModel.deleteMany({}),
      RefundModel.deleteMany({}),
    ])

    const existing = await BusinessSettingsModel.findOne(
      { id: 'default-business' },
      { _id: 0, __v: 0 },
    ).lean<Record<string, unknown>>()
    const base = existing ?? SERVER_DEFAULT_SETTINGS
    const startSeq = Math.max(17, Number(base.startingInvoiceNumber || 17))
    const nextSettings = {
      ...base,
      id: 'default-business',
      startingInvoiceNumber: startSeq,
      nextInvoiceSequence: startSeq,
      nextOrderSequence: 1,
      nextReceiptSequence: 1,
      nextCreditNoteSequence: 1,
      nextRefundSequence: 1,
      isDemoMode: false,
      updatedAt: new Date().toISOString(),
    }

    await BusinessSettingsModel.findOneAndUpdate(
      { id: 'default-business' },
      nextSettings,
      { upsert: true, new: true },
    )
    res.json({ ok: true, settings: nextSettings })
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Reset failed' })
  }
})

registerEntityRoutes(apiRouter, 'customers', CustomerModel)
registerEntityRoutes(apiRouter, 'products', ProductModel)
registerEntityRoutes(apiRouter, 'orders', OrderModel)
registerEntityRoutes(apiRouter, 'invoices', InvoiceModel)
registerEntityRoutes(apiRouter, 'payments', PaymentModel)
registerEntityRoutes(apiRouter, 'credit-notes', CreditNoteModel)
registerEntityRoutes(apiRouter, 'refunds', RefundModel)
