import { calculateGST, calculateTaxableValue } from '@/services/accounting/gstCalculator'
import type {
  InvoiceCalculationInput,
  InvoiceCalculationResult,
  InvoiceItem,
} from '@/types/accounting'
import { amountInIndianWords } from '@/utils/formatters'

/**
 * Computes complete GST invoice totals using integer paise arithmetic.
 * Apportions any invoice-level discount across taxable line items proportionally
 * before GST computation so GST always reflects net taxable consideration.
 */
export function calculateInvoiceTotal(input: InvoiceCalculationInput): InvoiceCalculationResult {
  const preDiscountItems = input.items.map((line) => {
    const taxableInfo = calculateTaxableValue(
      line.quantity,
      line.ratePaise,
      line.discountType,
      line.discountValue,
    )
    return { line, taxableInfo }
  })

  const itemsGrossPaise = preDiscountItems.reduce((sum, entry) => sum + entry.taxableInfo.grossPaise, 0)
  const itemsDiscountPaise = preDiscountItems.reduce(
    (sum, entry) => sum + entry.taxableInfo.discountPaise,
    0,
  )
  const rawItemsTaxableSum = preDiscountItems.reduce(
    (sum, entry) => sum + entry.taxableInfo.taxablePaise,
    0,
  )

  const invoiceDiscountPaise = Math.min(
    rawItemsTaxableSum,
    Math.max(0, Math.round(input.invoiceDiscountPaise || 0)),
  )

  // Apportion invoice-level discount proportionally across line items (preserving exact paise sum)
  let remainingDiscount = invoiceDiscountPaise
  const adjustedTaxables = preDiscountItems.map((entry, idx) => {
    if (invoiceDiscountPaise === 0 || rawItemsTaxableSum === 0) {
      return entry.taxableInfo.taxablePaise
    }
    if (idx === preDiscountItems.length - 1) {
      return Math.max(0, entry.taxableInfo.taxablePaise - remainingDiscount)
    }
    const share = Math.min(
      entry.taxableInfo.taxablePaise,
      Math.round((entry.taxableInfo.taxablePaise * invoiceDiscountPaise) / rawItemsTaxableSum),
    )
    remainingDiscount -= share
    return Math.max(0, entry.taxableInfo.taxablePaise - share)
  })

  const calculatedItems: InvoiceItem[] = preDiscountItems.map(({ line, taxableInfo }, idx) => {
    const netTaxablePaise = adjustedTaxables[idx]
    const gst = calculateGST(netTaxablePaise, line.gstRate, input.effectiveTaxMode)
    return {
      ...line,
      grossPaise: taxableInfo.grossPaise,
      discountPaise: taxableInfo.discountPaise,
      taxablePaise: netTaxablePaise,
      cgstRate: gst.cgstRate,
      sgstRate: gst.sgstRate,
      igstRate: gst.igstRate,
      cgstPaise: gst.cgstPaise,
      sgstPaise: gst.sgstPaise,
      igstPaise: gst.igstPaise,
      totalTaxPaise: gst.totalTaxPaise,
      totalPaise: netTaxablePaise + gst.totalTaxPaise,
    }
  })

  const itemsTaxablePaise = calculatedItems.reduce((sum, item) => sum + item.taxablePaise, 0)
  const itemsCgstPaise = calculatedItems.reduce((sum, item) => sum + item.cgstPaise, 0)
  const itemsSgstPaise = calculatedItems.reduce((sum, item) => sum + item.sgstPaise, 0)
  const itemsIgstPaise = calculatedItems.reduce((sum, item) => sum + item.igstPaise, 0)

  const freightChargesPaise = Math.max(0, Math.round(input.freightChargesPaise || 0))
  const packingChargesPaise = Math.max(0, Math.round(input.packingChargesPaise || 0))
  const otherChargesPaise = Math.max(0, Math.round(input.otherChargesPaise || 0))

  const taxableChargesPaise =
    (input.freightTaxable ? freightChargesPaise : 0) +
    (input.packingTaxable ? packingChargesPaise : 0) +
    (input.otherTaxable ? otherChargesPaise : 0)

  const nonTaxableChargesPaise =
    (!input.freightTaxable ? freightChargesPaise : 0) +
    (!input.packingTaxable ? packingChargesPaise : 0) +
    (!input.otherTaxable ? otherChargesPaise : 0)

  const chargesGst = calculateGST(
    taxableChargesPaise,
    input.additionalChargesGstRate,
    input.effectiveTaxMode,
  )

  const totalTaxablePaise = itemsTaxablePaise + taxableChargesPaise
  const cgstTotalPaise = itemsCgstPaise + chargesGst.cgstPaise
  const sgstTotalPaise = itemsSgstPaise + chargesGst.sgstPaise
  const igstTotalPaise = itemsIgstPaise + chargesGst.igstPaise
  const totalGstPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise

  const subtotalBeforeRoundOffPaise =
    totalTaxablePaise + totalGstPaise + nonTaxableChargesPaise

  let roundOffPaise = 0
  if (input.manualRoundOffPaise !== undefined && Number.isFinite(input.manualRoundOffPaise)) {
    roundOffPaise = Math.round(input.manualRoundOffPaise)
  } else if (input.autoRoundOff) {
    const roundedRupeesPaise = Math.round(subtotalBeforeRoundOffPaise / 100) * 100
    roundOffPaise = roundedRupeesPaise - subtotalBeforeRoundOffPaise
  }

  const grandTotalPaise = Math.max(0, subtotalBeforeRoundOffPaise + roundOffPaise)

  return {
    items: calculatedItems,
    itemsGrossPaise,
    itemsDiscountPaise,
    itemsTaxablePaise,
    taxableChargesPaise,
    nonTaxableChargesPaise,
    totalTaxablePaise,
    chargesCgstPaise: chargesGst.cgstPaise,
    chargesSgstPaise: chargesGst.sgstPaise,
    chargesIgstPaise: chargesGst.igstPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    igstTotalPaise,
    totalGstPaise,
    freightChargesPaise,
    packingChargesPaise,
    otherChargesPaise,
    invoiceDiscountPaise,
    subtotalBeforeRoundOffPaise,
    roundOffPaise,
    grandTotalPaise,
    amountInWords: amountInIndianWords(grandTotalPaise),
  }
}
