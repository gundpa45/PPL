import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface CardProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  noPadding?: boolean;
}

export function Card({
  title,
  subtitle,
  action,
  children,
  className,
  contentClassName,
  noPadding = false,
}: CardProps) {
  const hasHeader = Boolean(title || subtitle || action);

  return (
    <section className={cn('te-card', className)}>
      {hasHeader && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0">
            {title && (
              <h2 className="text-base font-semibold text-primary-navy">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-text-secondary">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn(!noPadding && 'p-5', contentClassName)}>{children}</div>
    </section>
  );
}
