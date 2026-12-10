import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertOctagon,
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
  computeCompletionPercent,
  computeRemainingQty,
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

  // Output entry form state
  const [outputQty, setOutputQty] = useState('');
  const [outputRemarks, setOutputRemarks] = useState('');
  const [outputTimestamp, setOutputTimestamp] = useState(
    getLocalDateTimeValue(),
  );
  const [outputError, setOutputError] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  // Confirmation / Pause / Issue modal state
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
  const [issueDowntimeReason, setIssueDowntimeReason] = useState('');
  const [issueImpact, setIssueImpact] = useState<IssueImpact>('Medium');
  const [issueOwner, setIssueOwner] = useState('Production Supervisor');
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
        setIssueDowntimeReason(data.downtimeReasons[0].name);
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
        err instanceof Error
          ? err.message
          : 'Unable to load execution workspace.',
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
        remarks: `${confirmAction} confirmed by ${user.name} (${user.roleLabel}).`,
        updatedBy: user.name,
      });
      showToast({
        tone: 'success',
        title: `Operation ${confirmAction === 'START' ? 'Started' : confirmAction === 'RESUME' ? 'Resumed' : 'Completed'}`,
        description: `${selectedOperation.operationName} on ${selectedOrder?.orderNumber} updated.`,
      });
      setConfirmAction(null);
      await loadWorkspace();
    } catch (err) {
      showToast({
        tone: 'error',
        title: 'Status Transition Rejected',
        description: err instanceof Error ? err.message : 'Operation error.',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handlePauseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOperation || submittingAction) return;
    if (!pauseReason.trim()) {
      setPauseError('Please select a downtime / pause reason.');
      return;
    }
    if (!pauseRemarks.trim()) {
      setPauseError('Please enter pause remarks for the activity log.');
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
        title: 'Operation Paused',
        description: `${selectedOperation.operationName} paused — ${pauseReason}.`,
      });
      setPauseModalOpen(false);
      setPauseRemarks('');
      await loadWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Validation failed.';
      setPauseError(msg);
      showToast({
        tone: 'error',
        title: 'Unable to Pause Operation',
        description: msg,
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleOutputSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOperation || !selectedOrder || submittingAction) return;

    const parsedQty = Number(outputQty);
    const opRemaining = computeRemainingQty(
      selectedOperation.targetQty,
      selectedOperation.producedQty,
    );

    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      setOutputError('Enter a valid positive whole number for output quantity.');
      return;
    }
    if (parsedQty > opRemaining) {
      setOutputError(
        `Output quantity (${parsedQty}) cannot exceed remaining quantity (${opRemaining}).`,
      );
      return;
    }

    setOutputError(null);
    setSubmittingAction(true);
    try {
      await recordOperationOutput({
        operationId: selectedOperation.id,
        outputQty: parsedQty,
        remarks: outputRemarks,
        timestamp: new Date(outputTimestamp).toISOString(),
        updatedBy: user.name,
      });
      setOutputQty('');
      setOutputRemarks('');
      setOutputTimestamp(getLocalDateTimeValue());
      showToast({
        tone: 'success',
        title: 'Production Output Recorded',
        description: `Logged +${parsedQty} ${selectedOrder.uom} for ${selectedOperation.operationName}.`,
      });
      await loadWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Submission error.';
      setOutputError(msg);
      showToast({
        tone: 'error',
        title: 'Output Submission Failed',
        description: msg,
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !selectedOperation || submittingAction) return;
    if (!issueDescription.trim()) {
      setIssueError('Issue description is required.');
      return;
    }
    setIssueError(null);
    setSubmittingAction(true);
    try {
      const created = await createProductionIssue({
        orderId: selectedOrder.id,
        operationCode: selectedOperation.operationCode,
        category: issueCategory,
        downtimeReason: issueDowntimeReason || issueCategory,
        description: issueDescription,
        impact: issueImpact,
        assignedOwner: issueOwner,
        reportedBy: user.name,
      });
      setIssueModalOpen(false);
      setIssueDescription('');
      showToast({
        tone: 'success',
        title: `Issue ${created.issueNumber} Reported`,
        description: 'Logged in Production Issues for tracking & resolution.',
      });
      await loadWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Validation failed.';
      setIssueError(msg);
      showToast({
        tone: 'error',
        title: 'Unable to Report Issue',
        description: msg,
      });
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
        Loading Production Execution workspace...
      </div>
    );
  }

  const orderRemaining = selectedOrder
    ? computeRemainingQty(selectedOrder.targetQty, selectedOrder.producedQty)
    : 0;
  const orderPercent = selectedOrder
    ? computeCompletionPercent(
        selectedOrder.producedQty,
        selectedOrder.targetQty,
      )
    : 0;

  const opRemaining = selectedOperation
    ? computeRemainingQty(
        selectedOperation.targetQty,
        selectedOperation.producedQty,
      )
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Production Execution"
        description="Start, pause, resume, and complete manufacturing operations, log produced quantities, and report shop floor issues."
        actions={
          selectedOrder && (
            <Link to={`/orders/${selectedOrder.id}`}>
              <Button variant="outline">View Full Order Details</Button>
            </Link>
          )
        }
      />

      <MockModeNotice contextNote="Execution updates run against session mock storage with full status-transition and quantity validation. Manual entry only (no IoT/machine hooks)." />

      {/* Order & Operation Selection Panel */}
      <Card
        title="Order & Operation Selection"
        subtitle="Select the active Production Order and manufacturing operation to execute"
      >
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
            label="Operation & Work Centre"
            value={selectedOperationId}
            onChange={(e) => {
              setSelectedOperationId(e.target.value);
              setOutputError(null);
            }}
            options={orderOperations.map((op) => ({
              value: op.id,
              label: `Seq ${op.sequence}: ${op.operationName} — ${op.workCentreName} (${op.status})`,
            }))}
          />
        </div>

        {selectedOrder && selectedOperation && (
          <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl border border-border-subtle bg-surface-muted/70 p-4 sm:grid-cols-3 lg:grid-cols-6 text-xs">
            <div>
              <span className="text-text-secondary">Product</span>
              <p className="mt-0.5 font-semibold text-primary-navy">
                {selectedOrder.productName}
              </p>
              <p className="font-mono text-[11px] text-text-secondary">
                {selectedOrder.productCode}
              </p>
            </div>
            <div>
              <span className="text-text-secondary">Operation</span>
              <p className="mt-0.5 font-semibold text-primary-navy">
                {selectedOperation.operationName}
              </p>
              <p className="text-[11px] text-text-secondary">
                {selectedOperation.operationCode}
              </p>
            </div>
            <div>
              <span className="text-text-secondary">Work Centre</span>
              <p className="mt-0.5 font-semibold text-primary-navy">
                {selectedOperation.workCentreName}
              </p>
              <p className="text-[11px] text-text-secondary">
                {selectedOperation.workCentreCode}
              </p>
            </div>
            <div>
              <span className="text-text-secondary">Target Quantity</span>
              <p className="mt-0.5 text-sm font-bold text-primary-navy">
                {formatNumber(selectedOrder.targetQty)} {selectedOrder.uom}
              </p>
            </div>
            <div>
              <span className="text-text-secondary">Due Date</span>
              <p className="mt-0.5 font-semibold text-primary-navy">
                {formatShortDate(selectedOrder.dueDate)}
              </p>
            </div>
            <div>
              <span className="text-text-secondary">Operation Status</span>
              <div className="mt-1">
                <StatusBadge status={selectedOperation.status} />
              </div>
              {selectedOperation.pauseReason && (
                <p className="mt-1 text-[11px] text-[#92400E]">
                  {selectedOperation.pauseReason}
                </p>
              )}
            </div>
          </div>
        )}
      </Card>

      {selectedOrder && selectedOperation ? (
        <>
          {/* Progress Summary Strip (Exact formula: Remaining = Target - Total Produced) */}
          <Card
            title="Production Progress Summary"
            subtitle="Remaining to Produce = Target Quantity − Total Produced Quantity (Accepted & Rejected are quality classifications)"
          >
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border border-border-subtle p-3">
                <p className="text-[11px] text-text-secondary">Target Quantity</p>
                <p className="mt-1 text-xl font-bold text-primary-navy">
                  {formatNumber(selectedOrder.targetQty)}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle p-3">
                <p className="text-[11px] text-text-secondary">
                  Total Produced (Order)
                </p>
                <p className="mt-1 text-xl font-bold text-deep-teal">
                  {formatNumber(selectedOrder.producedQty)}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle p-3">
                <p className="text-[11px] text-text-secondary">Accepted Qty</p>
                <p className="mt-1 text-xl font-bold text-[#15803D]">
                  {formatNumber(selectedOrder.acceptedQty)}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle p-3">
                <p className="text-[11px] text-text-secondary">Rejected Qty</p>
                <p className="mt-1 text-xl font-bold text-[#B91C1C]">
                  {formatNumber(selectedOrder.rejectedQty)}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle bg-light-aqua-soft p-3">
                <p className="text-[11px] font-medium text-deep-teal">
                  Remaining Quantity
                </p>
                <p className="mt-1 text-xl font-bold text-primary-navy">
                  {formatNumber(orderRemaining)}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle p-3">
                <p className="text-[11px] text-text-secondary">
                  Progress Percentage
                </p>
                <p className="mt-1 text-xl font-bold text-primary-navy">
                  {orderPercent}%
                </p>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-brand-teal"
                    style={{ width: `${orderPercent}%` }}
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Actions + Output Entry Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Operation State Controls + Output Form */}
            <div className="space-y-6 lg:col-span-6">
              <Card
                title="Operation Controls"
                subtitle="Actions reflect the active role and operation status"
                action={
                  <Badge tone="navy">
                    Operator / User: {user.name}
                  </Badge>
                }
              >
                <div className="flex flex-wrap gap-2.5">
                  {canControlState &&
                    selectedOperation.status === 'Not Started' && (
                      <Button
                        variant="primary"
                        leftIcon={<Play className="h-4 w-4" />}
                        onClick={() => setConfirmAction('START')}
                        disabled={submittingAction}
                      >
                        Start Production
                      </Button>
                    )}

                  {canControlState &&
                    selectedOperation.status === 'In Progress' && (
                      <Button
                        variant="outline"
                        leftIcon={<PauseCircle className="h-4 w-4" />}
                        onClick={() => {
                          setPauseError(null);
                          setPauseModalOpen(true);
                        }}
                        disabled={submittingAction}
                      >
                        Pause Production
                      </Button>
                    )}

                  {canControlState &&
                    selectedOperation.status === 'Paused' && (
                      <Button
                        variant="primary"
                        leftIcon={<RotateCcw className="h-4 w-4" />}
                        onClick={() => setConfirmAction('RESUME')}
                        disabled={submittingAction}
                      >
                        Resume Production
                      </Button>
                    )}

                  {canCompleteOp &&
                    selectedOperation.status === 'In Progress' && (
                      <Button
                        variant="secondary"
                        leftIcon={<CheckCircle2 className="h-4 w-4" />}
                        onClick={() => setConfirmAction('COMPLETE')}
                        disabled={submittingAction}
                      >
                        Complete Operation
                      </Button>
                    )}

                  {canReportIssue && (
                    <Button
                      variant="outline"
                      className="border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]/40"
                      leftIcon={<AlertOctagon className="h-4 w-4" />}
                      onClick={() => {
                        setIssueError(null);
                        setIssueModalOpen(true);
                      }}
                      disabled={submittingAction}
                    >
                      Report Issue
                    </Button>
                  )}
                </div>

                <p className="mt-3 text-xs text-text-secondary">
                  Selected operation progress:{' '}
                  <strong className="text-primary-navy">
                    {formatNumber(selectedOperation.producedQty)} /{' '}
                    {formatNumber(selectedOperation.targetQty)}
                  </strong>{' '}
                  ({formatNumber(opRemaining)} remaining for this operation).
                </p>
              </Card>

              <Card
                title="Record Production Output"
                subtitle="Enter newly completed units for the selected In Progress operation"
              >
                {!canRecordOutput ? (
                  <p className="text-xs text-text-secondary">
                    Your active role ({user.roleLabel}) does not permit output
                    entry.
                  </p>
                ) : selectedOperation.status !== 'In Progress' ? (
                  <div className="rounded-lg border border-border-subtle bg-surface-muted p-4 text-xs text-text-secondary">
                    Operation is currently{' '}
                    <strong className="text-primary-navy">
                      {selectedOperation.status}
                    </strong>
                    . Start or resume the operation before recording production
                    output.
                  </div>
                ) : (
                  <form onSubmit={handleOutputSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Input
                        label="Production Order"
                        value={selectedOrder.orderNumber}
                        disabled
                      />
                      <Input
                        label="Operation"
                        value={`${selectedOperation.operationCode} · ${selectedOperation.operationName}`}
                        disabled
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Input
                        label={`Output Quantity (Max ${opRemaining})`}
                        type="number"
                        min={1}
                        step={1}
                        placeholder="e.g. 25"
                        value={outputQty}
                        onChange={(e) => {
                          setOutputQty(e.target.value);
                          setOutputError(null);
                        }}
                        error={outputError ?? undefined}
                        required
                      />
                      <Input
                        label="Update Date and Time"
                        type="datetime-local"
                        value={outputTimestamp}
                        onChange={(e) => setOutputTimestamp(e.target.value)}
                        required
                      />
                    </div>

                    <Input
                      label="Recorded By (Authenticated User)"
                      value={`${user.name} (${user.roleLabel})`}
                      disabled
                    />

                    <Textarea
                      label="Shift / Execution Remarks"
                      placeholder="Batch notes, machine setup observation, or partial lot remarks..."
                      value={outputRemarks}
                      onChange={(e) => setOutputRemarks(e.target.value)}
                    />

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="primary"
                        leftIcon={<ClipboardCheck className="h-4 w-4" />}
                        disabled={submittingAction || opRemaining === 0}
                      >
                        {submittingAction ? 'Recording...' : 'Record Output'}
                      </Button>
                    </div>
                  </form>
                )}
              </Card>
            </div>

            {/* Activity History */}
            <div className="lg:col-span-6">
              <Card
                title="Production Activity History"
                subtitle={`Chronological execution log for ${selectedOrder.orderNumber}`}
                action={
                  <Badge tone="neutral">{orderHistory.length} Events</Badge>
                }
              >
                {orderHistory.length === 0 ? (
                  <EmptyState
                    icon={<History className="h-5 w-5" />}
                    title="No activity recorded yet"
                    description="Start production or record output to generate audit entries."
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
                            {item.operationCode && (
                              <Badge tone="neutral">
                                {item.operationCode}
                              </Badge>
                            )}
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
                        {item.previousStatus && item.newStatus && (
                          <p className="mt-1 text-[11px] text-text-secondary">
                            Status: {item.previousStatus} →{' '}
                            <strong className="text-deep-teal">
                              {item.newStatus}
                            </strong>
                          </p>
                        )}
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
            title="Select a Production Order"
            description="Choose an order above to begin or update manufacturing execution."
          />
        </Card>
      )}

      {/* Confirm Start / Resume / Complete */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirmStateChange}
        isSubmitting={submittingAction}
        title={
          confirmAction === 'START'
            ? 'Confirm Start Production'
            : confirmAction === 'RESUME'
              ? 'Confirm Resume Production'
              : 'Confirm Complete Operation'
        }
        confirmLabel={
          confirmAction === 'START'
            ? 'Start Production'
            : confirmAction === 'RESUME'
              ? 'Resume Production'
              : 'Complete Operation'
        }
        message={
          selectedOrder && selectedOperation ? (
            <p>
              Are you sure you want to{' '}
              <strong>
                {confirmAction === 'START'
                  ? 'start'
                  : confirmAction === 'RESUME'
                    ? 'resume'
                    : 'mark as completed'}
              </strong>{' '}
              operation <strong>{selectedOperation.operationName}</strong> for{' '}
              <strong>{selectedOrder.orderNumber}</strong>? This action will be
              logged under <strong>{user.name}</strong>.
            </p>
          ) : null
        }
      />

      {/* Pause & Downtime Reason Modal */}
      <Modal
        open={pauseModalOpen}
        onClose={() => setPauseModalOpen(false)}
        title="Pause Production & Record Downtime Reason"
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
              {submittingAction ? 'Pausing...' : 'Pause Operation'}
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
            label="Downtime / Pause Reason"
            value={pauseReason}
            onChange={(e) => {
              setPauseReason(e.target.value);
              setPauseError(null);
            }}
            options={downtimeReasons.map((r) => ({
              value: r.name,
              label: `${r.code} — ${r.name}`,
            }))}
            required
          />
          <Textarea
            label="Pause Remarks"
            placeholder="Describe why the operation is paused..."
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

      {/* Report Production Issue Modal */}
      <Modal
        open={issueModalOpen}
        onClose={() => setIssueModalOpen(false)}
        title="Report Production Issue"
        subtitle={
          selectedOrder && selectedOperation
            ? `${selectedOrder.orderNumber} · ${selectedOperation.operationName} (${selectedOperation.workCentreName})`
            : undefined
        }
        maxWidthClass="max-w-lg"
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
              {submittingAction ? 'Submitting...' : 'Submit Issue'}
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Issue Category"
              value={issueCategory}
              onChange={(e) => setIssueCategory(e.target.value)}
              options={ISSUE_CATEGORY_OPTIONS.map((c) => ({
                value: c,
                label: c,
              }))}
            />
            <Select
              label="Downtime Reason"
              value={issueDowntimeReason}
              onChange={(e) => setIssueDowntimeReason(e.target.value)}
              options={downtimeReasons.map((d) => ({
                value: d.name,
                label: d.name,
              }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Impact on Production"
              value={issueImpact}
              onChange={(e) => setIssueImpact(e.target.value as IssueImpact)}
              options={ISSUE_IMPACT_OPTIONS.map((imp) => ({
                value: imp,
                label: imp,
              }))}
            />
            <Input
              label="Assigned Owner / Department"
              value={issueOwner}
              onChange={(e) => setIssueOwner(e.target.value)}
            />
          </div>
          <Textarea
            label="Issue Description"
            placeholder="Describe the floor issue, machine condition, or material delay..."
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
