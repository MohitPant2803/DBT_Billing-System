import { INDIAN_STATES } from '@/constants/businessDefaults'

export function toPaise(rupees: number | string): number {
  if (typeof rupees === 'string') {
    const cleaned = rupees.replace(/,/g, '').trim()
    if (!cleaned) return 0
    const parsed = Number(cleaned)
    return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0
  }
  return Number.isFinite(rupees) ? Math.round(rupees * 100) : 0
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100
}

export function formatINR(paise: number, options?: { showSymbol?: boolean; showSign?: boolean }): string {
  const showSymbol = options?.showSymbol ?? true
  const showSign = options?.showSign ?? false
  const rounded = Math.round(paise)
  const isNegative = rounded < 0
  const absRupees = Math.abs(rounded) / 100
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(absRupees)

  const prefix = isNegative ? '-' : showSign && rounded > 0 ? '+' : ''
  return `${prefix}${showSymbol ? '₹' : ''}${formatted}`
}

export function formatBalanceWithType(signedPaise: number): string {
  const absPaise = Math.abs(Math.round(signedPaise))
  if (absPaise === 0) return `${formatINR(0)} Dr`
  const type = signedPaise >= 0 ? 'Dr' : 'Cr'
  return `${formatINR(absPaise)} ${type}`
}

export function formatQuantity(qty: number): string {
  if (!Number.isFinite(qty)) return '0'
  return Number.isInteger(qty) ? String(qty) : qty.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
}

export function formatQuantityFixed3(qty: number): string {
  if (!Number.isFinite(qty)) return '0.000'
  return qty.toFixed(3)
}

export function formatDateDDMMYYYY(isoDate: string | undefined | null): string {
  if (!isoDate) return '-'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim())
  if (!match) return isoDate
  return `${match[3]}-${match[2]}-${match[1]}`
}

export function formatDateLedger(isoDate: string | undefined | null): string {
  if (!isoDate) return '-'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim())
  if (!match) return isoDate
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const monthIdx = Number(match[2]) - 1
  return `${match[3]}-${months[monthIdx] ?? match[2]}-${match[1]}`
}

export function todayISO(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

export function getFinancialYearShort(isoDate: string): string {
  const [yStr, mStr] = isoDate.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  const startYear = month >= 4 ? year : year - 1
  const endYear = startYear + 1
  return `${String(startYear).slice(-2)}/${String(endYear).slice(-2)}`
}

export function getFinancialYearRange(fyStartYear: number): { fromDate: string; toDate: string; label: string } {
  const endYear = fyStartYear + 1
  return {
    fromDate: `${fyStartYear}-04-01`,
    toDate: `${endYear}-03-31`,
    label: `FY ${fyStartYear}-${String(endYear).slice(-2)}`,
  }
}

export function getCurrentFinancialYearRange(referenceISO: string = todayISO()): {
  fromDate: string
  toDate: string
  label: string
  startYear: number
} {
  const [yStr, mStr] = referenceISO.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  const startYear = month >= 4 ? year : year - 1
  return {
    ...getFinancialYearRange(startYear),
    startYear,
  }
}

export function extractStateFromGSTIN(gstin: string): { stateCode: string; stateName: string } | null {
  const trimmed = gstin.trim().toUpperCase()
  if (trimmed.length < 2) return null
  const code = trimmed.slice(0, 2)
  const match = INDIAN_STATES.find((s) => s.code === code)
  return match ? { stateCode: match.code, stateName: match.name } : null
}

const ONES = [
  '',
  'ONE',
  'TWO',
  'THREE',
  'FOUR',
  'FIVE',
  'SIX',
  'SEVEN',
  'EIGHT',
  'NINE',
  'TEN',
  'ELEVEN',
  'TWELVE',
  'THIRTEEN',
  'FOURTEEN',
  'FIFTEEN',
  'SIXTEEN',
  'SEVENTEEN',
  'EIGHTEEN',
  'NINETEEN',
]

const TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY']

function twoDigitWords(n: number): string {
  if (n === 0) return ''
  if (n < 20) return ONES[n]
  const ten = Math.floor(n / 10)
  const one = n % 10
  return one ? `${TENS[ten]} ${ONES[one]}` : TENS[ten]
}

function threeDigitWords(n: number): string {
  if (n === 0) return ''
  const hundred = Math.floor(n / 100)
  const rem = n % 100
  const parts: string[] = []
  if (hundred > 0) parts.push(`${ONES[hundred]} HUNDRED`)
  if (rem > 0) parts.push(twoDigitWords(rem))
  return parts.join(' ')
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'ZERO'
  let n = Math.floor(Math.abs(num))
  const parts: string[] = []

  const crores = Math.floor(n / 10000000)
  n %= 10000000
  if (crores > 0) {
    parts.push(`${crores >= 100 ? integerToIndianWords(crores) : twoDigitWords(crores)} CRORE`)
  }

  const lakhs = Math.floor(n / 100000)
  n %= 100000
  if (lakhs > 0) {
    parts.push(`${twoDigitWords(lakhs)} LAKH`)
  }

  const thousands = Math.floor(n / 1000)
  n %= 1000
  if (thousands > 0) {
    parts.push(`${twoDigitWords(thousands)} THOUSAND`)
  }

  if (n > 0) {
    parts.push(threeDigitWords(n))
  }

  return parts.join(' ').trim()
}

export function amountInIndianWords(paise: number): string {
  const absPaise = Math.abs(Math.round(paise))
  const rupees = Math.floor(absPaise / 100)
  const remainderPaise = absPaise % 100

  const rupeeWords = `${integerToIndianWords(rupees)} ${rupees === 1 ? 'RUPEE' : 'RUPEES'}`
  if (remainderPaise === 0) {
    return `${rupeeWords} ONLY.`
  }
  const paiseWords = `${twoDigitWords(remainderPaise)} PAISE`
  return `${rupeeWords} ${paiseWords} ONLY.`
}

export function formatInvoiceNumber(prefix: string, financialYear: string, sequence: number): string {
  const cleanPrefix = prefix.trim().toUpperCase() || 'DBT'
  const cleanFY = financialYear.trim() || getFinancialYearShort(todayISO())
  return `${cleanPrefix}/${cleanFY}-${String(sequence).padStart(3, '0')}`
}

export function formatDocNumber(prefix: string, financialYear: string, sequence: number): string {
  return `${prefix}/${financialYear}-${String(sequence).padStart(3, '0')}`
}

export function downloadCSV(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (cell: string | number): string => {
    const str = String(cell ?? '')
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ]
  const blob = new Blob([csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}
