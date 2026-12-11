import mongoose, { Schema } from 'mongoose'

const baseSchemaOptions = {
  strict: false,
  versionKey: false,
  minimize: false,
} as const

const SettingsSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, default: 'default-business' },
  },
  baseSchemaOptions,
)

const CustomerSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, index: true },
    gstin: { type: String, default: '', index: true },
  },
  baseSchemaOptions,
)

const ProductSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    hsnCode: { type: String, default: '' },
  },
  baseSchemaOptions,
)

const OrderSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    orderNumber: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
  },
  baseSchemaOptions,
)

const InvoiceSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    invoiceNumber: { type: String, required: true, unique: true, index: true },
    sequenceNumber: { type: Number, required: true, index: true },
    customerId: { type: String, required: true, index: true },
    invoiceDate: { type: String, required: true, index: true },
  },
  baseSchemaOptions,
)

const PaymentSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    receiptNumber: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    date: { type: String, required: true, index: true },
  },
  baseSchemaOptions,
)

const CreditNoteSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    creditNoteNumber: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    invoiceId: { type: String, required: true, index: true },
  },
  baseSchemaOptions,
)

const RefundSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    refundNumber: { type: String, required: true, unique: true },
    customerId: { type: String, required: true, index: true },
  },
  baseSchemaOptions,
)

export const BusinessSettingsModel = mongoose.model('BusinessSettings', SettingsSchema, 'business_settings')
export const CustomerModel = mongoose.model('Customer', CustomerSchema, 'customers')
export const ProductModel = mongoose.model('Product', ProductSchema, 'products')
export const OrderModel = mongoose.model('Order', OrderSchema, 'orders')
export const InvoiceModel = mongoose.model('Invoice', InvoiceSchema, 'invoices')
export const PaymentModel = mongoose.model('Payment', PaymentSchema, 'payments')
export const CreditNoteModel = mongoose.model('CreditNote', CreditNoteSchema, 'credit_notes')
export const RefundModel = mongoose.model('Refund', RefundSchema, 'refunds')
