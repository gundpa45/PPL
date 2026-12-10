import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Factory,
  History,
  Layers,
  PlayCircle,
  ShieldCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  MockModeNotice,
  Modal,
  PageHeader,
  StatusBadge,
  Tabs,
  type TabOption,
} from '@/components/common';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  fetchProductionOrderDetails,
  submitMaterialRequestToScm,
} from '@/services/production';
import type {
  FinishedGoodsHandover,
  OrderHistoryEvent,
  OrderMaterialItem,
  OrderOperation,
  ProductionIssue,
  ProductionOrder,
  QualityInspection,
} from '@/types';
import {
  computeCompletionPercent,
  computeRemainingQty,
  formatDateTime,
  formatNumber,
  formatShortDate,
} from '@/utils/formatters';

type DetailTab =
  | 'overview'
  | 'materials'
  | 'operations'
  | 'quality'
  | 'history';

export function ProductionOrderDetailPage() {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [order, setOrder] = useState<ProductionOrder | null>(null);
  const [materials, setMaterials] = useState<OrderMaterialItem[]>([]);
  const [operations, setOperations] = useState<OrderOperation[]>([]);
  const [inspections, setInspections] = useState<QualityInspection[]>([]);
  const [issues, setIssues] = useState<ProductionIssue[]>([]);
  const [handovers, setHandovers] = useState<FinishedGoodsHandover[]>([]);
  const [history, setHistory] = useState<OrderHistoryEvent[]>([]);

  const [requestTarget, setRequestTarget] = useState<OrderMaterialItem | null>(
    null,
  );
  const [requestQty, setRequestQty] = useState<string>('1');
  const [requestError, setRequestError] = useState<string | null>(null);
  const [submittingReq, setSubmittingReq] = useState(false);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await fetchProductionOrderDetails(orderId);
      if (result) {
        setOrder(result.order);
        setMaterials(result.materials);
        setOperations(result.operations);
        setInspections(result.inspections);
        setIssues(result.issues);
        setHandovers(result.handovers);
        setHistory(result.history);
      } else {
        setOrder(null);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load production order details.',
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleRequestMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !requestTarget || submittingReq) return;
    const qtyNum = Number(requestQty);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setRequestError('Enter a valid positive whole number.');
      return;
    }

    setRequestError(null);
    setSubmittingReq(true);
    try {
      await submitMaterialRequestToScm(
        order.id,
        requestTarget.id,
        qtyNum,
        user.name,
      );
      showToast({
        tone: 'success',
        title: 'Material Request Sent to SCM',
        description: `Requested ${qtyNum} ${requestTarget.uom} of ${requestTarget.materialName}. SCM will process the warehouse issue.`,
      });
      setRequestTarget(null);
      await loadDetails();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid quantity.';
      setRequestError(msg);
      showToast({
        tone: 'error',
        title: 'Request Failed',
        description: msg,
      });
    } finally {
      setSubmittingReq(false);
    }
  };

  if (loadError) {
    return <ErrorState message={loadError} onRetry={loadDetails} />;
  }

  if (loading) {
    return (
      <div className="space-y-4 py-4">
        <div className="te-card h-20 animate-pulse bg-surface" />
        <div className="te-card h-44 animate-pulse bg-surface" />
      </div>
    );
  }

  if (!order) {
    return (
      <Card title="Order Not Found">
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title="Production Order could not be located"
          description="The requested order reference does not exist in the current session."
          action={
            <Link to="/orders">
              <Button variant="primary">Back to Production Orders</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const remaining = computeRemainingQty(order.targetQty, order.producedQty);
  const progressPct = computeCompletionPercent(
    order.producedQty,
    order.targetQty,
  );

  const tabs: TabOption<DetailTab>[] = [
    {
      id: 'overview',
      label: 'Order & Approved BOM',
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: 'materials',
      label: 'Material Readiness (SCM)',
      count: materials.length,
      icon: <Boxes className="h-3.5 w-3.5" />,
    },
    {
      id: 'operations',
      label: 'Manufacturing Operations',
      count: operations.length,
      icon: <Factory className="h-3.5 w-3.5" />,
    },
    {
      id: 'quality',
      label: 'Quality & Handover',
      count: inspections.length,
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
    },
    {
      id: 'history',
      label: 'Order History',
      count: history.length,
      icon: <History className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={order.orderNumber}
        description={`${order.productName} (${order.productCode}) · Customer: ${order.customerName}`}
        meta={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={order.status} />
            <StatusBadge status={order.priority} />
            <StatusBadge status={order.origin} />
          </div>
        }
        actions={
          <>
            <Link to="/orders">
              <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                All Orders
              </Button>
            </Link>
            {order.status !== 'Completed' && hasPermission('execution:view') && (
              <Link to={`/execution?orderId=${order.id}`}>
                <Button
                  variant="primary"
                  leftIcon={<PlayCircle className="h-4 w-4" />}
                >
                  Open in Execution
                </Button>
              </Link>
            )}
          </>
        }
      />

      <MockModeNotice />

      {/* Top Quantity Summary Strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="te-card p-3.5">
          <p className="text-[11px] font-medium text-text-secondary">Target Qty</p>
          <p className="mt-1 text-xl font-bold text-primary-navy">
            {formatNumber(order.targetQty)}
          </p>
        </div>
        <div className="te-card p-3.5">
          <p className="text-[11px] font-medium text-text-secondary">
            Produced Qty ({progressPct}%)
          </p>
          <p className="mt-1 text-xl font-bold text-deep-teal">
            {formatNumber(order.producedQty)}
          </p>
        </div>
        <div className="te-card p-3.5">
          <p className="text-[11px] font-medium text-text-secondary">
            Remaining to Produce
          </p>
          <p className="mt-1 text-xl font-bold text-primary-navy">
            {formatNumber(remaining)}
          </p>
        </div>
        <div className="te-card p-3.5">
          <p className="text-[11px] font-medium text-text-secondary">Accepted Qty</p>
          <p className="mt-1 text-xl font-bold text-[#15803D]">
            {formatNumber(order.acceptedQty)}
          </p>
        </div>
        <div className="te-card p-3.5">
          <p className="text-[11px] font-medium text-text-secondary">Rejected Qty</p>
          <p className="mt-1 text-xl font-bold text-[#B91C1C]">
            {formatNumber(order.rejectedQty)}
          </p>
        </div>
        <div className="te-card p-3.5">
          <p className="text-[11px] font-medium text-text-secondary">
            Handed Over to SCM
          </p>
          <p className="mt-1 text-xl font-bold text-primary-navy">
            {formatNumber(order.handedOverQty)}
          </p>
        </div>
      </div>

      {/* Visual Production Progress Timeline */}
      <Card
        title="Production Progress Timeline"
        subtitle={`Sequential operation progress (${progressPct}% overall produced)`}
        action={<Badge tone="info">{operations.length} Operations</Badge>}
      >
        {operations.length === 0 ? (
          <p className="text-xs text-text-secondary">
            No operations configured for this order.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {operations.map((op, index) => {
              const opPct = computeCompletionPercent(op.producedQty, op.targetQty);
              return (
                <div
                  key={op.id}
                  className="relative rounded-xl border border-border-subtle bg-surface-muted/50 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-navy">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-navy text-[10px] font-bold text-white">
                        {index + 1}
                      </span>
                      {op.operationName}
                    </span>
                    <StatusBadge status={op.status} />
                  </div>
                  <p className="mt-1.5 text-[11px] text-text-secondary">
                    {op.workCentreName} ({op.workCentreCode})
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-text-primary">
                      {formatNumber(op.producedQty)} / {formatNumber(op.targetQty)}
                    </span>
                    <span className="font-semibold text-deep-teal">{opPct}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                    <div
                      className="h-full rounded-full bg-brand-teal transition-all"
                      style={{ width: `${opPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* TAB 1: ORDER & APPROVED BOM */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Order Information" subtitle="Sales & schedule reference">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-text-secondary">Production Order #</dt>
                <dd className="mt-0.5 font-semibold text-primary-navy">
                  {order.orderNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">
                  Source Sales Order (Sales &amp; CRM)
                </dt>
                <dd className="mt-0.5 font-semibold text-primary-navy">
                  {order.salesOrderRef}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Customer</dt>
                <dd className="mt-0.5 text-text-primary">{order.customerName}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Order Source</dt>
                <dd className="mt-0.5">
                  <StatusBadge status={order.origin} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Start Date</dt>
                <dd className="mt-0.5 text-text-primary">
                  {formatShortDate(order.startDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Due Date</dt>
                <dd className="mt-0.5 font-semibold text-primary-navy">
                  {formatShortDate(order.dueDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Assigned Supervisor</dt>
                <dd className="mt-0.5 text-text-primary">
                  {order.assignedSupervisor}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Material Readiness</dt>
                <dd className="mt-0.5">
                  <StatusBadge status={order.materialReadiness} />
                </dd>
              </div>
            </dl>
            {order.notes && (
              <div className="mt-4 rounded-lg border border-border-subtle bg-surface-muted p-3 text-xs text-text-secondary">
                <strong className="text-primary-navy">Notes:</strong>{' '}
                {order.notes}
              </div>
            )}
          </Card>

          <Card
            title="Product & Approved BOM Information"
            subtitle="Read-only reference from shared ERP Product & BOM master"
            action={<Badge tone="navy">Read-Only Source</Badge>}
          >
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-text-secondary">Product Code</dt>
                <dd className="mt-0.5 font-mono text-xs font-semibold text-primary-navy">
                  {order.productCode}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Unit of Measure</dt>
                <dd className="mt-0.5 text-text-primary">{order.uom}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-text-secondary">Product Name</dt>
                <dd className="mt-0.5 font-semibold text-primary-navy">
                  {order.productName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">Approved BOM Ref</dt>
                <dd className="mt-0.5 font-semibold text-deep-teal">
                  {order.approvedBomRef}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">BOM Revision</dt>
                <dd className="mt-0.5 font-semibold text-primary-navy">
                  {order.bomRevision}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-text-secondary">
                  Approved Engineering Specifications
                </dt>
                <dd className="mt-1 rounded-lg border border-border-subtle bg-surface-muted p-3 text-xs leading-relaxed text-text-primary">
                  {order.specifications}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      )}

      {/* TAB 2: MATERIAL READINESS (SCM) */}
      {activeTab === 'materials' && (
        <Card
          title="Material Readiness Summary (SCM)"
          subtitle="SCM owns inventory and warehouse issues. Production reads availability and submits material requests."
          noPadding
          action={<StatusBadge status={order.materialReadiness} />}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                <tr>
                  <th className="px-5 py-3">Material Code &amp; Name</th>
                  <th className="px-3 py-3 text-right">Required</th>
                  <th className="px-3 py-3 text-right">Available (SCM)</th>
                  <th className="px-3 py-3 text-right">Reserved</th>
                  <th className="px-3 py-3 text-right">Issued</th>
                  <th className="px-3 py-3 text-right">Shortage</th>
                  <th className="px-3 py-3">SCM References</th>
                  <th className="px-5 py-3 text-right">Request</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {materials.map((mat) => (
                  <tr key={mat.id} className="hover:bg-surface-muted/50">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-primary-navy">
                        {mat.materialName}
                      </p>
                      <p className="font-mono text-[11px] text-text-secondary">
                        {mat.materialCode} · {mat.uom}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold">
                      {formatNumber(mat.requiredQty)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {formatNumber(mat.availableInScm)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {formatNumber(mat.reservedQty)}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-deep-teal">
                      {formatNumber(mat.issuedQty)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-[#B91C1C]">
                      {mat.shortageQty > 0 ? formatNumber(mat.shortageQty) : '0'}
                    </td>
                    <td className="px-3 py-3 space-y-0.5 text-[11px] text-text-secondary">
                      {mat.issueReference && (
                        <div>Issued: {mat.issueReference}</div>
                      )}
                      {mat.pendingRequestRef && (
                        <div className="font-medium text-deep-teal">
                          Pending: {mat.pendingRequestRef}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRequestTarget(mat);
                          setRequestQty(
                            String(
                              Math.max(
                                1,
                                mat.shortageQty || mat.requiredQty - mat.issuedQty,
                              ),
                            ),
                          );
                          setRequestError(null);
                        }}
                      >
                        Request Material
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 3: MANUFACTURING OPERATIONS */}
      {activeTab === 'operations' && (
        <Card
          title="Routing & Operations Progress"
          subtitle="Operation sequence, assigned work centres, and shop floor completion"
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                <tr>
                  <th className="px-5 py-3">Seq</th>
                  <th className="px-4 py-3">Operation</th>
                  <th className="px-4 py-3">Work Centre</th>
                  <th className="px-4 py-3 text-right">Produced / Target</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Updated</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {operations.map((op) => (
                  <tr key={op.id} className="hover:bg-surface-muted/50">
                    <td className="px-5 py-3 font-mono font-semibold text-primary-navy">
                      {op.sequence}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-primary-navy">
                        {op.operationName}
                      </p>
                      <p className="text-[11px] text-text-secondary">
                        {op.operationCode}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-text-primary">{op.workCentreName}</p>
                      <p className="text-[11px] text-text-secondary">
                        {op.workCentreCode}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-primary-navy">
                      {formatNumber(op.producedQty)} /{' '}
                      {formatNumber(op.targetQty)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={op.status} />
                      {op.pauseReason && (
                        <p className="mt-1 text-[11px] text-[#92400E]">
                          {op.pauseReason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-text-secondary">
                      <div>{formatDateTime(op.lastUpdatedAt)}</div>
                      <div>by {op.lastUpdatedBy}</div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {op.status !== 'Completed' ? (
                        <Link to={`/execution?orderId=${order.id}&opId=${op.id}`}>
                          <Button size="sm" variant="primary">
                            Update Progress
                          </Button>
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Done
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 4: QUALITY & HANDOVER */}
      {activeTab === 'quality' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card
            title="Quality Inspection Records"
            subtitle={`Accepted: ${order.acceptedQty} · Rejected: ${order.rejectedQty} · Active Rework: ${order.reworkQty}`}
            action={
              <Link to="/quality">
                <Button size="sm" variant="outline">
                  Open Quality &amp; Rework
                </Button>
              </Link>
            }
          >
            {inspections.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No quality inspections recorded for this order yet.
              </p>
            ) : (
              <div className="space-y-3">
                {inspections.map((qi) => (
                  <div
                    key={qi.id}
                    className="rounded-lg border border-border-subtle p-3 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-primary-navy">
                        {qi.inspectionNumber} ({qi.operationName})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={qi.status} />
                        {qi.reworkStatus !== 'None' && (
                          <StatusBadge status={qi.reworkStatus} />
                        )}
                      </div>
                    </div>
                    <p className="text-text-secondary">
                      Inspected: {qi.inspectedQty} · Accepted: {qi.acceptedQty}{' '}
                      · Rejected: {qi.rejectedQty}
                    </p>
                    <p className="text-text-secondary">{qi.remarks}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="space-y-6">
            <Card
              title="Finished Goods Handover to SCM"
              subtitle={`Handed over: ${order.handedOverQty} of ${order.acceptedQty} accepted ${order.uom}`}
              action={
                <Link to="/handover">
                  <Button size="sm" variant="outline">
                    Open Handover
                  </Button>
                </Link>
              }
            >
              {handovers.length === 0 ? (
                <p className="text-xs text-text-secondary">
                  No finished goods handover submissions recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {handovers.map((ho) => (
                    <div
                      key={ho.id}
                      className="flex items-center justify-between rounded-lg border border-border-subtle p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-primary-navy">
                          {ho.handoverRef} · {formatNumber(ho.currentHandoverQty)}{' '}
                          {ho.uom}
                        </p>
                        <p className="text-text-secondary">
                          {formatShortDate(ho.handoverDate)} by {ho.submittedBy}
                        </p>
                      </div>
                      <StatusBadge status={ho.scmReceiptStatus} />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Related Production Issues"
              subtitle="Reported floor delays or holds"
              action={
                <Link to="/issues">
                  <Button size="sm" variant="outline">
                    View Issues
                  </Button>
                </Link>
              }
            >
              {issues.length === 0 ? (
                <p className="text-xs text-text-secondary">
                  No production issues linked to this order.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {issues.map((iss) => (
                    <div
                      key={iss.id}
                      className="rounded-lg border border-border-subtle p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-primary-navy">
                          {iss.issueNumber} · {iss.category}
                        </span>
                        <StatusBadge status={iss.status} />
                      </div>
                      <p className="mt-1 text-text-secondary">
                        {iss.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 5: CHRONOLOGICAL HISTORY */}
      {activeTab === 'history' && (
        <Card
          title="Order Activity & Status History"
          subtitle="Complete audit trail of status transitions, output entries, and cross-module requests"
        >
          <ol className="divide-y divide-border-subtle">
            {history.map((event) => (
              <li key={event.id} className="py-3 first:pt-0 last:pb-0 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-primary-navy">
                      {event.action}
                    </span>
                    {event.operationName && (
                      <Badge tone="neutral">{event.operationName}</Badge>
                    )}
                    {event.previousStatus && event.newStatus && (
                      <span className="text-text-secondary">
                        {event.previousStatus} →{' '}
                        <strong className="text-deep-teal">
                          {event.newStatus}
                        </strong>
                      </span>
                    )}
                  </div>
                  <span className="text-text-muted">
                    {formatDateTime(event.timestamp)}
                  </span>
                </div>
                <p className="mt-1 text-text-secondary">{event.remarks}</p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  Updated by {event.updatedBy}
                </p>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {/* Submit Material Request Modal */}
      <Modal
        open={Boolean(requestTarget)}
        onClose={() => setRequestTarget(null)}
        title="Submit Material Issue Request to SCM"
        subtitle={
          requestTarget
            ? `${requestTarget.materialName} (${requestTarget.materialCode})`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setRequestTarget(null)}
              disabled={submittingReq}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="scm-material-request-form"
              disabled={submittingReq}
            >
              {submittingReq ? 'Submitting...' : 'Submit Request to SCM'}
            </Button>
          </>
        }
      >
        {requestTarget && (
          <form
            id="scm-material-request-form"
            onSubmit={handleRequestMaterial}
            className="space-y-4 text-xs"
          >
            <div className="rounded-lg border border-light-aqua bg-light-aqua-soft p-3 text-deep-teal">
              SCM owns inventory and warehouse stock issues. Submitting this
              request notifies SCM without modifying SCM inventory directly.
            </div>
            <Input
              label={`Requested Quantity (${requestTarget.uom})`}
              type="number"
              min={1}
              step={1}
              required
              value={requestQty}
              onChange={(e) => {
                setRequestQty(e.target.value);
                setRequestError(null);
              }}
              error={requestError ?? undefined}
            />
          </form>
        )}
      </Modal>
    </div>
  );
}
