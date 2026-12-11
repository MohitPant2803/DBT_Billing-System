import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, FileSpreadsheet, Printer } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectField } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  generateLedgerEntries,
  type LedgerFilterType,
} from '@/services/accounting/ledgerCalculator'
import { generateCustomerStatementPdf } from '@/services/pdf/statementPdf'
import { useAppStore } from '@/store/useAppStore'
import {
  downloadCSV,
  formatBalanceWithType,
  formatDateDDMMYYYY,
  formatDateLedger,
  formatINR,
  fromPaise,
  getCurrentFinancialYearRange,
  getFinancialYearRange,
  todayISO,
} from '@/utils/formatters'

export function Statements() {
  const [searchParams] = useSearchParams()
  const preCustomerId = searchParams.get('customerId') || ''

  const settings = useAppStore((s) => s.settings)
  const customers = useAppStore((s) => s.customers)
  const invoices = useAppStore((s) => s.invoices)
  const payments = useAppStore((s) => s.payments)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const refunds = useAppStore((s) => s.refunds)

  const [customerId, setCustomerId] = useState(preCustomerId || customers[0]?.id || '')
  const [fromDate, setFromDate] = useState('2026-04-01')
  const [toDate, setToDate] = useState(todayISO())
  const [filterType, setFilterType] = useState<LedgerFilterType>('ALL')

  useEffect(() => {
    if (preCustomerId) setCustomerId(preCustomerId)
    else if (!customerId && customers[0]) setCustomerId(customers[0].id)
  }, [preCustomerId, customerId, customers])

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId),
    [customers, customerId],
  )

  const statement = useMemo(() => {
    if (!selectedCustomer) return null
    return generateLedgerEntries(selectedCustomer, invoices, payments, creditNotes, refunds, {
      fromDate,
      toDate,
      filterType,
    })
  }, [selectedCustomer, invoices, payments, creditNotes, refunds, fromDate, toDate, filterType])

  const currentFy = useMemo(() => getCurrentFinancialYearRange(todayISO()), [])
  const prevFy = useMemo(() => getFinancialYearRange(currentFy.startYear - 1), [currentFy])

  const handleExportCsv = () => {
    if (!statement) return
    const headers = [
      'Date',
      'Particulars',
      'Voucher Type',
      'Voucher Number',
      'Debit (INR)',
      'Credit (INR)',
      'Running Balance',
    ]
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
    downloadCSV(
      `Statement_${statement.customer.name.replace(/\s+/g, '_')}_${fromDate}_to_${toDate}.csv`,
      headers,
      rows,
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customer Ledger &amp; Statements"
        subtitle="Generate accurate running-balance customer statements directly from source transactions."
        actions={
          statement && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <FileSpreadsheet className="h-4 w-4" />
                Export CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => generateCustomerStatementPdf(statement, settings, 'print')}
              >
                <Printer className="h-4 w-4" />
                Print Statement
              </Button>
              <Button
                size="sm"
                onClick={() => generateCustomerStatementPdf(statement, settings, 'download')}
              >
                <Download className="h-4 w-4" />
                Download PDF
              </Button>
            </div>
          )
        }
      />

      {/* Filter Controls */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <Label>Select Customer *</Label>
              <SelectField
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1"
              >
                <option value="">Choose customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.gstin ? `(${c.gstin})` : ''}
                  </option>
                ))}
              </SelectField>
            </div>
            <div>
              <Label>From Date</Label>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>To Date</Label>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Transaction Filter</Label>
              <SelectField
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as LedgerFilterType)}
                className="mt-1"
              >
                <option value="ALL">All Transactions</option>
                <option value="SALES">Sales Only</option>
                <option value="PAYMENTS">Payments Only</option>
                <option value="CREDIT_NOTES">Credit Notes</option>
                <option value="REFUNDS">Refunds</option>
              </SelectField>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Quick Periods:
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                setFromDate(currentFy.fromDate)
                setToDate(currentFy.toDate)
              }}
            >
              This FY ({currentFy.label})
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                setFromDate(prevFy.fromDate)
                setToDate(prevFy.toDate)
              }}
            >
              Previous FY ({prevFy.label})
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                setFromDate(selectedCustomer?.openingBalanceDate || '2026-01-01')
                setToDate(todayISO())
              }}
            >
              All History
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Statement Document View */}
      {statement ? (
        <Card>
          <CardHeader className="border-b border-slate-200 bg-slate-50/70">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  {settings.businessName} · {settings.statementHeader}
                </p>
                <CardTitle className="mt-1 text-base">{statement.customer.name}</CardTitle>
                <p className="mt-0.5 text-xs text-slate-600">
                  {[
                    statement.customer.billingAddress,
                    statement.customer.city,
                    statement.customer.state,
                    statement.customer.pinCode,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p className="mt-0.5 text-xs font-medium text-slate-700">
                  GSTIN: {statement.customer.gstin || 'Unregistered'}
                </p>
              </div>
              <div className="text-left sm:text-right text-xs space-y-1">
                <p>
                  <span className="text-slate-500">Statement Period:</span>{' '}
                  <strong>
                    {formatDateDDMMYYYY(statement.fromDate)} to{' '}
                    {formatDateDDMMYYYY(statement.toDate)}
                  </strong>
                </p>
                <p>
                  <span className="text-slate-500">Opening Balance:</span>{' '}
                  <strong className="tabular-nums">
                    {formatBalanceWithType(statement.openingSignedPaise)}
                  </strong>
                </p>
                <p>
                  <span className="text-slate-500">Closing Balance:</span>{' '}
                  <strong className="tabular-nums text-indigo-700">
                    {formatBalanceWithType(statement.closingSignedPaise)}
                  </strong>
                </p>
                {filterType !== 'ALL' && (
                  <Badge variant="warning">Filtered View: {filterType.replace('_', ' ')}</Badge>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {/* Mobile Ledger Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              <div className="bg-slate-50 p-3 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>Opening Balance</span>
                  <span className="tabular-nums">
                    {formatBalanceWithType(statement.openingSignedPaise)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  As of {formatDateLedger(statement.fromDate)}
                </p>
              </div>
              {statement.entries.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No transactions in this period matching the selected filter.
                </p>
              ) : (
                statement.entries.map((entry) => (
                  <div key={`mob_${entry.id}`} className="p-3 space-y-1 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">{entry.particulars}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatDateLedger(entry.date)} · {entry.voucherType} ({entry.voucherNumber})
                        </p>
                      </div>
                      <span className="font-bold tabular-nums text-indigo-700 shrink-0">
                        {formatBalanceWithType(entry.runningBalancePaise)}
                      </span>
                    </div>
                    <div className="flex gap-4 text-[11px]">
                      {entry.debitPaise > 0 && (
                        <span>
                          Debit: <strong className="tabular-nums">{formatINR(entry.debitPaise)}</strong>
                        </span>
                      )}
                      {entry.creditPaise > 0 && (
                        <span className="text-emerald-700">
                          Credit:{' '}
                          <strong className="tabular-nums">{formatINR(entry.creditPaise)}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
              <div className="bg-slate-900 text-white p-3 flex justify-between text-xs font-bold">
                <span>Closing Balance</span>
                <span className="tabular-nums">
                  {formatBalanceWithType(statement.closingSignedPaise)}
                </span>
              </div>
            </div>

            {/* Desktop Ledger Table */}
            <div className="hidden md:block">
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
                <TableRow className="bg-slate-50/90 font-semibold">
                  <TableCell className="text-xs whitespace-nowrap">
                    {formatDateLedger(statement.fromDate)}
                  </TableCell>
                  <TableCell className="text-xs">Opening Balance</TableCell>
                  <TableCell className="text-xs">-</TableCell>
                  <TableCell className="text-xs">-</TableCell>
                  <TableCell className="text-right text-xs tabular-nums">
                    {statement.openingSignedPaise > 0
                      ? formatINR(statement.openingBalancePaise)
                      : '-'}
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums">
                    {statement.openingSignedPaise < 0
                      ? formatINR(statement.openingBalancePaise)
                      : '-'}
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums">
                    {formatBalanceWithType(statement.openingSignedPaise)}
                  </TableCell>
                </TableRow>

                {statement.entries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-xs text-slate-400">
                      No transactions in this period matching the selected filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  statement.entries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {formatDateLedger(entry.date)}
                      </TableCell>
                      <TableCell className="text-xs font-medium text-slate-800">
                        {entry.particulars}
                      </TableCell>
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
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} className="text-right text-xs uppercase tracking-wide">
                    Period Totals &amp; Closing Balance
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums">
                    {formatINR(statement.totalDebitPaise)}
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums text-emerald-700">
                    {formatINR(statement.totalCreditPaise)}
                  </TableCell>
                  <TableCell className="text-right text-xs font-bold tabular-nums text-indigo-700">
                    {formatBalanceWithType(statement.closingSignedPaise)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-8 text-center text-xs text-slate-400">
            Select a customer to view their ledger statement.
          </CardContent>
        </Card>
      )}
    </div>
  )
}
