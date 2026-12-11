import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  BookOpen,
  ClipboardList,
  CreditCard,
  FilePlus2,
  IndianRupee,
  ReceiptIndianRupee,
  RotateCcw,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import {
  DateRangeFilterBar,
  resolveDatePresetRange,
  type DatePreset,
} from '@/components/common/DateRangeFilterBar'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { CustomerFormDialog } from '@/components/customers/CustomerFormDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { calculateDashboardMetrics } from '@/services/accounting/salesAndReportsCalculator'
import { LocalStorageAdapter } from '@/services/storage/LocalStorageAdapter'
import { useAppStore } from '@/store/useAppStore'
import { PAYMENT_MODES } from '@/types/accounting'
import { formatDateDDMMYYYY, formatINR, fromPaise } from '@/utils/formatters'

const MODE_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#64748b']

export function Dashboard() {
  const navigate = useNavigate()
  const settings = useAppStore((s) => s.settings)
  const customers = useAppStore((s) => s.customers)
  const invoices = useAppStore((s) => s.invoices)
  const payments = useAppStore((s) => s.payments)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const refunds = useAppStore((s) => s.refunds)

  const initialPrefs = useMemo(() => LocalStorageAdapter.getPreferences(), [])
  const [preset, setPreset] = useState<DatePreset>(initialPrefs.dashboardDatePreset)
  const [customFrom, setCustomFrom] = useState(initialPrefs.customFromDate ?? '')
  const [customTo, setCustomTo] = useState(initialPrefs.customToDate ?? '')
  const [customerModalOpen, setCustomerModalOpen] = useState(false)

  const range = useMemo(
    () => resolveDatePresetRange(preset, customFrom, customTo),
    [preset, customFrom, customTo],
  )

  const handlePresetChange = (nextPreset: DatePreset) => {
    setPreset(nextPreset)
    LocalStorageAdapter.savePreferences({ dashboardDatePreset: nextPreset })
  }

  const handleCustomRangeChange = (fromDate: string, toDate: string) => {
    setCustomFrom(fromDate)
    setCustomTo(toDate)
    LocalStorageAdapter.savePreferences({
      dashboardDatePreset: 'CUSTOM',
      customFromDate: fromDate,
      customToDate: toDate,
    })
  }

  const metrics = useMemo(
    () =>
      calculateDashboardMetrics({
        customers,
        invoices,
        payments,
        creditNotes,
        refunds,
        range,
      }),
    [customers, invoices, payments, creditNotes, refunds, range],
  )

  const monthlyChartData = useMemo(
    () =>
      metrics.monthlySeries.map((m) => ({
        month: m.monthLabel,
        sales: fromPaise(m.salesPaise),
        collections: fromPaise(m.collectionsPaise),
      })),
    [metrics.monthlySeries],
  )

  const topCustomersChartData = useMemo(
    () =>
      metrics.topCustomers
        .filter((c) => c.totalSalesPaise > 0)
        .map((c) => ({
          name: c.customerName.length > 16 ? `${c.customerName.slice(0, 14)}…` : c.customerName,
          sales: fromPaise(c.totalSalesPaise),
        })),
    [metrics.topCustomers],
  )

  const outstandingChartData = useMemo(
    () =>
      metrics.outstandingByCustomer.map((o) => ({
        name: o.customerName.length > 16 ? `${o.customerName.slice(0, 14)}…` : o.customerName,
        outstanding: fromPaise(o.outstandingPaise),
      })),
    [metrics.outstandingByCustomer],
  )

  const paymentModeData = useMemo(
    () =>
      PAYMENT_MODES.map((mode, idx) => ({
        name: mode,
        value: fromPaise(metrics.collectionsSummary.byMode[mode]),
        color: MODE_COLORS[idx % MODE_COLORS.length],
      })).filter((entry) => entry.value > 0),
    [metrics.collectionsSummary.byMode],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Business Dashboard"
        subtitle={`${settings.businessName} · Period: ${formatDateDDMMYYYY(range.fromDate)} to ${formatDateDDMMYYYY(range.toDate)}`}
        actions={
          <DateRangeFilterBar
            preset={preset}
            fromDate={range.fromDate}
            toDate={range.toDate}
            onPresetChange={handlePresetChange}
            onCustomRangeChange={handleCustomRangeChange}
          />
        }
      />

      {/* Quick Actions Strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
        <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Quick Actions:
        </span>
        <Button size="sm" onClick={() => navigate('/invoices/new')}>
          <FilePlus2 className="h-3.5 w-3.5" />
          Create Invoice
        </Button>
        <Button size="sm" variant="outline" onClick={() => setCustomerModalOpen(true)}>
          <UserPlus className="h-3.5 w-3.5" />
          Add Customer
        </Button>
        <Button size="sm" variant="outline" onClick={() => navigate('/orders')}>
          <ClipboardList className="h-3.5 w-3.5" />
          Create Order
        </Button>
        <Button size="sm" variant="outline" onClick={() => navigate('/payments')}>
          <CreditCard className="h-3.5 w-3.5" />
          Record Payment
        </Button>
        <Button size="sm" variant="outline" onClick={() => navigate('/refunds')}>
          <RotateCcw className="h-3.5 w-3.5" />
          Record Refund
        </Button>
        <Button size="sm" variant="outline" onClick={() => navigate('/statements')}>
          <BookOpen className="h-3.5 w-3.5" />
          Generate Statement
        </Button>
      </div>

      {/* 8 Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Total Sales (Period)</p>
              <TrendingUp className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
              {formatINR(metrics.cards.grossSalesPaise)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              Net Sales (after CN): {formatINR(metrics.cards.netSalesPaise)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Total Amount Received</p>
              <IndianRupee className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-emerald-700">
              {formatINR(metrics.cards.totalReceivedPaise)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {metrics.collectionsSummary.paymentCount} receipt(s) in period
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Total Outstanding Receivables</p>
              <Wallet className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-amber-700">
              {formatINR(metrics.cards.totalOutstandingPaise)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Cumulative Dr balance across customers
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Total GST Charged</p>
              <ReceiptIndianRupee className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
              {formatINR(metrics.cards.totalGstChargedPaise)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              Net GST (after CN): {formatINR(metrics.salesSummary.netGstPaise)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Active Customers</p>
              <Users className="h-4 w-4 text-slate-500" />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
              {metrics.cards.totalCustomers}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Total registered: {customers.length}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Active Invoices (Period)</p>
              <FilePlus2 className="h-4 w-4 text-slate-500" />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
              {metrics.cards.totalInvoices}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Excludes drafts &amp; cancelled</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Total Refunds Paid</p>
              <RotateCcw className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-rose-700">
              {formatINR(metrics.cards.totalRefundsPaise)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {metrics.collectionsSummary.refundCount} refund voucher(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Customer Advances &amp; Credits</p>
              <CreditCard className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-sky-700">
              {formatINR(metrics.cards.customerAdvancesPaise)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Unallocated advances &amp; CN credits</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts or Friendly Getting Started Card */}
      {invoices.length === 0 && payments.length === 0 ? (
        <Card className="border-indigo-200 bg-white">
          <CardHeader>
            <CardTitle className="text-base">Get Started with {settings.businessName}</CardTitle>
            <CardDescription>
              Follow these 3 quick steps to issue your first GST invoice and track customer
              ledgers.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <p className="text-xs font-bold text-indigo-700">Step 1 · Add Customer</p>
              <p className="text-xs text-slate-600">
                Save customer name, GSTIN (optional), address, and opening balance if any.
              </p>
              <Button size="sm" variant="outline" onClick={() => setCustomerModalOpen(true)}>
                <UserPlus className="h-3.5 w-3.5" />
                Add Customer ({customers.length})
              </Button>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <p className="text-xs font-bold text-indigo-700">Step 2 · Add Products</p>
              <p className="text-xs text-slate-600">
                Save product names, HSN codes, units, and rates for one-click invoice filling.
              </p>
              <Button size="sm" variant="outline" onClick={() => navigate('/products')}>
                Manage Products
              </Button>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
              <p className="text-xs font-bold text-indigo-700">Step 3 · Create GST Invoice</p>
              <p className="text-xs text-slate-600">
                Generate GST invoices automatically and download clean A4 PDFs immediately.
              </p>
              <Button size="sm" onClick={() => navigate('/invoices/new')}>
                <FilePlus2 className="h-3.5 w-3.5" />
                Create GST Invoice
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Sales</CardTitle>
            <CardDescription>Gross issued invoice value per month (₹)</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {monthlyChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No active sales in selected period
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <BarChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val) =>
                      `₹${Number(val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    }
                  />
                  <Bar dataKey="sales" name="Sales (₹)" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Payment Collections</CardTitle>
            <CardDescription>Receipts collected per month (₹)</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {monthlyChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No receipts in selected period
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <BarChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val) =>
                      `₹${Number(val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    }
                  />
                  <Bar
                    dataKey="collections"
                    name="Collections (₹)"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Outstanding Receivables</CardTitle>
            <CardDescription>Customer-wise receivable balance due</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {outstandingChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No outstanding customer receivables
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <BarChart data={outstandingChartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <Tooltip
                    formatter={(val) =>
                      `₹${Number(val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    }
                  />
                  <Bar
                    dataKey="outstanding"
                    name="Outstanding (₹)"
                    fill="#f59e0b"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Customers by Sales</CardTitle>
            <CardDescription>Highest gross sales in selected period</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {topCustomersChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No customer sales in selected period
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <BarChart data={topCustomersChartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <Tooltip
                    formatter={(val) =>
                      `₹${Number(val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    }
                  />
                  <Bar dataKey="sales" name="Sales (₹)" fill="#0ea5e9" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment Mode Distribution</CardTitle>
            <CardDescription>Breakdown of collections by mode</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {paymentModeData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No payment receipts in selected period
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <PieChart>
                  <Pie
                    data={paymentModeData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {paymentModeData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) =>
                      `₹${Number(val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity Table */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Transactions</CardTitle>
          <CardDescription>Latest invoices, receipts, credit notes, and refunds in range</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Transaction Type</TableHead>
                <TableHead>Reference No.</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.recentActivity.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-slate-400">
                    No transactions recorded in this date range.
                  </TableCell>
                </TableRow>
              ) : (
                metrics.recentActivity.map((item) => (
                  <TableRow
                    key={`${item.transactionType}_${item.id}`}
                    className="cursor-pointer"
                    onClick={() => navigate(`/customers/${item.customerId}`)}
                  >
                    <TableCell className="text-xs whitespace-nowrap">
                      {formatDateDDMMYYYY(item.date)}
                    </TableCell>
                    <TableCell className="font-medium">{item.customerName}</TableCell>
                    <TableCell className="text-xs text-slate-600">{item.transactionType}</TableCell>
                    <TableCell className="font-mono text-xs">{item.referenceNumber}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatINR(item.amountPaise)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={item.status} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
        </>
      )}

      <CustomerFormDialog open={customerModalOpen} onOpenChange={setCustomerModalOpen} />
    </div>
  )
}
