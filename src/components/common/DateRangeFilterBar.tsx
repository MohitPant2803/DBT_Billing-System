import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select'
import { getCurrentFinancialYearRange, getFinancialYearRange, todayISO } from '@/utils/formatters'

export type DatePreset =
  | 'TODAY'
  | 'THIS_WEEK'
  | 'THIS_MONTH'
  | 'THIS_FY'
  | 'PREV_FY'
  | 'CUSTOM'

export function resolveDatePresetRange(
  preset: DatePreset,
  customFrom?: string,
  customTo?: string,
): { fromDate: string; toDate: string } {
  const today = todayISO()
  const [y, m, d] = today.split('-').map(Number)
  const currentFy = getCurrentFinancialYearRange(today)

  switch (preset) {
    case 'TODAY':
      return { fromDate: today, toDate: today }
    case 'THIS_WEEK': {
      const dt = new Date(Date.UTC(y, m - 1, d))
      const day = dt.getUTCDay()
      const diff = day === 0 ? 6 : day - 1 // Monday start
      dt.setUTCDate(dt.getUTCDate() - diff)
      const fromDate = dt.toISOString().slice(0, 10)
      return { fromDate, toDate: today }
    }
    case 'THIS_MONTH': {
      const fromDate = `${String(y)}-${String(m).padStart(2, '0')}-01`
      return { fromDate, toDate: today }
    }
    case 'THIS_FY':
      return { fromDate: currentFy.fromDate, toDate: currentFy.toDate }
    case 'PREV_FY': {
      const prev = getFinancialYearRange(currentFy.startYear - 1)
      return { fromDate: prev.fromDate, toDate: prev.toDate }
    }
    case 'CUSTOM':
    default:
      return {
        fromDate: customFrom || currentFy.fromDate,
        toDate: customTo || today,
      }
  }
}

interface DateRangeFilterBarProps {
  preset: DatePreset
  fromDate: string
  toDate: string
  onPresetChange: (preset: DatePreset) => void
  onCustomRangeChange: (fromDate: string, toDate: string) => void
}

export function DateRangeFilterBar({
  preset,
  fromDate,
  toDate,
  onPresetChange,
  onCustomRangeChange,
}: DateRangeFilterBarProps) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center w-full sm:w-auto">
      <SelectField
        aria-label="Date preset"
        value={preset}
        onChange={(e) => onPresetChange(e.target.value as DatePreset)}
        className="w-full sm:w-44 h-8 text-xs"
      >
        <option value="TODAY">Today</option>
        <option value="THIS_WEEK">This Week</option>
        <option value="THIS_MONTH">This Month</option>
        <option value="THIS_FY">This Financial Year</option>
        <option value="PREV_FY">Previous Financial Year</option>
        <option value="CUSTOM">Custom Date Range</option>
      </SelectField>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:flex">
        <Input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => {
            onPresetChange('CUSTOM')
            onCustomRangeChange(e.target.value, toDate)
          }}
          className="h-8 w-full sm:w-36 text-xs"
        />
        <span className="text-xs text-slate-400">to</span>
        <Input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => {
            onPresetChange('CUSTOM')
            onCustomRangeChange(fromDate, e.target.value)
          }}
          className="h-8 w-full sm:w-36 text-xs"
        />
      </div>
    </div>
  )
}
