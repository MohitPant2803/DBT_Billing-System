import { useEffect, useState } from 'react'
import { CloudUpload, Save, ShieldCheck, Trash2 } from 'lucide-react'
import { DEFAULT_GST_RATES, INDIAN_STATES } from '@/constants/businessDefaults'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useAppStore } from '@/store/useAppStore'
import { fromPaise, toPaise } from '@/utils/formatters'

export function Settings() {
  const settings = useAppStore((s) => s.settings)
  const storageMode = useAppStore((s) => s.storageMode)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const clearAllData = useAppStore((s) => s.clearAllData)
  const syncLocalBrowserDataToMongo = useAppStore((s) => s.syncLocalBrowserDataToMongo)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)

  const [formState, setFormState] = useState({
    businessName: settings.businessName,
    addressLine1: settings.addressLine1,
    addressLine2: settings.addressLine2,
    city: settings.city,
    stateCode: settings.stateCode,
    pinCode: settings.pinCode,
    gstin: settings.gstin,
    phone: settings.phone,
    email: settings.email,
    logoDataUrl: settings.logoDataUrl ?? '',
    bankName: settings.bankName,
    bankBranch: settings.bankBranch,
    accountNumber: settings.accountNumber,
    ifscCode: settings.ifscCode,
    invoicePrefix: settings.invoicePrefix,
    financialYear: settings.financialYear,
    nextInvoiceSequence: String(settings.nextInvoiceSequence),
    defaultGstRate: String(settings.defaultGstRate),
    defaultTransport: settings.defaultTransport,
    defaultFreightRupees: String(fromPaise(settings.defaultFreightPaise)),
    defaultFreightTaxable: settings.defaultFreightTaxable,
    defaultAutoRoundOff: settings.defaultAutoRoundOff,
    termsText: settings.termsAndConditions.join('\n'),
    statementHeader: settings.statementHeader,
    statementFooter: settings.statementFooter,
    defaultStatementFormat: settings.defaultStatementFormat,
  })

  useEffect(() => {
    setFormState({
      businessName: settings.businessName,
      addressLine1: settings.addressLine1,
      addressLine2: settings.addressLine2,
      city: settings.city,
      stateCode: settings.stateCode,
      pinCode: settings.pinCode,
      gstin: settings.gstin,
      phone: settings.phone,
      email: settings.email,
      logoDataUrl: settings.logoDataUrl ?? '',
      bankName: settings.bankName,
      bankBranch: settings.bankBranch,
      accountNumber: settings.accountNumber,
      ifscCode: settings.ifscCode,
      invoicePrefix: settings.invoicePrefix,
      financialYear: settings.financialYear,
      nextInvoiceSequence: String(settings.nextInvoiceSequence),
      defaultGstRate: String(settings.defaultGstRate),
      defaultTransport: settings.defaultTransport,
      defaultFreightRupees: String(fromPaise(settings.defaultFreightPaise)),
      defaultFreightTaxable: settings.defaultFreightTaxable,
      defaultAutoRoundOff: settings.defaultAutoRoundOff,
      termsText: settings.termsAndConditions.join('\n'),
      statementHeader: settings.statementHeader,
      statementFooter: settings.statementFooter,
      defaultStatementFormat: settings.defaultStatementFormat,
    })
  }, [settings])

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormState((prev) => ({ ...prev, logoDataUrl: reader.result as string }))
      }
    }
    reader.readAsDataURL(file)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const stateObj = INDIAN_STATES.find((s) => s.code === formState.stateCode)
    const parsedTerms = formState.termsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    await updateSettings({
      businessName: formState.businessName,
      addressLine1: formState.addressLine1,
      addressLine2: formState.addressLine2,
      city: formState.city,
      state: stateObj?.name ?? settings.state,
      stateCode: formState.stateCode,
      pinCode: formState.pinCode,
      gstin: formState.gstin.toUpperCase(),
      phone: formState.phone,
      email: formState.email,
      logoDataUrl: formState.logoDataUrl || undefined,
      bankName: formState.bankName,
      bankBranch: formState.bankBranch,
      accountNumber: formState.accountNumber,
      ifscCode: formState.ifscCode.toUpperCase(),
      invoicePrefix: formState.invoicePrefix.toUpperCase(),
      financialYear: formState.financialYear,
      nextInvoiceSequence: Math.max(1, Number(formState.nextInvoiceSequence) || 1),
      defaultGstRate: Number(formState.defaultGstRate) || 18,
      defaultTransport: formState.defaultTransport,
      defaultFreightPaise: toPaise(formState.defaultFreightRupees),
      defaultFreightTaxable: formState.defaultFreightTaxable,
      defaultAutoRoundOff: formState.defaultAutoRoundOff,
      termsAndConditions: parsedTerms,
      statementHeader: formState.statementHeader,
      statementFooter: formState.statementFooter,
      defaultStatementFormat: formState.defaultStatementFormat,
    })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Business Settings"
        subtitle="Configure business profile, bank details, invoice numbering, and statement preferences."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {storageMode === 'mongodb' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void syncLocalBrowserDataToMongo()}
              >
                <CloudUpload className="h-3.5 w-3.5 text-indigo-600" />
                Sync Browser Data to MongoDB
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
              Reset All Records
            </Button>
          </div>
        }
      />

      <div className="flex items-start gap-2.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-700 mt-0.5" />
        <div>
          <span className="font-semibold">Document Snapshot Protection:</span> Changes saved here
          apply to newly generated invoices, receipts, and statements. All previously issued
          historical invoices permanently preserve their original seller and bank snapshots.
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Business Details */}
          <Card>
            <CardHeader>
              <CardTitle>Business Details (Single Seller)</CardTitle>
              <CardDescription>Sole business identity printed on GST invoices and statements</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label htmlFor="set-bname">Business Name</Label>
                <Input
                  id="set-bname"
                  value={formState.businessName}
                  onChange={(e) => setFormState({ ...formState, businessName: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="set-gstin">GSTIN</Label>
                  <Input
                    id="set-gstin"
                    value={formState.gstin}
                    onChange={(e) => setFormState({ ...formState, gstin: e.target.value })}
                    className="mt-1 uppercase"
                  />
                </div>
                <div>
                  <Label htmlFor="set-phone">Phone Number</Label>
                  <Input
                    id="set-phone"
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className="mt-1"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="set-addr1">Address Line 1</Label>
                <Input
                  id="set-addr1"
                  value={formState.addressLine1}
                  onChange={(e) => setFormState({ ...formState, addressLine1: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="set-addr2">Address Line 2</Label>
                <Input
                  id="set-addr2"
                  value={formState.addressLine2}
                  onChange={(e) => setFormState({ ...formState, addressLine2: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <Label htmlFor="set-city">City</Label>
                  <Input
                    id="set-city"
                    value={formState.city}
                    onChange={(e) => setFormState({ ...formState, city: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="set-state">State &amp; Code</Label>
                  <SelectField
                    id="set-state"
                    value={formState.stateCode}
                    onChange={(e) => setFormState({ ...formState, stateCode: e.target.value })}
                    className="mt-1"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div>
                  <Label htmlFor="set-pin">PIN Code</Label>
                  <Input
                    id="set-pin"
                    value={formState.pinCode}
                    onChange={(e) => setFormState({ ...formState, pinCode: e.target.value })}
                    className="mt-1"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="set-email">Business Email (Optional)</Label>
                  <Input
                    id="set-email"
                    type="email"
                    value={formState.email}
                    onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="set-logo">Business Logo (Optional PNG/JPG)</Label>
                  <div className="mt-1 flex items-center gap-2">
                    <Input id="set-logo" type="file" accept="image/*" onChange={handleLogoUpload} />
                    {formState.logoDataUrl && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setFormState({ ...formState, logoDataUrl: '' })}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bank Details & Invoice Defaults */}
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Bank Details</CardTitle>
                <CardDescription>Printed on GST invoice payment instructions</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="set-bank">Bank Name</Label>
                    <Input
                      id="set-bank"
                      value={formState.bankName}
                      onChange={(e) => setFormState({ ...formState, bankName: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="set-branch">Branch</Label>
                    <Input
                      id="set-branch"
                      value={formState.bankBranch}
                      onChange={(e) => setFormState({ ...formState, bankBranch: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="set-acc">Account Number</Label>
                    <Input
                      id="set-acc"
                      value={formState.accountNumber}
                      onChange={(e) => setFormState({ ...formState, accountNumber: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="set-ifsc">IFSC Code</Label>
                    <Input
                      id="set-ifsc"
                      value={formState.ifscCode}
                      onChange={(e) => setFormState({ ...formState, ifscCode: e.target.value })}
                      className="mt-1 uppercase"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Invoice &amp; Statement Settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="set-prefix">Invoice Prefix</Label>
                    <Input
                      id="set-prefix"
                      value={formState.invoicePrefix}
                      onChange={(e) => setFormState({ ...formState, invoicePrefix: e.target.value })}
                      className="mt-1 uppercase"
                    />
                  </div>
                  <div>
                    <Label htmlFor="set-fy">Financial Year</Label>
                    <Input
                      id="set-fy"
                      value={formState.financialYear}
                      onChange={(e) => setFormState({ ...formState, financialYear: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="set-seq">Next Invoice Seq #</Label>
                    <Input
                      id="set-seq"
                      type="number"
                      min="1"
                      value={formState.nextInvoiceSequence}
                      onChange={(e) =>
                        setFormState({ ...formState, nextInvoiceSequence: e.target.value })
                      }
                      className="mt-1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="set-gst">Default GST Rate</Label>
                    <SelectField
                      id="set-gst"
                      value={formState.defaultGstRate}
                      onChange={(e) => setFormState({ ...formState, defaultGstRate: e.target.value })}
                      className="mt-1"
                    >
                      {DEFAULT_GST_RATES.map((r) => (
                        <option key={r} value={String(r)}>
                          {r}%
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div>
                    <Label htmlFor="set-transport">Default Transport</Label>
                    <Input
                      id="set-transport"
                      value={formState.defaultTransport}
                      onChange={(e) =>
                        setFormState({ ...formState, defaultTransport: e.target.value })
                      }
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="set-freight">Default Freight (₹)</Label>
                    <Input
                      id="set-freight"
                      type="number"
                      step="0.01"
                      value={formState.defaultFreightRupees}
                      onChange={(e) =>
                        setFormState({ ...formState, defaultFreightRupees: e.target.value })
                      }
                      className="mt-1"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <Switch
                      checked={formState.defaultFreightTaxable}
                      onCheckedChange={(checked) =>
                        setFormState({ ...formState, defaultFreightTaxable: checked })
                      }
                    />
                    Apply GST to Freight by Default
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <Switch
                      checked={formState.defaultAutoRoundOff}
                      onCheckedChange={(checked) =>
                        setFormState({ ...formState, defaultAutoRoundOff: checked })
                      }
                    />
                    Auto Round Off Invoice Total
                  </label>
                </div>

                <div>
                  <Label htmlFor="set-terms">Invoice Terms &amp; Conditions (One per line)</Label>
                  <Textarea
                    id="set-terms"
                    rows={4}
                    value={formState.termsText}
                    onChange={(e) => setFormState({ ...formState, termsText: e.target.value })}
                    className="mt-1 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="set-sthead">Statement Header</Label>
                    <Input
                      id="set-sthead"
                      value={formState.statementHeader}
                      onChange={(e) =>
                        setFormState({ ...formState, statementHeader: e.target.value })
                      }
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="set-stfmt">Default Statement Format</Label>
                    <SelectField
                      id="set-stfmt"
                      value={formState.defaultStatementFormat}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          defaultStatementFormat: e.target.value as 'DETAILED' | 'SUMMARY',
                        })
                      }
                      className="mt-1"
                    >
                      <option value="DETAILED">Detailed Ledger Statement</option>
                      <option value="SUMMARY">Summary Statement</option>
                    </SelectField>
                  </div>
                </div>
                <div>
                  <Label htmlFor="set-stfoot">Statement Footer Note</Label>
                  <Input
                    id="set-stfoot"
                    value={formState.statementFooter}
                    onChange={(e) =>
                      setFormState({ ...formState, statementFooter: e.target.value })
                    }
                    className="mt-1"
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="lg">
            <Save className="h-4 w-4" />
            Save Business Settings
          </Button>
        </div>
      </form>

      <Dialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset All Local Business Records?</DialogTitle>
            <DialogDescription>
              This permanently clears all customers, products, orders, invoices, payments, credit
              notes, and refunds stored in this browser while keeping your business &amp; bank
              settings.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmClearOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                await clearAllData()
                setConfirmClearOpen(false)
              }}
            >
              Confirm Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
