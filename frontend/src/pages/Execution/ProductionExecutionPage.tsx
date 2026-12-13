import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  History,
  PauseCircle,
  Play,
  RotateCcw,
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
  Textarea,
} from '@/components/common';
import {
  ISSUE_CATEGORY_OPTIONS,
  ISSUE_IMPACT_OPTIONS,
} from '@/constants/production';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  createProductionIssue,
  fetchExecutionWorkspaceData,
  recordOperationOutput,
  transitionOperationStatus,
} from '@/services/production';
import type {
  DowntimeReasonMaster,
  IssueImpact,
  OrderHistoryEvent,
  OrderOperation,
  ProductionOrder,
} from '@/types';
import {
  computeOrderQuantitySnapshot,
  computeSequentialOperationSummaries,
  formatProgressPercent,
} from '@/utils/productionQuantities';
import {
  formatDateTime,
  formatNumber,
  formatShortDate,
} from '@/utils/formatters';

function getLocalDateTimeValue(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function ProductionExecutionPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [operations, setOperations] = useState<OrderOperation[]>([]);
  const [history, setHistory] = useState<OrderHistoryEvent[]>([]);
  const [downtimeReasons, setDowntimeReasons] = useState<DowntimeReasonMaster[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedOrderId, setSelectedOrderId] = useState(
    searchParams.get('orderId') || '',
  );
  const [selectedOperationId, setSelectedOperationId] = useState(
    searchParams.get('opId') || '',
  );

  // Short form state (order + work step are prefilled automatically)
  const [outputQty, setOutputQty] = useState('');
  const [workerName, setWorkerName] = useState('');
  const [outputRemarks, setOutputRemarks] = useState('');
  const [outputTimestamp, setOutputTimestamp] = useState(
    getLocalDateTimeValue(),
  );
  const [outputError, setOutputError] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  // Confirmation / Pause / Problem modals
  const [confirmAction, setConfirmAction] = useState<
    null | 'START' | 'RESUME' | 'COMPLETE'
  >(null);
  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState('');
  const [pauseRemarks, setPauseRemarks] = useState('');
  const [pauseError, setPauseError] = useState<string | null>(null);

  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issueCategory, setIssueCategory] = useState<string>(
    ISSUE_CATEGORY_OPTIONS[0],
  );
  const [issueImpact, setIssueImpact] = useState<IssueImpact>('Medium');
  const [issueDescription, setIssueDescription] = useState('');
  const [issueError, setIssueError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchExecutionWorkspaceData();
      setOrders(data.orders);
      setOperations(data.operations);
      setHistory(data.history);
      setDowntimeReasons(data.downtimeReasons);

      if (data.downtimeReasons.length > 0 && !pauseReason) {
        setPauseReason(data.downtimeReasons[0].name);
      }

      const activePool = data.orders.filter((o) => o.status !== 'Completed');
      const initialOrder =
        data.orders.find((o) => o.id === searchParams.get('orderId')) ??
        activePool[0] ??
        data.orders[0];

      if (initialOrder) {
        setSelectedOrderId((prev) => prev || initialOrder.id);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load Update Production.',
      );
    } finally {
      setLoading(false);
    }
  }, [pauseReason, searchParams]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const orderOperations = useMemo(
    () =>
      operations
        .filter((op) => op.orderId === selectedOrderId)
        .sort((a, b) => a.sequence - b.sequence),
    [operations, selectedOrderId],
  );

  useEffect(() => {
    if (orderOperations.length === 0) {
      setSelectedOperationId('');
      return;
    }
    const stillValid = orderOperations.some(
      (op) => op.id === selectedOperationId,
    );
    if (!stillValid) {
      const preferred =
        orderOperations.find((op) => op.status !== 'Completed') ??
        orderOperations[0];
      setSelectedOperationId(preferred.id);
    }
  }, [orderOperations, selectedOperationId]);

  const selectedOperation = useMemo(
    () => orderOperations.find((op) => op.id === selectedOperationId) ?? null,
    [orderOperations, selectedOperationId],
  );

  const opSummaries = useMemo(
    () =>
      selectedOrder
        ? computeSequentialOperationSummaries(
            selectedOrder.targetQty,
            orderOperations,
          )
        : [],
    [selectedOrder, orderOperations],
  );

  const selectedOpSummary = useMemo(
    () =>
      opSummaries.find((s) => s.operation.id === selectedOperationId) ?? null,
    [opSummaries, selectedOperationId],
  );

  const orderHistory = useMemo(
    () => history.filter((h) => h.orderId === selectedOrderId),
    [history, selectedOrderId],
  );

  const canControlState = hasPermission('execution:start_pause_resume');
  const canRecordOutput = hasPermission('execution:record_output');
  const canCompleteOp = hasPermission('execution:complete_operation');
  const canReportIssue = hasPermission('issues:report');

  const handleOrderChange = (nextOrderId: string) => {
    setSelectedOrderId(nextOrderId);
    setSelectedOperationId('');
    setOutputError(null);
    setSearchParams({ orderId: nextOrderId }, { replace: true });
  };

  const handleConfirmStateChange = async () => {
    if (!selectedOperation || !confirmAction || submittingAction) return;
    setSubmittingAction(true);
    try {
      await transitionOperationStatus({
        operationId: selectedOperation.id,
        action: confirmAction,
        remarks: `${confirmAction} confirmed by ${user.name}.`,
        updatedBy: user.name,
      });
      showToast({
        tone: 'success',
        title:
          confirmAction === 'START'
            ? 'Work Started'
            : confirmAction === 'RESUME'
              ? 'Work Continued'
              : 'Step Finished',
        description: `${selectedOperation.operationName} on ${selectedOrder?.orderNumber} updated.`,
      });
      setConfirmAction(null);
      await loadWorkspace();
    } catch (err) {
      showToast({
        tone: 'error',
        title: 'Cannot Update Status',
        description: err instanceof Error ? err.message : 'Status error.',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handlePauseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOperation || submittingAction) return;
    if (!pauseReason.trim()) {
      setPauseError('Please choose why work is paused.');
      return;
    }
    if (!pauseRemarks.trim()) {
      setPauseError('Please enter a short note.');
      return;
    }
    setPauseError(null);
    setSubmittingAction(true);
    try {
      await transitionOperationStatus({
        operationId: selectedOperation.id,
        action: 'PAUSE',
        reason: pauseReason,
        remarks: pauseRemarks.trim(),
        updatedBy: user.name,
      });
      showToast({
        tone: 'info',
        title: 'Work Paused',
        description: `${selectedOperation.operationName} paused — ${pauseReason}.`,
      });
      setPauseModalOpen(false);
      setPauseRemarks('');
      await loadWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Validation failed.';
      setPauseError(msg);
      showToast({ tone: 'error', title: 'Unable to Pause Work', description: msg });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleOutputSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOperation || !selectedOrder || submittingAction) return;

    const parsedQty = Number(outputQty);
    const stepRemaining =
      selectedOpSummary?.remainingInStep ??
      Math.max(0, selectedOperation.targetQty - selectedOperation.producedQty);

    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      setOutputError('Enter a valid positive whole number for units completed in this step.');
      return;
    }
    if (parsedQty > stepRemaining) {
      setOutputError(
        `Units entered (${parsedQty}) cannot exceed units left in this step (${stepRemaining}).`,
      );
      return;
    }

    setOutputError(null);
    setSubmittingAction(true);
    try {
      await recordOperationOutput({
        operationId: selectedOperation.id,
        outputQty: parsedQty,
        workerName: workerName.trim() || undefined,
        remarks: outputRemarks,
        timestamp: new Date(outputTimestamp).toISOString(),
        updatedBy: user.name,
      });
      setOutputQty('');
      setWorkerName('');
      setOutputRemarks('');
      setOutputTimestamp(getLocalDateTimeValue());
      showToast({
        tone: 'success',
        title: 'Units Made Saved',
        description: `Added +${parsedQty} ${selectedOrder.uom} for ${selectedOperation.operationName}.`,
      });
      await loadWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Submission error.';
      setOutputError(msg);
      showToast({ tone: 'error', title: 'Could Not Save', description: msg });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !selectedOperation || submittingAction) return;
    if (!issueDescription.trim()) {
      setIssueError('Please describe the problem.');
      return;
    }
    setIssueError(null);
    setSubmittingAction(true);
    try {
      const created = await createProductionIssue({
        orderId: selectedOrder.id,
        operationCode: selectedOperation.operationCode,
        category: issueCategory,
        downtimeReason: issueCategory,
        description: issueDescription,
        impact: issueImpact,
        assignedOwner: selectedOrder.assignedSupervisor,
        reportedBy: user.name,
      });
      setIssueModalOpen(false);
      setIssueDescription('');
      showToast({
        tone: 'success',
        title: `Problem Reported (${created.issueNumber})`,
        description: 'Saved to order history and Production Issues History.',
      });
      await loadWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Validation failed.';
      setIssueError(msg);
      showToast({ tone: 'error', title: 'Unable to Save Problem', description: msg });
    } finally {
      setSubmittingAction(false);
    }
  };

  if (loadError) {
    return <ErrorState message={loadError} onRetry={loadWorkspace} />;
  }

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-text-secondary">
        Loading Update Production...
      </div>
    );
  }

  const orderSnap = selectedOrder
    ? computeOrderQuantitySnapshot(selectedOrder, orderOperations, [])
    : null;
  const orderRemaining = orderSnap?.unitsStillToComplete ?? 0;
  const orderPercent = orderSnap?.progressPercent ?? 0;

  const opEligibleInput =
    selectedOpSummary?.eligibleInputQty ?? selectedOperation?.targetQty ?? 0;
  const opCompleted = selectedOpSummary?.completedQty ?? 0;
  const opRemaining = selectedOpSummary?.remainingInStep ?? 0;
  const opPercent = selectedOperation
    ? formatProgressPercent(opCompleted, selectedOperation.targetQty)
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Update Production"
        description="Start or pause work, enter units made, finish the work step, or report a problem."
        actions={
          selectedOrder && (
            <Link to={`/orders/${selectedOrder.id}`}>
              <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                Back to Order
              </Button>
            </Link>
          )
        }
      />

      <MockModeNotice contextNote="Order, product, and work step are filled in automatically. Enter only what changed." />

      {/* Order & Work Step Selection */}
      <Card title="1. Choose Order and Work Step">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Select
            label="Production Order"
            value={selectedOrderId}
            onChange={(e) => handleOrderChange(e.target.value)}
            options={orders.map((o) => ({
              value: o.id,
              label: `${o.orderNumber} — ${o.productName} (${o.status})`,
            }))}
          />
          <Select
            label="Work Step"
            value={selectedOperationId}
            onChange={(e) => {
              setSelectedOperationId(e.target.value);
              setOutputError(null);
            }}
            options={orderOperations.map((op) => ({
              value: op.id,
              label: `${op.operationName} (${op.workCentreName}) — ${op.status}`,
            }))}
          />
        </div>

        {selectedOrder && selectedOperation && (
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-border-subtle bg-surface-muted/70 p-4 sm:grid-cols-4 text-xs">
            <div>
              <span className="text-text-secondary">Product</span>
              <p className="mt-0.5 font-semibold text-primary-navy">
                {selectedOrder.productName}
              </p>
            </div>
            <div>
              <span className="text-text-secondary">Work Area</span>
              <p className="mt-0.5 font-semibold text-primary-navy">
                {selectedOperation.workCentreName}
              </p>
            </div>
            <div>
              <span className="text-text-secondary">Due Date</span>
              <p className="mt-0.5 font-semibold text-primary-navy">
                {formatShortDate(selectedOrder.dueDate)}
              </p>
            </div>
            <div>
              <span className="text-text-secondary">Step Status</span>
              <div className="mt-1">
                <StatusBadge status={selectedOperation.status} />
              </div>
            </div>
          </div>
        )}
      </Card>

      {selectedOrder && selectedOperation ? (
        <>
          {/* Overall Order Progress vs Current Step Progress (cleanly separated) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card
              title="Overall Order Progress"
              subtitle="Counts only units completed through the final work step"
              action={<Badge tone="navy">{orderPercent}% Complete</Badge>}
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border-subtle p-3">
                  <p className="text-xs text-text-secondary">Quantity to Make</p>
                  <p className="mt-1 text-xl font-bold text-primary-navy">
                    {formatNumber(selectedOrder.targetQty)}
                  </p>
                </div>
                <div className="rounded-lg border border-border-subtle p-3">
                  <p className="text-xs text-text-secondary">
                    Fully Completed Units
                  </p>
                  <p className="mt-1 text-xl font-bold text-deep-teal">
                    {formatNumber(selectedOrder.producedQty)}
                  </p>
                </div>
                <div className="rounded-lg border border-border-subtle bg-light-aqua-soft/45 p-3">
                  <p className="text-xs font-medium text-deep-teal">
                    Units Still to Complete
                  </p>
                  <p className="mt-1 text-xl font-bold text-primary-navy">
                    {formatNumber(orderRemaining)}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-text-secondary">
                <span>
                  Passed Quality Check:{' '}
                  <strong className="text-[#15803D]">
                    {formatNumber(selectedOrder.acceptedQty)}
                  </strong>
                </span>
                <span>
                  Failed Quality Check:{' '}
                  <strong className="text-[#B91C1C]">
                    {formatNumber(selectedOrder.rejectedQty)}
                  </strong>
                </span>
              </div>
            </Card>

            <Card
              title={`Current Work Step: ${selectedOperation.operationName}`}
              subtitle="Sequential input comes from the preceding step"
              action={<Badge tone="info">{opPercent}% of Order Target</Badge>}
            >
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-border-subtle p-3">
                  <p className="text-xs text-text-secondary">
                    Eligible for Step
                  </p>
                  <p className="mt-1 text-xl font-bold text-primary-navy">
                    {formatNumber(opEligibleInput)}
                  </p>
                </div>
                <div className="rounded-lg border border-border-subtle p-3">
                  <p className="text-xs text-text-secondary">
                    Completed in Step
                  </p>
                  <p className="mt-1 text-xl font-bold text-deep-teal">
                    {formatNumber(opCompleted)}
                  </p>
                </div>
                <div className="rounded-lg border border-border-subtle bg-light-aqua-soft/45 p-3">
                  <p className="text-xs font-medium text-deep-teal">
                    Units Left in This Step
                  </p>
                  <p className="mt-1 text-xl font-bold text-primary-navy">
                    {formatNumber(opRemaining)}
                  </p>
                </div>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Work Actions & Record Units Made */}
            <div className="space-y-6 lg:col-span-6">
              <Card
                title="2. Work Controls"
                subtitle="Start, pause, continue, or finish this work step"
              >
                <div className="flex flex-wrap gap-2.5">
                  {canControlState &&
                    selectedOperation.status === 'Not Started' && (
                      <Button
                        variant="primary"
                        size="lg"
                        leftIcon={<Play className="h-4 w-4" />}
                        onClick={() => setConfirmAction('START')}
                        disabled={submittingAction}
                      >
                        Start Work
                      </Button>
                    )}

                  {canControlState &&
                    selectedOperation.status === 'In Progress' && (
                      <Button
                        variant="outline"
                        size="lg"
                        leftIcon={<PauseCircle className="h-4 w-4" />}
                        onClick={() => {
                          setPauseError(null);
                          setPauseModalOpen(true);
                        }}
                        disabled={submittingAction}
                      >
                        Pause Work
                      </Button>
                    )}

                  {canControlState &&
                    selectedOperation.status === 'Paused' && (
                      <Button
                        variant="primary"
                        size="lg"
                        leftIcon={<RotateCcw className="h-4 w-4" />}
                        onClick={() => setConfirmAction('RESUME')}
                        disabled={submittingAction}
                      >
                        Continue Work
                      </Button>
                    )}

                  {canCompleteOp &&
                    selectedOperation.status === 'In Progress' && (
                      <Button
                        variant="secondary"
                        size="lg"
                        leftIcon={<CheckCircle2 className="h-4 w-4" />}
                        onClick={() => setConfirmAction('COMPLETE')}
                        disabled={submittingAction}
                      >
                        Finish Step
                      </Button>
                    )}

                  {canReportIssue && (
                    <Button
                      variant="outline"
                      size="lg"
                      className="border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]/40"
                      leftIcon={<AlertOctagon className="h-4 w-4" />}
                      onClick={() => {
                        setIssueError(null);
                        setIssueModalOpen(true);
                      }}
                      disabled={submittingAction}
                    >
                      Report a Problem
                    </Button>
                  )}
                </div>

                {selectedOperation.pauseReason && (
                  <p className="mt-3 text-xs font-medium text-[#92400E]">
                    Paused reason: {selectedOperation.pauseReason}
                  </p>
                )}
              </Card>

              <Card
                title="3. Enter Units Completed in This Step"
                subtitle={`${selectedOrder.orderNumber} · ${selectedOperation.operationName} (${formatNumber(opRemaining)} units left in this step)`}
              >
                {!canRecordOutput ? (
                  <p className="text-xs text-text-secondary">
                    Your account does not have permission to enter production updates.
                  </p>
                ) : selectedOperation.status !== 'In Progress' ? (
                  <div className="rounded-lg border border-border-subtle bg-surface-muted p-4 text-xs text-text-secondary">
                    This work step is currently{' '}
                    <strong className="text-primary-navy">
                      {selectedOperation.status}
                    </strong>
                    . Click{' '}
                    <strong>
                      {selectedOperation.status === 'Paused'
                        ? 'Continue Work'
                        : 'Start Work'}
                    </strong>{' '}
                    above before entering units made.
                  </div>
                ) : (
                  <form
                    onSubmit={handleOutputSubmit}
                    noValidate
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Input
                        label={`Units Completed Now (Left in Step: ${opRemaining})`}
                        type="number"
                        min={1}
                        step={1}
                        placeholder="e.g. 10"
                        value={outputQty}
                        onChange={(e) => {
                          setOutputQty(e.target.value);
                          setOutputError(null);
                        }}
                        error={outputError ?? undefined}
                        required
                      />
                      <Input
                        label="Worker Name (Optional)"
                        placeholder="e.g. Vikram Pawar"
                        value={workerName}
                        onChange={(e) => setWorkerName(e.target.value)}
                      />
                    </div>

                    <Input
                      label="Date & Time"
                      type="datetime-local"
                      value={outputTimestamp}
                      onChange={(e) => setOutputTimestamp(e.target.value)}
                      required
                    />

                    <Textarea
                      label="Notes (Optional)"
                      placeholder="Any short note about this batch..."
                      value={outputRemarks}
                      onChange={(e) => setOutputRemarks(e.target.value)}
                    />

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        leftIcon={<ClipboardCheck className="h-4 w-4" />}
                        disabled={submittingAction || opRemaining === 0}
                      >
                        {submittingAction ? 'Saving...' : 'Save Units Made'}
                      </Button>
                    </div>
                  </form>
                )}
              </Card>
            </div>

            {/* Right: Simple Activity History */}
            <div className="lg:col-span-6">
              <Card
                title="Work Updates History"
                subtitle={`Recent updates for ${selectedOrder.orderNumber}`}
                action={
                  <Badge tone="neutral">{orderHistory.length} Updates</Badge>
                }
              >
                {orderHistory.length === 0 ? (
                  <EmptyState
                    icon={<History className="h-5 w-5" />}
                    title="No updates yet"
                    description="Start work or save units made to see updates here."
                  />
                ) : (
                  <ol className="divide-y divide-border-subtle">
                    {orderHistory.map((item) => (
                      <li
                        key={item.id}
                        className="py-3 first:pt-0 last:pb-0 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-primary-navy">
                              {item.action}
                            </span>
                            {typeof item.quantityUpdated === 'number' && (
                              <Badge tone="info">
                                +{item.quantityUpdated} units
                              </Badge>
                            )}
                          </div>
                          <span className="text-[11px] text-text-muted">
                            {formatDateTime(item.timestamp)}
                          </span>
                        </div>
                        <p className="mt-1 text-text-secondary">
                          {item.remarks}
                        </p>
                        <p className="mt-0.5 text-[11px] text-text-muted">
                          Updated by {item.updatedBy}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            </div>
          </div>
        </>
      ) : (
        <Card>
          <EmptyState
            icon={<ClipboardCheck className="h-6 w-6" />}
            title="Choose a Production Order"
            description="Select an order above to update production."
          />
        </Card>
      )}

      {/* Confirm Start / Continue / Finish */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirmStateChange}
        isSubmitting={submittingAction}
        title={
          confirmAction === 'START'
            ? 'Start Work Now?'
            : confirmAction === 'RESUME'
              ? 'Continue Work Now?'
              : 'Finish This Work Step?'
        }
        confirmLabel={
          confirmAction === 'START'
            ? 'Start Work'
            : confirmAction === 'RESUME'
              ? 'Continue Work'
              : 'Finish Step'
        }
        message={
          selectedOrder && selectedOperation ? (
            <p>
              Confirm{' '}
              <strong>
                {confirmAction === 'START'
                  ? 'starting work'
                  : confirmAction === 'RESUME'
                    ? 'continuing work'
                    : 'finishing'}
              </strong>{' '}
              on <strong>{selectedOperation.operationName}</strong> for{' '}
              <strong>{selectedOrder.orderNumber}</strong>?
            </p>
          ) : null
        }
      />

      {/* Pause Work Modal */}
      <Modal
        open={pauseModalOpen}
        onClose={() => setPauseModalOpen(false)}
        title="Pause Work"
        subtitle={
          selectedOperation
            ? `${selectedOrder?.orderNumber} · ${selectedOperation.operationName}`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setPauseModalOpen(false)}
              disabled={submittingAction}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="pause-op-form"
              disabled={submittingAction}
            >
              {submittingAction ? 'Pausing...' : 'Pause Work'}
            </Button>
          </>
        }
      >
        <form
          id="pause-op-form"
          onSubmit={handlePauseSubmit}
          noValidate
          className="space-y-4"
        >
          <Select
            label="Why is work being paused?"
            value={pauseReason}
            onChange={(e) => {
              setPauseReason(e.target.value);
              setPauseError(null);
            }}
            options={downtimeReasons.map((r) => ({
              value: r.name,
              label: r.name,
            }))}
            required
          />
          <Textarea
            label="Short Note"
            placeholder="Write a brief note..."
            value={pauseRemarks}
            onChange={(e) => {
              setPauseRemarks(e.target.value);
              setPauseError(null);
            }}
            error={pauseError ?? undefined}
            required
          />
        </form>
      </Modal>

      {/* Report a Problem Modal */}
      <Modal
        open={issueModalOpen}
        onClose={() => setIssueModalOpen(false)}
        title="Report a Problem"
        subtitle={
          selectedOrder && selectedOperation
            ? `${selectedOrder.orderNumber} · ${selectedOperation.operationName}`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setIssueModalOpen(false)}
              disabled={submittingAction}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="exec-report-issue-form"
              disabled={submittingAction}
            >
              {submittingAction ? 'Saving...' : 'Save Problem'}
            </Button>
          </>
        }
      >
        <form
          id="exec-report-issue-form"
          onSubmit={handleIssueSubmit}
          noValidate
          className="space-y-4"
        >
          <Select
            label="Problem Type"
            value={issueCategory}
            onChange={(e) => setIssueCategory(e.target.value)}
            options={ISSUE_CATEGORY_OPTIONS.map((c) => ({
              value: c,
              label: c,
            }))}
          />
          <Select
            label="How Urgent Is It?"
            value={issueImpact}
            onChange={(e) => setIssueImpact(e.target.value as IssueImpact)}
            options={ISSUE_IMPACT_OPTIONS.map((imp) => ({
              value: imp,
              label: imp,
            }))}
          />
          <Textarea
            label="What Happened?"
            placeholder="Briefly explain the machine issue, material shortage, or delay..."
            value={issueDescription}
            onChange={(e) => {
              setIssueDescription(e.target.value);
              setIssueError(null);
            }}
            error={issueError ?? undefined}
            required
          />
        </form>
      </Modal>
    </div>
  );
}
