import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { DEFAULT_GST_RATES } from '@/constants/businessDefaults'
import { Button } from '@/components/ui/button'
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
import { useAppStore } from '@/store/useAppStore'
import { UNIT_OPTIONS, type Product } from '@/types/accounting'
import { fromPaise, toPaise } from '@/utils/formatters'

const productSchema = z.object({
  name: z.string().min(2, 'Product name is required'),
  description: z.string(),
  hsnCode: z.string().min(2, 'HSN code is required'),
  unitSelect: z.string(),
  customUnit: z.string(),
  sellingRateRupees: z.string().min(1, 'Selling rate is required'),
  defaultGstRate: z.string(),
  purchasePriceRupees: z.string(),
  trackInventory: z.boolean(),
  stockQuantity: z.string(),
})

type ProductFormValues = z.infer<typeof productSchema>

interface ProductFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  product?: Product
  onSaved?: (product: Product) => void
}

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  onSaved,
}: ProductFormDialogProps) {
  const addProduct = useAppStore((s) => s.addProduct)
  const updateProduct = useAppStore((s) => s.updateProduct)
  const settings = useAppStore((s) => s.settings)
  const [submitError, setSubmitError] = useState('')

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: '',
      description: '',
      hsnCode: '',
      unitSelect: 'KG',
      customUnit: '',
      sellingRateRupees: '0',
      defaultGstRate: String(settings.defaultGstRate || 18),
      purchasePriceRupees: '',
      trackInventory: false,
      stockQuantity: '',
    },
  })

  const unitSelect = form.watch('unitSelect')
  const trackInventory = form.watch('trackInventory')

  useEffect(() => {
    if (!open) return
    setSubmitError('')
    if (product) {
      const isStandard = (UNIT_OPTIONS as readonly string[]).includes(product.unit)
      form.reset({
        name: product.name,
        description: product.description,
        hsnCode: product.hsnCode,
        unitSelect: isStandard ? product.unit : 'OTHER',
        customUnit: isStandard ? '' : product.unit,
        sellingRateRupees: String(fromPaise(product.sellingRatePaise)),
        defaultGstRate: String(product.defaultGstRate),
        purchasePriceRupees:
          product.purchasePricePaise !== undefined ? String(fromPaise(product.purchasePricePaise)) : '',
        trackInventory: product.trackInventory,
        stockQuantity: product.stockQuantity !== undefined ? String(product.stockQuantity) : '',
      })
    } else {
      form.reset({
        name: '',
        description: '',
        hsnCode: '',
        unitSelect: 'KG',
        customUnit: '',
        sellingRateRupees: '0',
        defaultGstRate: String(settings.defaultGstRate || 18),
        purchasePriceRupees: '',
        trackInventory: false,
        stockQuantity: '',
      })
    }
  }, [open, product, settings.defaultGstRate, form])

  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitError('')
    try {
      const finalUnit =
        values.unitSelect === 'OTHER'
          ? values.customUnit.trim().toUpperCase() || 'OTHER'
          : values.unitSelect

      const payload = {
        name: values.name,
        description: values.description || values.name,
        hsnCode: values.hsnCode,
        unit: finalUnit,
        sellingRatePaise: toPaise(values.sellingRateRupees),
        defaultGstRate: Number(values.defaultGstRate) || 0,
        purchasePricePaise: values.purchasePriceRupees
          ? toPaise(values.purchasePriceRupees)
          : undefined,
        trackInventory: values.trackInventory,
        stockQuantity:
          values.trackInventory && values.stockQuantity !== ''
            ? Number(values.stockQuantity)
            : undefined,
      }

      const saved = product
        ? await updateProduct(product.id, payload)
        : await addProduct(payload)

      onSaved?.(saved)
      onOpenChange(false)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save product.')
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{product ? 'Edit Product' : 'Add New Product'}</DialogTitle>
          <DialogDescription>
            Configure HSN code, unit, rate, and GST rate for fast invoicing.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-3.5">
          {submitError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {submitError}
            </div>
          )}

          <div>
            <Label htmlFor="prod-name">Product Name *</Label>
            <Input
              id="prod-name"
              {...form.register('name')}
              placeholder="e.g., Packing material, 20X30, 30 X 50"
              className="mt-1"
            />
            {form.formState.errors.name && (
              <p className="mt-1 text-[11px] text-rose-600">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div>
            <Label htmlFor="prod-desc">Description</Label>
            <Input id="prod-desc" {...form.register('description')} className="mt-1" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="prod-hsn">HSN Code *</Label>
              <Input id="prod-hsn" {...form.register('hsnCode')} placeholder="39201012" className="mt-1" />
              {form.formState.errors.hsnCode && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {form.formState.errors.hsnCode.message}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="prod-unit">Unit</Label>
              <SelectField id="prod-unit" {...form.register('unitSelect')} className="mt-1">
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </SelectField>
            </div>
            {unitSelect === 'OTHER' ? (
              <div>
                <Label htmlFor="prod-custom-unit">Custom Unit</Label>
                <Input
                  id="prod-custom-unit"
                  {...form.register('customUnit')}
                  placeholder="e.g., ROLL"
                  className="mt-1 uppercase"
                />
              </div>
            ) : (
              <div>
                <Label htmlFor="prod-gst">Default GST (%)</Label>
                <SelectField id="prod-gst" {...form.register('defaultGstRate')} className="mt-1">
                  {DEFAULT_GST_RATES.map((r) => (
                    <option key={r} value={String(r)}>
                      {r}%
                    </option>
                  ))}
                </SelectField>
              </div>
            )}
          </div>

          {unitSelect === 'OTHER' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="prod-gst-2">Default GST (%)</Label>
                <SelectField id="prod-gst-2" {...form.register('defaultGstRate')} className="mt-1">
                  {DEFAULT_GST_RATES.map((r) => (
                    <option key={r} value={String(r)}>
                      {r}%
                    </option>
                  ))}
                </SelectField>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="prod-rate">Selling Rate (₹) *</Label>
              <Input
                id="prod-rate"
                type="number"
                step="0.01"
                min="0"
                {...form.register('sellingRateRupees')}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="prod-cost">Purchase / Cost Price (Optional ₹)</Label>
              <Input
                id="prod-cost"
                type="number"
                step="0.01"
                min="0"
                {...form.register('purchasePriceRupees')}
                className="mt-1"
              />
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={trackInventory}
                onChange={(e) => form.setValue('trackInventory', e.target.checked)}
                className="rounded border-slate-300"
              />
              Track Stock Quantity (Optional)
            </label>
            {trackInventory && (
              <div className="mt-2.5 max-w-xs">
                <Label htmlFor="prod-stock">Current Stock Quantity</Label>
                <Input
                  id="prod-stock"
                  type="number"
                  step="0.001"
                  {...form.register('stockQuantity')}
                  className="mt-1 bg-white"
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{product ? 'Update Product' : 'Save Product'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
