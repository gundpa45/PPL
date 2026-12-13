import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  MockModeNotice,
  PageHeader,
  Select,
  StatusBadge,
} from '@/components/common';
import { ORDER_STATUS_OPTIONS } from '@/constants/production';
import { useToast } from '@/context/ToastContext';
import { fetchReportsDataset } from '@/services/production';
import type {
  OutputTrendPoint,
  ProductionIssue,
  ProductionOrder,
  QualityInspection,
} from '@/types';
import { downloadCsvReport } from '@/utils/exportCsv';
import {
  computeRemainingQty,
  formatDateTime,
  formatNumber,
  formatShortDate,
} from '@/utils/formatters';

type ReportType =
  | 'order-wise'
  | 'daily-output'
  | 'accepted-rejected'
  | 'completion'
  | 'pending-orders'
  | 'issues-downtime'
  | 'quality-inspection'
  | 'rework-summary';

const REPORT_OPTIONS: Array<{ id: ReportType; label: string; summary: string }> = [
  {
    id: 'order-wise',
    label: '1. Order Progress Report',
    summary: 'Quantity to make, fully completed units, units still to complete, and status across orders.',
  },
  {
    id: 'daily-output',
    label: '2. Daily Production Progress Report',
    summary: 'Daily target vs. actual units completed across manufacturing days.',
  },
  {
    id: 'accepted-rejected',
    label: '3. Passed vs Failed Quality Check Report',
    summary: 'Quality acceptance and failure quantities per production order.',
  },
  {
    id: 'completion',
    label: '4. Finished Production Report',
    summary: 'Completed orders and accepted quantities sent to Store (SCM).',
  },
  {
    id: 'pending-orders',
    label: '5. Ongoing & Pending Orders Report',
    summary: 'Orders still in progress, paused, delayed, or waiting to start.',
  },
  {
    id: 'issues-downtime',
    label: '6. Problems & Stoppage Report',
    summary: 'Reported floor problems, stoppage reasons, urgency, and resolution status.',
  },
  {
    id: 'quality-inspection',
    label: '7. Quality Check Report',
    summary: 'Detailed quality check records by rule, date, and result.',
  },
  {
    id: 'rework-summary',
    label: '8. Repair Summary Report',
    summary: 'Defective quantities marked for repair, defect reasons, and Check Again results.',
  },
];

export function ProductionReportsPage() {
  const { showToast } = useToast();
  const [reportType, setReportType] = useState<ReportType>('order-wise');
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [dailyTrend, setDailyTrend] = useState<OutputTrendPoint[]>([]);
  const [inspections, setInspections] = useState<QualityInspection[]>([]);
  const [issues, setIssues] = useState<ProductionIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dateFrom, setDateFrom] = useState('2026-11-01');
  const [dateTo, setDateTo] = useState('2026-12-31');
  const [orderFilter, setOrderFilter] = useState('ALL');
  const [productFilter, setProductFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchReportsDataset();
      setOrders(data.orders);
      setDailyTrend(data.dailyTrend);
      setInspections(data.inspections);
      setIssues(data.issues);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load reports dataset.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const productOptions = useMemo(() => {
    const map = new Map<string, string>();
    orders.forEach((o) => map.set(o.productCode, o.productName));
    return Array.from(map.entries()).map(([code, name]) => ({
      value: code,
      label: `${code} — ${name}`,
    }));
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderFilter !== 'ALL' && o.id !== orderFilter) return false;
      if (productFilter !== 'ALL' && o.productCode !== productFilter) return false;
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (dateFrom && o.dueDate < dateFrom) return false;
      if (dateTo && o.dueDate > dateTo) return false;
      return true;
    });
  }, [orders, orderFilter, productFilter, statusFilter, dateFrom, dateTo]);

  const filteredInspections = useMemo(() => {
    return inspections.filter((q) => {
      if (orderFilter !== 'ALL' && q.orderId !== orderFilter) return false;
      if (productFilter !== 'ALL' && q.productCode !== productFilter) return false;
      if (dateFrom && q.inspectionDate < dateFrom) return false;
      if (dateTo && q.inspectionDate > dateTo) return false;
      return true;
    });
  }, [inspections, orderFilter, productFilter, dateFrom, dateTo]);

  const filteredIssues = useMemo(() => {
    return issues.filter((iss) => {
      if (orderFilter !== 'ALL' && iss.orderId !== orderFilter) return false;
      if (productFilter !== 'ALL' && iss.productCode !== productFilter) return false;
      const issDate = iss.reportedAt.slice(0, 10);
      if (dateFrom && issDate < dateFrom) return false;
      if (dateTo && issDate > dateTo) return false;
      return true;
    });
  }, [issues, orderFilter, productFilter, dateFrom, dateTo]);

  const pendingOrdersList = useMemo(
    () => filteredOrders.filter((o) => o.status !== 'Completed'),
    [filteredOrders],
  );

  const completedOrdersList = useMemo(
    () => filteredOrders.filter((o) => o.status === 'Completed'),
    [filteredOrders],
  );

  const reworkList = useMemo(
    () => filteredInspections.filter((q) => q.reworkStatus !== 'None'),
    [filteredInspections],
  );

  const activeReportMeta = REPORT_OPTIONS.find((r) => r.id === reportType)!;

  const handleExportCsv = () => {
    if (reportType === 'order-wise') {
      downloadCsvReport(
        'order-wise-production-report',
        [
          'Order #',
          'Sales Order',
          'Product Code',
          'Product Name',
          'Target',
          'Produced',
          'Remaining',
          'Due Date',
          'Status',
        ],
        filteredOrders.map((o) => [
          o.orderNumber,
          o.salesOrderRef,
          o.productCode,
          o.productName,
          o.targetQty,
          o.producedQty,
          computeRemainingQty(o.targetQty, o.producedQty),
          o.dueDate,
          o.status,
        ]),
      );
    } else if (reportType === 'daily-output') {
      downloadCsvReport(
        'daily-production-output-report',
        ['Date', 'Planned Target', 'Actual Produced', 'Variance'],
        dailyTrend.map((d) => [
          d.dateLabel,
          d.plannedUnits,
          d.actualUnits,
          d.actualUnits - d.plannedUnits,
        ]),
      );
    } else if (reportType === 'accepted-rejected') {
      downloadCsvReport(
        'accepted-vs-rejected-report',
        ['Order #', 'Product', 'Produced', 'Accepted', 'Rejected', 'Yield %'],
        filteredOrders.map((o) => [
          o.orderNumber,
          o.productName,
          o.producedQty,
          o.acceptedQty,
          o.rejectedQty,
          o.producedQty > 0
            ? `${Math.round((o.acceptedQty / o.producedQty) * 100)}%`
            : '0%',
        ]),
      );
    } else if (reportType === 'completion') {
      downloadCsvReport(
        'production-completion-report',
        [
          'Order #',
          'Product',
          'Target',
          'Produced',
          'Accepted',
          'Handed Over to SCM',
          'Due Date',
        ],
        completedOrdersList.map((o) => [
          o.orderNumber,
          o.productName,
          o.targetQty,
          o.producedQty,
          o.acceptedQty,
          o.handedOverQty,
          o.dueDate,
        ]),
      );
    } else if (reportType === 'pending-orders') {
      downloadCsvReport(
        'pending-production-orders-report',
        ['Order #', 'Product', 'Target', 'Produced', 'Remaining', 'Due Date', 'Status'],
        pendingOrdersList.map((o) => [
          o.orderNumber,
          o.productName,
          o.targetQty,
          o.producedQty,
          computeRemainingQty(o.targetQty, o.producedQty),
          o.dueDate,
          o.status,
        ]),
      );
    } else if (reportType === 'issues-downtime') {
      downloadCsvReport(
        'production-issues-downtime-report',
        ['Issue #', 'Order #', 'Category', 'Downtime Reason', 'Impact', 'Status'],
        filteredIssues.map((i) => [
          i.issueNumber,
          i.orderNumber,
          i.category,
          i.downtimeReason,
          i.impact,
          i.status,
        ]),
      );
    } else if (reportType === 'quality-inspection') {
      downloadCsvReport(
        'quality-inspection-report',
        [
          'Inspection #',
          'Order #',
          'Operation',
          'Inspected',
          'Accepted',
          'Rejected',
          'Inspector',
          'Date',
          'Status',
        ],
        filteredInspections.map((q) => [
          q.inspectionNumber,
          q.orderNumber,
          q.operationName,
          q.inspectedQty,
          q.acceptedQty,
          q.rejectedQty,
          q.inspector,
          q.inspectionDate,
          q.status,
        ]),
      );
    } else if (reportType === 'rework-summary') {
      downloadCsvReport(
        'rework-summary-report',
        ['Inspection #', 'Order #', 'Product', 'Rework Qty', 'Defect', 'Rework Status'],
        reworkList.map((q) => [
          q.inspectionNumber,
          q.orderNumber,
          q.productName,
          q.reworkQty,
          q.defectCategory,
          q.reworkStatus,
        ]),
      );
    }

    showToast({
      tone: 'success',
      title: 'CSV Report Downloaded',
      description: `${activeReportMeta.label} exported cleanly.`,
    });
  };

  if (loadError) {
    return <ErrorState message={loadError} onRetry={loadReports} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="View detailed charts, production output summaries, quality results, and export CSV tables."
        actions={
          <Button
            variant="primary"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
        }
      />

      <MockModeNotice contextNote="Reports aggregate live session state across Production Orders, Execution, Quality & Rework, Issues, and Handover." />

      {/* Report Selector + Filters */}
      <Card title="Report Selection & Filters">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2">
            <Select
              label="Select Operational Report"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              options={REPORT_OPTIONS.map((r) => ({
                value: r.id,
                label: r.label,
              }))}
            />
          </div>
          <Select
            label="Production Order"
            value={orderFilter}
            onChange={(e) => setOrderFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Orders' },
              ...orders.map((o) => ({
                value: o.id,
                label: o.orderNumber,
              })),
            ]}
          />
          <Select
            label="Product"
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Products' },
              ...productOptions,
            ]}
          />
          <Input
            label="From Date"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <Input
            label="To Date"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>

        {(reportType === 'order-wise' || reportType === 'pending-orders') && (
          <div className="mt-3 w-full sm:w-56">
            <Select
              label="Order Status Filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                ...ORDER_STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
              ]}
            />
          </div>
        )}
      </Card>

      {/* Operational Chart when relevant */}
      {reportType === 'daily-output' && (
        <Card title="Daily Planned vs. Actual Output">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyTrend} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EA" vertical={false} />
                <XAxis dataKey="dateLabel" tick={{ fill: '#64748B', fontSize: 12 }} />
                <YAxis tick={{ fill: '#64748B', fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="plannedUnits" name="Planned Target" fill="#082850" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actualUnits" name="Actual Produced" fill="#12A6A0" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {reportType === 'accepted-rejected' && filteredOrders.length > 0 && (
        <Card title="Accepted vs. Rejected Units by Order">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredOrders} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE5EA" vertical={false} />
                <XAxis dataKey="orderNumber" tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis tick={{ fill: '#64748B', fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="acceptedQty" name="Accepted" fill="#12A6A0" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rejectedQty" name="Rejected" fill="#B91C1C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* Report Table Card */}
      <Card
        title={activeReportMeta.label}
        subtitle={activeReportMeta.summary}
        noPadding
      >
        {loading ? (
          <div className="p-8 text-center text-sm text-text-secondary">
            Generating report...
          </div>
        ) : (
          <div className="overflow-x-auto">
            {reportType === 'order-wise' && (
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-3 py-3">Product</th>
                    <th className="px-3 py-3 text-right">Quantity to Make</th>
                    <th className="px-3 py-3 text-right">Fully Completed Units</th>
                    <th className="px-3 py-3 text-right">Units Still to Complete</th>
                    <th className="px-3 py-3">Due Date</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-semibold text-primary-navy">
                        {o.orderNumber}
                      </td>
                      <td className="px-3 py-3">{o.productName}</td>
                      <td className="px-3 py-3 text-right">
                        {formatNumber(o.targetQty)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-deep-teal">
                        {formatNumber(o.producedQty)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {formatNumber(
                          computeRemainingQty(o.targetQty, o.producedQty),
                        )}
                      </td>
                      <td className="px-3 py-3">{formatShortDate(o.dueDate)}</td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-border-strong bg-surface-muted font-semibold text-primary-navy">
                  <tr>
                    <td className="px-4 py-3" colSpan={2}>
                      Totals ({filteredOrders.length} orders)
                    </td>
                    <td className="px-3 py-3 text-right">
                      {formatNumber(
                        filteredOrders.reduce((a, b) => a + b.targetQty, 0),
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {formatNumber(
                        filteredOrders.reduce((a, b) => a + b.producedQty, 0),
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {formatNumber(
                        filteredOrders.reduce(
                          (a, b) =>
                            a + computeRemainingQty(b.targetQty, b.producedQty),
                          0,
                        ),
                      )}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            )}

            {reportType === 'daily-output' && (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Planned Target</th>
                    <th className="px-4 py-3 text-right">Actual Produced</th>
                    <th className="px-5 py-3 text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {dailyTrend.map((d) => {
                    const variance = d.actualUnits - d.plannedUnits;
                    if (loadError) {
    return <ErrorState message={loadError} onRetry={loadReports} />;
  }

  return (
                      <tr key={d.dateLabel}>
                        <td className="px-5 py-3 font-semibold text-primary-navy">
                          {d.dateLabel}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {formatNumber(d.plannedUnits)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-deep-teal">
                          {formatNumber(d.actualUnits)}
                        </td>
                        <td
                          className={`px-5 py-3 text-right font-semibold ${variance >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}
                        >
                          {variance >= 0 ? `+${variance}` : variance}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {reportType === 'accepted-rejected' && (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-3 py-3">Product</th>
                    <th className="px-3 py-3 text-right">Fully Completed</th>
                    <th className="px-3 py-3 text-right">Passed Quality Check</th>
                    <th className="px-3 py-3 text-right">Failed Quality Check</th>
                    <th className="px-4 py-3 text-right">Pass Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredOrders.map((o) => {
                    const yieldPct =
                      o.producedQty > 0
                        ? Math.round((o.acceptedQty / o.producedQty) * 100)
                        : 0;
                    if (loadError) {
    return <ErrorState message={loadError} onRetry={loadReports} />;
  }

  return (
                      <tr key={o.id}>
                        <td className="px-4 py-3 font-semibold text-primary-navy">
                          {o.orderNumber}
                        </td>
                        <td className="px-3 py-3">{o.productName}</td>
                        <td className="px-3 py-3 text-right">
                          {formatNumber(o.producedQty)}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-[#15803D]">
                          {formatNumber(o.acceptedQty)}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-[#B91C1C]">
                          {formatNumber(o.rejectedQty)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-primary-navy">
                          {yieldPct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {reportType === 'completion' &&
              (completedOrdersList.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Download className="h-5 w-5" />}
                    title="No completed orders in filter range"
                    description="Adjust date or product filters to review completed orders."
                  />
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                    <tr>
                      <th className="px-4 py-3">Order #</th>
                      <th className="px-3 py-3">Product</th>
                      <th className="px-3 py-3 text-right">Target</th>
                      <th className="px-3 py-3 text-right">Produced</th>
                      <th className="px-3 py-3 text-right">Accepted</th>
                      <th className="px-3 py-3 text-right">Handed Over</th>
                      <th className="px-4 py-3 text-right">Due Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {completedOrdersList.map((o) => (
                      <tr key={o.id}>
                        <td className="px-4 py-3 font-semibold text-primary-navy">
                          {o.orderNumber}
                        </td>
                        <td className="px-3 py-3">{o.productName}</td>
                        <td className="px-3 py-3 text-right">
                          {formatNumber(o.targetQty)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {formatNumber(o.producedQty)}
                        </td>
                        <td className="px-3 py-3 text-right text-[#15803D] font-semibold">
                          {formatNumber(o.acceptedQty)}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-deep-teal">
                          {formatNumber(o.handedOverQty)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {formatShortDate(o.dueDate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}

            {reportType === 'pending-orders' && (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-3 py-3">Product</th>
                    <th className="px-3 py-3 text-right">Quantity to Make</th>
                    <th className="px-3 py-3 text-right">Fully Completed Units</th>
                    <th className="px-3 py-3 text-right">Units Still to Complete</th>
                    <th className="px-3 py-3">Due Date</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {pendingOrdersList.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-semibold text-primary-navy">
                        {o.orderNumber}
                      </td>
                      <td className="px-3 py-3">{o.productName}</td>
                      <td className="px-3 py-3 text-right">
                        {formatNumber(o.targetQty)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {formatNumber(o.producedQty)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-deep-teal">
                        {formatNumber(
                          computeRemainingQty(o.targetQty, o.producedQty),
                        )}
                      </td>
                      <td className="px-3 py-3">{formatShortDate(o.dueDate)}</td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportType === 'issues-downtime' && (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Issue #</th>
                    <th className="px-3 py-3">Order #</th>
                    <th className="px-3 py-3">Category &amp; Reason</th>
                    <th className="px-3 py-3">Impact</th>
                    <th className="px-3 py-3">Reported At</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredIssues.map((i) => (
                    <tr key={i.id}>
                      <td className="px-4 py-3 font-semibold text-primary-navy">
                        {i.issueNumber}
                      </td>
                      <td className="px-3 py-3">{i.orderNumber}</td>
                      <td className="px-3 py-3">
                        <p className="font-medium">{i.category}</p>
                        <p className="text-[11px] text-text-secondary">
                          {i.downtimeReason}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={i.impact} />
                      </td>
                      <td className="px-3 py-3">
                        {formatDateTime(i.reportedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={i.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportType === 'quality-inspection' && (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Inspection #</th>
                    <th className="px-3 py-3">Order #</th>
                    <th className="px-3 py-3">Work Step</th>
                    <th className="px-3 py-3 text-right">Units Checked</th>
                    <th className="px-3 py-3 text-right">Passed</th>
                    <th className="px-3 py-3 text-right">Failed</th>
                    <th className="px-3 py-3">Checked By &amp; Date</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredInspections.map((q) => (
                    <tr key={q.id}>
                      <td className="px-4 py-3 font-semibold text-primary-navy">
                        {q.inspectionNumber}
                      </td>
                      <td className="px-3 py-3">{q.orderNumber}</td>
                      <td className="px-3 py-3">{q.operationName}</td>
                      <td className="px-3 py-3 text-right">
                        {formatNumber(q.inspectedQty)}
                      </td>
                      <td className="px-3 py-3 text-right text-[#15803D] font-semibold">
                        {formatNumber(q.acceptedQty)}
                      </td>
                      <td className="px-3 py-3 text-right text-[#B91C1C] font-semibold">
                        {formatNumber(q.rejectedQty)}
                      </td>
                      <td className="px-3 py-3">
                        {q.inspector} · {formatShortDate(q.inspectionDate)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={q.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportType === 'rework-summary' && (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Inspection #</th>
                    <th className="px-3 py-3">Order #</th>
                    <th className="px-3 py-3">Product</th>
                    <th className="px-3 py-3 text-right">Rework Qty</th>
                    <th className="px-3 py-3">Defect Category</th>
                    <th className="px-4 py-3 text-right">Rework Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {reworkList.map((q) => (
                    <tr key={q.id}>
                      <td className="px-4 py-3 font-semibold text-primary-navy">
                        {q.inspectionNumber}
                      </td>
                      <td className="px-3 py-3">{q.orderNumber}</td>
                      <td className="px-3 py-3">{q.productName}</td>
                      <td className="px-3 py-3 text-right font-bold text-primary-navy">
                        {formatNumber(q.reworkQty)}
                      </td>
                      <td className="px-3 py-3">{q.defectCategory}</td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={q.reworkStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
