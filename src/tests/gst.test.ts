import { describe, expect, it } from 'vitest'
import { calculateGST, calculateTaxableValue, resolveEffectiveTaxMode } from '@/services/accounting/gstCalculator'
import { calculateInvoiceTotal } from '@/services/accounting/invoiceCalculator'
import { amountInIndianWords, formatINR } from '@/utils/formatters'

describe('GST & Invoice Calculation Engine', () => {
  it('resolves intra-state vs inter-state and respects explicit legal override', () => {
    expect(resolveEffectiveTaxMode('06', '06', 'AUTO')).toBe('INTRA')
    expect(resolveEffectiveTaxMode('06', '07', 'AUTO')).toBe('INTER')
    expect(resolveEffectiveTaxMode('06', '06', 'INTER')).toBe('INTER')
    expect(resolveEffectiveTaxMode('06', '07', 'INTRA')).toBe('INTRA')
  })

  it('calculates intra-state CGST + SGST without ever applying IGST simultaneously', () => {
    const gst = calculateGST(3435740, 18, 'INTRA')
    expect(gst.cgstRate).toBe(9)
    expect(gst.sgstRate).toBe(9)
    expect(gst.igstRate).toBe(0)
    expect(gst.cgstPaise).toBe(309217) // ₹3,092.17
    expect(gst.sgstPaise).toBe(309217) // ₹3,092.17
    expect(gst.igstPaise).toBe(0)
    expect(gst.totalTaxPaise).toBe(618434)
  })

  it('calculates inter-state IGST with zero CGST and SGST', () => {
    const gst = calculateGST(100000, 18, 'INTER')
    expect(gst.cgstPaise).toBe(0)
    expect(gst.sgstPaise).toBe(0)
    expect(gst.igstPaise).toBe(18000)
    expect(gst.totalTaxPaise).toBe(18000)
  })

  it('computes exact demo invoice DBT/26/27-016 totals and Indian words', () => {
    const calc = calculateInvoiceTotal({
      items: [
        {
          id: 'line1',
          description: 'Packing material, 20X30, 30 X 50',
          hsnCode: '39201012',
          quantity: 213.4,
          unit: 'KG',
          ratePaise: 16100,
          discountType: 'AMOUNT',
          discountValue: 0,
          gstRate: 18,
        },
      ],
      effectiveTaxMode: 'INTRA',
      freightChargesPaise: 10000,
      freightTaxable: false,
      packingChargesPaise: 0,
      packingTaxable: false,
      otherChargesPaise: 0,
      otherTaxable: false,
      additionalChargesGstRate: 18,
      invoiceDiscountPaise: 0,
      autoRoundOff: false,
    })

    expect(calc.itemsTaxablePaise).toBe(3435740) // ₹34,357.40
    expect(calc.cgstTotalPaise).toBe(309217) // ₹3,092.17
    expect(calc.sgstTotalPaise).toBe(309217) // ₹3,092.17
    expect(calc.igstTotalPaise).toBe(0)
    expect(calc.grandTotalPaise).toBe(4064174) // ₹40,641.74
    expect(formatINR(calc.grandTotalPaise)).toBe('₹40,641.74')
    expect(calc.amountInWords).toBe(
      'FORTY THOUSAND SIX HUNDRED FORTY ONE RUPEES SEVENTY FOUR PAISE ONLY.',
    )
  })

  it('handles multiple GST rates, taxable freight, discounts, and auto round-off', () => {
    const lineA = calculateTaxableValue(10, 10000, 'PERCENT', 10) // 1000 - 10% = 900.00
    expect(lineA.taxablePaise).toBe(90000)

    const calc = calculateInvoiceTotal({
      items: [
        {
          id: 'l1',
          description: 'Item 5%',
          hsnCode: '1001',
          quantity: 10,
          unit: 'KG',
          ratePaise: 10000,
          discountType: 'PERCENT',
          discountValue: 10, // ₹900 taxable @ 5% = ₹45 tax
          gstRate: 5,
        },
        {
          id: 'l2',
          description: 'Item 18%',
          hsnCode: '3920',
          quantity: 2,
          unit: 'NOS',
          ratePaise: 50055, // ₹1,001.10 taxable @ 18%
          discountType: 'AMOUNT',
          discountValue: 0,
          gstRate: 18,
        },
      ],
      effectiveTaxMode: 'INTER',
      freightChargesPaise: 10000, // ₹100 freight taxable @ 18% = ₹18
      freightTaxable: true,
      packingChargesPaise: 0,
      packingTaxable: false,
      otherChargesPaise: 0,
      otherTaxable: false,
      additionalChargesGstRate: 18,
      invoiceDiscountPaise: 0,
      autoRoundOff: true,
    })

    expect(calc.totalTaxablePaise).toBe(90000 + 100110 + 10000) // 200110 (₹2,001.10)
    expect(calc.igstTotalPaise).toBe(4500 + 18020 + 1800) // 24320
    expect(calc.subtotalBeforeRoundOffPaise).toBe(224430) // ₹2,244.30
    expect(calc.roundOffPaise).toBe(-30) // -₹0.30
    expect(calc.grandTotalPaise).toBe(224400) // ₹2,244.00
    expect(amountInIndianWords(1000000)).toBe('TEN THOUSAND RUPEES ONLY.')
  })
})
