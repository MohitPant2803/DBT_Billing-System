import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  ClipboardList,
  CreditCard,
  Download,
  Edit3,
  FilePlus2,
  RotateCcw,
} from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { CustomerFormDialog } from '@/components/customers/CustomerFormDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { generateLedgerEntries } from '@/services/accounting/ledgerCalculator'
import {
  calculateCustomerBalance,
  calculateInvoiceSettlements,
} from '@/services/accounting/outstandingCalculator'
import { generateCustomerStatementPdf } from '@/services/pdf/statementPdf'
import { useAppStore } from '@/store/useAppStore'
import {
  downloadCSV,
  formatBalanceWithType,
  formatDateDDMMYYYY,
  formatDateLedger,
  formatINR,
  fromPaise,
  todayISO,
} from '@/utils/formatters'

export function CustomerDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const settings = useAppStore((s) => s.settings)
  const customers = useAppStore((s) => s.customers)
  const orders = useAppStore((s) => s.orders)
  const invoices = useAppStore((s) => s.invoices)
  const payments = useAppStore((s) => s.payments)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const refunds = useAppStore((s) => s.refunds)

  const customer = customers.find((c) => c.id === id)
  const [editOpen, setEditOpen] = useState(false)
  const [stmtFrom, setStmtFrom] = useState(customer?.openingBalanceDate || '2026-03-14')
  const [stmtTo, setStmtTo] = useState(todayISO())

  const summary = useMemo(
    () =>
      customer
        ? calculateCustomerBalance(customer, invoices, payments, creditNotes, refunds)
        : undefined,
    [customer, invoices, payments, creditNotes, refunds],
  )

  const custOrders = useMemo(
    () => orders.filter((o) => o.customerId === id).sort((a, b) => b.orderDate.localeCompare(a.orderDate)),
    [orders, id],
  )
  const custInvoices = useMemo(
    () =>
      invoices
        .filter((i) => i.customerId === id)
        .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)),
    [invoices, id],
  )
  const custPayments = useMemo(
    () => payments.filter((p) => p.customerId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [payments, id],
  )
  const custCreditNotes = useMemo(
    () =>
      creditNotes.filter((c) => c.customerId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [creditNotes, id],
  )
  const custRefunds = useMemo(
    () => refunds.filter((r) => r.customerId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [refunds, id],
  )

  const settlements = useMemo(
    () => calculateInvoiceSettlements(custInvoices, custPayments, custCreditNotes),
    [custInvoices, custPayments, custCreditNotes],
  )

  const statement = useMemo(() => {
    if (!customer) return undefined
    return generateLedgerEntries(customer, invoices, payments, creditNotes, refunds, {
      fromDate: stmtFrom,
      toDate: stmtTo,
    })
  }, [customer, invoices, payments, creditNotes, refunds, stmtFrom, stmtTo])

  if (!customer || !summary) {
    return (
      <div className="space-y-4">
        <Button variant="outline" onClick={() => navigate('/customers')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Button>
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500">
            Customer not found.
          </CardContent>
        </Card>
      </div>
    )
  }

  const handleExportCsv = () => {
    if (!statement) return
    const headers = ['Date', 'Particulars', 'Voucher Type', 'Voucher No', 'Debit (INR)', 'Credit (INR)', 'Balance']
    const rows = [
      [
        formatDateDDMMYYYY(statement.fromDate),
        'Opening Balance',
        '-',
        '-',
        statement.openingSignedPaise > 0 ? fromPaise(statement.openingBalancePaise).toFixed(2) : '0.00',
        statement.openingSignedPaise < 0 ? fromPaise(statement.openingBalancePaise).toFixed(2) : '0.00',
        formatBalanceWithType(statement.openingSignedPaise),
      ],
      ...statement.entries.map((e) => [
        formatDateDDMMYYYY(e.date),
        e.particulars,
        e.voucherType,
        e.voucherNumber,
        fromPaise(e.debitPaise).toFixed(2),
        fromPaise(e.creditPaise).toFixed(2),
        formatBalanceWithType(e.runningBalancePaise),
      ]),
    ]
    downloadCSV(`Ledger_${customer.name.replace(/\s+/g, '_')}.csv`, headers, rows)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/customers')}>
          <ArrowLeft className="h-4 w-4" />
          Customers
        </Button>
      </div>

      <PageHeader
        title={customer.name}
        subtitle={`GSTIN: ${customer.gstin || 'Unregistered'} · ${[customer.billingAddress, customer.city, customer.state, customer.pinCode].filter(Boolean).join(', ')}`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/orders?customerId=${customer.id}`)}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Create Order
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/payments?customerId=${customer.id}`)}
            >
              <CreditCard className="h-3.5 w-3.5" />
              Record Payment
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/refunds?customerId=${customer.id}`)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Record Refund
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/statements?customerId=${customer.id}`)}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Statement
            </Button>
            <Button size="sm" onClick={() => navigate(`/invoices/new?customerId=${customer.id}`)}>
              <FilePlus2 className="h-3.5 w-3.5" />
              Create Invoice
            </Button>
          </>
        }
      />

      {/* Top Financial KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] font-medium text-slate-500">Total Sales</p>
            <p className="mt-1 text-sm font-bold tabular-nums">{formatINR(summary.totalSalesPaise)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] font-medium text-slate-500">Amount Received</p>
            <p className="mt-1 text-sm font-bold tabular-nums text-emerald-700">
              {formatINR(summary.totalPaymentsReceivedPaise)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] font-medium text-slate-500">Outstanding Balance</p>
            <p className="mt-1 text-sm font-bold tabular-nums text-amber-700">
              {formatINR(summary.outstandingPayablePaise)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] font-medium text-slate-500">Credit Notes</p>
            <p className="mt-1 text-sm font-bold tabular-nums">
              {formatINR(summary.totalCreditNotesPaise)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] font-medium text-slate-500">Total Refunds</p>
            <p className="mt-1 text-sm font-bold tabular-nums text-rose-700">
              {formatINR(summary.totalRefundsPaise)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] font-medium text-slate-500">Customer Advance</p>
            <p className="mt-1 text-sm font-bold tabular-nums text-sky-700">
              {formatINR(summary.availableAdvanceAndCreditPaise)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] font-medium text-slate-500">Last Transaction</p>
            <p className="mt-1 text-sm font-bold">
              {summary.lastTransactionDate ? formatDateDDMMYYYY(summary.lastTransactionDate) : '-'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 8 Detail Tabs */}
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="orders">Orders ({custOrders.length})</TabsTrigger>
          <TabsTrigger value="invoices">Invoices ({custInvoices.length})</TabsTrigger>
          <TabsTrigger value="payments">Payments ({custPayments.length})</TabsTrigger>
          <TabsTrigger value="credit-notes">Credit Notes ({custCreditNotes.length})</TabsTrigger>
          <TabsTrigger value="refunds">Refunds ({custRefunds.length})</TabsTrigger>
          <TabsTrigger value="ledger">Ledger</TabsTrigger>
          <TabsTrigger value="statements">Statements</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Customer Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">Status</span>
                  <StatusBadge status={customer.isActive ? 'ACTIVE' : 'INACTIVE'} />
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">GSTIN</span>
                  <span className="font-mono font-medium">{customer.gstin || 'Unregistered'}</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">State / Code</span>
                  <span>{customer.state} ({customer.stateCode})</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">Contact Person</span>
                  <span>{customer.contactPerson || '-'}</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">Phone / Email</span>
                  <span>{[customer.phone, customer.email].filter(Boolean).join(' · ') || '-'}</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-500">Payment Terms</span>
                  <span>{customer.paymentTermsDays} days</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Opening Balance ({formatDateDDMMYYYY(customer.openingBalanceDate)})</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(customer.openingBalancePaise)} {customer.openingBalanceType}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Billing &amp; Shipping Addresses</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-700">Billing Address</p>
                  <p className="mt-1 text-slate-600">
                    {customer.billingAddress}
                    <br />
                    {[customer.city, customer.state, customer.pinCode].filter(Boolean).join(', ')}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-700">Shipping Address</p>
                  <p className="mt-1 text-slate-600">
                    {customer.shippingAddress || customer.billingAddress}
                    <br />
                    {[customer.city, customer.state, customer.pinCode].filter(Boolean).join(', ')}
                  </p>
                </div>
                {customer.notes && (
                  <div>
                    <p className="font-semibold text-slate-700">Notes</p>
                    <p className="mt-1 text-slate-600">{customer.notes}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="orders">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order No.</TableHead>
                    <TableHead>Order Date</TableHead>
                    <TableHead>Expected Delivery</TableHead>
                    <TableHead className="text-right">Items</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {custOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-xs text-slate-400">
                        No orders for this customer yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    custOrders.map((o) => (
                      <TableRow key={o.id}>
                        <TableCell className="font-mono text-xs font-semibold">{o.orderNumber}</TableCell>
                        <TableCell className="text-xs">{formatDateDDMMYYYY(o.orderDate)}</TableCell>
                        <TableCell className="text-xs">{formatDateDDMMYYYY(o.expectedDeliveryDate)}</TableCell>
                        <TableCell className="text-right text-xs">{o.items.length}</TableCell>
                        <TableCell><StatusBadge status={o.status} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="invoices">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice No.</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Grand Total</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {custInvoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-xs text-slate-400">
                        No invoices found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    custInvoices.map((inv) => {
                      const info = settlements.get(inv.id)
                      return (
                        <TableRow key={inv.id}>
                          <TableCell className="font-mono text-xs font-semibold">
                            {inv.invoiceNumber}
                          </TableCell>
                          <TableCell className="text-xs">{formatDateDDMMYYYY(inv.invoiceDate)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatINR(inv.grandTotalPaise)}</TableCell>
                          <TableCell className="text-right tabular-nums text-emerald-700">
                            {formatINR(info?.effectivePaidPaise ?? 0)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-amber-700">
                            {formatINR(info?.outstandingPaise ?? 0)}
                          </TableCell>
                          <TableCell><StatusBadge status={info?.derivedStatus ?? inv.baseStatus} /></TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Receipt No.</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Mode / Account</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {custPayments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-xs text-slate-400">
                        No payment receipts recorded.
                      </TableCell>
                    </TableRow>
                  ) : (
                    custPayments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono text-xs font-semibold">{p.receiptNumber}</TableCell>
                        <TableCell className="text-xs">{formatDateDDMMYYYY(p.date)}</TableCell>
                        <TableCell className="text-xs">{p.mode} · {p.accountName || '-'}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                          {formatINR(p.amountPaise)}
                        </TableCell>
                        <TableCell><StatusBadge status={p.status} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="credit-notes">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Credit Note No.</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Against Invoice</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {custCreditNotes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-xs text-slate-400">
                        No credit notes issued.
                      </TableCell>
                    </TableRow>
                  ) : (
                    custCreditNotes.map((cn) => (
                      <TableRow key={cn.id}>
                        <TableCell className="font-mono text-xs font-semibold">{cn.creditNoteNumber}</TableCell>
                        <TableCell className="text-xs">{formatDateDDMMYYYY(cn.date)}</TableCell>
                        <TableCell className="font-mono text-xs">{cn.invoiceNumber}</TableCell>
                        <TableCell className="text-xs">{cn.reason || '-'}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatINR(cn.grandTotalPaise)}</TableCell>
                        <TableCell><StatusBadge status={cn.status} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="refunds">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Refund No.</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Type / Source</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {custRefunds.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-xs text-slate-400">
                        No refunds issued.
                      </TableCell>
                    </TableRow>
                  ) : (
                    custRefunds.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono text-xs font-semibold">{r.refundNumber}</TableCell>
                        <TableCell className="text-xs">{formatDateDDMMYYYY(r.date)}</TableCell>
                        <TableCell className="text-xs">{r.refundSource.replace(/_/g, ' ')}</TableCell>
                        <TableCell className="text-xs">{r.mode}</TableCell>
                        <TableCell className="text-right tabular-nums text-rose-700">
                          {formatINR(r.amountPaise)}
                        </TableCell>
                        <TableCell><StatusBadge status={r.status} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger">
          {statement && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Running Customer Ledger</CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="date"
                    value={stmtFrom}
                    onChange={(e) => setStmtFrom(e.target.value)}
                    className="h-8 w-36 text-xs"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <Input
                    type="date"
                    value={stmtTo}
                    onChange={(e) => setStmtTo(e.target.value)}
                    className="h-8 w-36 text-xs"
                  />
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Particulars</TableHead>
                      <TableHead>Vch Type</TableHead>
                      <TableHead>Vch No.</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow className="bg-slate-50 font-semibold">
                      <TableCell className="text-xs">{formatDateLedger(statement.fromDate)}</TableCell>
                      <TableCell className="text-xs">Opening Balance</TableCell>
                      <TableCell className="text-xs">-</TableCell>
                      <TableCell className="text-xs">-</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {statement.openingSignedPaise > 0 ? formatINR(statement.openingBalancePaise) : '-'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {statement.openingSignedPaise < 0 ? formatINR(statement.openingBalancePaise) : '-'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {formatBalanceWithType(statement.openingSignedPaise)}
                      </TableCell>
                    </TableRow>
                    {statement.entries.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="text-xs whitespace-nowrap">{formatDateLedger(entry.date)}</TableCell>
                        <TableCell className="text-xs">{entry.particulars}</TableCell>
                        <TableCell className="text-xs">{entry.voucherType}</TableCell>
                        <TableCell className="font-mono text-xs">{entry.voucherNumber}</TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          {entry.debitPaise > 0 ? formatINR(entry.debitPaise) : '-'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs text-emerald-700">
                          {entry.creditPaise > 0 ? formatINR(entry.creditPaise) : '-'}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-xs">
                          {formatBalanceWithType(entry.runningBalancePaise)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="statements">
          {statement && (
            <Card>
              <CardHeader>
                <CardTitle>Generate &amp; Export Statement</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Input
                    type="date"
                    value={stmtFrom}
                    onChange={(e) => setStmtFrom(e.target.value)}
                    className="w-40"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <Input
                    type="date"
                    value={stmtTo}
                    onChange={(e) => setStmtTo(e.target.value)}
                    className="w-40"
                  />
                  <Button onClick={() => generateCustomerStatementPdf(statement, settings, 'download')}>
                    <Download className="h-4 w-4" />
                    Download Statement PDF
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => generateCustomerStatementPdf(statement, settings, 'print')}
                  >
                    Print Statement
                  </Button>
                  <Button variant="outline" onClick={handleExportCsv}>
                    Export CSV
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4 text-xs">
                  <div>
                    <p className="text-slate-500">Opening Balance</p>
                    <p className="mt-1 font-bold tabular-nums">
                      {formatBalanceWithType(statement.openingSignedPaise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Total Debit</p>
                    <p className="mt-1 font-bold tabular-nums">{formatINR(statement.totalDebitPaise)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Total Credit</p>
                    <p className="mt-1 font-bold tabular-nums text-emerald-700">
                      {formatINR(statement.totalCreditPaise)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Closing Balance</p>
                    <p className="mt-1 font-bold tabular-nums text-indigo-700">
                      {formatBalanceWithType(statement.closingSignedPaise)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <CustomerFormDialog open={editOpen} onOpenChange={setEditOpen} customer={customer} />
    </div>
  )
}
