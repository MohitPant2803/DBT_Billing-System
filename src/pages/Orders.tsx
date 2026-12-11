import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Edit3, FilePlus2, Plus, Trash2, XCircle } from 'lucide-react'
import { DEFAULT_GST_RATES } from '@/constants/businessDefaults'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectField } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { calculateInvoiceTotal } from '@/services/accounting/invoiceCalculator'
import { useAppStore } from '@/store/useAppStore'
import { UNIT_OPTIONS, type Order, type OrderStatus } from '@/types/accounting'
import {
  addDaysISO,
  createId,
  formatDateDDMMYYYY,
  formatINR,
  formatQuantity,
  fromPaise,
  todayISO,
  toPaise,
} from '@/utils/formatters'

interface OrderLineDraft {
  id: string
  productId: string
  productName: string
  description: string
  hsnCode: string
  unit: string
  orderedQty: string
  rateRupees: string
  gstRate: string
}

export function Orders() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preselectedCustomerId = searchParams.get('customerId') || ''

  const orders = useAppStore((s) => s.orders)
  const customers = useAppStore((s) => s.customers)
  const products = useAppStore((s) => s.products)
  const settings = useAppStore((s) => s.settings)
  const createOrder = useAppStore((s) => s.createOrder)
  const updateOrder = useAppStore((s) => s.updateOrder)
  const updateOrderStatus = useAppStore((s) => s.updateOrderStatus)
  const pushToast = useAppStore((s) => s.pushToast)

  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL')
  const [modalOpen, setModalOpen] = useState(Boolean(preselectedCustomerId))
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

  const [customerId, setCustomerId] = useState(preselectedCustomerId)
  const [orderDate, setOrderDate] = useState(todayISO())
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(addDaysISO(todayISO(), 7))
  const [initialStatus, setInitialStatus] = useState<'DRAFT' | 'CONFIRMED'>('CONFIRMED')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<OrderLineDraft[]>([
    {
      id: createId('ol'),
      productId: '',
      productName: '',
      description: '',
      hsnCode: '',
      unit: 'KG',
      orderedQty: '1',
      rateRupees: '0',
      gstRate: String(settings.defaultGstRate || 18),
    },
  ])

  useEffect(() => {
    if (preselectedCustomerId) {
      setCustomerId(preselectedCustomerId)
      setModalOpen(true)
    }
  }, [preselectedCustomerId])

  const activeCustomers = useMemo(() => customers.filter((c) => c.isActive), [customers])
  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products])

  const filteredOrders = useMemo(() => {
    return [...orders]
      .filter((o) => statusFilter === 'ALL' || o.status === statusFilter)
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate))
  }, [orders, statusFilter])

  const handleSelectProduct = (lineId: string, productId: string) => {
    const prod = products.find((p) => p.id === productId)
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== lineId) return l
        if (!prod) return { ...l, productId: '' }
        return {
          ...l,
          productId: prod.id,
          productName: prod.name,
          description: prod.description || prod.name,
          hsnCode: prod.hsnCode,
          unit: prod.unit,
          rateRupees: String(fromPaise(prod.sellingRatePaise)),
          gstRate: String(prod.defaultGstRate),
        }
      }),
    )
  }

  const openEditOrderModal = (order: Order) => {
    setEditingOrderId(order.id)
    setCustomerId(order.customerId)
    setOrderDate(order.orderDate)
    setExpectedDeliveryDate(order.expectedDeliveryDate)
    setInitialStatus(order.status === 'DRAFT' ? 'DRAFT' : 'CONFIRMED')
    setNotes(order.notes)
    setLines(
      order.items.map((item) => ({
        id: item.id,
        productId: item.productId || '',
        productName: item.productName,
        description: item.description,
        hsnCode: item.hsnCode,
        unit: item.unit,
        orderedQty: String(item.orderedQty),
        rateRupees: String(fromPaise(item.ratePaise)),
        gstRate: String(item.gstRate),
      })),
    )
    setModalOpen(true)
  }

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customerId) {
      pushToast('error', 'Select a customer for this order.')
      return
    }
    const validLines = lines.filter((l) => l.productName.trim() && Number(l.orderedQty) > 0)
    if (validLines.length === 0) {
      pushToast('error', 'Add at least one valid product line with quantity > 0.')
      return
    }
    try {
      const payload = {
        customerId,
        orderDate,
        expectedDeliveryDate,
        status: initialStatus,
        items: validLines.map((l) => ({
          id: l.id,
          productId: l.productId || undefined,
          productName: l.productName,
          description: l.description || l.productName,
          hsnCode: l.hsnCode,
          unit: l.unit,
          orderedQty: Number(l.orderedQty),
          ratePaise: toPaise(l.rateRupees),
          gstRate: Number(l.gstRate) || 0,
        })),
        notes,
      }
      if (editingOrderId) {
        await updateOrder(editingOrderId, payload)
      } else {
        await createOrder(payload)
      }
      setEditingOrderId(null)
      setModalOpen(false)
      setNotes('')
      setLines([
        {
          id: createId('ol'),
          productId: '',
          productName: '',
          description: '',
          hsnCode: '',
          unit: 'KG',
          orderedQty: '1',
          rateRupees: '0',
          gstRate: String(settings.defaultGstRate || 18),
        },
      ])
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to create order.')
    }
  }

  const estimateOrderTotal = (order: Order): number => {
    return calculateInvoiceTotal({
      items: order.items.map((i) => ({
        id: i.id,
        description: i.description,
        hsnCode: i.hsnCode,
        quantity: i.orderedQty,
        unit: i.unit,
        ratePaise: i.ratePaise,
        discountType: 'AMOUNT',
        discountValue: 0,
        gstRate: i.gstRate,
      })),
      effectiveTaxMode: 'INTRA',
      freightChargesPaise: 0,
      freightTaxable: false,
      packingChargesPaise: 0,
      packingTaxable: false,
      otherChargesPaise: 0,
      otherTaxable: false,
      additionalChargesGstRate: 0,
      invoiceDiscountPaise: 0,
      autoRoundOff: false,
    }).grandTotalPaise
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Orders"
        subtitle="Manage customer purchase orders and convert full or partial quantities into GST invoices."
        actions={
          <Button
            onClick={() => {
              setEditingOrderId(null)
              if (!customerId && activeCustomers[0]) setCustomerId(activeCustomers[0].id)
              setModalOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            Create Order
          </Button>
        }
      />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3.5">
          <p className="text-xs text-slate-600">
            Showing <span className="font-semibold text-slate-900">{filteredOrders.length}</span>{' '}
            order(s)
          </p>
          <SelectField
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | OrderStatus)}
            className="w-52"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PROCESSING">Processing</option>
            <option value="PARTIALLY_INVOICED">Partially Invoiced</option>
            <option value="INVOICED">Invoiced</option>
            <option value="CANCELLED">Cancelled</option>
          </SelectField>
        </CardContent>
      </Card>

      <div className="space-y-3 md:hidden">
        {filteredOrders.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-xs text-slate-400">
              No orders found. Create a customer order to get started.
            </CardContent>
          </Card>
        ) : (
          filteredOrders.map((order) => {
            const orderedSum = order.items.reduce((s, i) => s + i.orderedQty, 0)
            const invoicedSum = order.items.reduce((s, i) => s + i.invoicedQty, 0)
            const remainingSum = Math.max(0, orderedSum - invoicedSum)
            const canInvoice =
              remainingSum > 0 &&
              ['CONFIRMED', 'PROCESSING', 'PARTIALLY_INVOICED'].includes(order.status)

            return (
              <Card key={`mob_${order.id}`}>
                <CardContent className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="font-mono text-sm font-bold text-indigo-700 hover:underline"
                      >
                        {order.orderNumber}
                      </button>
                      <p className="text-xs font-medium">{order.customerNameSnapshot}</p>
                      <p className="text-[11px] text-slate-500">
                        Date: {formatDateDDMMYYYY(order.orderDate)}
                      </p>
                    </div>
                    <StatusBadge status={order.status} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded bg-slate-50 p-2 text-xs">
                    <div>
                      <p className="text-[10px] text-slate-500">Ordered</p>
                      <p className="font-semibold tabular-nums">{formatQuantity(orderedSum)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Invoiced</p>
                      <p className="font-semibold tabular-nums text-emerald-700">
                        {formatQuantity(invoicedSum)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Remaining</p>
                      <p className="font-bold tabular-nums text-amber-700">
                        {formatQuantity(remainingSum)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {order.status !== 'CANCELLED' && order.status !== 'INVOICED' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditOrderModal(order)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                    )}
                    {order.status === 'DRAFT' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateOrderStatus(order.id, 'CONFIRMED')}
                      >
                        Confirm
                      </Button>
                    )}
                    {canInvoice && (
                      <Button
                        size="sm"
                        onClick={() => navigate(`/invoices/new?orderId=${order.id}`)}
                      >
                        <FilePlus2 className="h-3.5 w-3.5" />
                        Create Invoice
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })
        )}
      </div>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order No.</TableHead>
                <TableHead>Order Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Fulfillment (Ordered / Invoiced / Rem.)</TableHead>
                <TableHead className="text-right">Est. Value</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-xs text-slate-400">
                    No orders found. Create a customer order to get started.
                  </TableCell>
                </TableRow>
              ) : (
                filteredOrders.map((order) => {
                  const orderedSum = order.items.reduce((s, i) => s + i.orderedQty, 0)
                  const invoicedSum = order.items.reduce((s, i) => s + i.invoicedQty, 0)
                  const remainingSum = Math.max(0, orderedSum - invoicedSum)
                  const canInvoice =
                    remainingSum > 0 &&
                    ['CONFIRMED', 'PROCESSING', 'PARTIALLY_INVOICED'].includes(order.status)

                  return (
                    <TableRow key={order.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(order)}
                          className="font-mono text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                        >
                          {order.orderNumber}
                        </button>
                      </TableCell>
                      <TableCell className="text-xs">
                        {formatDateDDMMYYYY(order.orderDate)}
                        {order.expectedDeliveryDate && (
                          <p className="text-[11px] text-slate-400">
                            Due: {formatDateDDMMYYYY(order.expectedDeliveryDate)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="font-medium">{order.customerNameSnapshot}</TableCell>
                      <TableCell className="text-xs tabular-nums">
                        <span className="font-medium">{formatQuantity(orderedSum)}</span>
                        {' / '}
                        <span className="text-emerald-700">{formatQuantity(invoicedSum)}</span>
                        {' / '}
                        <span className="font-semibold text-amber-700">
                          {formatQuantity(remainingSum)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatINR(estimateOrderTotal(order))}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={order.status} />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {order.status !== 'CANCELLED' && order.status !== 'INVOICED' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditOrderModal(order)}
                              title="Edit Order"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {order.status === 'DRAFT' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => updateOrderStatus(order.id, 'CONFIRMED')}
                            >
                              Confirm
                            </Button>
                          )}
                          {order.status === 'CONFIRMED' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => updateOrderStatus(order.id, 'PROCESSING')}
                            >
                              Process
                            </Button>
                          )}
                          {canInvoice && (
                            <Button
                              size="sm"
                              onClick={() => navigate(`/invoices/new?orderId=${order.id}`)}
                            >
                              <FilePlus2 className="h-3.5 w-3.5" />
                              Create Invoice
                            </Button>
                          )}
                          {order.status !== 'CANCELLED' &&
                            order.status !== 'INVOICED' &&
                            invoicedSum === 0 && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => updateOrderStatus(order.id, 'CANCELLED')}
                                title="Cancel Order"
                              >
                                <XCircle className="h-3.5 w-3.5 text-rose-600" />
                              </Button>
                            )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Order Details Modal */}
      <Dialog open={Boolean(selectedOrder)} onOpenChange={(o) => !o && setSelectedOrder(null)}>
        <DialogContent className="max-w-3xl">
          {selectedOrder && (
            <>
              <DialogHeader>
                <DialogTitle>Order {selectedOrder.orderNumber}</DialogTitle>
                <DialogDescription>
                  {selectedOrder.customerNameSnapshot} · Order Date:{' '}
                  {formatDateDDMMYYYY(selectedOrder.orderDate)}
                </DialogDescription>
              </DialogHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>HSN</TableHead>
                    <TableHead className="text-right">Ordered</TableHead>
                    <TableHead className="text-right">Invoiced</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead className="text-right">Rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedOrder.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="text-xs font-medium">{item.productName}</TableCell>
                      <TableCell className="font-mono text-xs">{item.hsnCode}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {formatQuantity(item.orderedQty)} {item.unit}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-emerald-700">
                        {formatQuantity(item.invoicedQty)} {item.unit}
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums text-amber-700">
                        {formatQuantity(Math.max(0, item.orderedQty - item.invoicedQty))} {item.unit}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {formatINR(item.ratePaise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <DialogFooter>
                <Button variant="outline" onClick={() => setSelectedOrder(null)}>
                  Close
                </Button>
                {selectedOrder.items.some((i) => i.orderedQty > i.invoicedQty) &&
                  selectedOrder.status !== 'CANCELLED' &&
                  selectedOrder.status !== 'DRAFT' && (
                    <Button
                      onClick={() => {
                        const ordId = selectedOrder.id
                        setSelectedOrder(null)
                        navigate(`/invoices/new?orderId=${ordId}`)
                      }}
                    >
                      Create Invoice from Remaining Qty
                    </Button>
                  )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Create Order Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingOrderId ? 'Edit Customer Order' : 'Create Customer Order'}</DialogTitle>
            <DialogDescription>
              Record customer order quantities before partial or full GST invoicing.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveOrder} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <Label>Customer *</Label>
                <SelectField
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="mt-1"
                >
                  <option value="">Select customer...</option>
                  {activeCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.gstin ? `(${c.gstin})` : ''}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div>
                <Label>Order Date *</Label>
                <Input
                  type="date"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Expected Delivery</Label>
                <Input
                  type="date"
                  value={expectedDeliveryDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Order Items</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      {
                        id: createId('ol'),
                        productId: '',
                        productName: '',
                        description: '',
                        hsnCode: '',
                        unit: 'KG',
                        orderedQty: '1',
                        rateRupees: '0',
                        gstRate: String(settings.defaultGstRate || 18),
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Product Line
                </Button>
              </div>

              {lines.map((line) => (
                <div
                  key={line.id}
                  className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-12 items-end"
                >
                  <div className="sm:col-span-3">
                    <Label className="text-[11px]">Catalog Product</Label>
                    <SelectField
                      value={line.productId}
                      onChange={(e) => handleSelectProduct(line.id, e.target.value)}
                      className="mt-0.5 h-8 text-xs bg-white"
                    >
                      <option value="">Custom / Select...</option>
                      {activeProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="sm:col-span-3">
                    <Label className="text-[11px]">Product Name *</Label>
                    <Input
                      value={line.productName}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((x) =>
                            x.id === line.id
                              ? { ...x, productName: e.target.value, description: e.target.value }
                              : x,
                          ),
                        )
                      }
                      className="mt-0.5 h-8 text-xs bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <Label className="text-[11px]">HSN</Label>
                    <Input
                      value={line.hsnCode}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((x) => (x.id === line.id ? { ...x, hsnCode: e.target.value } : x)),
                        )
                      }
                      className="mt-0.5 h-8 text-xs bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <Label className="text-[11px]">Qty</Label>
                    <Input
                      type="number"
                      step="0.001"
                      min="0.001"
                      value={line.orderedQty}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((x) =>
                            x.id === line.id ? { ...x, orderedQty: e.target.value } : x,
                          ),
                        )
                      }
                      className="mt-0.5 h-8 text-xs bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <Label className="text-[11px]">Unit</Label>
                    <SelectField
                      value={line.unit}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((x) => (x.id === line.id ? { ...x, unit: e.target.value } : x)),
                        )
                      }
                      className="mt-0.5 h-8 text-xs bg-white"
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="sm:col-span-1">
                    <Label className="text-[11px]">Rate (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={line.rateRupees}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((x) =>
                            x.id === line.id ? { ...x, rateRupees: e.target.value } : x,
                          ),
                        )
                      }
                      className="mt-0.5 h-8 text-xs bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <Label className="text-[11px]">GST%</Label>
                    <SelectField
                      value={line.gstRate}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((x) => (x.id === line.id ? { ...x, gstRate: e.target.value } : x)),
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
                  <div className="sm:col-span-1 flex justify-end">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={lines.length === 1}
                      onClick={() => setLines((prev) => prev.filter((x) => x.id !== line.id))}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label>Initial Status</Label>
                <SelectField
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as 'DRAFT' | 'CONFIRMED')}
                  className="mt-1"
                >
                  <option value="CONFIRMED">Confirmed (Ready for Invoicing)</option>
                  <option value="DRAFT">Draft</option>
                </SelectField>
              </div>
              <div className="sm:col-span-2">
                <Label>Order Notes</Label>
                <Textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Order</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
