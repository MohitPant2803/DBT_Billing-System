import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Download,
  Eye,
  PackagePlus,
  Plus,
  Save,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { DEFAULT_GST_RATES } from '@/constants/businessDefaults'
import { PageHeader } from '@/components/common/PageHeader'
import { CustomerFormDialog } from '@/components/customers/CustomerFormDialog'
import { InvoicePreviewModal } from '@/components/invoices/InvoicePreviewModal'
import { ProductFormDialog } from '@/components/products/ProductFormDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectField } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { resolveEffectiveTaxMode } from '@/services/accounting/gstCalculator'
import { calculateInvoiceTotal } from '@/services/accounting/invoiceCalculator'
import { calculateCustomerAdvances } from '@/services/accounting/outstandingCalculator'
import { generateInvoicePdf } from '@/services/pdf/invoicePdf'
import { useAppStore } from '@/store/useAppStore'
import {
  UNIT_OPTIONS,
  type Invoice,
  type InvoiceLineInput,
  type TaxTreatment,
} from '@/types/accounting'
import {
  addDaysISO,
  createId,
  formatINR,
  formatInvoiceNumber,
  fromPaise,
  todayISO,
  toPaise,
} from '@/utils/formatters'

interface LineFormRow {
  id: string
  productId?: string
  orderItemId?: string
  maxOrderRemaining?: number
  description: string
  hsnCode: string
  quantity: string
  unit: string
  rateRupees: string
  gstRate: string
}

export function CreateInvoice() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const editId = searchParams.get('editId') || ''
  const orderIdParam = searchParams.get('orderId') || ''
  const customerIdParam = searchParams.get('customerId') || ''

  const settings = useAppStore((s) => s.settings)
  const customers = useAppStore((s) => s.customers)
  const products = useAppStore((s) => s.products)
  const orders = useAppStore((s) => s.orders)
  const invoices = useAppStore((s) => s.invoices)
  const payments = useAppStore((s) => s.payments)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const refunds = useAppStore((s) => s.refunds)
  const saveInvoice = useAppStore((s) => s.saveInvoice)
  const pushToast = useAppStore((s) => s.pushToast)

  const editingDraft = useMemo(
    () => (editId ? invoices.find((i) => i.id === editId && i.baseStatus === 'DRAFT') : undefined),
    [editId, invoices],
  )
  const linkedOrder = useMemo(
    () =>
      orderIdParam
        ? orders.find((o) => o.id === orderIdParam)
        : editingDraft?.orderId
          ? orders.find((o) => o.id === editingDraft.orderId)
          : undefined,
    [orderIdParam, editingDraft, orders],
  )

  const initialCustomerId =
    editingDraft?.customerId || linkedOrder?.customerId || customerIdParam || ''
  const initialCustomer = customers.find((c) => c.id === initialCustomerId)

  const [customerId, setCustomerId] = useState(initialCustomerId)
  const [invoiceNumber, setInvoiceNumber] = useState(
    editingDraft?.invoiceNumber ||
      formatInvoiceNumber(
        settings.invoicePrefix,
        settings.financialYear,
        settings.nextInvoiceSequence,
      ),
  )
  const [invoiceDate, setInvoiceDate] = useState(editingDraft?.invoiceDate || todayISO())
  const [placeOfSupply, setPlaceOfSupply] = useState(
    editingDraft?.placeOfSupply || initialCustomer?.city || initialCustomer?.state || '',
  )
  const [placeOfSupplyStateCode, setPlaceOfSupplyStateCode] = useState(
    editingDraft?.placeOfSupplyStateCode || initialCustomer?.stateCode || settings.stateCode,
  )
  const [transport, setTransport] = useState(
    editingDraft?.transport || settings.defaultTransport || 'SELF',
  )
  const [vehicleNumber, setVehicleNumber] = useState(editingDraft?.vehicleNumber || 'N/A')
  const [station, setStation] = useState(
    editingDraft?.station || initialCustomer?.city || '',
  )
  const [grNumber, setGrNumber] = useState(editingDraft?.grNumber || '')
  const [grDate, setGrDate] = useState(editingDraft?.grDate || '')
  const [taxTreatment, setTaxTreatment] = useState<TaxTreatment>(
    editingDraft?.taxTreatment || 'AUTO',
  )

  const [freightRupees, setFreightRupees] = useState(
    editingDraft
      ? String(fromPaise(editingDraft.freightChargesPaise))
      : String(fromPaise(settings.defaultFreightPaise)),
  )
  const [freightTaxable, setFreightTaxable] = useState(
    editingDraft ? editingDraft.freightTaxable : settings.defaultFreightTaxable,
  )
  const [autoRoundOff, setAutoRoundOff] = useState(
    editingDraft ? editingDraft.autoRoundOff : settings.defaultAutoRoundOff,
  )
  const [applyAdvance, setApplyAdvance] = useState(false)
  const [advanceToApplyRupees, setAdvanceToApplyRupees] = useState('0')
  const [useCustomShipTo, setUseCustomShipTo] = useState(() =>
    Boolean(
      editingDraft &&
        editingDraft.customerSnapshot.shippingAddress &&
        editingDraft.customerSnapshot.shippingAddress !==
          editingDraft.customerSnapshot.billingAddress,
    ),
  )
  const [customShipToAddress, setCustomShipToAddress] = useState(
    editingDraft?.customerSnapshot.shippingAddress || '',
  )

  const [lines, setLines] = useState<LineFormRow[]>(() => {
    if (editingDraft) {
      return editingDraft.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        orderItemId: item.orderItemId,
        description: item.description,
        hsnCode: item.hsnCode,
        quantity: String(item.quantity),
        unit: item.unit,
        rateRupees: String(fromPaise(item.ratePaise)),
        gstRate: String(item.gstRate),
      }))
    }
    if (linkedOrder) {
      const orderRows = linkedOrder.items
        .map((oi) => {
          const rem = Math.max(0, oi.orderedQty - oi.invoicedQty)
          if (rem <= 0) return null
          return {
            id: createId('inv_item'),
            productId: oi.productId,
            orderItemId: oi.id,
            maxOrderRemaining: rem,
            description: oi.description || oi.productName,
            hsnCode: oi.hsnCode,
            quantity: String(rem),
            unit: oi.unit,
            rateRupees: String(fromPaise(oi.ratePaise)),
            gstRate: String(oi.gstRate),
          }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
      if (orderRows.length > 0) return orderRows
    }
    return [
      {
        id: createId('inv_item'),
        description: '',
        hsnCode: '',
        quantity: '1',
        unit: 'KG',
        rateRupees: '0',
        gstRate: String(settings.defaultGstRate || 18),
      },
    ]
  })

  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [productModalOpen, setProductModalOpen] = useState(false)
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null)

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId),
    [customers, customerId],
  )

  const handleCustomerChange = (nextCustomerId: string) => {
    setCustomerId(nextCustomerId)
    setApplyAdvance(false)
    setAdvanceToApplyRupees('0')
    const cust = customers.find((c) => c.id === nextCustomerId)
    if (cust) {
      setPlaceOfSupply(cust.city || cust.state)
      setPlaceOfSupplyStateCode(cust.stateCode || settings.stateCode)
      setStation(cust.city || '')
    }
  }

  const customerAdvanceInfo = useMemo(() => {
    if (!selectedCustomer) return { unallocatedAdvancePaise: 0 }
    return calculateCustomerAdvances(selectedCustomer, invoices, payments, creditNotes, refunds)
  }, [selectedCustomer, invoices, payments, creditNotes, refunds])

  const effectiveTaxMode = useMemo(
    () => resolveEffectiveTaxMode(settings.stateCode, placeOfSupplyStateCode, taxTreatment),
    [settings.stateCode, placeOfSupplyStateCode, taxTreatment],
  )

  const parsedLineInputs: InvoiceLineInput[] = useMemo(
    () =>
      lines.map((row) => ({
        id: row.id,
        productId: row.productId,
        orderItemId: row.orderItemId,
        description: row.description,
        hsnCode: row.hsnCode,
        quantity: Number(row.quantity) || 0,
        unit: row.unit,
        ratePaise: toPaise(row.rateRupees),
        discountType: 'AMOUNT',
        discountValue: 0,
        gstRate: Number(row.gstRate) || 0,
      })),
    [lines],
  )

  const liveCalc = useMemo(
    () =>
      calculateInvoiceTotal({
        items: parsedLineInputs,
        effectiveTaxMode,
        freightChargesPaise: toPaise(freightRupees),
        freightTaxable,
        packingChargesPaise: 0,
        packingTaxable: false,
        otherChargesPaise: 0,
        otherTaxable: false,
        additionalChargesGstRate: settings.defaultGstRate || 18,
        invoiceDiscountPaise: 0,
        autoRoundOff,
      }),
    [parsedLineInputs, effectiveTaxMode, freightRupees, freightTaxable, settings.defaultGstRate, autoRoundOff],
  )

  const handleSelectProduct = (lineId: string, productId: string) => {
    const prod = products.find((p) => p.id === productId)
    setLines((prev) =>
      prev.map((row) => {
        if (row.id !== lineId) return row
        if (!prod) return { ...row, productId: undefined }
        return {
          ...row,
          productId: prod.id,
          description: prod.description || prod.name,
          hsnCode: prod.hsnCode,
          unit: prod.unit,
          rateRupees: String(fromPaise(prod.sellingRatePaise)),
          gstRate: String(prod.defaultGstRate),
        }
      }),
    )
  }

  const buildPreviewSnapshot = (): Invoice | null => {
    if (!selectedCustomer) {
      pushToast('error', 'Select a customer to preview the invoice.')
      return null
    }
    const dueDate = addDaysISO(invoiceDate, selectedCustomer.paymentTermsDays || 30)
    return {
      id: editingDraft?.id || 'preview',
      invoiceNumber,
      sequenceNumber: settings.nextInvoiceSequence,
      financialYear: settings.financialYear,
      customerId: selectedCustomer.id,
      orderId: linkedOrder?.id,
      invoiceDate,
      dueDate,
      placeOfSupply: placeOfSupply || selectedCustomer.city || selectedCustomer.state,
      placeOfSupplyStateCode,
      transport,
      vehicleNumber,
      station,
      grNumber,
      grDate,
      taxTreatment,
      effectiveTaxMode,
      sellerSnapshot: settings,
      customerSnapshot:
        useCustomShipTo && customShipToAddress.trim()
          ? { ...selectedCustomer, shippingAddress: customShipToAddress.trim() }
          : selectedCustomer,
      items: liveCalc.items,
      freightChargesPaise: liveCalc.freightChargesPaise,
      freightTaxable,
      packingChargesPaise: 0,
      packingTaxable: false,
      otherChargesPaise: 0,
      otherTaxable: false,
      additionalChargesGstRate: settings.defaultGstRate || 18,
      invoiceDiscountPaise: 0,
      autoRoundOff,
      itemsTaxablePaise: liveCalc.itemsTaxablePaise,
      taxableChargesPaise: liveCalc.taxableChargesPaise,
      nonTaxableChargesPaise: liveCalc.nonTaxableChargesPaise,
      totalTaxablePaise: liveCalc.totalTaxablePaise,
      cgstTotalPaise: liveCalc.cgstTotalPaise,
      sgstTotalPaise: liveCalc.sgstTotalPaise,
      igstTotalPaise: liveCalc.igstTotalPaise,
      totalGstPaise: liveCalc.totalGstPaise,
      roundOffPaise: liveCalc.roundOffPaise,
      grandTotalPaise: liveCalc.grandTotalPaise,
      amountInWords: liveCalc.amountInWords,
      baseStatus: 'DRAFT',
      notes: '',
      isDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
  }

  const handlePersist = async (baseStatus: 'DRAFT' | 'ISSUED', downloadPdf = false) => {
    if (!selectedCustomer) {
      pushToast('error', 'Please select or add a customer first.')
      return
    }
    const validLines = parsedLineInputs.filter((l) => l.description.trim() && l.quantity > 0)
    if (validLines.length === 0) {
      pushToast('error', 'Add at least one item with description and quantity greater than 0.')
      return
    }

    try {
      const advancePaise =
        applyAdvance && baseStatus === 'ISSUED'
          ? Math.min(
              customerAdvanceInfo.unallocatedAdvancePaise,
              toPaise(advanceToApplyRupees),
              liveCalc.grandTotalPaise,
            )
          : 0

      const saved = await saveInvoice({
        id: editingDraft?.id,
        customerId: selectedCustomer.id,
        orderId: linkedOrder?.id,
        invoiceNumber,
        invoiceDate,
        dueDate: addDaysISO(invoiceDate, selectedCustomer.paymentTermsDays || 30),
        placeOfSupply,
        placeOfSupplyStateCode,
        transport,
        vehicleNumber,
        station,
        grNumber,
        grDate,
        taxTreatment,
        items: validLines,
        freightChargesPaise: toPaise(freightRupees),
        freightTaxable,
        packingChargesPaise: 0,
        packingTaxable: false,
        otherChargesPaise: 0,
        otherTaxable: false,
        additionalChargesGstRate: settings.defaultGstRate || 18,
        invoiceDiscountPaise: 0,
        autoRoundOff,
        baseStatus,
        advanceToApplyPaise: advancePaise,
        shippingAddressOverride: useCustomShipTo ? customShipToAddress : undefined,
        notes: '',
      })

      if (downloadPdf) {
        generateInvoicePdf(saved, 'download')
      }
      navigate('/invoices')
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save invoice.')
    }
  }

  return (
    <div className="space-y-4 pb-24 sm:pb-10">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/invoices')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Invoices
        </Button>
      </div>

      <PageHeader
        title={
          editingDraft
            ? `Edit Draft ${editingDraft.invoiceNumber}`
            : linkedOrder
              ? `Invoice for Order ${linkedOrder.orderNumber}`
              : 'New GST Invoice'
        }
        subtitle={`${settings.businessName} · GSTIN: ${settings.gstin}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const snap = buildPreviewSnapshot()
                if (snap) setPreviewInvoice(snap)
              }}
            >
              <Eye className="h-4 w-4" />
              Preview
            </Button>
            <Button type="button" variant="outline" onClick={() => handlePersist('DRAFT')}>
              Save Draft
            </Button>
            <Button type="button" variant="secondary" onClick={() => handlePersist('ISSUED', false)}>
              <Save className="h-4 w-4" />
              Save Invoice
            </Button>
            <Button type="button" onClick={() => handlePersist('ISSUED', true)}>
              <Download className="h-4 w-4" />
              Save &amp; Download PDF
            </Button>
          </div>
        }
      />

      {/* Step 1: Customer & GST Bill Details */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>1. Customer (Bill To / Ship To)</CardTitle>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setCustomerModalOpen(true)}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Customer
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Customer *</Label>
              <SelectField
                value={customerId}
                disabled={Boolean(linkedOrder)}
                onChange={(e) => handleCustomerChange(e.target.value)}
                className="mt-1"
              >
                <option value="">Select customer...</option>
                {customers
                  .filter((c) => c.isActive || c.id === customerId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.gstin ? `(${c.gstin})` : ''}
                    </option>
                  ))}
              </SelectField>
            </div>

            {selectedCustomer ? (
              <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{selectedCustomer.name}</span>
                  <div className="flex items-center gap-2">
                    <Badge variant={effectiveTaxMode === 'INTRA' ? 'success' : 'default'}>
                      {effectiveTaxMode === 'INTRA' ? 'CGST + SGST' : 'IGST'}
                    </Badge>
                    <select
                      aria-label="GST tax type"
                      value={taxTreatment}
                      onChange={(e) => setTaxTreatment(e.target.value as TaxTreatment)}
                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-700"
                    >
                      <option value="AUTO">Auto</option>
                      <option value="INTRA">CGST+SGST</option>
                      <option value="INTER">IGST</option>
                    </select>
                  </div>
                </div>
                <p className="text-slate-600">
                  {selectedCustomer.billingAddress}
                  {selectedCustomer.city ? `, ${selectedCustomer.city}` : ''}
                  {selectedCustomer.state ? `, ${selectedCustomer.state}` : ''}
                  {selectedCustomer.pinCode ? ` - ${selectedCustomer.pinCode}` : ''}
                </p>
                <p className="font-medium text-slate-700">
                  GSTIN: {selectedCustomer.gstin || 'Unregistered'} · State Code:{' '}
                  {selectedCustomer.stateCode}
                </p>
                <div className="pt-1 border-t border-slate-200">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCustomShipTo}
                      onChange={(e) => {
                        setUseCustomShipTo(e.target.checked)
                        if (e.target.checked && !customShipToAddress) {
                          setCustomShipToAddress(
                            selectedCustomer.shippingAddress || selectedCustomer.billingAddress,
                          )
                        }
                      }}
                    />
                    Different Ship To address
                  </label>
                  {useCustomShipTo && (
                    <Input
                      value={customShipToAddress}
                      onChange={(e) => setCustomShipToAddress(e.target.value)}
                      placeholder="Enter delivery / Ship To address"
                      className="mt-1.5 h-8 bg-white text-xs"
                    />
                  )}
                </div>

                {customerAdvanceInfo.unallocatedAdvancePaise > 0 && (
                  <div className="mt-2 rounded border border-sky-200 bg-sky-50 p-2 text-sky-900">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        Advance Available: {formatINR(customerAdvanceInfo.unallocatedAdvancePaise)}
                      </span>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={applyAdvance}
                          onChange={(e) => {
                            setApplyAdvance(e.target.checked)
                            if (e.target.checked) {
                              const suggested = Math.min(
                                customerAdvanceInfo.unallocatedAdvancePaise,
                                liveCalc.grandTotalPaise,
                              )
                              setAdvanceToApplyRupees(String(fromPaise(suggested)))
                            }
                          }}
                        />
                        Adjust Advance
                      </label>
                    </div>
                    {applyAdvance && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <Label className="text-[11px]">Amount (₹):</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          max={fromPaise(
                            Math.min(
                              customerAdvanceInfo.unallocatedAdvancePaise,
                              liveCalc.grandTotalPaise,
                            ),
                          )}
                          value={advanceToApplyRupees}
                          onChange={(e) => setAdvanceToApplyRupees(e.target.value)}
                          className="h-7 w-32 bg-white text-xs"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-slate-200 p-5 text-center text-xs text-slate-400">
                Choose a customer above or click <strong>Add Customer</strong> to start billing.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>2. Invoice &amp; Transport Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>Invoice Number</Label>
              <Input
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="mt-1 font-mono font-semibold"
              />
            </div>
            <div>
              <Label>Invoice Date *</Label>
              <Input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Place of Supply</Label>
              <Input
                value={placeOfSupply}
                onChange={(e) => setPlaceOfSupply(e.target.value)}
                placeholder="e.g., BAHADURGARH"
                className="mt-1"
              />
            </div>
            <div>
              <Label>Transport</Label>
              <Input
                value={transport}
                onChange={(e) => setTransport(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Vehicle Number</Label>
              <Input
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Station</Label>
              <Input
                value={station}
                onChange={(e) => setStation(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>GR Number</Label>
              <Input
                value={grNumber}
                onChange={(e) => setGrNumber(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>GR Date</Label>
              <Input
                type="date"
                value={grDate}
                onChange={(e) => setGrDate(e.target.value)}
                className="mt-1"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Step 3: Goods Table (only GST bill columns) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle>3. Description of Goods</CardTitle>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setProductModalOpen(true)}
            >
              <PackagePlus className="h-3.5 w-3.5" />
              New Product
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  {
                    id: createId('inv_item'),
                    description: '',
                    hsnCode: '',
                    quantity: '1',
                    unit: 'KG',
                    rateRupees: '0',
                    gstRate: String(settings.defaultGstRate || 18),
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {lines.map((row, idx) => {
            const calcRow = liveCalc.items[idx]
            return (
              <div
                key={row.id}
                className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-12 items-end"
              >
                <div className="col-span-2 sm:col-span-2">
                  <Label className="text-[11px]">Product (Quick Fill)</Label>
                  <SelectField
                    value={row.productId || ''}
                    onChange={(e) => handleSelectProduct(row.id, e.target.value)}
                    className="mt-0.5 h-8 text-xs bg-white"
                  >
                    <option value="">Custom item...</option>
                    {products
                      .filter((p) => p.isActive || p.id === row.productId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </SelectField>
                </div>
                <div className="col-span-2 sm:col-span-3">
                  <Label className="text-[11px]">Description of Goods *</Label>
                  <Input
                    value={row.description}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) =>
                          x.id === row.id ? { ...x, description: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="Item name / size"
                    className="mt-0.5 h-8 text-xs bg-white"
                  />
                </div>
                <div className="sm:col-span-1">
                  <Label className="text-[11px]">HSN</Label>
                  <Input
                    value={row.hsnCode}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, hsnCode: e.target.value } : x)),
                      )
                    }
                    className="mt-0.5 h-8 text-xs bg-white font-mono"
                  />
                </div>
                <div className="sm:col-span-1">
                  <Label className="text-[11px]">Qty.</Label>
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    max={row.maxOrderRemaining}
                    value={row.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, quantity: e.target.value } : x)),
                      )
                    }
                    className="mt-0.5 h-8 text-xs bg-white"
                  />
                </div>
                <div className="sm:col-span-1">
                  <Label className="text-[11px]">Unit</Label>
                  <SelectField
                    value={row.unit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, unit: e.target.value } : x)),
                      )
                    }
                    className="mt-0.5 h-8 text-xs bg-white"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                    {!(UNIT_OPTIONS as readonly string[]).includes(row.unit) && (
                      <option value={row.unit}>{row.unit}</option>
                    )}
                  </SelectField>
                </div>
                <div className="sm:col-span-1">
                  <Label className="text-[11px]">Rate/Unit</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={row.rateRupees}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) =>
                          x.id === row.id ? { ...x, rateRupees: e.target.value } : x,
                        ),
                      )
                    }
                    className="mt-0.5 h-8 text-xs bg-white"
                  />
                </div>
                <div className="sm:col-span-1">
                  <Label className="text-[11px]">GST %</Label>
                  <SelectField
                    value={row.gstRate}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, gstRate: e.target.value } : x)),
                      )
                    }
                    className="mt-0.5 h-8 text-xs bg-white"
                  >
                    {DEFAULT_GST_RATES.map((r) => (
                      <option key={r} value={String(r)}>
                        {r}%
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div className="sm:col-span-1 text-right">
                  <p className="text-[10px] text-slate-500">Amount</p>
                  <p className="text-xs font-bold tabular-nums text-slate-900">
                    {formatINR(calcRow?.taxablePaise ?? 0)}
                  </p>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={lines.length === 1}
                    onClick={() => setLines((prev) => prev.filter((x) => x.id !== row.id))}
                    title="Remove Item"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      {/* Step 4: Freight, Bank & GST Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle>4. Freight &amp; Rounding</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Label>Freight Charges (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={freightRupees}
                  onChange={(e) => setFreightRupees(e.target.value)}
                  className="mt-1"
                />
              </div>
              <label className="flex items-center gap-2 pb-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={freightTaxable}
                  onChange={(e) => setFreightTaxable(e.target.checked)}
                />
                Apply GST to Freight
              </label>
            </div>

            <div className="flex items-center gap-2">
              <Switch checked={autoRoundOff} onCheckedChange={setAutoRoundOff} />
              <span className="text-xs font-medium text-slate-700">
                Round Off Total to Nearest Rupee
              </span>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Printed Bank &amp; Terms Preview</p>
              <p className="mt-1">
                {settings.bankName} ({settings.bankBranch}) · A/C {settings.accountNumber} · IFSC{' '}
                {settings.ifscCode}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle>5. Invoice Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-1.5">
              <span className="text-slate-600">Total Amount Before GST</span>
              <span className="font-semibold tabular-nums">
                {formatINR(liveCalc.itemsTaxablePaise)}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-1.5">
              <span className="text-slate-600">Freight Charges</span>
              <span className="font-semibold tabular-nums">
                {formatINR(liveCalc.freightChargesPaise)}
              </span>
            </div>
            {effectiveTaxMode === 'INTRA' ? (
              <>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-600">
                    CGST{' '}
                    {Array.from(new Set(lines.map((l) => Number(l.gstRate)))).length === 1
                      ? `${Number(lines[0]?.gstRate || 0) / 2}%`
                      : ''}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(liveCalc.cgstTotalPaise)}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-600">
                    SGST{' '}
                    {Array.from(new Set(lines.map((l) => Number(l.gstRate)))).length === 1
                      ? `${Number(lines[0]?.gstRate || 0) / 2}%`
                      : ''}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(liveCalc.sgstTotalPaise)}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex justify-between border-b border-slate-100 pb-1.5">
                <span className="text-slate-600">
                  IGST{' '}
                  {Array.from(new Set(lines.map((l) => Number(l.gstRate)))).length === 1
                    ? `${Number(lines[0]?.gstRate || 0)}%`
                    : ''}
                </span>
                <span className="font-semibold tabular-nums">
                  {formatINR(liveCalc.igstTotalPaise)}
                </span>
              </div>
            )}
            {liveCalc.roundOffPaise !== 0 && (
              <div className="flex justify-between border-b border-slate-100 pb-1.5">
                <span className="text-slate-600">Round Off</span>
                <span className="font-semibold tabular-nums">
                  {formatINR(liveCalc.roundOffPaise)}
                </span>
              </div>
            )}

            <div className="flex justify-between rounded-md bg-slate-900 px-3 py-2.5 text-sm font-bold text-white">
              <span>Total Amount After GST</span>
              <span className="tabular-nums">{formatINR(liveCalc.grandTotalPaise)}</span>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
              <p className="text-[10px] font-semibold uppercase text-slate-500">
                Total Amount in Words
              </p>
              <p className="mt-0.5 text-[11px] font-bold text-slate-800">
                {liveCalc.amountInWords}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Inline Add Customer & Add Product Modals */}
      <CustomerFormDialog
        open={customerModalOpen}
        onOpenChange={setCustomerModalOpen}
        onSaved={(newCust) => handleCustomerChange(newCust.id)}
      />

      <ProductFormDialog
        open={productModalOpen}
        onOpenChange={setProductModalOpen}
        onSaved={(newProd) => {
          const emptyRow = lines.find((l) => !l.description.trim())
          if (emptyRow) {
            handleSelectProduct(emptyRow.id, newProd.id)
          } else {
            setLines((prev) => [
              ...prev,
              {
                id: createId('inv_item'),
                productId: newProd.id,
                description: newProd.description || newProd.name,
                hsnCode: newProd.hsnCode,
                quantity: '1',
                unit: newProd.unit,
                rateRupees: String(fromPaise(newProd.sellingRatePaise)),
                gstRate: String(newProd.defaultGstRate),
              },
            ])
          }
        }}
      />

      <InvoicePreviewModal
        invoice={previewInvoice}
        open={Boolean(previewInvoice)}
        onOpenChange={(o) => !o && setPreviewInvoice(null)}
      />

      {/* Sticky Mobile Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t border-slate-200 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur-xs sm:hidden">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase text-slate-500">Grand Total</p>
          <p className="truncate text-sm font-bold tabular-nums text-slate-900">
            {formatINR(liveCalc.grandTotalPaise)}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const snap = buildPreviewSnapshot()
              if (snap) setPreviewInvoice(snap)
            }}
          >
            <Eye className="h-3.5 w-3.5" />
            Preview
          </Button>
          <Button type="button" size="sm" onClick={() => handlePersist('ISSUED', true)}>
            <Download className="h-3.5 w-3.5" />
            Save &amp; PDF
          </Button>
        </div>
      </div>
    </div>
  )
}
