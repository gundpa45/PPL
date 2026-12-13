import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  PackageCheck,
  PlayCircle,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  MockModeNotice,
  PageHeader,
  StatusBadge,
} from '@/components/common';
import type { ProductionOutletContext } from '@/layouts/ProductionLayout';
import { fetchDashboardSnapshot } from '@/services/production';
import type { DashboardSnapshot, PendingHomeTask } from '@/types';
import {
  computeCompletionPercent,
  formatDisplayDate,
  formatNumber,
  formatShortDate,
} from '@/utils/formatters';

function getTaskIcon(category: PendingHomeTask['category']) {
  switch (category) {
    case 'attention':
      return AlertTriangle;
    case 'quality':
      return ShieldCheck;
    case 'repair':
      return Wrench;
    case 'store':
      return PackageCheck;
    default:
      return PlayCircle;
  }
}

export function DashboardPage() {
  const { searchQuery } = useOutletContext<ProductionOutletContext>();
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const todayLabel = formatDisplayDate();

  const loadSnapshot = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchDashboardSnapshot();
      setSnapshot(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load today’s overview.',
      );
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="What do I need to do today?"
          description="Daily overview of ongoing orders, quality checks, repairs, and goods ready for Store."
        />
        <ErrorState message={error} onRetry={loadSnapshot} />
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="What do I need to do today?"
          description="Loading today’s tasks..."
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="te-card h-24 animate-pulse bg-surface" />
          ))}
        </div>
      </div>
    );
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleOrders = normalizedQuery
    ? snapshot.activeOrders.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(normalizedQuery) ||
          o.productName.toLowerCase().includes(normalizedQuery),
      )
    : snapshot.activeOrders;

  const summaryCards = [
    {
      label: 'Ongoing Orders',
      value: formatNumber(snapshot.homeSummary.ongoingOrders),
      helper: 'Orders currently active or waiting to start',
      to: '/orders',
      icon: ClipboardList,
      border: 'border-l-brand-teal',
      iconWrap: 'bg-light-aqua text-deep-teal',
    },
    {
      label: 'Orders Requiring Attention',
      value: formatNumber(snapshot.homeSummary.ordersRequiringAttention),
      helper: 'Delayed, paused, or short on materials',
      to: '/orders?status=Delayed',
      icon: AlertTriangle,
      border: 'border-l-[#B91C1C]',
      iconWrap:
        'bg-[var(--te-status-danger-bg)] text-[var(--te-status-danger-text)]',
    },
    {
      label: 'Pending Quality Checks',
      value: formatNumber(snapshot.homeSummary.pendingQualityChecks),
      helper: 'Units waiting to be checked or repaired',
      to: '/quality',
      icon: ShieldCheck,
      border: 'border-l-[#D97706]',
      iconWrap:
        'bg-[var(--te-status-warning-bg)] text-[var(--te-status-warning-text)]',
    },
    {
      label: 'Products Ready for Store',
      value: formatNumber(snapshot.homeSummary.productsReadyForStore),
      helper: 'Passed Quality Check and ready for Store',
      to: '/handover',
      icon: PackageCheck,
      border: 'border-l-[#15803D]',
      iconWrap:
        'bg-[var(--te-status-success-bg)] text-[var(--te-status-success-text)]',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="What do I need to do today?"
        description="Simple daily summary of pending tasks, active orders, quality checks, and goods ready for Store."
        actions={
          <>
            <div className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs font-medium text-text-primary">
              <Calendar className="h-4 w-4 text-deep-teal" aria-hidden="true" />
              <span>{todayLabel}</span>
            </div>
            <Link to="/orders">
              <Button
                variant="primary"
                leftIcon={<ClipboardList className="h-4 w-4" />}
              >
                My Production Orders
              </Button>
            </Link>
          </>
        }
      />

      {snapshot.isMockMode && (
        <MockModeNotice contextNote="Sample manufacturing data is active for this session until your backend server is connected." />
      )}

      {/* 4 Essential Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className={`te-card block border-l-4 p-4 transition-colors hover:border-brand-teal hover:bg-surface-muted/40 ${card.border}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-text-secondary">
                    {card.label}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-primary-navy">
                    {card.value}
                  </p>
                </div>
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${card.iconWrap}`}
                >
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-2 text-xs text-text-secondary">{card.helper}</p>
            </Link>
          );
        })}
      </div>

      {/* Pending Tasks Today */}
      <Card
        title="Pending Tasks Today"
        subtitle="Click an action button to jump straight to that task"
      >
        {snapshot.pendingTasks.length === 0 ? (
          <div className="flex items-center gap-2 py-3 text-sm text-text-secondary">
            <CheckCircle2 className="h-5 w-5 text-[#15803D]" />
            <span>You are all caught up for today.</span>
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {snapshot.pendingTasks.map((task) => {
              const Icon = getTaskIcon(task.category);
              return (
                <li
                  key={task.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-light-aqua text-deep-teal">
                      <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-primary-navy">
                        {task.title}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {task.subtitle}
                      </p>
                    </div>
                  </div>
                  <Link to={task.targetPath} className="shrink-0">
                    <Button
                      variant="primary"
                      size="sm"
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      {task.actionLabel}
                    </Button>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Clean Ongoing Orders Table */}
      <Card
        title="Ongoing Production Orders"
        subtitle="Quick look at what is currently being made"
        noPadding
        action={
          <Link
            to="/orders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-deep-teal hover:text-brand-teal"
          >
            <span>See all orders</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      >
        {visibleOrders.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title="No matching ongoing orders"
              description="Clear the search box or open My Production Orders to view all orders."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-sm">
              <thead className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-text-secondary">
                <tr>
                  <th className="px-5 py-3">Order Number</th>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3 text-right">Quantity to Make</th>
                  <th className="px-4 py-3 text-right">Fully Completed Units</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Current Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {visibleOrders.map((order) => {
                  const pct = computeCompletionPercent(
                    order.producedQty,
                    order.targetQty,
                  );
                  return (
                    <tr
                      key={order.id}
                      className="transition-colors hover:bg-surface-muted/50"
                    >
                      <td className="px-5 py-3.5 font-semibold text-primary-navy">
                        <Link
                          to={`/orders/${order.id}`}
                          className="hover:text-brand-teal"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-text-primary">
                        {order.productName}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-primary-navy">
                        {formatNumber(order.targetQty)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="font-semibold text-deep-teal">
                          {formatNumber(order.producedQty)}
                        </span>
                        <span className="ml-1.5 text-xs text-text-secondary">
                          ({pct}%)
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-text-secondary whitespace-nowrap">
                        {formatShortDate(order.dueDate)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link to={`/orders/${order.id}`}>
                          <Button size="sm" variant="outline">
                            Open Order
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
