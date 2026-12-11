import { useMemo, useState } from 'react'
import { Edit3, Plus, Power, Search } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { ProductFormDialog } from '@/components/products/ProductFormDialog'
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
import { useAppStore } from '@/store/useAppStore'
import type { Product } from '@/types/accounting'
import { formatINR, formatQuantity } from '@/utils/formatters'

export function Products() {
  const products = useAppStore((s) => s.products)
  const toggleProductActive = useAppStore((s) => s.toggleProductActive)

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | undefined>()

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      const matches =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.hsnCode.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q)
      if (!matches) return false
      if (filter === 'ACTIVE') return p.isActive
      if (filter === 'INACTIVE') return !p.isActive
      return true
    })
  }, [products, search, filter])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Products &amp; Catalogue"
        subtitle="Manage items, HSN codes, GST rates, units, and optional inventory."
        actions={
          <Button
            onClick={() => {
              setEditingProduct(undefined)
              setDialogOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            Add Product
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
                placeholder="Search by product name, HSN code, or unit..."
                className="pl-8"
              />
            </div>
            <SelectField
              value={filter}
              onChange={(e) => setFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
              className="w-44"
            >
              <option value="ALL">All Products ({products.length})</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
            </SelectField>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-xs text-slate-400">
              No matching products found.
            </CardContent>
          </Card>
        ) : (
          filtered.map((product) => (
            <Card key={`mob_${product.id}`}>
              <CardContent className="p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{product.name}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      HSN: {product.hsnCode} · Unit: {product.unit}
                    </p>
                  </div>
                  <StatusBadge status={product.isActive ? 'ACTIVE' : 'INACTIVE'} />
                </div>
                <div className="flex items-center justify-between text-xs bg-slate-50 rounded p-2">
                  <span>
                    Rate: <strong className="tabular-nums">{formatINR(product.sellingRatePaise)}</strong>
                  </span>
                  <span>GST: <strong>{product.defaultGstRate}%</strong></span>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingProduct(product)
                      setDialogOpen(true)
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleProductActive(product.id)}
                  >
                    <Power className="h-3.5 w-3.5 text-slate-500" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Card className="hidden md:block">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product Name</TableHead>
                <TableHead>HSN Code</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead className="text-right">Selling Rate</TableHead>
                <TableHead className="text-right">GST Rate</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-xs text-slate-400">
                    No matching products found.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell>
                      <p className="font-semibold text-slate-900">{product.name}</p>
                      {product.description && product.description !== product.name && (
                        <p className="text-[11px] text-slate-500">{product.description}</p>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{product.hsnCode}</TableCell>
                    <TableCell className="text-xs font-medium">{product.unit}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatINR(product.sellingRatePaise)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs">
                      {product.defaultGstRate}%
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {product.trackInventory && product.stockQuantity !== undefined
                        ? `${formatQuantity(product.stockQuantity)} ${product.unit}`
                        : 'Not tracked'}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={product.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingProduct(product)
                            setDialogOpen(true)
                          }}
                          title="Edit Product"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleProductActive(product.id)}
                          title={product.isActive ? 'Deactivate Product' : 'Activate Product'}
                        >
                          <Power className="h-3.5 w-3.5 text-slate-500" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ProductFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        product={editingProduct}
      />
    </div>
  )
}
