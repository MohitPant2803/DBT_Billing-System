import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FilePlus2,
  FileText,
  Info,
  LayoutDashboard,
  Menu,
  Package,
  ReceiptIndianRupee,
  RefreshCw,
  Settings,
  Users,
  X,
  AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store/useAppStore'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  matchPaths?: string[]
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/orders', label: 'Orders', icon: ClipboardList },
  { to: '/invoices', label: 'Invoices', icon: FileText, matchPaths: ['/invoices/new'] },
  { to: '/payments', label: 'Payments & Receipts', icon: CreditCard },
  {
    to: '/credit-notes',
    label: 'Credit Notes & Refunds',
    icon: ReceiptIndianRupee,
    matchPaths: ['/refunds'],
  },
  { to: '/statements', label: 'Customer Statements', icon: BookOpen },
  { to: '/reports', label: 'Business Reports', icon: BarChart3 },
  { to: '/settings', label: 'Business Settings', icon: Settings },
]

export function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const settings = useAppStore((s) => s.settings)
  const storageMode = useAppStore((s) => s.storageMode)
  const syncing = useAppStore((s) => s.syncing)
  const dbError = useAppStore((s) => s.dbError)
  const refreshFromDatabase = useAppStore((s) => s.refreshFromDatabase)
  const toasts = useAppStore((s) => s.toasts)
  const dismissToast = useAppStore((s) => s.dismissToast)
  const isCreateInvoicePage = location.pathname === '/invoices/new'

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-slate-900 text-slate-100 no-print">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-800 px-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">
              {settings.businessName}
            </p>
            <p className="truncate text-[11px] text-slate-400">GSTIN: {settings.gstin}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors',
                    isActive
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="border-t border-slate-800 p-3">
          <div className="rounded-md bg-slate-800/80 p-2.5 text-[11px] text-slate-300">
            <p className="font-semibold text-white">
              {storageMode === 'mongodb' ? 'MongoDB Atlas Sync' : 'Local Storage'}
            </p>
            <p className="mt-0.5 text-slate-400">
              {dbError
                ? 'Connection error — check MONGODB_URI'
                : storageMode === 'mongodb'
                  ? `Connected · FY ${settings.financialYear}`
                  : `IndexedDB active · FY ${settings.financialYear}`}
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-slate-900 text-slate-100">
            <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
              <span className="text-sm font-bold text-white">{settings.businessName}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium',
                        isActive
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-3 backdrop-blur-xs sm:px-6 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="truncate text-sm font-bold text-slate-900 lg:hidden">
                {settings.businessName}
              </span>
              <span className="hidden lg:inline-block text-xs font-medium text-slate-500">
                {settings.businessName} · FY {settings.financialYear}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {storageMode === 'mongodb' && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={syncing}
                onClick={() => void refreshFromDatabase(false)}
                title="Sync latest data from MongoDB Atlas"
                className="px-2 text-xs text-slate-600"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} />
                <span className="hidden md:inline">Sync</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navigate('/payments')}
              className="hidden sm:inline-flex"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Record Payment
            </Button>
            <Button type="button" size="sm" onClick={() => navigate('/invoices/new')}>
              <FilePlus2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Create Invoice</span>
              <span className="sm:hidden">New Bill</span>
            </Button>
          </div>
        </header>

        {/* Page Body */}
        <main className={cn('flex-1 p-3 sm:p-6 max-w-[1440px] w-full mx-auto', !isCreateInvoicePage && 'pb-20 lg:pb-6')}>
          {dbError && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              <div>
                <p className="font-bold">MongoDB Connection Error</p>
                <p className="mt-0.5">
                  {dbError}. Ensure the backend API is running and <code>MONGODB_URI</code> is set
                  in your environment variables.
                </p>
              </div>
            </div>
          )}
          <Outlet />
        </main>

        {/* Mobile Bottom App Bar */}
        {!isCreateInvoicePage && (
          <nav
            aria-label="Mobile navigation"
            className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-xs lg:hidden no-print"
          >
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center py-2 text-[10px] font-medium',
                  isActive ? 'text-indigo-600' : 'text-slate-500',
                )
              }
            >
              <LayoutDashboard className="h-4 w-4 mb-0.5" />
              Home
            </NavLink>
            <NavLink
              to="/customers"
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center py-2 text-[10px] font-medium',
                  isActive ? 'text-indigo-600' : 'text-slate-500',
                )
              }
            >
              <Users className="h-4 w-4 mb-0.5" />
              Parties
            </NavLink>
            <NavLink
              to="/invoices"
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center py-2 text-[10px] font-medium',
                  isActive ? 'text-indigo-600' : 'text-slate-500',
                )
              }
            >
              <FileText className="h-4 w-4 mb-0.5" />
              Invoices
            </NavLink>
            <NavLink
              to="/payments"
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center py-2 text-[10px] font-medium',
                  isActive ? 'text-indigo-600' : 'text-slate-500',
                )
              }
            >
              <CreditCard className="h-4 w-4 mb-0.5" />
              Payments
            </NavLink>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex flex-col items-center justify-center py-2 text-[10px] font-medium text-slate-500"
            >
              <Menu className="h-4 w-4 mb-0.5" />
              More
            </button>
          </nav>
        )}
      </div>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 no-print">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={cn(
                'flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm shadow-lg bg-white',
                toast.type === 'success' && 'border-emerald-200 text-emerald-900',
                toast.type === 'error' && 'border-rose-200 text-rose-900',
                toast.type === 'info' && 'border-indigo-200 text-indigo-900',
              )}
            >
              {toast.type === 'success' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
              )}
              {toast.type === 'error' && (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              )}
              {toast.type === 'info' && (
                <Info className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" />
              )}
              <span className="flex-1 text-xs font-medium leading-relaxed">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
