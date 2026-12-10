import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList } from 'lucide-react';
import { Card, EmptyState, StatusBadge } from '@/components/common';
import type { ProductionOrder } from '@/types';
import {
  computeCompletionPercent,
  computeRemainingQty,
  formatNumber,
  formatShortDate,
} from '@/utils/formatters';

interface ActiveOrdersSummaryProps {
  orders: ProductionOrder[];
  searchQuery?: string;
}

export function ActiveOrdersSummary({
  orders,
  searchQuery = '',
}: ActiveOrdersSummaryProps) {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredOrders = normalizedQuery
    ? orders.filter(
        (order) =>
          order.orderNumber.toLowerCase().includes(normalizedQuery) ||
          order.productName.toLowerCase().includes(normalizedQuery) ||
          order.salesOrderRef.toLowerCase().includes(normalizedQuery) ||
          order.productCode.toLowerCase().includes(normalizedQuery),
      )
    : orders;

  return (
    <Card
      title="Active Production Orders"
      subtitle="In-flight orders with produced vs. target quantities and material readiness"
      noPadding
      action={
        <Link
          to="/orders"
          className="inline-flex items-center gap-1 text-xs font-semibold text-deep-teal hover:text-brand-teal"
        >
          <span>All Orders</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      {filteredOrders.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No matching active orders"
            description="Adjust your search filter or status selection to view active production orders."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-text-secondary">
              <tr>
                <th className="px-5 py-3">Order &amp; Sales Ref</th>
                <th className="px-4 py-3">Product &amp; BOM</th>
                <th className="px-4 py-3">Progress (Produced / Target)</th>
                <th className="px-4 py-3">Materials</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-5 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredOrders.map((order) => {
                const percent = computeCompletionPercent(
                  order.producedQty,
                  order.targetQty,
                );
                const remaining = computeRemainingQty(
                  order.targetQty,
                  order.producedQty,
                );
                return (
                  <tr
                    key={order.id}
                    className="transition-colors hover:bg-surface-muted/60"
                  >
                    <td className="px-5 py-3.5 align-top">
                      <Link
                        to={`/orders/${order.id}`}
                        className="font-semibold text-primary-navy hover:text-brand-teal"
                      >
                        {order.orderNumber}
                      </Link>
                      <p className="text-xs text-text-secondary">
                        {order.salesOrderRef} · {order.priority}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-medium text-text-primary">
                        {order.productName}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {order.productCode} · {order.approvedBomRef} (
                        {order.bomRevision})
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="w-44">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-text-primary">
                            {formatNumber(order.producedQty)} /{' '}
                            {formatNumber(order.targetQty)}
                          </span>
                          <span className="text-text-secondary">{percent}%</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className="h-full rounded-full bg-brand-teal transition-all"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-text-secondary">
                          Remaining: {formatNumber(remaining)} {order.uom}
                        </p>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <StatusBadge status={order.materialReadiness} />
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-text-secondary whitespace-nowrap">
                      {formatShortDate(order.dueDate)}
                    </td>
                    <td className="px-5 py-3.5 align-top text-right">
                      <StatusBadge status={order.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
