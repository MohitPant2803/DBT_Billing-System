export interface UiPreferences {
  sidebarCollapsed: boolean
  dashboardDatePreset:
    | 'TODAY'
    | 'THIS_WEEK'
    | 'THIS_MONTH'
    | 'THIS_FY'
    | 'PREV_FY'
    | 'CUSTOM'
  customFromDate?: string
  customToDate?: string
}

const PREFS_KEY = 'devbhoomi_traders_ui_prefs_v1'

const DEFAULT_PREFS: UiPreferences = {
  sidebarCollapsed: false,
  dashboardDatePreset: 'THIS_FY',
}

export const LocalStorageAdapter = {
  getPreferences(): UiPreferences {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY)
      if (!raw) return DEFAULT_PREFS
      const parsed = JSON.parse(raw) as Partial<UiPreferences>
      return { ...DEFAULT_PREFS, ...parsed }
    } catch {
      return DEFAULT_PREFS
    }
  },

  savePreferences(partial: Partial<UiPreferences>): UiPreferences {
    const next = { ...this.getPreferences(), ...partial }
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage quota errors for non-critical UI prefs
    }
    return next
  },
}
