import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle,
  CreditCard,
  Download,
  Edit3,
  Eye,
  Plus,
  Printer,
  Search,
  XCircle,
} from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { InvoicePreviewModal } from '@/components/invoices/InvoicePreviewModal'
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
import { calculateInvoiceSettlements } from '@/services/accounting/outstandingCalculator'
import { generateInvoicePdf } from '@/services/pdf/invoicePdf'
import { useAppStore } from '@/store/useAppStore'
import type { Invoice, InvoiceDerivedStatus } from '@/types/accounting'
import { formatDateDDMMYYYY, formatINR } from '@/utils/formatters'

export function Invoices() {
  const navigate = useNavigate()
  const invoices = useAppStore((s) => s.invoices)
  const customers = useAppStore((s) => s.customers)
  const payments = useAppStore((s) => s.payments)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const issueDraftInvoice = useAppStore((s) => s.issueDraftInvoice)
  const cancelInvoice = useAppStore((s) => s.cancelInvoice)
  const pushToast = useAppStore((s) => s.pushToast)

  const [search, setSearch] = useState('')
  const [customerFilter, setCustomerFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | InvoiceDerivedStatus>('ALL')
  const [fyFilter, setFyFilter] = useState('ALL')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null)
  const [cancelReason, setCancelReason] = useState('')

  const settlements = useMemo(
    () => calculateInvoiceSettlements(invoices, payments, creditNotes),
    [invoices, payments, creditNotes],
  )

  const financialYears = useMemo(() => {
    const set = new Set(invoices.map((i) => i.financialYear))
    return Array.from(set).sort().reverse()
  }, [invoices])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...invoices]
      .filter((inv) => {
        const info = settlements.get(inv.id)
        const derivedStatus = info?.derivedStatus ?? inv.baseStatus
        if (customerFilter !== 'ALL' && inv.customerId !== customerFilter) return false
        if (statusFilter !== 'ALL' && derivedStatus !== statusFilter) return false
        if (fyFilter !== 'ALL' && inv.financialYear !== fyFilter) return false
        if (fromDate && inv.invoiceDate < fromDate) return false
        if (toDate && inv.invoiceDate > toDate) return false
        if (
          q &&
          !inv.invoiceNumber.toLowerCase().includes(q) &&
          !inv.customerSnapshot.name.toLowerCase().includes(q)
        ) {
          return false
        }
        return true
      })
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || b.sequenceNumber - a.sequenceNumber)
  }, [invoices, settlements, customerFilter, statusFilter, fyFilter, fromDate, toDate, search])

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    try {
      await cancelInvoice(cancelTarget.id, cancelReason || 'Cancelled by user')
      setCancelTarget(null)
      setCancelReason('')
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to cancel invoice.')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="GST Invoices"
        subtitle="Create, preview, download PDF, collect payments, and track receivables."
        actions={
          <Button onClick={() => navigate('/invoices/new')}>
            <Plus className="h-4 w-4" />
            Create Invoice
          </Button>
        }
      />

      <Card>
        <CardContent className="grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice # or customer..."
              className="pl-8"
            />
          </div>
          <SelectField value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)}>
            <option value="ALL">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | InvoiceDerivedStatus)}
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="PAID">Paid</option>
            <option value="OVERDUE">Overdue</option>
            <option value="CANCELLED">Cancelled</option>
          </SelectField>
          <SelectField value={fyFilter} onChange={(e) => setFyFilter(e.target.value)}>
            <option value="ALL">All FYs</option>
            {financialYears.map((fy) => (
              <option key={fy} value={fy}>
                FY {fy}
              </option>
            ))}
          </SelectField>
          <div className="flex items-center gap-1">
            <Input
              type="date"
              aria-label="Filter from date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="text-xs"
            />
            <Input
              type="date"
              aria-label="Filter to date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="text-xs"
            />
          </div>
        </CardContent>
      </Card>

      {/* Mobile Card List */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-xs text-slate-400">
              No matching invoices found.
            </CardContent>
          </Card>
        ) : (
          filtered.map((inv) => {
            const info = settlements.get(inv.id)
            const derivedStatus = info?.derivedStatus ?? inv.baseStatus
            const outstanding = info?.outstandingPaise ?? 0
            return (
              <Card key={`mob_${inv.id}`}>
                <CardContent className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => setPreviewInvoice(inv)}
                        className="font-mono text-sm font-bold text-indigo-700 hover:underline"
                      >
                        {inv.invoiceNumber}
                      </button>
                      <p className="text-xs font-medium text-slate-800">{inv.customerSnapshot.name}</p>
                      <p className="text-[11px] text-slate-500">
                        Date: {formatDateDDMMYYYY(inv.invoiceDate)}
                      </p>
                    </div>
                    <StatusBadge status={derivedStatus} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-md bg-slate-50 p-2 text-xs">
                    <div>
                      <p className="text-[10px] text-slate-500">Total</p>
                      <p className="font-bold tabular-nums">{formatINR(inv.grandTotalPaise)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">GST</p>
                      <p className="font-medium tabular-nums">{formatINR(inv.totalGstPaise)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Due</p>
                      <p className="font-bold tabular-nums text-amber-700">
                        {formatINR(outstanding)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Button size="sm" variant="outline" onClick={() => setPreviewInvoice(inv)}>
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => generateInvoicePdf(inv, 'download')}
                    >
                      <Download className="h-3.5 w-3.5" />
                      PDF
                    </Button>
                    {inv.baseStatus === 'DRAFT' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/invoices/new?editId=${inv.id}`)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                    )}
                    {inv.baseStatus === 'ISSUED' && outstanding > 0 && (
                      <Button
                        size="sm"
                        onClick={() =>
                          navigate(`/payments?customerId=${inv.customerId}&invoiceId=${inv.id}`)
                        }
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Pay
                      </Button>
                    )}
                    {inv.baseStatus !== 'CANCELLED' && (
                      <Button size="sm" variant="ghost" onClick={() => setCancelTarget(inv)}>
                        <XCircle className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })
        )}
      </div>

      {/* Desktop Table */}
      <Card className="hidden md:block">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead className="text-right">Taxable</TableHead>
                <TableHead className="text-right">GST</TableHead>
                <TableHead className="text-right">Grand Total</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-10 text-center text-xs text-slate-400">
                    No matching invoices found.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((inv) => {
                  const info = settlements.get(inv.id)
                  const derivedStatus = info?.derivedStatus ?? inv.baseStatus
                  const outstanding = info?.outstandingPaise ?? 0
                  const paid = info?.effectivePaidPaise ?? 0

                  return (
                    <TableRow key={inv.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setPreviewInvoice(inv)}
                          className="font-mono text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                        >
                          {inv.invoiceNumber}
                        </button>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {formatDateDDMMYYYY(inv.invoiceDate)}
                      </TableCell>
                      <TableCell className="font-medium text-xs">{inv.customerSnapshot.name}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {formatINR(inv.totalTaxablePaise)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {formatINR(inv.totalGstPaise)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-xs">
                        {formatINR(inv.grandTotalPaise)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-emerald-700">
                        {formatINR(paid)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-xs text-amber-700">
                        {formatINR(outstanding)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={derivedStatus} />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPreviewInvoice(inv)}
                            title="View / Preview Invoice"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {inv.baseStatus === 'DRAFT' && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => navigate(`/invoices/new?editId=${inv.id}`)}
                                title="Edit Draft"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => issueDraftInvoice(inv.id)}
                                title="Issue Draft"
                              >
                                <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                              </Button>
                            </>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => generateInvoicePdf(inv, 'download')}
                            title="Download PDF"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => generateInvoicePdf(inv, 'print')}
                            title="Print PDF"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                          {inv.baseStatus === 'ISSUED' && outstanding > 0 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                navigate(`/payments?customerId=${inv.customerId}&invoiceId=${inv.id}`)
                              }
                              title="Record Payment"
                            >
                              <CreditCard className="h-3.5 w-3.5 text-indigo-600" />
                            </Button>
                          )}
                          {inv.baseStatus !== 'CANCELLED' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setCancelTarget(inv)}
                              title="Cancel Invoice"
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

      <InvoicePreviewModal
        invoice={previewInvoice}
        open={Boolean(previewInvoice)}
        onOpenChange={(o) => !o && setPreviewInvoice(null)}
      />

      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Invoice {cancelTarget?.invoiceNumber}?</DialogTitle>
            <DialogDescription>
              Cancelling preserves the invoice number in history, removes it from active sales,
              restores linked order quantities, and moves any allocated receipts into unallocated
              customer advance.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="cancel-reason">Cancellation Reason</Label>
            <Input
              id="cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Data entry correction / order cancelled"
              className="mt-1"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Keep Invoice
            </Button>
            <Button variant="destructive" onClick={handleConfirmCancel}>
              Confirm Cancel Invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
