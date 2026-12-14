import {
  AlertCircle,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
} from 'lucide-react';
import { Badge, type BadgeTone } from './Badge';

const STATUS_TONE_MAP: Record<string, BadgeTone> = {
  // Orders & Operations
  Active: 'info',
  'In Progress': 'info',
  Completed: 'success',
  Pending: 'warning',
  'Not Started': 'neutral',
  Paused: 'warning',
  Delayed: 'danger',

  // Priorities
  High: 'danger',
  Normal: 'navy',
  Low: 'neutral',

  // Material Readiness
  Ready: 'success',
  Partial: 'warning',
  Shortage: 'danger',

  // Quality & Rework
  Passed: 'success',
  'Partial Hold': 'warning',
  Rejected: 'danger',
  Reinspected: 'info',
  None: 'neutral',
  'Pending Rework': 'warning',
  'In Rework': 'info',
  'Repair Completed': 'info',
  'Reinspected - Accepted': 'success',
  'Reinspected - Scrapped': 'danger',

  // Issues
  Open: 'danger',
  Resolved: 'success',
  'Line Stoppage': 'danger',
  Medium: 'warning',

  // SCM Handover Receipt
  'Pending SCM Receipt': 'warning',
  'Partially Received': 'info',
  'Received by SCM': 'success',

  // Sales Order Verification (Sales & CRM -> Production)
  'Pending Verification': 'warning',
  Verified: 'success',
  'Clarification Requested': 'warning',
  Confirmed: 'navy',
  'In Production': 'info',
  Fulfilled: 'success',
  Cancelled: 'danger',

  // Masters & Origins
  Inactive: 'neutral',
  Planning: 'navy',
  Manual: 'info',
};

function renderStatusIcon(tone: BadgeTone, status: string) {
  if (status === 'Paused') {
    return <PauseCircle className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  if (tone === 'success') {
    return <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  if (tone === 'danger') {
    return <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  if (tone === 'warning') {
    return <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  if (tone === 'info') {
    return <PlayCircle className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  return null;
}

interface StatusBadgeProps {
  status: string;
  showIcon?: boolean;
  className?: string;
}

export function StatusBadge({
  status,
  showIcon = true,
  className,
}: StatusBadgeProps) {
  const tone = STATUS_TONE_MAP[status] ?? 'neutral';
  return (
    <Badge tone={tone} className={className}>
      {showIcon && renderStatusIcon(tone, status)}
      <span>{status}</span>
    </Badge>
  );
}
