import type { DiscountType, EffectiveTaxMode, TaxTreatment } from '@/types/accounting'

export interface GstBreakdown {
  cgstRate: number
  sgstRate: number
  igstRate: number
  cgstPaise: number
  sgstPaise: number
  igstPaise: number
  totalTaxPaise: number
}

export interface TaxableBreakdown {
  grossPaise: number
  discountPaise: number
  taxablePaise: number
}

/**
 * Determines whether a supply is intra-state (CGST + SGST) or inter-state (IGST).
 * Never applies both simultaneously. Allows explicit legal override.
 */
export function resolveEffectiveTaxMode(
  sellerStateCode: string,
  placeOfSupplyStateCode: string,
  taxTreatment: TaxTreatment = 'AUTO',
): EffectiveTaxMode {
  if (taxTreatment === 'INTRA') return 'INTRA'
  if (taxTreatment === 'INTER') return 'INTER'

  const sellerCode = sellerStateCode.trim().padStart(2, '0')
  const supplyCode = placeOfSupplyStateCode.trim().padStart(2, '0')
  if (sellerCode && supplyCode && sellerCode === supplyCode) {
    return 'INTRA'
  }
  return 'INTER'
}

/**
 * Calculates gross, discount, and taxable value in integer paise using milli-unit precision for quantity.
 * For discountType === 'AMOUNT', discountValue is interpreted in paise.
 * For discountType === 'PERCENT', discountValue is interpreted as percentage (0..100).
 */
export function calculateTaxableValue(
  quantity: number,
  ratePaise: number,
  discountType: DiscountType = 'AMOUNT',
  discountValue: number = 0,
): TaxableBreakdown {
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0
  const safeRatePaise = Number.isFinite(ratePaise) && ratePaise > 0 ? Math.round(ratePaise) : 0

  const qtyMilli = Math.round(safeQty * 1000)
  const grossPaise = Math.round((qtyMilli * safeRatePaise) / 1000)

  let discountPaise = 0
  if (discountValue > 0 && grossPaise > 0) {
    if (discountType === 'PERCENT') {
      const pctBps = Math.min(10000, Math.round(discountValue * 100))
      discountPaise = Math.round((grossPaise * pctBps) / 10000)
    } else {
      discountPaise = Math.min(grossPaise, Math.round(discountValue))
    }
  }

  const taxablePaise = Math.max(0, grossPaise - discountPaise)
  return {
    grossPaise,
    discountPaise,
    taxablePaise,
  }
}

/**
 * Calculates CGST/SGST (intra-state) or IGST (inter-state) in integer paise.
 * Guarantees CGST/SGST and IGST are mutually exclusive.
 */
export function calculateGST(
  taxablePaise: number,
  gstRate: number,
  effectiveTaxMode: EffectiveTaxMode,
): GstBreakdown {
  const safeTaxable = Math.max(0, Math.round(taxablePaise))
  const safeRate = Number.isFinite(gstRate) && gstRate > 0 ? gstRate : 0

  if (safeTaxable === 0 || safeRate === 0) {
    return {
      cgstRate: 0,
      sgstRate: 0,
      igstRate: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      totalTaxPaise: 0,
    }
  }

  const rateBps = Math.round(safeRate * 100)

  if (effectiveTaxMode === 'INTRA') {
    const halfRate = safeRate / 2
    const halfRateBps = rateBps / 2
    const cgstPaise = Math.round((safeTaxable * halfRateBps) / 10000)
    const sgstPaise = Math.round((safeTaxable * halfRateBps) / 10000)
    return {
      cgstRate: halfRate,
      sgstRate: halfRate,
      igstRate: 0,
      cgstPaise,
      sgstPaise,
      igstPaise: 0,
      totalTaxPaise: cgstPaise + sgstPaise,
    }
  }

  const igstPaise = Math.round((safeTaxable * rateBps) / 10000)
  return {
    cgstRate: 0,
    sgstRate: 0,
    igstRate: safeRate,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise,
    totalTaxPaise: igstPaise,
  }
}
