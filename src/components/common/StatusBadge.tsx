import { Badge } from '@/components/ui/badge'

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toUpperCase()
  switch (normalized) {
    case 'PAID':
    case 'ACTIVE':
    case 'INVOICED':
    case 'CONFIRMED':
      return <Badge variant="success">{status.replace(/_/g, ' ')}</Badge>
    case 'PARTIALLY_PAID':
    case 'PARTIALLY_INVOICED':
    case 'PROCESSING':
      return <Badge variant="warning">{status.replace(/_/g, ' ')}</Badge>
    case 'OVERDUE':
    case 'CANCELLED':
    case 'INACTIVE':
      return <Badge variant="destructive">{status.replace(/_/g, ' ')}</Badge>
    case 'UNPAID':
      return <Badge variant="default">{status.replace(/_/g, ' ')}</Badge>
    case 'DRAFT':
    default:
      return <Badge variant="secondary">{status.replace(/_/g, ' ')}</Badge>
  }
}
