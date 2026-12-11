import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
import { calculateCreditNoteTotal } from '@/services/accounting/creditNoteCalculator'
import { generateCreditNotePdf } from '@/services/pdf/creditNotePdf'
import { useAppStore } from '@/store/useAppStore'
import {
  formatDateDDMMYYYY,
  formatINR,
  formatQuantity,
  todayISO,
} from '@/utils/formatters'

export function CreditNotes() {
  const navigate = useNavigate()
  const customers = useAppStore((s) => s.customers)
  const invoices = useAppStore((s) => s.invoices)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const createCreditNote = useAppStore((s) => s.createCreditNote)
  const cancelCreditNote = useAppStore((s) => s.cancelCreditNote)
  const pushToast = useAppStore((s) => s.pushToast)

  const [modalOpen, setModalOpen] = useState(false)
  const [customerId, setCustomerId] = useState('')
  const [invoiceId, setInvoiceId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [reason, setReason] = useState('')
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, string>>({})

  const customerInvoices = useMemo(
    () =>
      invoices.filter(
        (i) => i.customerId === customerId && i.baseStatus === 'ISSUED' && !i.isHistoricalReference,
      ),
    [invoices, customerId],
  )

  const selectedInvoice = useMemo(
    () => customerInvoices.find((i) => i.id === invoiceId),
    [customerInvoices, invoiceId],
  )

  const returnableItems = useMemo(() => {
    if (!selectedInvoice) return []
    const priorCns = creditNotes.filter(
      (c) => c.status === 'ACTIVE' && c.invoiceId === selectedInvoice.id,
    )
    return selectedInvoice.items.map((item) => {
      const alreadyReturned = priorCns.reduce(
        (s, cn) =>
          s +
          cn.items
            .filter((ci) => ci.invoiceItemId === item.id)
            .reduce((is, ci) => is + ci.returnedQty, 0),
        0,
      )
      const remainingQty = Math.max(0, Number((item.quantity - alreadyReturned).toFixed(3)))
      return { item, remainingQty }
    })
  }, [selectedInvoice, creditNotes])

  const liveCnCalc = useMemo(() => {
    if (!selectedInvoice) return null
    const lines = returnableItems
      .map(({ item }) => ({
        id: item.id,
        invoiceItemId: item.id,
        productId: item.productId,
        description: item.description,
        hsnCode: item.hsnCode,
        returnedQty: Number(returnQtyMap[item.id]) || 0,
        unit: item.unit,
        ratePaise: item.ratePaise,
        gstRate: item.gstRate,
      }))
      .filter((l) => l.returnedQty > 0)
    return calculateCreditNoteTotal(lines, selectedInvoice.effectiveTaxMode, false)
  }, [selectedInvoice, returnableItems, returnQtyMap])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customerId || !selectedInvoice) {
      pushToast('error', 'Select a customer and an issued invoice.')
      return
    }
    const items = returnableItems
      .map(({ item }) => ({
        id: item.id,
        invoiceItemId: item.id,
        productId: item.productId,
        description: item.description,
        hsnCode: item.hsnCode,
        returnedQty: Number(returnQtyMap[item.id]) || 0,
        unit: item.unit,
        ratePaise: item.ratePaise,
        gstRate: item.gstRate,
      }))
      .filter((l) => l.returnedQty > 0)

    if (items.length === 0) {
      pushToast('error', 'Enter a returned quantity greater than zero.')
      return
    }

    try {
      await createCreditNote({
        customerId,
        invoiceId: selectedInvoice.id,
        date,
        reason,
        items,
      })
      setModalOpen(false)
      setReason('')
      setReturnQtyMap({})
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to create credit note.')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Credit Notes &amp; Sales Returns"
        subtitle="Issue GST credit notes for returned goods or commercial adjustments without altering issued invoices."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => navigate('/refunds')}>
              Switch to Customer Refunds
            </Button>
            <Button
              onClick={() => {
                if (!customerId && customers[0]) setCustomerId(customers[0].id)
                setModalOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Create Credit Note
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Credit Note No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Original Invoice</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Taxable</TableHead>
                <TableHead className="text-right">GST</TableHead>
                <TableHead className="text-right">Total Credit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {creditNotes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-10 text-center text-xs text-slate-400">
                    No credit notes issued yet.
                  </TableCell>
                </TableRow>
              ) : (
                [...creditNotes]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((cn) => (
                    <TableRow key={cn.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {cn.creditNoteNumber}
                      </TableCell>
                      <TableCell className="text-xs">{formatDateDDMMYYYY(cn.date)}</TableCell>
                      <TableCell className="font-medium text-xs">{cn.customerSnapshot.name}</TableCell>
                      <TableCell className="font-mono text-xs">{cn.invoiceNumber}</TableCell>
                      <TableCell className="text-xs text-slate-600">{cn.reason || '-'}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {formatINR(cn.taxableTotalPaise)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {formatINR(cn.totalGstPaise)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-xs">
                        {formatINR(cn.grandTotalPaise)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={cn.status} />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => generateCreditNotePdf(cn, 'download')}
                            title="Download Credit Note PDF"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => generateCreditNotePdf(cn, 'print')}
                            title="Print"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                          {cn.status === 'ACTIVE' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={async () => {
                                try {
                                  await cancelCreditNote(cn.id)
                                } catch (err) {
                                  pushToast(
                                    'error',
                                    err instanceof Error ? err.message : 'Unable to cancel.',
                                  )
                                }
                              }}
                              title="Cancel Credit Note"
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
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Create Credit Note / Sales Return</DialogTitle>
            <DialogDescription>
              Select an issued invoice and enter returned quantities. Original invoice stays intact.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label>Customer *</Label>
                <SelectField
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value)
                    setInvoiceId('')
                    setReturnQtyMap({})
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
                <Label>Original Invoice *</Label>
                <SelectField
                  value={invoiceId}
                  onChange={(e) => {
                    setInvoiceId(e.target.value)
                    setReturnQtyMap({})
                  }}
                  className="mt-1"
                >
                  <option value="">Select issued invoice...</option>
                  {customerInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} ({formatDateDDMMYYYY(inv.invoiceDate)})
                    </option>
                  ))}
                </SelectField>
              </div>
              <div>
                <Label>Credit Note Date *</Label>
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>

            {selectedInvoice && (
              <div className="space-y-3">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right">Invoiced</TableHead>
                      <TableHead className="text-right">Returnable</TableHead>
                      <TableHead className="text-right">Rate</TableHead>
                      <TableHead className="text-right w-32">Return Qty</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {returnableItems.map(({ item, remainingQty }) => (
                      <TableRow key={item.id}>
                        <TableCell className="text-xs font-medium">{item.description}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {formatQuantity(item.quantity)} {item.unit}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-amber-700">
                          {formatQuantity(remainingQty)} {item.unit}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {formatINR(item.ratePaise)}
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="0.001"
                            min="0"
                            max={remainingQty}
                            value={returnQtyMap[item.id] || ''}
                            onChange={(e) =>
                              setReturnQtyMap((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            className="h-7 text-right text-xs"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {liveCnCalc && liveCnCalc.grandTotalPaise > 0 && (
                  <div className="flex flex-wrap justify-end gap-6 rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                    <span>Taxable: {formatINR(liveCnCalc.taxableTotalPaise)}</span>
                    <span>GST Adjustment: {formatINR(liveCnCalc.totalGstPaise)}</span>
                    <span className="font-bold text-indigo-700">
                      Credit Note Total: {formatINR(liveCnCalc.grandTotalPaise)}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div>
              <Label>Reason for Credit Note *</Label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Damaged goods returned / rate difference"
                className="mt-1"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Generate Credit Note</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
