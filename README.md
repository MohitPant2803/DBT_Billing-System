# DEVBHOOMI TRADERS — Billing, GST Invoicing & Accounting System

A complete local-first GST billing, invoicing, customer ledger, payment reconciliation, and financial reporting web application built exclusively for **DEVBHOOMI TRADERS**.

## Features

- **Dashboard**: Real-time metrics (Sales, Collections, Outstanding Receivables, GST Charged, Advances, Refunds), period filters, and Recharts analytics.
- **GST Invoice Generator & A4 PDF**: Intra-state (`CGST + SGST`) and Inter-state (`IGST`) calculations in integer paise, Freight charges, Round-off, Indian currency amount in words, commercial A4 invoice preview, and vector PDF download/print.
- **Customer & Product Management**: Duplicate-safe customer accounts with opening Dr/Cr balances, Bill To / Ship To addresses, dedicated 8-tab customer profile & ledger, and product catalogue with HSN codes and optional inventory.
- **Orders & Partial Invoicing**: Track ordered, invoiced, and remaining quantities across multiple invoices with over-invoicing protection.
- **Payments, Advances, Credit Notes & Refunds**: Partial/instalment payments, multi-invoice allocation, FIFO auto-allocation, unallocated customer advances, GST credit notes, instalment refunds, and official receipt PDFs.
- **Customer Ledger & Business Reports**: Deterministic running-balance statements (`Dr`/`Cr`), all-customer outstanding, sales, payment collection, GST summary, complete transactions, and monthly reports with PDF & CSV exports.
- **Offline Persistence**: Built on IndexedDB via Dexie.js with a modular repository layer ready for future MongoDB integration.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide Icons, React Router
- **State & Forms**: Zustand, React Hook Form, Zod
- **Storage**: Dexie.js (IndexedDB) + repository interfaces
- **Charts & PDF**: Recharts, jsPDF, jspdf-autotable
- **Testing**: Vitest, React Testing Library, fake-indexeddb

## Local Setup

```bash
npm install
cp .env.example .env
npm run dev
```

## Scripts

- `npm run dev` — Start Vite development server
- `npm run build` — TypeScript check & production build
- `npm run test:run` — Run unit, PDF, and IndexedDB persistence tests
- `npm run lint` — Run oxlint

## Environment Variables

See `.env.example`. Copy it to `.env` and set your `MONGODB_URI` when integrating MongoDB in the backend stage. (`.env` is gitignored so credentials are never committed.)
