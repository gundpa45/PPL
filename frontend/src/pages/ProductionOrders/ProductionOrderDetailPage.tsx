import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowLeft,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Factory,
  History,
  Info,
  PackageCheck,
  PlayCircle,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  MockModeNotice,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
  type TabOption,
} from '@/components/common';
import {
  ISSUE_CATEGORY_OPTIONS,
  ISSUE_IMPACT_OPTIONS,
} from '@/constants/production';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  createProductionIssue,
  fetchProductionOrderDetails,
  finishProductionOrder,
  submitMaterialRequestToScm,
} from '@/services/production';
import type {
  FinishedGoodsHandover,
  IssueImpact,
  OrderHistoryEvent,
  OrderMaterialItem,
  OrderOperation,
  ProductionIssue,
  ProductionOrder,
  QualityInspection,
  SalesOrderVerificationSummary,
} from '@/types';
import {
  computeOrderQuantitySnapshot,
  computeSequentialOperationSummaries,
} from '@/utils/productionQuantities';
import {
  formatDateTime,
  formatNumber,
  formatShortDate,
} from '@/utils/formatters';

type DetailTab =
  | 'overview'
  | 'materials'
  | 'work-progress'
  | 'quality-check'
  | 'history';

export function ProductionOrderDetailPage() {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [showAdvancedInfo, setShowAdvancedInfo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [order, setOrder] = useState<ProductionOrder | null>(null);
  const [materials, setMaterials] = useState<OrderMaterialItem[]>([]);
  const [operations, setOperations] = useState<OrderOperation[]>([]);
  const [inspections, setInspections] = useState<QualityInspection[]>([]);
  const [issues, setIssues] = useState<ProductionIssue[]>([]);
  const [handovers, setHandovers] = useState<FinishedGoodsHandover[]>([]);
  const [history, setHistory] = useState<OrderHistoryEvent[]>([]);
  const [salesOrderVerification, setSalesOrderVerification] =
    useState<SalesOrderVerificationSummary | null>(null);

  // Material request modal
  const [requestTarget, setRequestTarget] = useState<OrderMaterialItem | null>(
    null,
  );
  const [requestQty, setRequestQty] = useState<string>('1');
  const [requestError, setRequestError] = useState<string | null>(null);
  const [submittingReq, setSubmittingReq] = useState(false);

  // Finish Production confirm
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);

  // Direct "Report a Problem" modal from the Order page
  const [problemOpen, setProblemOpen] = useState(false);
  const [problemCategory, setProblemCategory] = useState<string>(
    ISSUE_CATEGORY_OPTIONS[0],
  );
  const [problemImpact, setProblemImpact] = useState<IssueImpact>('Medium');
  const [problemDesc, setProblemDesc] = useState('');
  const [problemError, setProblemError] = useState<string | null>(null);
  const [submittingProblem, setSubmittingProblem] = useState(false);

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
        setSalesOrderVerification(result.salesOrderVerification ?? null);
      } else {
        setOrder(null);
        setSalesOrderVerification(null);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load order details.',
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
        title: 'Material Request Sent to Store (SCM)',
        description: `Requested ${qtyNum} ${requestTarget.uom} of ${requestTarget.materialName}.`,
      });
      setRequestTarget(null);
      await loadDetails();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid quantity.';
      setRequestError(msg);
      showToast({ tone: 'error', title: 'Request Failed', description: msg });
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleFinishProduction = async () => {
    if (!order || finishing) return;
    setFinishing(true);
    try {
      await finishProductionOrder(order.id, user.name);
      setConfirmFinishOpen(false);
      showToast({
        tone: 'success',
        title: `Production Finished for ${order.orderNumber}`,
        description: 'You can now check product quality or send accepted goods to Store.',
      });
      await loadDetails();
    } catch (err) {
      setConfirmFinishOpen(false);
      showToast({
        tone: 'error',
        title: 'Cannot Finish Production Yet',
        description:
          err instanceof Error ? err.message : 'Check remaining units.',
      });
    } finally {
      setFinishing(false);
    }
  };

  const handleReportProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || submittingProblem) return;
    if (!problemDesc.trim()) {
      setProblemError('Please describe the problem.');
      return;
    }
    setProblemError(null);
    setSubmittingProblem(true);
    try {
      const firstOp = operations[0];
      const created = await createProductionIssue({
        orderId: order.id,
        operationCode: firstOp?.operationCode ?? 'GENERAL',
        category: problemCategory,
        downtimeReason: problemCategory,
        description: problemDesc,
        impact: problemImpact,
        assignedOwner: order.assignedSupervisor,
        reportedBy: user.name,
      });
      setProblemOpen(false);
      setProblemDesc('');
      showToast({
        tone: 'success',
        title: `Problem Reported (${created.issueNumber})`,
        description: 'Saved to order history and Production Issues History.',
      });
      await loadDetails();
    } catch (err) {
      setProblemError(
        err instanceof Error ? err.message : 'Unable to save problem.',
      );
    } finally {
      setSubmittingProblem(false);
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
          title="Production Order could not be found"
          description="Return to My Production Orders to choose an active order."
          action={
            <Link to="/orders">
              <Button variant="primary">Back to My Production Orders</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const orderSnapshot = computeOrderQuantitySnapshot(order, operations, inspections);
  const opSummaries = computeSequentialOperationSummaries(
    order.targetQty,
    operations,
  );
  const remaining = orderSnapshot.unitsStillToComplete;
  const progressPct = orderSnapshot.progressPercent;
  const waitingForQuality = orderSnapshot.awaitingFirstInspection;
  const hasOpenRepair = inspections.some(
    (q) =>
      q.reworkStatus === 'Pending Rework' ||
      q.reworkStatus === 'In Rework' ||
      q.reworkStatus === 'Repair Completed',
  );
  const readyForStore = orderSnapshot.availableForStore;

  // 6-step guided workflow status
  const step1Done = true; // Order reviewed once opened
  const step2Done = order.producedQty >= order.targetQty;
  const step3Done = order.producedQty > 0 && waitingForQuality === 0;
  const step4Needed = hasOpenRepair || order.reworkQty > 0;
  const step4Done = !step4Needed && (order.acceptedQty > 0 || step3Done);
  const step5Done = order.status === 'Completed';
  const step6Done =
    order.acceptedQty > 0 && order.handedOverQty >= order.acceptedQty;

  const workflowSteps = [
    {
      num: 1,
      label: 'Review Order',
      done: step1Done,
      current: !step2Done && order.status === 'Pending',
    },
    {
      num: 2,
      label: 'Update Production',
      done: step2Done,
      current: !step2Done && order.status !== 'Pending',
    },
    {
      num: 3,
      label: 'Check Product Quality',
      done: step3Done,
      current: step2Done && !step3Done,
    },
    {
      num: 4,
      label: 'Repair Products if Needed',
      done: step4Done,
      current: step4Needed,
      optional: !step4Needed,
    },
    {
      num: 5,
      label: 'Finish Production',
      done: step5Done,
      current: step2Done && !step5Done && !step4Needed,
    },
    {
      num: 6,
      label: 'Send Accepted Products to Store',
      done: step6Done,
      current: readyForStore > 0 && !step6Done,
    },
  ];

  const tabs: TabOption<DetailTab>[] = [
    {
      id: 'overview',
      label: 'Order Information',
      icon: <Info className="h-3.5 w-3.5" />,
    },
    {
      id: 'materials',
      label: 'Materials',
      count: materials.length,
      icon: <Boxes className="h-3.5 w-3.5" />,
    },
    {
      id: 'work-progress',
      label: 'Work Progress',
      count: operations.length,
      icon: <Factory className="h-3.5 w-3.5" />,
    },
    {
      id: 'quality-check',
      label: 'Quality Check',
      count: inspections.length,
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
    },
    {
      id: 'history',
      label: 'History',
      count: history.length,
      icon: <History className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${order.orderNumber} — ${order.productName}`}
        description={`Customer: ${order.customerName} · Due ${formatShortDate(order.dueDate)}`}
        meta={<StatusBadge status={order.status} />}
        actions={
          <>
            <Link to="/orders">
              <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                All Orders
              </Button>
            </Link>
            <Button
              variant="outline"
              className="border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]/40"
              leftIcon={<AlertOctagon className="h-4 w-4" />}
              onClick={() => {
                setProblemError(null);
                setProblemOpen(true);
              }}
            >
              Report a Problem
            </Button>
          </>
        }
      />

      <MockModeNotice />

      {/* Simple 5-Number Summary (Manufacturing vs Quality cleanly separated) */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        <div className="te-card p-4">
          <p className="text-xs text-text-secondary">Quantity to Make</p>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {formatNumber(order.targetQty)}
          </p>
        </div>
        <div className="te-card p-4">
          <p className="text-xs text-text-secondary">
            Fully Completed Units ({progressPct}%)
          </p>
          <p className="mt-1 text-2xl font-bold text-deep-teal">
            {formatNumber(orderSnapshot.fullyCompletedUnits)}
          </p>
        </div>
        <div className="te-card p-4">
          <p className="text-xs text-text-secondary">Units Still to Complete</p>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {formatNumber(remaining)}
          </p>
        </div>
        <div className="te-card p-4">
          <p className="text-xs text-text-secondary">Awaiting Quality Check</p>
          <p className="mt-1 text-2xl font-bold text-[#B45309]">
            {formatNumber(waitingForQuality)}
          </p>
        </div>
        <div className="te-card p-4 bg-light-aqua-soft/45">
          <p className="text-xs font-medium text-deep-teal">
            Passed Quality Check (For Store: {formatNumber(readyForStore)})
          </p>
          <p className="mt-1 text-2xl font-bold text-[#15803D]">
            {formatNumber(orderSnapshot.passedQualityCheck)}
          </p>
        </div>
      </div>

      {/* 6-Step Guided Order Workflow + Relevant Next Action */}
      <Card
        title="Order Step-by-Step Guide"
        subtitle="Follow these steps in order — only the actions relevant right now are shown"
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          {workflowSteps.map((step) => (
            <div
              key={step.num}
              className={`rounded-lg border p-3 text-xs ${
                step.done
                  ? 'border-[#BBF7D0] bg-[#DCFCE7]/35'
                  : step.current
                    ? 'border-brand-teal bg-light-aqua-soft'
                    : 'border-border-subtle bg-surface-muted/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                    step.done
                      ? 'bg-[#15803D] text-white'
                      : step.current
                        ? 'bg-brand-teal text-white'
                        : 'bg-border-strong text-text-primary'
                  }`}
                >
                  {step.done ? '✓' : step.num}
                </span>
                <span className="text-[11px] font-medium text-text-secondary">
                  {step.done
                    ? 'Done'
                    : step.current
                      ? 'Next Step'
                      : step.optional
                        ? 'If Needed'
                        : 'Pending'}
                </span>
              </div>
              <p className="mt-2 font-semibold text-primary-navy leading-snug">
                {step.label}
              </p>
            </div>
          ))}
        </div>

        {/* Context-sensitive next actions based on current order state */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-border-subtle pt-4">
          {order.status !== 'Completed' && (
            <Link to={`/execution?orderId=${order.id}`}>
              <Button
                variant="primary"
                leftIcon={<PlayCircle className="h-4 w-4" />}
              >
                Update Production
              </Button>
            </Link>
          )}

          {waitingForQuality > 0 && (
            <Link to={`/quality?orderId=${order.id}`}>
              <Button
                variant="secondary"
                leftIcon={<ShieldCheck className="h-4 w-4" />}
              >
                Check Product Quality ({waitingForQuality} units)
              </Button>
            </Link>
          )}

          {step4Needed && (
            <Link to="/quality?tab=repair">
              <Button variant="outline" leftIcon={<Wrench className="h-4 w-4" />}>
                Repair / Check Again
              </Button>
            </Link>
          )}

          {order.status !== 'Completed' && order.producedQty >= order.targetQty && (
            <Button
              variant="secondary"
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
              onClick={() => setConfirmFinishOpen(true)}
            >
              Finish Production
            </Button>
          )}

          {readyForStore > 0 && (
            <Link to="/handover">
              <Button
                variant="primary"
                leftIcon={<PackageCheck className="h-4 w-4" />}
              >
                Send Accepted Products to Store ({readyForStore})
              </Button>
            </Link>
          )}
        </div>
      </Card>

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* 1. ORDER INFORMATION */}
      {activeTab === 'overview' && (
        <Card
          title="Order Information"
          subtitle="What we are making and when it is due"
        >
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            <div>
              <dt className="text-xs text-text-secondary">Order Number</dt>
              <dd className="mt-0.5 font-semibold text-primary-navy">
                {order.orderNumber}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Product Name</dt>
              <dd className="mt-0.5 font-semibold text-primary-navy">
                {order.productName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Customer</dt>
              <dd className="mt-0.5 text-text-primary">{order.customerName}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Quantity to Make</dt>
              <dd className="mt-0.5 font-semibold text-primary-navy">
                {formatNumber(order.targetQty)} {order.uom}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Due Date</dt>
              <dd className="mt-0.5 font-semibold text-primary-navy">
                {formatShortDate(order.dueDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">Materials Available?</dt>
              <dd className="mt-0.5">
                <StatusBadge status={order.materialReadiness} />
              </dd>
            </div>
          </dl>

          <div className="mt-4 rounded-lg border border-border-subtle bg-surface-muted p-3.5 text-xs space-y-2">
            <div>
              <p className="font-semibold text-primary-navy">
                Approved Material List: {order.approvedBomRef} ({order.bomRevision})
              </p>
              <p className="mt-1 text-text-secondary">{order.specifications}</p>
            </div>
            {salesOrderVerification && (
              <div className="flex flex-col gap-1.5 border-t border-border-subtle pt-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="font-semibold text-primary-navy">
                    Sales Order Verification ({salesOrderVerification.salesOrderRef}):
                  </span>{' '}
                  <span className="text-text-secondary">
                    {salesOrderVerification.verificationRemarks ||
                      `Sales status: ${salesOrderVerification.salesStatus}`}
                    {salesOrderVerification.verifiedBy
                      ? ` · Verified by ${salesOrderVerification.verifiedBy}`
                      : ''}
                  </span>
                </div>
                <StatusBadge
                  status={salesOrderVerification.verificationStatus}
                />
              </div>
            )}
          </div>

          {/* Progressive disclosure for optional advanced details */}
          <div className="mt-4 border-t border-border-subtle pt-3">
            <button
              type="button"
              onClick={() => setShowAdvancedInfo((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-deep-teal hover:text-brand-teal cursor-pointer"
            >
              {showAdvancedInfo ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
              <span>
                {showAdvancedInfo
                  ? 'Hide Extra Order Details'
                  : 'Show Extra Order Details'}
              </span>
            </button>

            {showAdvancedInfo && (
              <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div>
                  <dt className="text-text-secondary">Customer Sales Order</dt>
                  <dd className="mt-0.5 font-medium text-primary-navy">
                    {order.salesOrderRef}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Product Code</dt>
                  <dd className="mt-0.5 font-mono text-primary-navy">
                    {order.productCode}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Start Date</dt>
                  <dd className="mt-0.5 text-text-primary">
                    {formatShortDate(order.startDate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Order Source</dt>
                  <dd className="mt-0.5">
                    <StatusBadge status={order.origin} />
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </Card>
      )}

      {/* 2. MATERIALS */}
      {activeTab === 'materials' && (
        <Card
          title="Materials Available?"
          subtitle="Store (SCM) manages raw material stock. You can request materials from Store here."
          noPadding
          action={<StatusBadge status={order.materialReadiness} />}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                <tr>
                  <th className="px-5 py-3">Material</th>
                  <th className="px-3 py-3 text-right">Needed</th>
                  <th className="px-3 py-3 text-right">Available in Store</th>
                  <th className="px-3 py-3 text-right">Already Issued</th>
                  <th className="px-3 py-3 text-right">Shortage</th>
                  <th className="px-3 py-3">Store Reference</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {materials.map((mat) => (
                  <tr key={mat.id} className="hover:bg-surface-muted/50">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-primary-navy">
                        {mat.materialName}
                      </p>
                      <p className="text-[11px] text-text-secondary">
                        {mat.materialCode} ({mat.uom})
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold">
                      {formatNumber(mat.requiredQty)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {formatNumber(mat.availableInScm)}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-deep-teal">
                      {formatNumber(mat.issuedQty)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-[#B91C1C]">
                      {mat.shortageQty > 0 ? formatNumber(mat.shortageQty) : '0'}
                    </td>
                    <td className="px-3 py-3 text-[11px] text-text-secondary">
                      {mat.issueReference && <div>Issued: {mat.issueReference}</div>}
                      {mat.pendingRequestRef && (
                        <div className="font-medium text-deep-teal">
                          Requested: {mat.pendingRequestRef}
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

      {/* 3. WORK PROGRESS */}
      {activeTab === 'work-progress' && (
        <Card
          title="Work Progress"
          subtitle="Work steps and units made for this order"
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                <tr>
                  <th className="px-5 py-3">Work Step</th>
                  <th className="px-4 py-3">Work Area</th>
                  <th className="px-4 py-3 text-right">Completed in Step / Eligible Input</th>
                  <th className="px-4 py-3 text-right">Units Left in This Step</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {opSummaries.map(({ operation: op, eligibleInputQty, completedQty, remainingInStep }) => (
                  <tr key={op.id} className="hover:bg-surface-muted/50">
                    <td className="px-5 py-3.5 font-semibold text-primary-navy">
                      {op.operationName}
                    </td>
                    <td className="px-4 py-3.5 text-text-primary">
                      {op.workCentreName}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-primary-navy">
                      {formatNumber(completedQty)} / {formatNumber(eligibleInputQty)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-deep-teal">
                      {formatNumber(remainingInStep)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={op.status} />
                      {op.pauseReason && (
                        <p className="mt-1 text-[11px] text-[#92400E]">
                          {op.pauseReason}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {op.status !== 'Completed' ? (
                        <Link to={`/execution?orderId=${order.id}&opId=${op.id}`}>
                          <Button size="sm" variant="primary">
                            Update Production
                          </Button>
                        </Link>
                      ) : (
                        <Badge tone="success">Finished</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 4. QUALITY CHECK */}
      {activeTab === 'quality-check' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card
            title="Quality Check Summary"
            subtitle={`Passed Quality Check: ${orderSnapshot.passedQualityCheck} · Failed Quality Check: ${orderSnapshot.failedQualityCheck} · Awaiting Check: ${waitingForQuality}`}
            action={
              <Link to={`/quality?orderId=${order.id}`}>
                <Button size="sm" variant="primary">
                  Open Quality Check
                </Button>
              </Link>
            }
          >
            {inspections.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No quality checks recorded for this order yet.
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
                        {qi.inspectionNumber} · {qi.operationName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={qi.status} />
                        {qi.reworkStatus !== 'None' && (
                          <StatusBadge status={qi.reworkStatus} />
                        )}
                      </div>
                    </div>
                    <p className="text-text-secondary">
                      Units Checked: {qi.inspectedQty} · Passed: {qi.acceptedQty}{' '}
                      · Failed: {qi.rejectedQty}
                    </p>
                    <p className="text-text-secondary">{qi.remarks}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card
            title="Sent to Store & Reported Problems"
            subtitle={`Sent to Store: ${order.handedOverQty} of ${order.acceptedQty} good units`}
            action={
              readyForStore > 0 && (
                <Link to="/handover">
                  <Button size="sm" variant="outline">
                    Send to Store
                  </Button>
                </Link>
              )
            }
          >
            <div className="space-y-4 text-xs">
              <div>
                <p className="font-semibold text-primary-navy mb-2">
                  Store Handovers
                </p>
                {handovers.length === 0 ? (
                  <p className="text-text-secondary">
                    No units sent to Store yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {handovers.map((ho) => (
                      <div
                        key={ho.id}
                        className="flex items-center justify-between rounded-lg border border-border-subtle p-2.5"
                      >
                        <div>
                          <p className="font-semibold text-primary-navy">
                            {ho.handoverRef} ·{' '}
                            {formatNumber(ho.currentHandoverQty)} {ho.uom}
                          </p>
                          <p className="text-text-secondary">
                            {formatShortDate(ho.handoverDate)}
                          </p>
                        </div>
                        <StatusBadge status={ho.scmReceiptStatus} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="font-semibold text-primary-navy mb-2">
                  Problems Reported
                </p>
                {issues.length === 0 ? (
                  <p className="text-text-secondary">
                    No problems reported for this order.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {issues.map((iss) => (
                      <div
                        key={iss.id}
                        className="rounded-lg border border-border-subtle p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-primary-navy">
                            {iss.category}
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
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 5. HISTORY */}
      {activeTab === 'history' && (
        <Card
          title="Order History"
          subtitle="Complete record of work updates, quality checks, repairs, and store handovers"
        >
          <ol className="divide-y divide-border-subtle">
            {history.map((event) => (
              <li key={event.id} className="py-3 first:pt-0 last:pb-0 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-primary-navy">
                    {event.action}
                  </span>
                  <span className="text-text-muted">
                    {formatDateTime(event.timestamp)}
                  </span>
                </div>
                <p className="mt-1 text-text-secondary">{event.remarks}</p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  By {event.updatedBy}
                </p>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {/* Request Material from Store Modal */}
      <Modal
        open={Boolean(requestTarget)}
        onClose={() => setRequestTarget(null)}
        title="Request Material from Store"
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
              {submittingReq ? 'Sending...' : 'Send Request to Store'}
            </Button>
          </>
        }
      >
        {requestTarget && (
          <form
            id="scm-material-request-form"
            onSubmit={handleRequestMaterial}
            noValidate
            className="space-y-4 text-xs"
          >
            <div className="rounded-lg border border-light-aqua bg-light-aqua-soft p-3 text-deep-teal">
              This sends a request to Store (SCM) so they can issue the required
              materials.
            </div>
            <Input
              label={`Quantity to Request (${requestTarget.uom})`}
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

      {/* Report a Problem Directly from Order */}
      <Modal
        open={problemOpen}
        onClose={() => setProblemOpen(false)}
        title="Report a Problem"
        subtitle={`Order ${order.orderNumber} · ${order.productName}`}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setProblemOpen(false)}
              disabled={submittingProblem}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="order-problem-form"
              disabled={submittingProblem}
            >
              {submittingProblem ? 'Saving...' : 'Save Problem'}
            </Button>
          </>
        }
      >
        <form
          id="order-problem-form"
          onSubmit={handleReportProblem}
          noValidate
          className="space-y-4"
        >
          <Select
            label="Problem Type"
            required
            value={problemCategory}
            onChange={(e) => setProblemCategory(e.target.value)}
            options={ISSUE_CATEGORY_OPTIONS.map((c) => ({
              value: c,
              label: c,
            }))}
          />
          <Select
            label="How Urgent Is It?"
            required
            value={problemImpact}
            onChange={(e) => setProblemImpact(e.target.value as IssueImpact)}
            options={ISSUE_IMPACT_OPTIONS.map((i) => ({
              value: i,
              label: i,
            }))}
          />
          <Textarea
            label="What Happened?"
            placeholder="Briefly explain the machine issue, material delay, or product defect..."
            value={problemDesc}
            onChange={(e) => {
              setProblemDesc(e.target.value);
              setProblemError(null);
            }}
            error={problemError ?? undefined}
            required
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmFinishOpen}
        onCancel={() => setConfirmFinishOpen(false)}
        onConfirm={handleFinishProduction}
        isSubmitting={finishing}
        title="Finish Production for This Order?"
        confirmLabel="Finish Production"
        message={
          <p>
            Mark production as <strong>Completed</strong> for{' '}
            <strong>{order.orderNumber}</strong> ({formatNumber(order.producedQty)}{' '}
            / {formatNumber(order.targetQty)} {order.uom} made)?
          </p>
        }
      />
    </div>
  );
}
