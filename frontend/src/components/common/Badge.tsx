import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type BadgeTone =
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'navy'
  | 'neutral';

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  success:
    'bg-[var(--te-status-success-bg)] text-[var(--te-status-success-text)] border-[var(--te-status-success-border)]',
  warning:
    'bg-[var(--te-status-warning-bg)] text-[var(--te-status-warning-text)] border-[var(--te-status-warning-border)]',
  danger:
    'bg-[var(--te-status-danger-bg)] text-[var(--te-status-danger-text)] border-[var(--te-status-danger-border)]',
  info:
    'bg-[var(--te-status-info-bg)] text-[var(--te-status-info-text)] border-[var(--te-status-info-border)]',
  navy:
    'bg-primary-navy/8 text-primary-navy border-primary-navy/20',
  neutral:
    'bg-surface-muted text-text-secondary border-border-subtle',
};

export function Badge({ tone = 'neutral', children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
