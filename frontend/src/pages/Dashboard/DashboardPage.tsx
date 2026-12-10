import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  PlayCircle,
  ShieldAlert,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  MockModeNotice,
  PageHeader,
  Select,
  StatusBadge,
} from '@/components/common';
import {
  ActiveOrdersSummary,
  KpiGrid,
  OutputTrendChart,
  RecentActivityPanel,
} from '@/components/dashboard';
import { ORDER_STATUS_OPTIONS } from '@/constants/production';
import type { ProductionOutletContext } from '@/layouts/ProductionLayout';
import { fetchDashboardSnapshot } from '@/services/production';
import type { DashboardSnapshot } from '@/types';
import {
  computeRemainingQty,
  formatDisplayDate,
  formatNumber,
  formatShortDate,
} from '@/utils/formatters';

export function DashboardPage() {
  const { searchQuery } = useOutletContext<ProductionOutletContext>();
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const todayLabel = formatDisplayDate();

  const loadSnapshot = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchDashboardSnapshot();
      setSnapshot(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load production dashboard.',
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
          title="Production Dashboard"
          description="Operational overview across production orders, execution, quality, and issues."
        />
        <ErrorState message={error} onRetry={loadSnapshot} />
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Production Dashboard"
          description="Loading manufacturing overview..."
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="te-card h-28 animate-pulse bg-surface" />
          ))}
        </div>
      </div>
    );
  }

  const filteredActiveOrders =
    statusFilter === 'ALL'
      ? snapshot.activeOrders
      : snapshot.activeOrders.filter((o) => o.status === statusFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Production Dashboard"
        description="Real-time operational overview across production orders, execution progress, quality holds, and shop floor issues."
        actions={
          <>
            <div className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs font-medium text-text-primary">
              <Calendar className="h-4 w-4 text-deep-teal" aria-hidden="true" />
              <span>{todayLabel}</span>
            </div>
            <Link to="/execution">
              <Button
                variant="primary"
                leftIcon={<PlayCircle className="h-4 w-4" />}
              >
                Production Execution
              </Button>
            </Link>
            <Link to="/orders">
              <Button
                variant="outline"
                leftIcon={<ClipboardList className="h-4 w-4" />}
              >
                All Orders
              </Button>
            </Link>
          </>
        }
      />

      {snapshot.isMockMode && (
        <MockModeNotice contextNote="Showing realistic manufacturing sample data synchronized across your current browser session until NestJS backend endpoints are connected." />
      )}

      {/* 7 Executive & Operational KPIs */}
      <KpiGrid kpis={snapshot.kpis} />

      {/* Section 1: Production Order Status Overview + Filter */}
      <Card
        title="Production Order Status Overview"
        subtitle="Click a status card to view matching Production Orders, or filter the active list below"
        action={
          <div className="w-48">
            <Select
              aria-label="Filter dashboard active orders by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All In-Flight Statuses' },
                ...ORDER_STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
              ]}
            />
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {snapshot.statusBreakdown.map((item) => (
            <Link
              key={item.status}
              to={`/orders?status=${encodeURIComponent(item.status)}`}
              className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted/50 px-3.5 py-3 transition-colors hover:border-brand-teal hover:bg-light-aqua-soft/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
            >
              <div>
                <StatusBadge status={item.status} />
                <p className="mt-1.5 text-[11px] text-text-secondary">
                  View {item.status.toLowerCase()}
                </p>
              </div>
              <span className="text-xl font-bold text-primary-navy">
                {item.count}
              </span>
            </Link>
          ))}
        </div>
      </Card>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          {/* Section 2: Active Production Orders */}
          <ActiveOrdersSummary
            orders={filteredActiveOrders}
            searchQuery={searchQuery}
          />

          {/* Section 3: Production Progress Overview */}
          <OutputTrendChart data={snapshot.outputTrend} />

          {/* Section 6: Recent Production Activities */}
          <RecentActivityPanel activities={snapshot.recentActivities} />
        </div>

        <div className="space-y-6 xl:col-span-4">
          {/* Section 4: Orders Requiring Attention */}
          <Card
            title="Orders Requiring Attention"
            subtitle="Delayed, paused, or material-shortage orders"
            action={
              <Badge
                tone={
                  snapshot.attentionOrders.length > 0 ? 'danger' : 'success'
                }
              >
                {snapshot.attentionOrders.length}
              </Badge>
            }
          >
            {snapshot.attentionOrders.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-text-secondary py-2">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                <span>All orders are currently on track.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {snapshot.attentionOrders.map((order) => (
                  <Link
                    key={order.id}
                    to={`/orders/${order.id}`}
                    className="block rounded-lg border border-border-subtle border-l-4 border-l-[#B91C1C] bg-surface-muted/50 p-3 transition-colors hover:bg-surface-muted"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-primary-navy">
                        {order.orderNumber}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={order.materialReadiness} />
                        <StatusBadge status={order.status} />
                      </div>
                    </div>
                    <p className="mt-1 text-xs font-medium text-text-primary">
                      {order.productName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-text-secondary">
                      Remaining:{' '}
                      {formatNumber(
                        computeRemainingQty(order.targetQty, order.producedQty),
                      )}{' '}
                      {order.uom} · Due {formatShortDate(order.dueDate)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Section 5: Upcoming Due Dates */}
          <Card
            title="Upcoming Due Dates"
            subtitle="Next manufacturing deadlines"
            action={
              <Link
                to="/orders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-deep-teal hover:text-brand-teal"
              >
                <span>Orders</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            <ul className="divide-y divide-border-subtle">
              {snapshot.upcomingDueOrders.map((order) => (
                <li
                  key={order.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/orders/${order.id}`}
                      className="text-xs font-semibold text-primary-navy hover:text-brand-teal"
                    >
                      {order.orderNumber}
                    </Link>
                    <p className="truncate text-xs text-text-secondary">
                      {order.productName}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="inline-flex items-center gap-1 text-xs font-medium text-primary-navy">
                      <CalendarClock
                        className="h-3.5 w-3.5 text-deep-teal"
                        aria-hidden="true"
                      />
                      <span>{formatShortDate(order.dueDate)}</span>
                    </div>
                    <div className="mt-0.5">
                      <StatusBadge status={order.status} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          {/* Section 7: Quality Alerts */}
          <Card
            title="Quality Alerts"
            subtitle="Partial holds & pending rework items"
            action={
              <Link
                to="/quality"
                className="inline-flex items-center gap-1 text-xs font-semibold text-deep-teal hover:text-brand-teal"
              >
                <span>Quality</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {snapshot.qualityAlerts.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-text-secondary py-2">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                <span>No pending quality holds or rework alerts.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {snapshot.qualityAlerts.map((qi) => (
                  <Link
                    key={qi.id}
                    to="/quality"
                    className="block rounded-lg border border-border-subtle bg-[#FEF3C7]/30 p-3 transition-colors hover:bg-[#FEF3C7]/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-navy">
                        <ShieldAlert
                          className="h-3.5 w-3.5 text-[#B45309]"
                          aria-hidden="true"
                        />
                        {qi.inspectionNumber} · {qi.orderNumber}
                      </span>
                      <StatusBadge status={qi.reworkStatus} />
                    </div>
                    <p className="mt-1 text-xs text-text-secondary">
                      {qi.defectCategory} — {qi.reworkQty} units for rework
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Section 8: Production Issue Summary */}
          <Card
            title="Production Issue Summary"
            subtitle="Active floor escalations & downtime"
            action={
              <Link
                to="/issues"
                className="inline-flex items-center gap-1 text-xs font-semibold text-deep-teal hover:text-brand-teal"
              >
                <span>Issues</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {snapshot.openIssues.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-text-secondary py-2">
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
                <span>No open production floor issues.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {snapshot.openIssues.map((issue) => (
                  <Link
                    key={issue.id}
                    to="/issues"
                    className="block rounded-lg border border-border-subtle bg-surface-muted/60 p-3 transition-colors hover:bg-surface-muted"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-navy">
                        <AlertOctagon
                          className="h-3.5 w-3.5 text-[#B91C1C]"
                          aria-hidden="true"
                        />
                        {issue.issueNumber}
                      </span>
                      <StatusBadge status={issue.status} />
                    </div>
                    <p className="mt-1 text-xs font-medium text-text-primary">
                      {issue.orderNumber} · {issue.category}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-text-secondary">
                      {issue.description}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
