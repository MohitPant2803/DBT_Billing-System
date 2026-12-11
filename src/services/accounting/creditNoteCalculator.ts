import { calculateGST, calculateTaxableValue } from '@/services/accounting/gstCalculator'
import type { CreditNoteItem, EffectiveTaxMode } from '@/types/accounting'
import { amountInIndianWords } from '@/utils/formatters'

export interface CreditNoteLineInput {
  id: string
  invoiceItemId?: string
  productId?: string
  description: string
  hsnCode: string
  returnedQty: number
  unit: string
  ratePaise: number
  gstRate: number
}

export interface CreditNoteCalculationResult {
  items: CreditNoteItem[]
  taxableTotalPaise: number
  cgstTotalPaise: number
  sgstTotalPaise: number
  igstTotalPaise: number
  totalGstPaise: number
  roundOffPaise: number
  grandTotalPaise: number
  amountInWords: string
}

export function calculateCreditNoteTotal(
  lines: CreditNoteLineInput[],
  effectiveTaxMode: EffectiveTaxMode,
  autoRoundOff: boolean = false,
): CreditNoteCalculationResult {
  const items: CreditNoteItem[] = lines.map((line) => {
    const taxable = calculateTaxableValue(line.returnedQty, line.ratePaise, 'AMOUNT', 0)
    const gst = calculateGST(taxable.taxablePaise, line.gstRate, effectiveTaxMode)
    return {
      ...line,
      taxablePaise: taxable.taxablePaise,
      cgstPaise: gst.cgstPaise,
      sgstPaise: gst.sgstPaise,
      igstPaise: gst.igstPaise,
      totalTaxPaise: gst.totalTaxPaise,
      totalPaise: taxable.taxablePaise + gst.totalTaxPaise,
    }
  })

  const taxableTotalPaise = items.reduce((s, item) => s + item.taxablePaise, 0)
  const cgstTotalPaise = items.reduce((s, item) => s + item.cgstPaise, 0)
  const sgstTotalPaise = items.reduce((s, item) => s + item.sgstPaise, 0)
  const igstTotalPaise = items.reduce((s, item) => s + item.igstPaise, 0)
  const totalGstPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise
  const rawTotal = taxableTotalPaise + totalGstPaise

  const roundOffPaise = autoRoundOff ? Math.round(rawTotal / 100) * 100 - rawTotal : 0
  const grandTotalPaise = Math.max(0, rawTotal + roundOffPaise)

  return {
    items,
    taxableTotalPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    igstTotalPaise,
    totalGstPaise,
    roundOffPaise,
    grandTotalPaise,
    amountInWords: amountInIndianWords(grandTotalPaise),
  }
}
