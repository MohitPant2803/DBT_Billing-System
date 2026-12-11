import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowRightLeft, Download, Plus, Printer, Wand2, XCircle } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Badge } from '@/components/ui/badge'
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
import {
  calculateInvoiceSettlements,
  calculatePaymentRemainingAdvance,
} from '@/services/accounting/outstandingCalculator'
import { suggestFifoAllocations } from '@/services/accounting/paymentAllocator'
import { generateReceiptPdf } from '@/services/pdf/receiptPdf'
import { useAppStore } from '@/store/useAppStore'
import {
  PAYMENT_MODES,
  type Payment,
  type PaymentAllocation,
  type PaymentMode,
} from '@/types/accounting'
import {
  createId,
  formatDateDDMMYYYY,
  formatINR,
  fromPaise,
  todayISO,
  toPaise,
} from '@/utils/formatters'

export function Payments() {
  const [searchParams] = useSearchParams()
  const preCustomerId = searchParams.get('customerId') || ''
  const preInvoiceId = searchParams.get('invoiceId') || ''

  const settings = useAppStore((s) => s.settings)
  const customers = useAppStore((s) => s.customers)
  const invoices = useAppStore((s) => s.invoices)
  const payments = useAppStore((s) => s.payments)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const refunds = useAppStore((s) => s.refunds)
  const recordPayment = useAppStore((s) => s.recordPayment)
  const allocateExistingPayment = useAppStore((s) => s.allocateExistingPayment)
  const cancelPayment = useAppStore((s) => s.cancelPayment)
  const pushToast = useAppStore((s) => s.pushToast)

  const [customerFilter, setCustomerFilter] = useState('ALL')
  const [modalOpen, setModalOpen] = useState(Boolean(preCustomerId || preInvoiceId))
  const [allocModalPayment, setAllocModalPayment] = useState<Payment | null>(null)

  // New Payment Form state
  const [customerId, setCustomerId] = useState(preCustomerId)
  const [paymentDate, setPaymentDate] = useState(todayISO())
  const [amountRupees, setAmountRupees] = useState('')
  const [mode, setMode] = useState<PaymentMode>('NEFT')
  const [accountName, setAccountName] = useState(settings.bankName)
  const [referenceNumber, setReferenceNumber] = useState('')
  const [remarks, setRemarks] = useState('')
  const [allocMap, setAllocMap] = useState<Record<string, string>>({})

  // Allocate Existing Advance state
  const [existingAllocMap, setExistingAllocMap] = useState<Record<string, string>>({})

  useEffect(() => {
    if (preCustomerId) setCustomerId(preCustomerId)
    if (preCustomerId || preInvoiceId) setModalOpen(true)
  }, [preCustomerId, preInvoiceId])

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId),
    [customers, customerId],
  )

  const customerOpenItems = useMemo(() => {
    if (!selectedCustomer) return { openingRemainingPaise: 0, openInvoices: [] }
    const custInvoices = invoices.filter(
      (i) => i.customerId === selectedCustomer.id && i.baseStatus === 'ISSUED',
    )
    const settlements = calculateInvoiceSettlements(custInvoices, payments, creditNotes)

    const openingAllocated = payments
      .filter((p) => p.customerId === selectedCustomer.id && p.status === 'ACTIVE')
      .reduce(
        (s, p) =>
          s +
          p.allocations
            .filter((a) => a.targetType === 'OPENING_BALANCE')
            .reduce((as, a) => as + a.amountPaise, 0),
        0,
      )
    const openingRemainingPaise =
      selectedCustomer.openingBalanceType === 'DR'
        ? Math.max(0, selectedCustomer.openingBalancePaise - openingAllocated)
        : 0

    const openInvoices = custInvoices
      .map((inv) => ({
        invoice: inv,
        outstandingPaise: settlements.get(inv.id)?.outstandingPaise ?? 0,
      }))
      .filter((entry) => entry.outstandingPaise > 0)
      .sort((a, b) => a.invoice.invoiceDate.localeCompare(b.invoice.invoiceDate))

    return { openingRemainingPaise, openInvoices }
  }, [selectedCustomer, invoices, payments, creditNotes])

  // Pre-fill allocation if navigated directly from an invoice
  useEffect(() => {
    if (!modalOpen || !preInvoiceId) return
    const match = customerOpenItems.openInvoices.find((x) => x.invoice.id === preInvoiceId)
    if (match) {
      const amtStr = String(fromPaise(match.outstandingPaise))
      setAmountRupees(amtStr)
      setAllocMap({ [`INV_${match.invoice.id}`]: amtStr })
    }
  }, [modalOpen, preInvoiceId, customerOpenItems.openInvoices])

  const handleAutoFifo = () => {
    if (!selectedCustomer) return
    const amountPaise = toPaise(amountRupees)
    if (amountPaise <= 0) {
      pushToast('info', 'Enter Amount Received first to auto-allocate FIFO.')
      return
    }
    const suggested = suggestFifoAllocations({
      paymentAmountPaise: amountPaise,
      customer: selectedCustomer,
      invoices,
      existingPayments: payments,
      creditNotes,
    })
    const nextMap: Record<string, string> = {}
    for (const a of suggested) {
      const key = a.targetType === 'OPENING_BALANCE' ? 'OPENING' : `INV_${a.invoiceId}`
      nextMap[key] = String(fromPaise(a.amountPaise))
    }
    setAllocMap(nextMap)
  }

  const totalAllocatedInFormPaise = Object.values(allocMap).reduce(
    (s, val) => s + toPaise(val),
    0,
  )
  const formAmountPaise = toPaise(amountRupees)
  const formUnallocatedAdvancePaise = Math.max(0, formAmountPaise - totalAllocatedInFormPaise)

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCustomer) {
      pushToast('error', 'Select a customer.')
      return
    }
    if (formAmountPaise <= 0) {
      pushToast('error', 'Enter a valid payment amount greater than zero.')
      return
    }
    if (totalAllocatedInFormPaise > formAmountPaise) {
      pushToast('error', 'Allocated total cannot exceed payment received.')
      return
    }

    const allocations: PaymentAllocation[] = []
    for (const [key, val] of Object.entries(allocMap)) {
      const paise = toPaise(val)
      if (paise <= 0) continue
      if (key === 'OPENING') {
        allocations.push({
          id: createId('alloc'),
          targetType: 'OPENING_BALANCE',
          amountPaise: paise,
        })
      } else if (key.startsWith('INV_')) {
        const invId = key.slice(4)
        const inv = invoices.find((i) => i.id === invId)
        allocations.push({
          id: createId('alloc'),
          targetType: 'INVOICE',
          invoiceId: invId,
          invoiceNumber: inv?.invoiceNumber,
          amountPaise: paise,
        })
      }
    }

    try {
      await recordPayment({
        customerId: selectedCustomer.id,
        date: paymentDate,
        amountPaise: formAmountPaise,
        mode,
        accountName: mode === 'CASH' && accountName === settings.bankName ? 'Cash in Hand' : accountName,
        referenceNumber,
        remarks,
        allocations,
      })
      setModalOpen(false)
      setAmountRupees('')
      setReferenceNumber('')
      setRemarks('')
      setAllocMap({})
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to record payment.')
    }
  }

  // Open targets for existing payment allocation modal
  const allocTargetItems = useMemo(() => {
    if (!allocModalPayment) return { openingRemainingPaise: 0, openInvoices: [] }
    const cust = customers.find((c) => c.id === allocModalPayment.customerId)
    if (!cust) return { openingRemainingPaise: 0, openInvoices: [] }

    const custInvoices = invoices.filter(
      (i) => i.customerId === cust.id && i.baseStatus === 'ISSUED',
    )
    const settlements = calculateInvoiceSettlements(custInvoices, payments, creditNotes)
    const openingAllocated = payments
      .filter((p) => p.customerId === cust.id && p.status === 'ACTIVE')
      .reduce(
        (s, p) =>
          s +
          p.allocations
            .filter((a) => a.targetType === 'OPENING_BALANCE')
            .reduce((as, a) => as + a.amountPaise, 0),
        0,
      )
    const openingRemainingPaise =
      cust.openingBalanceType === 'DR'
        ? Math.max(0, cust.openingBalancePaise - openingAllocated)
        : 0

    const openInvoices = custInvoices
      .map((inv) => ({
        invoice: inv,
        outstandingPaise: settlements.get(inv.id)?.outstandingPaise ?? 0,
      }))
      .filter((x) => x.outstandingPaise > 0)

    return { openingRemainingPaise, openInvoices }
  }, [allocModalPayment, customers, invoices, payments, creditNotes])

  const handleSubmitExistingAlloc = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!allocModalPayment) return
    const allocations: PaymentAllocation[] = []
    for (const [key, val] of Object.entries(existingAllocMap)) {
      const paise = toPaise(val)
      if (paise <= 0) continue
      if (key === 'OPENING') {
        allocations.push({
          id: createId('alloc'),
          targetType: 'OPENING_BALANCE',
          amountPaise: paise,
        })
      } else if (key.startsWith('INV_')) {
        const invId = key.slice(4)
        const inv = invoices.find((i) => i.id === invId)
        allocations.push({
          id: createId('alloc'),
          targetType: 'INVOICE',
          invoiceId: invId,
          invoiceNumber: inv?.invoiceNumber,
          amountPaise: paise,
        })
      }
    }
    if (allocations.length === 0) {
      pushToast('error', 'Enter at least one allocation amount.')
      return
    }
    try {
      await allocateExistingPayment(allocModalPayment.id, allocations)
      setAllocModalPayment(null)
      setExistingAllocMap({})
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to allocate advance.')
    }
  }

  const filteredPayments = useMemo(() => {
    return [...payments]
      .filter((p) => customerFilter === 'ALL' || p.customerId === customerFilter)
      .sort((a, b) => b.date.localeCompare(a.date) || b.receiptNumber.localeCompare(a.receiptNumber))
  }, [payments, customerFilter])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Payments &amp; Receipts"
        subtitle="Record partial, multi-invoice, or advance customer payments and generate receipt PDFs."
        actions={
          <Button
            onClick={() => {
              if (!customerId && customers[0]) setCustomerId(customers[0].id)
              setModalOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </Button>
        }
      />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3.5">
          <p className="text-xs text-slate-600">
            Showing <span className="font-semibold text-slate-900">{filteredPayments.length}</span>{' '}
            receipt(s)
          </p>
          <SelectField
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="w-60"
          >
            <option value="ALL">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </CardContent>
      </Card>

      <div className="space-y-3 md:hidden">
        {filteredPayments.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-xs text-slate-400">
              No payments recorded yet.
            </CardContent>
          </Card>
        ) : (
          filteredPayments.map((payment) => {
            const remainingAdv = calculatePaymentRemainingAdvance(payment, refunds)
            return (
              <Card key={`mob_${payment.id}`}>
                <CardContent className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-bold">{payment.receiptNumber}</p>
                      <p className="text-xs font-medium">{payment.customerSnapshot.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatDateDDMMYYYY(payment.date)} · {payment.mode}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-emerald-700">
                        {formatINR(payment.amountPaise)}
                      </p>
                      <StatusBadge status={payment.status} />
                    </div>
                  </div>
                  {remainingAdv > 0 && (
                    <Badge variant="default" className="text-[10px]">
                      Advance Available: {formatINR(remainingAdv)}
                    </Badge>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {payment.status === 'ACTIVE' && remainingAdv > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setExistingAllocMap({})
                          setAllocModalPayment(payment)
                        }}
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Allocate
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => generateReceiptPdf(payment, 'download')}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Receipt PDF
                    </Button>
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
                <TableHead>Receipt No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Mode / Account</TableHead>
                <TableHead>Allocations / Advance</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPayments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-xs text-slate-400">
                    No payments recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                filteredPayments.map((payment) => {
                  const remainingAdv = calculatePaymentRemainingAdvance(payment, refunds)
                  return (
                    <TableRow key={payment.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {payment.receiptNumber}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {formatDateDDMMYYYY(payment.date)}
                      </TableCell>
                      <TableCell className="font-medium text-xs">
                        {payment.customerSnapshot.name}
                      </TableCell>
                      <TableCell className="text-xs">
                        <span className="font-medium">{payment.mode}</span>
                        {payment.accountName && (
                          <p className="text-[11px] text-slate-500">{payment.accountName}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="flex flex-wrap gap-1">
                          {payment.allocations.map((a) => (
                            <Badge key={a.id} variant="outline" className="text-[10px]">
                              {a.targetType === 'OPENING_BALANCE'
                                ? 'Opening Bal'
                                : a.invoiceNumber}
                              : {formatINR(a.amountPaise)}
                            </Badge>
                          ))}
                          {remainingAdv > 0 && (
                            <Badge variant="default" className="text-[10px]">
                              Advance: {formatINR(remainingAdv)}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                        {formatINR(payment.amountPaise)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={payment.status} />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          {payment.status === 'ACTIVE' && remainingAdv > 0 && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setExistingAllocMap({})
                                setAllocModalPayment(payment)
                              }}
                              title="Allocate Unallocated Advance"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                              Allocate
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => generateReceiptPdf(payment, 'download')}
                            title="Download Receipt PDF"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => generateReceiptPdf(payment, 'print')}
                            title="Print Receipt"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                          {payment.status === 'ACTIVE' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={async () => {
                                try {
                                  await cancelPayment(payment.id)
                                } catch (err) {
                                  pushToast(
                                    'error',
                                    err instanceof Error ? err.message : 'Unable to cancel.',
                                  )
                                }
                              }}
                              title="Cancel Receipt"
                            >
                              <XCircle className="h-3.5 w-3.5 text-rose-500" />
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

      {/* Record Payment Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Record Customer Payment / Advance</DialogTitle>
            <DialogDescription>
              Allocate across one or more invoices, or leave unallocated as a customer advance.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitPayment} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Label>Customer *</Label>
                <SelectField
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value)
                    setAllocMap({})
                  }}
                  className="mt-1"
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div>
                <Label>Payment Date *</Label>
                <Input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <Label>Amount Received (₹) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  placeholder="0.00"
                  className="mt-1 font-semibold"
                />
              </div>
              <div>
                <Label>Payment Mode *</Label>
                <SelectField
                  value={mode}
                  onChange={(e) => {
                    const nextMode = e.target.value as PaymentMode
                    setMode(nextMode)
                    if (nextMode === 'CASH') setAccountName('Cash in Hand')
                    else if (accountName === 'Cash in Hand') setAccountName(settings.bankName)
                  }}
                  className="mt-1"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div>
                <Label>Bank / Cash Account</Label>
                <Input
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Transaction Ref / UTR</Label>
                <Input
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="UTR / Cheque No."
                  className="mt-1"
                />
              </div>
            </div>

            {/* Allocation Panel */}
            {selectedCustomer && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      Invoice / Receivable Allocation (Optional)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Leave blank or partially allocate to keep the remainder as Customer Advance.
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={handleAutoFifo}>
                    <Wand2 className="h-3.5 w-3.5" />
                    Auto Allocate (FIFO)
                  </Button>
                </div>

                {customerOpenItems.openingRemainingPaise === 0 &&
                customerOpenItems.openInvoices.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    No unpaid invoices or opening receivable. Entire amount will be saved as an
                    unallocated customer advance.
                  </p>
                ) : (
                  <div className="max-h-52 overflow-y-auto rounded border border-slate-200 bg-white">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Reference</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead className="text-right">Pending Due</TableHead>
                          <TableHead className="text-right w-40">Allocate (₹)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {customerOpenItems.openingRemainingPaise > 0 && (
                          <TableRow>
                            <TableCell className="text-xs font-medium">
                              Opening Balance Receivable
                            </TableCell>
                            <TableCell className="text-xs">
                              {formatDateDDMMYYYY(selectedCustomer.openingBalanceDate)}
                            </TableCell>
                            <TableCell className="text-right text-xs font-semibold tabular-nums">
                              {formatINR(customerOpenItems.openingRemainingPaise)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                max={fromPaise(customerOpenItems.openingRemainingPaise)}
                                value={allocMap['OPENING'] || ''}
                                onChange={(e) =>
                                  setAllocMap((p) => ({ ...p, OPENING: e.target.value }))
                                }
                                className="h-7 text-right text-xs"
                              />
                            </TableCell>
                          </TableRow>
                        )}
                        {customerOpenItems.openInvoices.map(({ invoice, outstandingPaise }) => {
                          const key = `INV_${invoice.id}`
                          return (
                            <TableRow key={invoice.id}>
                              <TableCell className="font-mono text-xs font-semibold">
                                {invoice.invoiceNumber}
                              </TableCell>
                              <TableCell className="text-xs">
                                {formatDateDDMMYYYY(invoice.invoiceDate)}
                              </TableCell>
                              <TableCell className="text-right text-xs font-semibold tabular-nums">
                                {formatINR(outstandingPaise)}
                              </TableCell>
                              <TableCell className="text-right">
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={fromPaise(outstandingPaise)}
                                  value={allocMap[key] || ''}
                                  onChange={(e) =>
                                    setAllocMap((p) => ({ ...p, [key]: e.target.value }))
                                  }
                                  className="h-7 text-right text-xs"
                                />
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}

                <div className="flex flex-wrap justify-between gap-2 text-xs pt-1">
                  <span>
                    Allocated:{' '}
                    <strong className="tabular-nums">
                      {formatINR(totalAllocatedInFormPaise)}
                    </strong>
                  </span>
                  <span>
                    Stored as Advance:{' '}
                    <strong className="tabular-nums text-indigo-700">
                      {formatINR(formUnallocatedAdvancePaise)}
                    </strong>
                  </span>
                </div>
              </div>
            )}

            <div>
              <Label>Remarks</Label>
              <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="mt-1" />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Payment Receipt</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Allocate Existing Advance Modal */}
      <Dialog
        open={Boolean(allocModalPayment)}
        onOpenChange={(o) => !o && setAllocModalPayment(null)}
      >
        <DialogContent className="max-w-2xl">
          {allocModalPayment && (
            <form onSubmit={handleSubmitExistingAlloc} className="space-y-4">
              <DialogHeader>
                <DialogTitle>
                  Allocate Advance from {allocModalPayment.receiptNumber}
                </DialogTitle>
                <DialogDescription>
                  Available Advance:{' '}
                  {formatINR(calculatePaymentRemainingAdvance(allocModalPayment, refunds))}
                </DialogDescription>
              </DialogHeader>

              {allocTargetItems.openingRemainingPaise === 0 &&
              allocTargetItems.openInvoices.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No open invoices or opening balance due for {allocModalPayment.customerSnapshot.name}.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Target</TableHead>
                      <TableHead className="text-right">Pending Due</TableHead>
                      <TableHead className="text-right w-40">Apply (₹)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allocTargetItems.openingRemainingPaise > 0 && (
                      <TableRow>
                        <TableCell className="text-xs">Opening Balance</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {formatINR(allocTargetItems.openingRemainingPaise)}
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={existingAllocMap['OPENING'] || ''}
                            onChange={(e) =>
                              setExistingAllocMap((p) => ({ ...p, OPENING: e.target.value }))
                            }
                            className="h-7 text-right text-xs"
                          />
                        </TableCell>
                      </TableRow>
                    )}
                    {allocTargetItems.openInvoices.map(({ invoice, outstandingPaise }) => {
                      const key = `INV_${invoice.id}`
                      return (
                        <TableRow key={invoice.id}>
                          <TableCell className="font-mono text-xs">
                            {invoice.invoiceNumber}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {formatINR(outstandingPaise)}
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              value={existingAllocMap[key] || ''}
                              onChange={(e) =>
                                setExistingAllocMap((p) => ({ ...p, [key]: e.target.value }))
                              }
                              className="h-7 text-right text-xs"
                            />
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAllocModalPayment(null)}
                >
                  Close
                </Button>
                <Button type="submit">Apply Advance</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
