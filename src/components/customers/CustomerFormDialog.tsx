import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { INDIAN_STATES } from '@/constants/businessDefaults'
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
import { Textarea } from '@/components/ui/textarea'
import { useAppStore } from '@/store/useAppStore'
import type { Customer } from '@/types/accounting'
import { extractStateFromGSTIN, fromPaise, todayISO, toPaise } from '@/utils/formatters'

const customerSchema = z.object({
  name: z.string().min(2, 'Customer name is required'),
  gstin: z
    .string()
    .trim()
    .refine(
      (val) =>
        val === '' ||
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i.test(val),
      'Enter a valid 15-character GSTIN or leave blank',
    ),
  billingAddress: z.string().min(2, 'Billing address is required'),
  shippingAddress: z.string(),
  city: z.string(),
  stateCode: z.string().min(1, 'Select state'),
  pinCode: z.string(),
  contactPerson: z.string(),
  phone: z.string(),
  email: z.string(),
  openingBalanceRupees: z.string(),
  openingBalanceType: z.enum(['DR', 'CR']),
  openingBalanceDate: z.string().min(1, 'Opening balance date is required'),
  paymentTermsDays: z.string(),
  notes: z.string(),
})

type CustomerFormValues = z.infer<typeof customerSchema>

interface CustomerFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer?: Customer
  onSaved?: (customer: Customer) => void
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: CustomerFormDialogProps) {
  const addCustomer = useAppStore((s) => s.addCustomer)
  const updateCustomer = useAppStore((s) => s.updateCustomer)
  const [submitError, setSubmitError] = useState('')
  const [sameAsBilling, setSameAsBilling] = useState(true)

  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: '',
      gstin: '',
      billingAddress: '',
      shippingAddress: '',
      city: '',
      stateCode: '06',
      pinCode: '',
      contactPerson: '',
      phone: '',
      email: '',
      openingBalanceRupees: '0',
      openingBalanceType: 'DR',
      openingBalanceDate: todayISO(),
      paymentTermsDays: '30',
      notes: '',
    },
  })

  useEffect(() => {
    if (!open) return
    setSubmitError('')
    if (customer) {
      const same =
        !customer.shippingAddress || customer.shippingAddress === customer.billingAddress
      setSameAsBilling(same)
      form.reset({
        name: customer.name,
        gstin: customer.gstin,
        billingAddress: customer.billingAddress,
        shippingAddress: customer.shippingAddress,
        city: customer.city,
        stateCode: customer.stateCode || '06',
        pinCode: customer.pinCode,
        contactPerson: customer.contactPerson,
        phone: customer.phone,
        email: customer.email,
        openingBalanceRupees: String(fromPaise(customer.openingBalancePaise)),
        openingBalanceType: customer.openingBalanceType,
        openingBalanceDate: customer.openingBalanceDate || todayISO(),
        paymentTermsDays: String(customer.paymentTermsDays ?? 30),
        notes: customer.notes,
      })
    } else {
      setSameAsBilling(true)
      form.reset({
        name: '',
        gstin: '',
        billingAddress: '',
        shippingAddress: '',
        city: '',
        stateCode: '06',
        pinCode: '',
        contactPerson: '',
        phone: '',
        email: '',
        openingBalanceRupees: '0',
        openingBalanceType: 'DR',
        openingBalanceDate: todayISO(),
        paymentTermsDays: '30',
        notes: '',
      })
    }
  }, [open, customer, form])

  const handleGstinBlur = (value: string) => {
    const detected = extractStateFromGSTIN(value)
    if (detected) {
      form.setValue('stateCode', detected.stateCode)
    }
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitError('')
    try {
      const stateInfo = INDIAN_STATES.find((s) => s.code === values.stateCode)
      const payload = {
        name: values.name,
        gstin: values.gstin.toUpperCase(),
        billingAddress: values.billingAddress,
        shippingAddress: sameAsBilling ? values.billingAddress : values.shippingAddress,
        city: values.city,
        state: stateInfo?.name ?? 'HARYANA',
        stateCode: values.stateCode,
        pinCode: values.pinCode,
        contactPerson: values.contactPerson,
        phone: values.phone,
        email: values.email,
        openingBalancePaise: toPaise(values.openingBalanceRupees),
        openingBalanceType: values.openingBalanceType,
        openingBalanceDate: values.openingBalanceDate,
        paymentTermsDays: Number(values.paymentTermsDays) || 30,
        notes: values.notes,
      }

      const saved = customer
        ? await updateCustomer(customer.id, payload)
        : await addCustomer(payload)

      onSaved?.(saved)
      onOpenChange(false)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save customer.')
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{customer ? 'Edit Customer' : 'Add New Customer'}</DialogTitle>
          <DialogDescription>
            Enter customer GSTIN, billing/shipping addresses, and opening balance details.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          {submitError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="cust-name">Customer Name *</Label>
              <Input id="cust-name" {...form.register('name')} placeholder="e.g., ABR ENTERPRISES" className="mt-1" />
              {form.formState.errors.name && (
                <p className="mt-1 text-[11px] text-rose-600">{form.formState.errors.name.message}</p>
              )}
            </div>
            <div>
              <Label htmlFor="cust-gstin">GSTIN (Optional for Unregistered)</Label>
              <Input
                id="cust-gstin"
                {...form.register('gstin')}
                onBlur={(e) => handleGstinBlur(e.target.value)}
                placeholder="e.g., 06BGMPD7809M3ZX"
                className="mt-1 uppercase"
              />
              {form.formState.errors.gstin && (
                <p className="mt-1 text-[11px] text-rose-600">{form.formState.errors.gstin.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="cust-billing">Billing Address *</Label>
              <Textarea
                id="cust-billing"
                {...form.register('billingAddress')}
                placeholder="Plot / Street / Sector"
                className="mt-1"
              />
              {form.formState.errors.billingAddress && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {form.formState.errors.billingAddress.message}
                </p>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="cust-shipping">Shipping Address</Label>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sameAsBilling}
                    onChange={(e) => setSameAsBilling(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Same as Billing
                </label>
              </div>
              <Textarea
                id="cust-shipping"
                disabled={sameAsBilling}
                {...form.register('shippingAddress')}
                placeholder="Consignee delivery address"
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="cust-city">City</Label>
              <Input id="cust-city" {...form.register('city')} placeholder="Bahadurgarh" className="mt-1" />
            </div>
            <div>
              <Label htmlFor="cust-state">State &amp; Code *</Label>
              <SelectField id="cust-state" {...form.register('stateCode')} className="mt-1">
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div>
              <Label htmlFor="cust-pin">PIN Code</Label>
              <Input id="cust-pin" {...form.register('pinCode')} placeholder="124507" className="mt-1" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="cust-contact">Contact Person</Label>
              <Input id="cust-contact" {...form.register('contactPerson')} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="cust-phone">Phone Number</Label>
              <Input id="cust-phone" {...form.register('phone')} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="cust-email">Email</Label>
              <Input id="cust-email" type="email" {...form.register('email')} className="mt-1" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4">
            <div>
              <Label htmlFor="cust-ob">Opening Balance (₹)</Label>
              <Input
                id="cust-ob"
                type="number"
                step="0.01"
                min="0"
                {...form.register('openingBalanceRupees')}
                className="mt-1 bg-white"
              />
            </div>
            <div>
              <Label htmlFor="cust-ob-type">Type (Dr/Cr)</Label>
              <SelectField id="cust-ob-type" {...form.register('openingBalanceType')} className="mt-1 bg-white">
                <option value="DR">Dr (Receivable)</option>
                <option value="CR">Cr (Advance)</option>
              </SelectField>
            </div>
            <div>
              <Label htmlFor="cust-ob-date">As of Date</Label>
              <Input
                id="cust-ob-date"
                type="date"
                {...form.register('openingBalanceDate')}
                className="mt-1 bg-white"
              />
            </div>
            <div>
              <Label htmlFor="cust-terms">Payment Terms (Days)</Label>
              <Input
                id="cust-terms"
                type="number"
                min="0"
                {...form.register('paymentTermsDays')}
                className="mt-1 bg-white"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="cust-notes">Notes</Label>
            <Input id="cust-notes" {...form.register('notes')} className="mt-1" />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{customer ? 'Update Customer' : 'Save Customer'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
