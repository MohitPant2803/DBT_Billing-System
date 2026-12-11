import { useMemo, useState } from 'react'
import { ArrowUpDown, Download, FileSpreadsheet, Info } from 'lucide-react'
import {
  DateRangeFilterBar,
  resolveDatePresetRange,
  type DatePreset,
} from '@/components/common/DateRangeFilterBar'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { generateAllBusinessTransactions } from '@/services/accounting/ledgerCalculator'
import { calculateOutstanding } from '@/services/accounting/outstandingCalculator'
import {
  calculateBusinessSales,
  calculateCustomerSalesReport,
  calculateMonthlyReport,
  calculatePaymentCollectionReport,
} from '@/services/accounting/salesAndReportsCalculator'
import {
  generateBusinessTransactionsPdf,
  generateGstSummaryPdf,
  generateMonthlyReportPdf,
  generateOutstandingReportPdf,
  generatePaymentCollectionReportPdf,
  generateSalesReportPdf,
} from '@/services/pdf/reportPdf'
import { useAppStore } from '@/store/useAppStore'
import { PAYMENT_MODES } from '@/types/accounting'
import {
  downloadCSV,
  formatBalanceWithType,
  formatDateDDMMYYYY,
  formatDateLedger,
  formatINR,
  fromPaise,
} from '@/utils/formatters'

export function Reports() {
  const settings = useAppStore((s) => s.settings)
  const customers = useAppStore((s) => s.customers)
  const invoices = useAppStore((s) => s.invoices)
  const payments = useAppStore((s) => s.payments)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const refunds = useAppStore((s) => s.refunds)

  const [preset, setPreset] = useState<DatePreset>('THIS_FY')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [outstandingSortDesc, setOutstandingSortDesc] = useState(true)

  const range = useMemo(
    () => resolveDatePresetRange(preset, customFrom, customTo),
    [preset, customFrom, customTo],
  )

  const customerBalances = useMemo(
    () => calculateOutstanding(customers, invoices, payments, creditNotes, refunds),
    [customers, invoices, payments, creditNotes, refunds],
  )

  const outstandingRows = useMemo(() => {
    return [...customers]
      .map((c) => ({ customer: c, summary: customerBalances.get(c.id)! }))
      .sort((a, b) =>
        outstandingSortDesc
          ? b.summary.outstandingPayablePaise - a.summary.outstandingPayablePaise
          : a.summary.outstandingPayablePaise - b.summary.outstandingPayablePaise,
      )
  }, [customers, customerBalances, outstandingSortDesc])

  const salesSummary = useMemo(
    () => calculateBusinessSales(invoices, creditNotes, range),
    [invoices, creditNotes, range],
  )

  const collectionSummary = useMemo(
    () => calculatePaymentCollectionReport(payments, refunds, range),
    [payments, refunds, range],
  )

  const customerSalesRanking = useMemo(
    () => calculateCustomerSalesReport(customers, invoices, payments, creditNotes, refunds, range),
    [customers, invoices, payments, creditNotes, refunds, range],
  )

  const businessTransactions = useMemo(
    () => generateAllBusinessTransactions(customers, invoices, payments, creditNotes, refunds, range),
    [customers, invoices, payments, creditNotes, refunds, range],
  )

  const monthlyRows = useMemo(
    () => calculateMonthlyReport(invoices, payments, creditNotes, refunds, range),
    [invoices, payments, creditNotes, refunds, range],
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title="Business Reports &amp; Statements"
        subtitle={`${settings.businessName} · Filtered Range: ${formatDateDDMMYYYY(range.fromDate)} to ${formatDateDDMMYYYY(range.toDate)}`}
        actions={
          <DateRangeFilterBar
            preset={preset}
            fromDate={range.fromDate}
            toDate={range.toDate}
            onPresetChange={setPreset}
            onCustomRangeChange={(f, t) => {
              setCustomFrom(f)
              setCustomTo(t)
            }}
          />
        }
      />

      <Tabs defaultValue="outstanding">
        <TabsList>
          <TabsTrigger value="outstanding">All-Customer Outstanding</TabsTrigger>
          <TabsTrigger value="sales">Business Sales</TabsTrigger>
          <TabsTrigger value="collections">Payment Collections</TabsTrigger>
          <TabsTrigger value="customer-sales">Customer-Wise Sales</TabsTrigger>
          <TabsTrigger value="transactions">All Transactions</TabsTrigger>
          <TabsTrigger value="gst">GST Summary</TabsTrigger>
          <TabsTrigger value="monthly">Monthly Report</TabsTrigger>
        </TabsList>

        {/* A. ALL CUSTOMER OUTSTANDING REPORT */}
        <TabsContent value="outstanding">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>All-Customer Outstanding Report</CardTitle>
                <CardDescription>
                  Consolidated customer-wise receivables, advances, and last payment dates
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setOutstandingSortDesc((v) => !v)}
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  Sort Outstanding
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadCSV(
                      'All_Customer_Outstanding.csv',
                      [
                        'Customer Name',
                        'Total Sales',
                        'Payments Received',
                        'Credit Notes',
                        'Refunds',
                        'Outstanding Balance',
                        'Customer Advance',
                        'Last Payment Date',
                      ],
                      outstandingRows.map(({ customer, summary }) => [
                        customer.name,
                        fromPaise(summary.totalSalesPaise).toFixed(2),
                        fromPaise(summary.totalPaymentsReceivedPaise).toFixed(2),
                        fromPaise(summary.totalCreditNotesPaise).toFixed(2),
                        fromPaise(summary.totalRefundsPaise).toFixed(2),
                        fromPaise(summary.outstandingPayablePaise).toFixed(2),
                        fromPaise(summary.availableAdvanceAndCreditPaise).toFixed(2),
                        summary.lastPaymentDate ? formatDateDDMMYYYY(summary.lastPaymentDate) : '-',
                      ]),
                    )
                  }
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  CSV
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    generateOutstandingReportPdf(customers, customerBalances, settings, 'download')
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer Name</TableHead>
                    <TableHead className="text-right">Total Sales</TableHead>
                    <TableHead className="text-right">Payments Received</TableHead>
                    <TableHead className="text-right">Credit Notes</TableHead>
                    <TableHead className="text-right">Refunds</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                    <TableHead className="text-right">Customer Advance</TableHead>
                    <TableHead>Last Payment</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {outstandingRows.map(({ customer, summary }) => (
                    <TableRow key={customer.id}>
                      <TableCell className="font-semibold text-xs">{customer.name}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {formatINR(summary.totalSalesPaise)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-emerald-700">
                        {formatINR(summary.totalPaymentsReceivedPaise)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {formatINR(summary.totalCreditNotesPaise)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-rose-700">
                        {formatINR(summary.totalRefundsPaise)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-bold tabular-nums text-amber-700">
                        {formatINR(summary.outstandingPayablePaise)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums text-sky-700">
                        {formatINR(summary.availableAdvanceAndCreditPaise)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {summary.lastPaymentDate ? formatDateDDMMYYYY(summary.lastPaymentDate) : '-'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* B. BUSINESS SALES REPORT */}
        <TabsContent value="sales">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Business Sales Report</CardTitle>
                <CardDescription>Gross invoice sales, taxes, credit notes, and net sales</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadCSV(
                      `Sales_Report_${range.fromDate}_to_${range.toDate}.csv`,
                      ['Metric', 'Amount (INR)'],
                      [
                        ['Active Invoices', salesSummary.invoiceCount],
                        ['Total Taxable Amount', fromPaise(salesSummary.totalTaxablePaise).toFixed(2)],
                        ['CGST', fromPaise(salesSummary.cgstPaise).toFixed(2)],
                        ['SGST', fromPaise(salesSummary.sgstPaise).toFixed(2)],
                        ['IGST', fromPaise(salesSummary.igstPaise).toFixed(2)],
                        ['Gross Invoice Value', fromPaise(salesSummary.grossSalesPaise).toFixed(2)],
                        ['Credit Notes', fromPaise(salesSummary.creditNotesTotalPaise).toFixed(2)],
                        ['Net Sales', fromPaise(salesSummary.netSalesPaise).toFixed(2)],
                      ],
                    )
                  }
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  CSV
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    generateSalesReportPdf(
                      salesSummary,
                      customerSalesRanking,
                      range.fromDate,
                      range.toDate,
                      settings,
                      'download',
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sales Component</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>Issued Invoices Count (Excludes Drafts &amp; Cancelled)</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {salesSummary.invoiceCount}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Total Taxable Value</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.totalTaxablePaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>CGST Charged</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.cgstPaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>SGST Charged</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.sgstPaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>IGST Charged</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.igstPaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-slate-50 font-semibold">
                    <TableCell>Total Invoice Value (Gross Sales)</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.grossSalesPaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Less: Credit Notes Issued ({salesSummary.creditNoteCount})</TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatINR(salesSummary.creditNotesTotalPaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-indigo-50/70 font-bold text-indigo-900">
                    <TableCell>Net Sales</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.netSalesPaise)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* C. PAYMENT COLLECTION REPORT */}
        <TabsContent value="collections">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Payment Collection Report</CardTitle>
                <CardDescription>Collections by payment mode, refunds paid, and net movement</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadCSV(
                      `Payment_Collections_${range.fromDate}_to_${range.toDate}.csv`,
                      ['Payment Mode / Summary', 'Amount (INR)'],
                      [
                        ...PAYMENT_MODES.map((m) => [m, fromPaise(collectionSummary.byMode[m]).toFixed(2)]),
                        ['Total Collections', fromPaise(collectionSummary.totalCollectionsPaise).toFixed(2)],
                        ['Refunds Paid', fromPaise(collectionSummary.totalRefundsPaise).toFixed(2)],
                        ['Net Cash/Bank Movement', fromPaise(collectionSummary.netMovementPaise).toFixed(2)],
                      ],
                    )
                  }
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  CSV
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    generatePaymentCollectionReportPdf(
                      collectionSummary,
                      range.fromDate,
                      range.toDate,
                      settings,
                      'download',
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mode / Line Item</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PAYMENT_MODES.map((mode) => (
                    <TableRow key={mode}>
                      <TableCell className="font-medium text-xs">{mode} Received</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {formatINR(collectionSummary.byMode[mode])}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-slate-50 font-semibold">
                    <TableCell>Total Collections ({collectionSummary.paymentCount} receipts)</TableCell>
                    <TableCell className="text-right tabular-nums text-emerald-700">
                      {formatINR(collectionSummary.totalCollectionsPaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Less: Refunds Paid ({collectionSummary.refundCount} refunds)</TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatINR(collectionSummary.totalRefundsPaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-indigo-50/70 font-bold text-indigo-900">
                    <TableCell>Net Cash / Bank Movement</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(collectionSummary.netMovementPaise)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* D. CUSTOMER-WISE SALES REPORT */}
        <TabsContent value="customer-sales">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Customer-Wise Sales Ranking</CardTitle>
                <CardDescription>Ranked by gross sales within the selected date range</CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadCSV(
                    `Customer_Sales_${range.fromDate}_to_${range.toDate}.csv`,
                    ['Customer', 'Invoices', 'Total Sales', 'Received', 'Current Outstanding', 'Avg Invoice'],
                    customerSalesRanking.map((r) => [
                      r.customerName,
                      r.invoiceCount,
                      fromPaise(r.totalSalesPaise).toFixed(2),
                      fromPaise(r.amountReceivedPaise).toFixed(2),
                      fromPaise(r.outstandingPaise).toFixed(2),
                      fromPaise(r.averageInvoiceValuePaise).toFixed(2),
                    ]),
                  )
                }
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rank</TableHead>
                    <TableHead>Customer Name</TableHead>
                    <TableHead className="text-right">Invoices</TableHead>
                    <TableHead className="text-right">Total Sales</TableHead>
                    <TableHead className="text-right">Amount Received</TableHead>
                    <TableHead className="text-right">Current Outstanding</TableHead>
                    <TableHead className="text-right">Avg. Invoice Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customerSalesRanking.map((row, idx) => (
                    <TableRow key={row.customerId}>
                      <TableCell className="text-xs font-semibold text-slate-500">#{idx + 1}</TableCell>
                      <TableCell className="font-semibold text-xs">{row.customerName}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">{row.invoiceCount}</TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums">
                        {formatINR(row.totalSalesPaise)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-emerald-700">
                        {formatINR(row.amountReceivedPaise)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-amber-700">
                        {formatINR(row.outstandingPaise)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {formatINR(row.averageInvoiceValuePaise)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* E. COMPLETE BUSINESS TRANSACTION REPORT */}
        <TabsContent value="transactions">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Complete Business Transaction Report</CardTitle>
                <CardDescription>
                  Chronological register across all customers (displaying each customer&apos;s own
                  running balance)
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadCSV(
                      `Business_Transactions_${range.fromDate}_to_${range.toDate}.csv`,
                      ['Date', 'Customer', 'Particulars', 'Vch Type', 'Vch No', 'Debit', 'Credit', 'Customer Balance'],
                      businessTransactions.map((e) => [
                        formatDateDDMMYYYY(e.date),
                        e.customerName,
                        e.particulars,
                        e.voucherType,
                        e.voucherNumber,
                        fromPaise(e.debitPaise).toFixed(2),
                        fromPaise(e.creditPaise).toFixed(2),
                        formatBalanceWithType(e.runningBalancePaise),
                      ]),
                    )
                  }
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  CSV
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    generateBusinessTransactionsPdf(
                      businessTransactions,
                      range.fromDate,
                      range.toDate,
                      settings,
                      'download',
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Particulars</TableHead>
                    <TableHead>Vch Type</TableHead>
                    <TableHead>Vch No.</TableHead>
                    <TableHead className="text-right">Debit</TableHead>
                    <TableHead className="text-right">Credit</TableHead>
                    <TableHead className="text-right">Cust. Running Bal.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {businessTransactions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-8 text-center text-xs text-slate-400">
                        No transactions in selected date range.
                      </TableCell>
                    </TableRow>
                  ) : (
                    businessTransactions.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDateLedger(entry.date)}
                        </TableCell>
                        <TableCell className="text-xs font-semibold">{entry.customerName}</TableCell>
                        <TableCell className="text-xs">{entry.particulars}</TableCell>
                        <TableCell className="text-xs text-slate-600">{entry.voucherType}</TableCell>
                        <TableCell className="font-mono text-xs">{entry.voucherNumber}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {entry.debitPaise > 0 ? formatINR(entry.debitPaise) : '-'}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-emerald-700">
                          {entry.creditPaise > 0 ? formatINR(entry.creditPaise) : '-'}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {formatBalanceWithType(entry.runningBalancePaise)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* F. GST SUMMARY REPORT */}
        <TabsContent value="gst">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Internal GST Summary Report</CardTitle>
                <CardDescription>GST charged on sales net of credit note tax reversals</CardDescription>
              </div>
              <Button
                size="sm"
                onClick={() =>
                  generateGstSummaryPdf(
                    salesSummary,
                    range.fromDate,
                    range.toDate,
                    settings,
                    'download',
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                Download GST PDF
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <Info className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" />
                <span>
                  Internal tax reporting module: this reflects GST charged on issued invoices net of
                  credit note reversals, and does not represent GST portal challan payments or ITC
                  claims.
                </span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tax Component</TableHead>
                    <TableHead className="text-right">Charged on Invoices</TableHead>
                    <TableHead className="text-right">Credit Note Reversals</TableHead>
                    <TableHead className="text-right">Net Tax Summary</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">Taxable Sales</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.totalTaxablePaise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatINR(salesSummary.creditNotesTaxablePaise)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatINR(salesSummary.netTaxablePaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>CGST</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.cgstPaise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatINR(salesSummary.creditNoteCgstPaise)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatINR(salesSummary.netCgstPaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>SGST</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.sgstPaise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatINR(salesSummary.creditNoteSgstPaise)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatINR(salesSummary.netSgstPaise)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>IGST</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.igstPaise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatINR(salesSummary.creditNoteIgstPaise)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatINR(salesSummary.netIgstPaise)}
                    </TableCell>
                  </TableRow>
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Total GST Charged</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatINR(salesSummary.totalGstPaise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-rose-700">
                      -{formatINR(salesSummary.creditNoteGstPaise)}
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums text-indigo-700">
                      {formatINR(salesSummary.netGstPaise)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* G. MONTHLY REPORT */}
        <TabsContent value="monthly">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Monthly Financial Report</CardTitle>
                <CardDescription>Month-by-month sales, collections, credit notes, refunds, and GST</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadCSV(
                      `Monthly_Report_${range.fromDate}_to_${range.toDate}.csv`,
                      ['Month', 'Gross Sales', 'Collections', 'Credit Notes', 'Refunds', 'GST Charged', 'Net Sales'],
                      monthlyRows.map((m) => [
                        m.monthLabel,
                        fromPaise(m.salesPaise).toFixed(2),
                        fromPaise(m.collectionsPaise).toFixed(2),
                        fromPaise(m.creditNotesPaise).toFixed(2),
                        fromPaise(m.refundsPaise).toFixed(2),
                        fromPaise(m.gstChargedPaise).toFixed(2),
                        fromPaise(m.netSalesPaise).toFixed(2),
                      ]),
                    )
                  }
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  CSV
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    generateMonthlyReportPdf(
                      monthlyRows,
                      range.fromDate,
                      range.toDate,
                      settings,
                      'download',
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead className="text-right">Gross Sales</TableHead>
                    <TableHead className="text-right">Collections</TableHead>
                    <TableHead className="text-right">Credit Notes</TableHead>
                    <TableHead className="text-right">Refunds</TableHead>
                    <TableHead className="text-right">GST Charged</TableHead>
                    <TableHead className="text-right">Net Sales</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlyRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-xs text-slate-400">
                        No monthly activity in selected period.
                      </TableCell>
                    </TableRow>
                  ) : (
                    monthlyRows.map((m) => (
                      <TableRow key={m.monthKey}>
                        <TableCell className="font-semibold text-xs">{m.monthLabel}</TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {formatINR(m.salesPaise)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-emerald-700">
                          {formatINR(m.collectionsPaise)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {formatINR(m.creditNotesPaise)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-rose-700">
                          {formatINR(m.refundsPaise)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {formatINR(m.gstChargedPaise)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold tabular-nums text-indigo-700">
                          {formatINR(m.netSalesPaise)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
