import { Link } from 'react-router-dom';
import { ArrowRight, Clock } from 'lucide-react';
import { Card, StatusBadge } from '@/components/common';
import type { OrderHistoryEvent } from '@/types';
import { formatDateTime } from '@/utils/formatters';

interface RecentActivityPanelProps {
  activities: OrderHistoryEvent[];
}

export function RecentActivityPanel({ activities }: RecentActivityPanelProps) {
  return (
    <Card
      title="Recent Production Activities"
      subtitle="Latest shop floor, quality, and handover updates"
      action={
        <Link
          to="/execution"
          className="inline-flex items-center gap-1 text-xs font-semibold text-deep-teal hover:text-brand-teal"
        >
          <span>Execution Log</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      <ol className="divide-y divide-border-subtle">
        {activities.map((item) => (
          <li key={item.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="h-3.5 w-3.5 shrink-0 text-deep-teal" />
                <Link
                  to={`/orders/${item.orderId}`}
                  className="text-xs font-semibold text-primary-navy hover:text-brand-teal"
                >
                  {item.orderNumber}
                </Link>
                <span className="text-xs font-medium text-text-primary truncate">
                  · {item.action}
                </span>
              </div>
              {item.newStatus && <StatusBadge status={item.newStatus} />}
            </div>
            <p className="mt-1 pl-5 text-xs text-text-secondary">
              {item.remarks}
            </p>
            <p className="mt-1 pl-5 text-[11px] text-text-muted">
              {item.updatedBy} · {formatDateTime(item.timestamp)}
            </p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
