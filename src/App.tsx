import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { CreateInvoice } from '@/pages/CreateInvoice'
import { CreditNotes } from '@/pages/CreditNotes'
import { CustomerDetails } from '@/pages/CustomerDetails'
import { Customers } from '@/pages/Customers'
import { Dashboard } from '@/pages/Dashboard'
import { Invoices } from '@/pages/Invoices'
import { Orders } from '@/pages/Orders'
import { Payments } from '@/pages/Payments'
import { Products } from '@/pages/Products'
import { Refunds } from '@/pages/Refunds'
import { Reports } from '@/pages/Reports'
import { Settings } from '@/pages/Settings'
import { Statements } from '@/pages/Statements'
import { useAppStore } from '@/store/useAppStore'

export default function App() {
  const initialized = useAppStore((s) => s.initialized)
  const initialize = useAppStore((s) => s.initialize)
  const refreshFromDatabase = useAppStore((s) => s.refreshFromDatabase)

  useEffect(() => {
    void initialize()
  }, [initialize])

  useEffect(() => {
    if (!initialized || import.meta.env.MODE === 'test') return

    const handleSync = () => {
      if (document.visibilityState === 'visible') {
        void refreshFromDatabase(true)
      }
    }

    window.addEventListener('focus', handleSync)
    document.addEventListener('visibilitychange', handleSync)
    const interval = window.setInterval(handleSync, 15000)

    return () => {
      window.removeEventListener('focus', handleSync)
      document.removeEventListener('visibilitychange', handleSync)
      window.clearInterval(interval)
    }
  }, [initialized, refreshFromDatabase])

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-5 text-center shadow-xs">
          <p className="text-sm font-bold text-slate-900">DEVBHOOMI TRADERS</p>
          <p className="mt-1 text-xs text-slate-500">Loading local accounting database…</p>
        </div>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/customers/:id" element={<CustomerDetails />} />
          <Route path="/products" element={<Products />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/invoices" element={<Invoices />} />
          <Route path="/invoices/new" element={<CreateInvoice />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/credit-notes" element={<CreditNotes />} />
          <Route path="/refunds" element={<Refunds />} />
          <Route path="/statements" element={<Statements />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
