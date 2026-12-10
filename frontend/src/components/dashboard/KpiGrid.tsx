import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  PackageCheck,
  ShieldAlert,
} from 'lucide-react';
import type { ProductionKpiSummary } from '@/types';
import { formatNumber } from '@/utils/formatters';
import { cn } from '@/utils/cn';

interface KpiGridProps {
  kpis: ProductionKpiSummary;
}

export function KpiGrid({ kpis }: KpiGridProps) {
  const cards = [
    {
      label: 'Total Active Orders',
      value: formatNumber(kpis.totalActiveOrders),
      subtext: 'In-flight manufacturing orders',
      to: '/orders?status=Active',
      icon: Activity,
      accentClass: 'bg-light-aqua text-deep-teal',
      borderAccent: 'border-l-brand-teal',
    },
    {
      label: 'Orders Due Today',
      value: formatNumber(kpis.ordersDueToday),
      subtext: 'Target completion today',
      to: '/orders',
      icon: CalendarClock,
      accentClass: 'bg-primary-navy/8 text-primary-navy',
      borderAccent: 'border-l-primary-navy',
    },
    {
      label: 'Overdue Orders',
      value: formatNumber(kpis.overdueOrders),
      subtext: 'Past due date — needs action',
      to: '/orders?status=Delayed',
      icon: AlertTriangle,
      accentClass:
        'bg-[var(--te-status-danger-bg)] text-[var(--te-status-danger-text)]',
      borderAccent: 'border-l-[#B91C1C]',
    },
    {
      label: 'Completed Orders',
      value: formatNumber(kpis.completedOrders),
      subtext: 'Ready / handed over to SCM',
      to: '/orders?status=Completed',
      icon: CheckCircle2,
      accentClass:
        'bg-[var(--te-status-success-bg)] text-[var(--te-status-success-text)]',
      borderAccent: 'border-l-[#15803D]',
    },
    {
      label: "Today's Production Output",
      value: formatNumber(kpis.todaysProductionOutput),
      subtext: 'Units produced today',
      to: '/execution',
      icon: PackageCheck,
      accentClass: 'bg-light-aqua text-deep-teal',
      borderAccent: 'border-l-deep-teal',
    },
    {
      label: 'Pending Quality Inspections',
      value: formatNumber(kpis.pendingQualityInspections),
      subtext: 'Orders with uninspected units',
      to: '/quality',
      icon: ShieldAlert,
      accentClass:
        'bg-[var(--te-status-warning-bg)] text-[var(--te-status-warning-text)]',
      borderAccent: 'border-l-[#D97706]',
    },
    {
      label: 'Open Production Issues',
      value: formatNumber(kpis.openProductionIssues),
      subtext: 'Open or in-progress issues',
      to: '/issues',
      icon: AlertOctagon,
      accentClass:
        'bg-[var(--te-status-danger-bg)] text-[var(--te-status-danger-text)]',
      borderAccent: 'border-l-[#B91C1C]',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Link
            key={card.label}
            to={card.to}
            className={cn(
              'te-card block border-l-4 p-4 transition-colors hover:border-brand-teal/70 hover:bg-surface-muted/40',
              card.borderAccent,
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-text-secondary leading-snug">
                {card.label}
              </p>
              <div
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                  card.accentClass,
                )}
              >
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-primary-navy">
              {card.value}
            </p>
            <p className="mt-1.5 text-[11px] text-text-secondary truncate">
              {card.subtext}
            </p>
          </Link>
        );
      })}
    </div>
  );
}
