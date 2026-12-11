import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Edit3, Eye, Plus, Power, Search } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { CustomerFormDialog } from '@/components/customers/CustomerFormDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { calculateOutstanding } from '@/services/accounting/outstandingCalculator'
import { useAppStore } from '@/store/useAppStore'
import type { Customer } from '@/types/accounting'
import { formatBalanceWithType, formatINR } from '@/utils/formatters'

export function Customers() {
  const navigate = useNavigate()
  const customers = useAppStore((s) => s.customers)
  const invoices = useAppStore((s) => s.invoices)
  const payments = useAppStore((s) => s.payments)
  const creditNotes = useAppStore((s) => s.creditNotes)
  const refunds = useAppStore((s) => s.refunds)
  const toggleCustomerActive = useAppStore((s) => s.toggleCustomerActive)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'OUTSTANDING'>(
    'ALL',
  )
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer | undefined>()

  const balances = useMemo(
    () => calculateOutstanding(customers, invoices, payments, creditNotes, refunds),
    [customers, invoices, payments, creditNotes, refunds],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return customers.filter((c) => {
      const matchesQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.gstin.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      if (!matchesQuery) return false

      if (statusFilter === 'ACTIVE') return c.isActive
      if (statusFilter === 'INACTIVE') return !c.isActive
      if (statusFilter === 'OUTSTANDING') {
        return (balances.get(c.id)?.outstandingPayablePaise ?? 0) > 0
      }
      return true
    })
  }, [customers, search, statusFilter, balances])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers"
        subtitle="Manage customer accounts, GSTIN details, opening balances, and receivables."
        actions={
          <Button
            onClick={() => {
              setEditingCustomer(undefined)
              setDialogOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            Add Customer
          </Button>
        }
      />

      <Card>
        <CardContent className="p-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by customer name, GSTIN, city, phone..."
                className="pl-8"
              />
            </div>
            <SelectField
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE' | 'OUTSTANDING')
              }
              className="w-48"
            >
              <option value="ALL">All Customers ({customers.length})</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
              <option value="OUTSTANDING">With Outstanding Due</option>
            </SelectField>
          </div>
        </CardContent>
      </Card>

      {/* Mobile Card List */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-xs text-slate-400">
              No matching customers found.
            </CardContent>
          </Card>
        ) : (
          filtered.map((customer) => {
            const summary = balances.get(customer.id)
            const netSigned = summary?.netSignedBalancePaise ?? 0
            return (
              <Card key={`mob_${customer.id}`}>
                <CardContent className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => navigate(`/customers/${customer.id}`)}
                        className="text-left text-sm font-bold text-indigo-700 hover:underline"
                      >
                        {customer.name}
                      </button>
                      <p className="font-mono text-[11px] text-slate-500">
                        {customer.gstin || 'Unregistered'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {[customer.city, customer.state].filter(Boolean).join(', ')} (
                        {customer.stateCode})
                      </p>
                    </div>
                    <StatusBadge status={customer.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-md bg-slate-50 p-2 text-xs">
                    <div>
                      <p className="text-[10px] text-slate-500">Sales</p>
                      <p className="font-semibold tabular-nums">
                        {formatINR(summary?.totalSalesPaise ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Received</p>
                      <p className="font-semibold tabular-nums text-emerald-700">
                        {formatINR(summary?.totalPaymentsReceivedPaise ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Balance</p>
                      <p
                        className={`font-bold tabular-nums ${
                          netSigned > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatBalanceWithType(netSigned)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/customers/${customer.id}`)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Ledger &amp; Profile
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingCustomer(customer)
                        setDialogOpen(true)
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => toggleCustomerActive(customer.id)}
                    >
                      <Power className="h-3.5 w-3.5 text-slate-500" />
                    </Button>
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
                <TableHead>Customer Name</TableHead>
                <TableHead>GSTIN</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Total Sales</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Net Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-xs text-slate-400">
                    No matching customers found.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((customer) => {
                  const summary = balances.get(customer.id)
                  const netSigned = summary?.netSignedBalancePaise ?? 0
                  return (
                    <TableRow key={customer.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => navigate(`/customers/${customer.id}`)}
                          className="text-left font-semibold text-indigo-700 hover:underline cursor-pointer"
                        >
                          {customer.name}
                        </button>
                        {customer.contactPerson && (
                          <p className="text-[11px] text-slate-500">{customer.contactPerson}</p>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {customer.gstin || <span className="text-slate-400">Unregistered</span>}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {[customer.city, customer.state].filter(Boolean).join(', ')} ({customer.stateCode})
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatINR(summary?.totalSalesPaise ?? 0)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-emerald-700">
                        {formatINR(summary?.totalPaymentsReceivedPaise ?? 0)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        <span className={netSigned > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                          {formatBalanceWithType(netSigned)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={customer.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate(`/customers/${customer.id}`)}
                            title="View Customer Profile & Ledger"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingCustomer(customer)
                              setDialogOpen(true)
                            }}
                            title="Edit Customer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggleCustomerActive(customer.id)}
                            title={customer.isActive ? 'Deactivate Customer' : 'Activate Customer'}
                          >
                            <Power className="h-3.5 w-3.5 text-slate-500" />
                          </Button>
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

      <CustomerFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        customer={editingCustomer}
      />
    </div>
  )
}
