import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Download, Plus, Printer, XCircle } from 'lucide-react'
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
import {
  calculateCustomerAdvances,
  calculatePaymentRemainingAdvance,
} from '@/services/accounting/outstandingCalculator'
import { generateRefundPdf } from '@/services/pdf/refundPdf'
import { useAppStore } from '@/store/useAppStore'
import { PAYMENT_MODES, type PaymentMode, type RefundSource } from '@/types/accounting'
import { formatDateDDMMYYYY, formatINR, todayISO, toPaise } from '@/utils/formatters'

export function Refunds() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preCustomerId = searchParams.get('customerId') || ''

  const settings = useAppStore((s) => s.settings)
  const customers = useAppStore((s) => s.customers)
  const invoices = useAppStore((s) => s.invoices)
  const payments = useAppStore((s) => s.payments)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const refunds = useAppStore((s) => s.refunds)
  const recordRefund = useAppStore((s) => s.recordRefund)
  const cancelRefund = useAppStore((s) => s.cancelRefund)
  const pushToast = useAppStore((s) => s.pushToast)

  const [modalOpen, setModalOpen] = useState(Boolean(preCustomerId))
  const [customerId, setCustomerId] = useState(preCustomerId)
  const [date, setDate] = useState(todayISO())
  const [amountRupees, setAmountRupees] = useState('')
  const [mode, setMode] = useState<PaymentMode>('NEFT')
  const [accountName, setAccountName] = useState(settings.bankName)
  const [referenceNumber, setReferenceNumber] = useState('')
  const [refundSource, setRefundSource] = useState<RefundSource>('ADVANCE')
  const [relatedCreditNoteId, setRelatedCreditNoteId] = useState('')
  const [relatedPaymentId, setRelatedPaymentId] = useState('')
  const [reason, setReason] = useState('')
  const [remarks, setRemarks] = useState('')

  useEffect(() => {
    if (preCustomerId) {
      setCustomerId(preCustomerId)
      setModalOpen(true)
    }
  }, [preCustomerId])

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId),
    [customers, customerId],
  )

  const customerCredits = useMemo(() => {
    if (!selectedCustomer) return { unallocatedAdvancePaise: 0, refundableCreditNotePaise: 0 }
    return calculateCustomerAdvances(selectedCustomer, invoices, payments, creditNotes, refunds)
  }, [selectedCustomer, invoices, payments, creditNotes, refunds])

  const custActivePayments = useMemo(
    () => payments.filter((p) => p.customerId === customerId && p.status === 'ACTIVE'),
    [payments, customerId],
  )
  const custActiveCreditNotes = useMemo(
    () => creditNotes.filter((c) => c.customerId === customerId && c.status === 'ACTIVE'),
    [creditNotes, customerId],
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCustomer) {
      pushToast('error', 'Select a customer.')
      return
    }
    const amountPaise = toPaise(amountRupees)
    if (amountPaise <= 0) {
      pushToast('error', 'Enter a valid refund amount greater than zero.')
      return
    }
    try {
      await recordRefund({
        customerId: selectedCustomer.id,
        date,
        amountPaise,
        mode,
        accountName,
        referenceNumber,
        reason,
        refundSource,
        relatedCreditNoteId: refundSource === 'CREDIT_NOTE' ? relatedCreditNoteId : undefined,
        relatedPaymentId:
          refundSource === 'ADVANCE' || refundSource === 'PAYMENT_REVERSAL'
            ? relatedPaymentId
            : undefined,
        remarks,
      })
      setModalOpen(false)
      setAmountRupees('')
      setReferenceNumber('')
      setReason('')
      setRemarks('')
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to record refund.')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customer Refunds"
        subtitle="Record partial or full refunds for advances, credit notes, or payment reversals."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => navigate('/credit-notes')}>
              Switch to Credit Notes
            </Button>
            <Button
              onClick={() => {
                if (!customerId && customers[0]) setCustomerId(customers[0].id)
                setModalOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Record Refund
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Refund No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Refund Type</TableHead>
                <TableHead>Mode / Account</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {refunds.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="py-10 text-center text-xs text-slate-400">
                    No customer refunds recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                [...refunds]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {r.refundNumber}
                      </TableCell>
                      <TableCell className="text-xs">{formatDateDDMMYYYY(r.date)}</TableCell>
                      <TableCell className="font-medium text-xs">{r.customerSnapshot.name}</TableCell>
                      <TableCell className="text-xs">
                        {r.refundSource.replace(/_/g, ' ')}
                        {r.relatedCreditNoteNumber && ` (${r.relatedCreditNoteNumber})`}
                        {r.relatedReceiptNumber && ` (${r.relatedReceiptNumber})`}
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.mode} · {r.accountName || '-'}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">{r.reason || '-'}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-rose-700">
                        {formatINR(r.amountPaise)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={r.status} />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => generateRefundPdf(r, 'download')}
                            title="Download Refund Receipt PDF"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => generateRefundPdf(r, 'print')}
                            title="Print Refund Receipt"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                          {r.status === 'ACTIVE' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => cancelRefund(r.id)}
                              title="Cancel Refund"
                            >
                              <XCircle className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Record Customer Refund</DialogTitle>
            <DialogDescription>
              Refunds can be paid in multiple partial instalments and post as Debit entries on the
              customer ledger.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Customer *</Label>
                <SelectField
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value)
                    setRelatedCreditNoteId('')
                    setRelatedPaymentId('')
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
                <Label>Refund Date *</Label>
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>

            {selectedCustomer && (
              <div className="grid grid-cols-2 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                <div>
                  <span className="text-slate-500">Available Unallocated Advance:</span>
                  <p className="font-bold tabular-nums text-sky-700">
                    {formatINR(customerCredits.unallocatedAdvancePaise)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Refundable Credit Note Balance:</span>
                  <p className="font-bold tabular-nums text-indigo-700">
                    {formatINR(customerCredits.refundableCreditNotePaise)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Refund Source *</Label>
                <SelectField
                  value={refundSource}
                  onChange={(e) => setRefundSource(e.target.value as RefundSource)}
                  className="mt-1"
                >
                  <option value="ADVANCE">Return Unallocated Advance</option>
                  <option value="CREDIT_NOTE">Settle Credit Note</option>
                  <option value="PAYMENT_REVERSAL">Reverse / Refund Payment Receipt</option>
                </SelectField>
              </div>

              {refundSource === 'CREDIT_NOTE' ? (
                <div>
                  <Label>Related Credit Note (Optional)</Label>
                  <SelectField
                    value={relatedCreditNoteId}
                    onChange={(e) => setRelatedCreditNoteId(e.target.value)}
                    className="mt-1"
                  >
                    <option value="">Any refundable credit note</option>
                    {custActiveCreditNotes.map((cn) => (
                      <option key={cn.id} value={cn.id}>
                        {cn.creditNoteNumber} ({formatINR(cn.grandTotalPaise)})
                      </option>
                    ))}
                  </SelectField>
                </div>
              ) : (
                <div>
                  <Label>
                    Related Receipt {refundSource === 'PAYMENT_REVERSAL' ? '*' : '(Optional)'}
                  </Label>
                  <SelectField
                    value={relatedPaymentId}
                    onChange={(e) => setRelatedPaymentId(e.target.value)}
                    className="mt-1"
                  >
                    <option value="">
                      {refundSource === 'PAYMENT_REVERSAL'
                        ? 'Select receipt to reverse...'
                        : 'General advance pool'}
                    </option>
                    {custActivePayments.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.receiptNumber} · Total {formatINR(p.amountPaise)} (Adv:{' '}
                        {formatINR(calculatePaymentRemainingAdvance(p, refunds))})
                      </option>
                    ))}
                  </SelectField>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label>Refund Amount (₹) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  className="mt-1 font-semibold"
                />
              </div>
              <div>
                <Label>Payment Mode</Label>
                <SelectField
                  value={mode}
                  onChange={(e) => setMode(e.target.value as PaymentMode)}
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
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Transaction Reference</Label>
                <Input
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Reason</Label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Advance refund / excess payment returned"
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label>Remarks</Label>
              <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="mt-1" />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Refund</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
