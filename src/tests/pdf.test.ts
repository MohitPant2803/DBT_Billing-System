import { describe, expect, it } from 'vitest'
import { createDemoDataset } from '@/tests/testFixtures'
import { generateLedgerEntries } from '@/services/accounting/ledgerCalculator'
import { calculateOutstanding } from '@/services/accounting/outstandingCalculator'
import {
  calculateBusinessSales,
  calculateCustomerSalesReport,
  calculatePaymentCollectionReport,
} from '@/services/accounting/salesAndReportsCalculator'
import { buildCreditNotePdfDoc } from '@/services/pdf/creditNotePdf'
import { buildInvoicePdfDoc } from '@/services/pdf/invoicePdf'
import { buildReceiptPdfDoc } from '@/services/pdf/receiptPdf'
import { buildRefundPdfDoc } from '@/services/pdf/refundPdf'
import {
  generateBusinessTransactionsPdf,
  generateGstSummaryPdf,
  generateOutstandingReportPdf,
  generatePaymentCollectionReportPdf,
  generateSalesReportPdf,
} from '@/services/pdf/reportPdf'
import { buildCustomerStatementPdfDoc } from '@/services/pdf/statementPdf'

describe('PDF Generation Services', () => {
  it('generates valid single-page invoice PDF and multi-page invoice PDF', () => {
    const demo = createDemoDataset()
    const sampleInv = demo.invoices.find((i) => i.invoiceNumber === 'DBT/26/27-016')!

    const singleDoc = buildInvoicePdfDoc(sampleInv)
    expect(singleDoc.getNumberOfPages()).toBe(1)
    const singleBytes = singleDoc.output('arraybuffer')
    expect(singleBytes.byteLength).toBeGreaterThan(2000)

    // Multi-page invoice (50 line items)
    const manyItems = Array.from({ length: 50 }, (_, idx) => ({
      ...sampleInv.items[0],
      id: `item_${idx}`,
      description: `Packing Material Batch #${idx + 1} (30x50 Micron Film)`,
    }))
    const multiDoc = buildInvoicePdfDoc({ ...sampleInv, items: manyItems })
    expect(multiDoc.getNumberOfPages()).toBeGreaterThan(1)
  })

  it('generates multi-page customer ledger statement PDF cleanly', () => {
    const demo = createDemoDataset()
    const abr = demo.customers[0]

    // Add 45 extra invoices to force multi-page statement pagination
    const extraInvoices = Array.from({ length: 45 }, (_, idx) => ({
      ...demo.invoices[0],
      id: `extra_${idx}`,
      invoiceNumber: `DBT/26/27-${String(100 + idx)}`,
      invoiceDate: '2026-10-15',
    }))

    const statement = generateLedgerEntries(
      abr,
      [...demo.invoices, ...extraInvoices],
      demo.payments,
      demo.creditNotes,
      demo.refunds,
      { fromDate: '2026-03-14', toDate: '2026-12-31' },
    )

    const stmtDoc = buildCustomerStatementPdfDoc(statement, demo.settings)
    expect(stmtDoc.getNumberOfPages()).toBeGreaterThan(1)
    expect(stmtDoc.output('arraybuffer').byteLength).toBeGreaterThan(3000)
  })

  it('generates receipt, credit note, refund, and all business report PDFs cleanly', () => {
    const demo = createDemoDataset()
    const receiptDoc = buildReceiptPdfDoc(demo.payments[0])
    expect(receiptDoc.getNumberOfPages()).toBe(1)

    const sampleInv = demo.invoices.find((i) => i.invoiceNumber === 'DBT/26/27-016')!
    const cnDoc = buildCreditNotePdfDoc({
      id: 'cn1',
      creditNoteNumber: 'CN/26/27-001',
      customerId: demo.customers[0].id,
      invoiceId: sampleInv.id,
      invoiceNumber: sampleInv.invoiceNumber,
      date: '2026-12-10',
      reason: 'Return',
      effectiveTaxMode: 'INTRA',
      items: [
        {
          id: 'cni1',
          description: 'Packing material',
          hsnCode: '39201012',
          returnedQty: 10,
          unit: 'KG',
          ratePaise: 16100,
          taxablePaise: 161000,
          gstRate: 18,
          cgstPaise: 14490,
          sgstPaise: 14490,
          igstPaise: 0,
          totalTaxPaise: 28980,
          totalPaise: 189980,
        },
      ],
      taxableTotalPaise: 161000,
      cgstTotalPaise: 14490,
      sgstTotalPaise: 14490,
      igstTotalPaise: 0,
      totalGstPaise: 28980,
      roundOffPaise: 0,
      grandTotalPaise: 189980,
      amountInWords: 'ONE THOUSAND EIGHT HUNDRED NINETY NINE RUPEES EIGHTY PAISE ONLY.',
      sellerSnapshot: sampleInv.sellerSnapshot,
      customerSnapshot: sampleInv.customerSnapshot,
      status: 'ACTIVE',
      isDemo: false,
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    })
    expect(cnDoc.getNumberOfPages()).toBe(1)

    const rfDoc = buildRefundPdfDoc({
      id: 'rf1',
      refundNumber: 'REF/26/27-001',
      customerId: demo.customers[0].id,
      date: '2026-12-11',
      amountPaise: 500000,
      mode: 'NEFT',
      accountName: 'KOTAK Mahindra BANK',
      referenceNumber: 'UTR123',
      reason: 'Advance refund',
      refundSource: 'ADVANCE',
      remarks: '',
      sellerSnapshot: sampleInv.sellerSnapshot,
      customerSnapshot: sampleInv.customerSnapshot,
      status: 'ACTIVE',
      isDemo: false,
      createdAt: '2026-12-11T10:00:00Z',
      updatedAt: '2026-12-11T10:00:00Z',
    })
    expect(rfDoc.getNumberOfPages()).toBe(1)

    const balances = calculateOutstanding(
      demo.customers,
      demo.invoices,
      demo.payments,
      demo.creditNotes,
      demo.refunds,
    )
    const salesSummary = calculateBusinessSales(demo.invoices, demo.creditNotes)
    const ranking = calculateCustomerSalesReport(
      demo.customers,
      demo.invoices,
      demo.payments,
      demo.creditNotes,
      demo.refunds,
    )
    const collectionSummary = calculatePaymentCollectionReport(demo.payments, demo.refunds)

    expect(
      generateOutstandingReportPdf(demo.customers, balances, demo.settings, 'blobUrl'),
    ).toBeTruthy()
    expect(
      generateSalesReportPdf(
        salesSummary,
        ranking,
        '2026-04-01',
        '2027-03-31',
        demo.settings,
        'blobUrl',
      ),
    ).toBeTruthy()
    expect(
      generatePaymentCollectionReportPdf(
        collectionSummary,
        '2026-04-01',
        '2027-03-31',
        demo.settings,
        'blobUrl',
      ),
    ).toBeTruthy()
    expect(
      generateGstSummaryPdf(salesSummary, '2026-04-01', '2027-03-31', demo.settings, 'blobUrl'),
    ).toBeTruthy()
    expect(
      generateBusinessTransactionsPdf([], '2026-04-01', '2027-03-31', demo.settings, 'blobUrl'),
    ).toBeTruthy()
  })
})
