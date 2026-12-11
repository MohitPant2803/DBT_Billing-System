import { Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { generateInvoicePdf } from '@/services/pdf/invoicePdf'
import type { Invoice } from '@/types/accounting'
import { formatDateDDMMYYYY, formatINR, formatQuantityFixed3 } from '@/utils/formatters'

interface InvoicePreviewModalProps {
  invoice: Invoice | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

function getGstRateLabels(invoice: Invoice) {
  const rates = Array.from(new Set(invoice.items.map((i) => i.gstRate)))
  const singleRate = rates.length === 1 ? rates[0] : null
  if (invoice.effectiveTaxMode === 'INTRA') {
    const half = singleRate !== null ? singleRate / 2 : null
    return {
      cgst: half !== null ? `CGST ${half}%` : 'CGST',
      sgst: half !== null ? `SGST ${half}%` : 'SGST',
      igst: 'IGST',
    }
  }
  return {
    cgst: 'CGST',
    sgst: 'SGST',
    igst: singleRate !== null ? `IGST ${singleRate}%` : 'IGST',
  }
}

export function InvoicePreviewModal({ invoice, open, onOpenChange }: InvoicePreviewModalProps) {
  if (!invoice) return null

  const seller = invoice.sellerSnapshot
  const customer = invoice.customerSnapshot
  const taxLabels = getGstRateLabels(invoice)
  const hasSeparateShipTo =
    Boolean(customer.shippingAddress) &&
    customer.shippingAddress.trim() !== customer.billingAddress.trim()

  const emptyFillerCount = Math.max(0, 5 - invoice.items.length)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>GST Invoice Preview — {invoice.invoiceNumber}</DialogTitle>
          <DialogDescription>
            Exact commercial layout matching your GST bill and downloadable PDF.
          </DialogDescription>
        </DialogHeader>

        {/* Scrollable wrapper ensures crisp A4 invoice never squashes on narrow phones */}
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[640px] rounded-md border border-slate-300 bg-white p-4 text-xs text-slate-900">
            {/* Top label row */}
            <div className="mb-1 flex items-center justify-between px-10 text-[11px] font-bold text-slate-900">
              <span>GST INVOICE</span>
              <span>
                {invoice.baseStatus === 'CANCELLED'
                  ? 'CANCELLED'
                  : invoice.baseStatus === 'DRAFT'
                    ? 'DRAFT PREVIEW'
                    : 'Original for Recipient'}
              </span>
            </div>

            {/* Outer Invoice Frame */}
            <div className="border border-slate-700">
              {/* Centered Seller Header */}
              <div className="relative border-b border-slate-700 px-4 py-3 text-center">
                {seller.logoDataUrl && (
                  <img
                    src={seller.logoDataUrl}
                    alt={seller.businessName}
                    className="absolute left-3 top-3 h-12 w-12 object-contain"
                  />
                )}
                <h2 className="text-base font-bold tracking-wide text-slate-900">
                  {seller.businessName}
                </h2>
                {seller.addressLine1 && <p className="text-slate-700">{seller.addressLine1}</p>}
                {seller.addressLine2 && <p className="text-slate-700">{seller.addressLine2}</p>}
                <p className="mt-0.5 font-bold text-slate-900">
                  GSTIN NO. - {seller.gstin} , &nbsp; PHONE NO. {seller.phone}
                </p>
              </div>

              {/* Invoice Info & Transport Grid */}
              <div className="grid grid-cols-12 border-b border-slate-700 px-4 py-2.5">
                <div className="col-span-7 space-y-1">
                  <div className="grid grid-cols-12">
                    <span className="col-span-5 font-bold text-slate-700">Invoice No.</span>
                    <span className="col-span-7 font-bold">{invoice.invoiceNumber}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-5 font-bold text-slate-700">Invoice Date</span>
                    <span className="col-span-7">{formatDateDDMMYYYY(invoice.invoiceDate)}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-5 font-bold text-slate-700">Place of Supply</span>
                    <span className="col-span-7">{invoice.placeOfSupply || '-'}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-5 font-bold text-slate-700">GR / NO.</span>
                    <span className="col-span-7">{invoice.grNumber || '-'}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-5 font-bold text-slate-700">GR Date</span>
                    <span className="col-span-7">
                      {invoice.grDate ? formatDateDDMMYYYY(invoice.grDate) : '-'}
                    </span>
                  </div>
                </div>
                <div className="col-span-5 space-y-1.5">
                  <div className="grid grid-cols-12">
                    <span className="col-span-6 font-bold text-slate-700">TRANSPORT</span>
                    <span className="col-span-6">{invoice.transport || 'SELF'}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-6 font-bold text-slate-700">VEHICLE NO.</span>
                    <span className="col-span-6">{invoice.vehicleNumber || 'N/A'}</span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-6 font-bold text-slate-700">STATION</span>
                    <span className="col-span-6">{invoice.station || '-'}</span>
                  </div>
                </div>
              </div>

              {/* Customer Bill To & Ship To */}
              {!hasSeparateShipTo ? (
                <div className="grid grid-cols-12 border-b border-slate-700 px-4 py-2.5">
                  <div className="col-span-4 flex flex-col justify-between font-bold text-slate-700">
                    <span>BILL TO &amp; SHIP TO :-</span>
                    <span className="mt-4">GSTIN NO. :-</span>
                  </div>
                  <div className="col-span-8 space-y-0.5">
                    <p className="font-bold text-slate-900">{customer.name}</p>
                    <p className="text-slate-700">{customer.billingAddress}</p>
                    <p className="text-slate-700">
                      {[
                        customer.city,
                        `${customer.state}${customer.pinCode ? `-${customer.pinCode}` : ''}`,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-bold text-slate-900">
                        {customer.gstin || 'Unregistered'}
                      </span>
                      <span className="text-[11px] text-slate-600">
                        State Code: {customer.stateCode || '-'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 border-b border-slate-700">
                  <div className="border-r border-slate-700 p-2.5">
                    <p className="font-bold text-[10px] uppercase text-slate-500">BILL TO :-</p>
                    <p className="mt-0.5 font-bold">{customer.name}</p>
                    <p className="text-slate-700">{customer.billingAddress}</p>
                    <p className="text-slate-700">
                      {[customer.city, customer.state, customer.pinCode].filter(Boolean).join(', ')}
                    </p>
                    <p className="mt-1 font-bold">
                      GSTIN: {customer.gstin || 'Unregistered'} ({customer.stateCode})
                    </p>
                  </div>
                  <div className="p-2.5">
                    <p className="font-bold text-[10px] uppercase text-slate-500">SHIP TO :-</p>
                    <p className="mt-0.5 font-bold">{customer.name}</p>
                    <p className="text-slate-700">{customer.shippingAddress}</p>
                    <p className="text-slate-700">
                      {[customer.city, customer.state, customer.pinCode].filter(Boolean).join(', ')}
                    </p>
                    <p className="mt-1 font-bold">
                      GSTIN: {customer.gstin || 'Unregistered'} ({customer.stateCode})
                    </p>
                  </div>
                </div>
              )}

              {/* 6-Column Goods Table */}
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-slate-700 bg-slate-50 text-[11px] font-bold">
                    <th className="border-r border-slate-700 px-2 py-1.5 text-center">
                      DESCRIPTION OF GOODS
                    </th>
                    <th className="border-r border-slate-700 px-2 py-1.5 text-center">HSN CODE</th>
                    <th className="border-r border-slate-700 px-2 py-1.5 text-center">QTY.</th>
                    <th className="border-r border-slate-700 px-2 py-1.5 text-center">UNIT</th>
                    <th className="border-r border-slate-700 px-2 py-1.5 text-center">RATE/ UNIT</th>
                    <th className="px-2 py-1.5 text-center">Amt. (Rs)</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item) => (
                    <tr key={item.id} className="border-b border-slate-400">
                      <td className="border-r border-slate-700 px-2.5 py-1.5">{item.description}</td>
                      <td className="border-r border-slate-700 px-2 py-1.5 text-center font-mono">
                        {item.hsnCode}
                      </td>
                      <td className="border-r border-slate-700 px-2 py-1.5 text-right tabular-nums">
                        {formatQuantityFixed3(item.quantity)}
                      </td>
                      <td className="border-r border-slate-700 px-2 py-1.5 text-center">
                        {item.unit}
                      </td>
                      <td className="border-r border-slate-700 px-2 py-1.5 text-right tabular-nums">
                        {formatINR(item.ratePaise)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                        {formatINR(item.taxablePaise)}
                      </td>
                    </tr>
                  ))}
                  {Array.from({ length: emptyFillerCount }).map((_, idx) => (
                    <tr key={`filler_${idx}`} className="border-b border-slate-300 h-6">
                      <td className="border-r border-slate-700" />
                      <td className="border-r border-slate-700" />
                      <td className="border-r border-slate-700" />
                      <td className="border-r border-slate-700" />
                      <td className="border-r border-slate-700" />
                      <td />
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Terms & Totals Section */}
              <div className="grid grid-cols-12 border-t border-slate-700">
                <div className="col-span-6 border-r border-slate-700 p-2.5 flex flex-col justify-between">
                  <div>
                    <p className="font-bold text-[11px] text-slate-800">Terms &amp; Conditions:</p>
                    <ol className="mt-1 list-decimal pl-4 space-y-0.5 text-[10.5px] text-slate-700">
                      {seller.termsAndConditions.map((t, idx) => (
                        <li key={idx}>{t}</li>
                      ))}
                    </ol>
                  </div>
                </div>

                <div className="col-span-6 divide-y divide-slate-400">
                  <div className="grid grid-cols-12">
                    <span className="col-span-7 border-r border-slate-700 px-2 py-1.5 text-center font-bold">
                      TOTAL Amount Before GST
                    </span>
                    <span className="col-span-5 px-2.5 py-1.5 text-right font-bold tabular-nums">
                      {formatINR(invoice.itemsTaxablePaise)}
                    </span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-7 border-r border-slate-700 px-2 py-1 text-center font-semibold">
                      FREIGHT CHARGES
                    </span>
                    <span className="col-span-5 px-2.5 py-1 text-right tabular-nums">
                      {formatINR(invoice.freightChargesPaise)}
                    </span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-7 border-r border-slate-700 px-2 py-1 text-center font-semibold">
                      {taxLabels.cgst}
                    </span>
                    <span className="col-span-5 px-2.5 py-1 text-right tabular-nums">
                      {invoice.effectiveTaxMode === 'INTRA'
                        ? formatINR(invoice.cgstTotalPaise)
                        : '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-7 border-r border-slate-700 px-2 py-1 text-center font-semibold">
                      {taxLabels.sgst}
                    </span>
                    <span className="col-span-5 px-2.5 py-1 text-right tabular-nums">
                      {invoice.effectiveTaxMode === 'INTRA'
                        ? formatINR(invoice.sgstTotalPaise)
                        : '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-12">
                    <span className="col-span-7 border-r border-slate-700 px-2 py-1 text-center font-semibold">
                      {taxLabels.igst}
                    </span>
                    <span className="col-span-5 px-2.5 py-1 text-right tabular-nums">
                      {invoice.effectiveTaxMode === 'INTER'
                        ? formatINR(invoice.igstTotalPaise)
                        : '-'}
                    </span>
                  </div>
                  {invoice.roundOffPaise !== 0 && (
                    <div className="grid grid-cols-12">
                      <span className="col-span-7 border-r border-slate-700 px-2 py-1 text-center font-semibold">
                        Round Off
                      </span>
                      <span className="col-span-5 px-2.5 py-1 text-right tabular-nums">
                        {formatINR(invoice.roundOffPaise)}
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-12 bg-slate-100 font-bold">
                    <span className="col-span-7 border-r border-slate-700 px-2 py-1.5 text-center">
                      TOTAL Amount After GST
                    </span>
                    <span className="col-span-5 px-2.5 py-1.5 text-right tabular-nums text-slate-950">
                      {formatINR(invoice.grandTotalPaise)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Row: Bank Details + Words + Signatory */}
              <div className="grid grid-cols-12 border-t border-slate-700">
                <div className="col-span-4 border-r border-slate-700 p-2.5 space-y-0.5 text-[11px]">
                  <p className="font-bold">Bank Details</p>
                  <p className="font-semibold">{seller.bankName}</p>
                  <p>{seller.bankBranch}</p>
                  <p>A/C &nbsp; {seller.accountNumber}</p>
                  <p>IFSC {seller.ifscCode}</p>
                </div>
                <div className="col-span-8 p-2.5 flex flex-col justify-between">
                  <p className="text-[10.5px] font-bold uppercase text-slate-900">
                    {invoice.amountInWords}
                  </p>
                  <div className="pt-4 text-right">
                    <p className="font-bold text-slate-900">FOR {seller.businessName}</p>
                    <p className="pt-5 text-[11px] font-medium text-slate-700">
                      Authorised Signatory
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => generateInvoicePdf(invoice, 'print')}
          >
            <Printer className="h-4 w-4" />
            Print PDF
          </Button>
          <Button
            className="w-full sm:w-auto"
            onClick={() => generateInvoicePdf(invoice, 'download')}
          >
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
