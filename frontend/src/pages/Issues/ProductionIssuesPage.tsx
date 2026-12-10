import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertOctagon, Eye, Plus, Search } from 'lucide-react';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  MockModeNotice,
  Modal,
  PageHeader,
  Pagination,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/common';
import {
  ISSUE_CATEGORY_OPTIONS,
  ISSUE_IMPACT_OPTIONS,
  ISSUE_STATUS_OPTIONS,
} from '@/constants/production';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  createProductionIssue,
  fetchProductionIssues,
  updateProductionIssueStatus,
} from '@/services/production';
import type {
  DowntimeReasonMaster,
  IssueImpact,
  IssueStatus,
  OrderOperation,
  ProductionIssue,
  ProductionOrder,
} from '@/types';
import { formatDateTime } from '@/utils/formatters';

export function ProductionIssuesPage() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [issues, setIssues] = useState<ProductionIssue[]>([]);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [operations, setOperations] = useState<OrderOperation[]>([]);
  const [downtimeReasons, setDowntimeReasons] = useState<DowntimeReasonMaster[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [impactFilter, setImpactFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Create issue modal
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState('');
  const [operationCode, setOperationCode] = useState('');
  const [category, setCategory] = useState<string>(ISSUE_CATEGORY_OPTIONS[0]);
  const [downtimeReason, setDowntimeReason] = useState('');
  const [impact, setImpact] = useState<IssueImpact>('Medium');
  const [assignedOwner, setAssignedOwner] = useState('Production Supervisor');
  const [description, setDescription] = useState('');

  // View / Update Issue modal
  const [selectedIssue, setSelectedIssue] = useState<ProductionIssue | null>(
    null,
  );
  const [nextStatus, setNextStatus] = useState<IssueStatus>('In Progress');
  const [resolutionRemarks, setResolutionRemarks] = useState('');
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [confirmResolveOpen, setConfirmResolveOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchProductionIssues();
      setIssues(data.issues);
      setOrders(data.orders);
      setOperations(data.operations);
      setDowntimeReasons(data.downtimeReasons);

      if (data.orders.length > 0 && !orderId) {
        setOrderId(data.orders[0].id);
      }
      if (data.downtimeReasons.length > 0 && !downtimeReason) {
        setDowntimeReason(data.downtimeReasons[0].name);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load production issues.',
      );
    } finally {
      setLoading(false);
    }
  }, [downtimeReason, orderId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const orderOps = useMemo(
    () => operations.filter((op) => op.orderId === orderId),
    [operations, orderId],
  );

  useEffect(() => {
    if (orderOps.length > 0) {
      setOperationCode(orderOps[0].operationCode);
    }
  }, [orderOps]);

  const statusCounts = useMemo(
    () => ({
      open: issues.filter((i) => i.status === 'Open').length,
      inProgress: issues.filter((i) => i.status === 'In Progress').length,
      resolved: issues.filter((i) => i.status === 'Resolved').length,
    }),
    [issues],
  );

  const filteredIssues = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return issues.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (impactFilter !== 'ALL' && item.impact !== impactFilter) return false;
      if (!q) return true;
      return (
        item.issueNumber.toLowerCase().includes(q) ||
        item.orderNumber.toLowerCase().includes(q) ||
        item.productName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [issues, searchTerm, statusFilter, impactFilter]);

  const pagedIssues = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredIssues.slice(start, start + pageSize);
  }, [filteredIssues, page]);

  const canReport = hasPermission('issues:report');
  const canResolve = hasPermission('issues:resolve');

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!description.trim()) {
      setCreateError('Issue description is required.');
      return;
    }
    setCreateError(null);
    setSubmitting(true);
    try {
      const created = await createProductionIssue({
        orderId,
        operationCode,
        category,
        downtimeReason: downtimeReason || category,
        description,
        impact,
        assignedOwner,
        reportedBy: user.name,
      });
      setCreateOpen(false);
      setDescription('');
      showToast({
        tone: 'success',
        title: `Issue ${created.issueNumber} Created`,
        description: `${created.category} logged for ${created.orderNumber}.`,
      });
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Validation failed.';
      setCreateError(msg);
      showToast({
        tone: 'error',
        title: 'Unable to Create Issue',
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const executeIssueUpdate = async () => {
    if (!selectedIssue || submitting) return;
    setSubmitting(true);
    try {
      await updateProductionIssueStatus({
        issueId: selectedIssue.id,
        status: nextStatus,
        resolutionRemarks,
        updatedBy: user.name,
      });
      showToast({
        tone: 'success',
        title: `${selectedIssue.issueNumber} Updated`,
        description: `Status changed to ${nextStatus}.`,
      });
      setConfirmResolveOpen(false);
      setSelectedIssue(null);
      setResolutionRemarks('');
      await loadData();
    } catch (err) {
      setConfirmResolveOpen(false);
      const msg = err instanceof Error ? err.message : 'Validation error.';
      setResolveError(msg);
      showToast({
        tone: 'error',
        title: 'Update Failed',
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateIssueForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIssue) return;
    if (nextStatus === 'Resolved' && !resolutionRemarks.trim()) {
      setResolveError('Resolution remarks are required before marking Resolved.');
      return;
    }
    setResolveError(null);
    if (nextStatus === 'Resolved') {
      setConfirmResolveOpen(true);
      return;
    }
    void executeIssueUpdate();
  };

  if (loadError) {
    return <ErrorState message={loadError} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Production Issues"
        description="Report, assign, and resolve shop floor delays, tooling faults, material holds, and downtime events."
        actions={
          canReport && (
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              Report New Issue
            </Button>
          )
        }
      />

      <MockModeNotice contextNote="Issue reporting and resolution updates are synced with Production Orders and Dashboard alerts in session storage." />

      {/* Status Summary Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('Open');
            setPage(1);
          }}
          className="te-card border-l-4 border-l-[#B91C1C] p-4 text-left transition-colors hover:bg-surface-muted/50 cursor-pointer"
        >
          <p className="text-xs font-medium text-text-secondary">Open Issues</p>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {statusCounts.open}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter('In Progress');
            setPage(1);
          }}
          className="te-card border-l-4 border-l-brand-teal p-4 text-left transition-colors hover:bg-surface-muted/50 cursor-pointer"
        >
          <p className="text-xs font-medium text-text-secondary">In Progress</p>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {statusCounts.inProgress}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStatusFilter('Resolved');
            setPage(1);
          }}
          className="te-card border-l-4 border-l-[#15803D] p-4 text-left transition-colors hover:bg-surface-muted/50 cursor-pointer"
        >
          <p className="text-xs font-medium text-text-secondary">Resolved</p>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {statusCounts.resolved}
          </p>
        </button>
      </div>

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Input
              label="Search Issues"
              placeholder="Issue #, Order #, Product, Category, or Description..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <Select
            label="Resolution Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'All Statuses' },
              ...ISSUE_STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
            ]}
          />
          <Select
            label="Impact Level"
            value={impactFilter}
            onChange={(e) => {
              setImpactFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'All Impacts' },
              ...ISSUE_IMPACT_OPTIONS.map((i) => ({ value: i, label: i })),
            ]}
          />
        </div>
      </Card>

      <Card noPadding>
        {loading ? (
          <div className="p-8 text-center text-sm text-text-secondary">
            Loading production issues...
          </div>
        ) : filteredIssues.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<AlertOctagon className="h-6 w-6" />}
              title="No matching production issues"
              description="No floor issues match your current filter selection."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchTerm('');
                    setStatusFilter('ALL');
                    setImpactFilter('ALL');
                    setPage(1);
                  }}
                >
                  Reset Filters
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Issue #</th>
                    <th className="px-3 py-3">Order &amp; Product</th>
                    <th className="px-3 py-3">Operation / Work Centre</th>
                    <th className="px-3 py-3">Category &amp; Downtime Reason</th>
                    <th className="px-3 py-3">Impact</th>
                    <th className="px-3 py-3">Assigned Owner</th>
                    <th className="px-3 py-3">Reported By &amp; Time</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {pagedIssues.map((issue) => (
                    <tr key={issue.id} className="hover:bg-surface-muted/50">
                      <td className="px-4 py-3 align-top font-semibold text-primary-navy">
                        {issue.issueNumber}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <Link
                          to={`/orders/${issue.orderId}`}
                          className="font-semibold text-deep-teal hover:underline"
                        >
                          {issue.orderNumber}
                        </Link>
                        <p className="text-[11px] text-text-secondary">
                          {issue.productName}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <p className="font-medium text-text-primary">
                          {issue.operationName}
                        </p>
                        <p className="text-[11px] text-text-secondary">
                          {issue.workCentreName}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-top max-w-[230px]">
                        <p className="font-medium text-text-primary">
                          {issue.category}
                        </p>
                        <p className="text-[11px] text-text-secondary truncate">
                          {issue.downtimeReason}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <StatusBadge status={issue.impact} />
                      </td>
                      <td className="px-3 py-3 align-top text-text-primary">
                        {issue.assignedOwner}
                      </td>
                      <td className="px-3 py-3 align-top text-[11px] text-text-secondary">
                        <p className="font-medium text-text-primary">
                          {issue.reportedBy}
                        </p>
                        <p>{formatDateTime(issue.reportedAt)}</p>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <StatusBadge status={issue.status} />
                      </td>
                      <td className="px-4 py-3 align-top text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<Eye className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setSelectedIssue(issue);
                            setNextStatus(
                              issue.status === 'Open' ? 'In Progress' : 'Resolved',
                            );
                            setResolutionRemarks(issue.resolutionRemarks || '');
                            setResolveError(null);
                          }}
                        >
                          Details
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={pageSize}
              totalItems={filteredIssues.length}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      {/* Report Issue Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Report Production Issue"
        subtitle="Log operational delays, material holds, or equipment faults"
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="report-issue-form"
              disabled={submitting}
            >
              {submitting ? 'Reporting...' : 'Report Issue'}
            </Button>
          </>
        }
      >
        <form
          id="report-issue-form"
          onSubmit={handleCreateIssue}
          noValidate
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Production Order"
              required
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              options={orders.map((o) => ({
                value: o.id,
                label: `${o.orderNumber} — ${o.productName}`,
              }))}
            />
            <Select
              label="Operation"
              required
              value={operationCode}
              onChange={(e) => setOperationCode(e.target.value)}
              options={orderOps.map((op) => ({
                value: op.operationCode,
                label: `${op.operationCode} — ${op.operationName}`,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Issue Category"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={ISSUE_CATEGORY_OPTIONS.map((c) => ({
                value: c,
                label: c,
              }))}
            />
            <Select
              label="Downtime Reason (Master)"
              required
              value={downtimeReason}
              onChange={(e) => setDowntimeReason(e.target.value)}
              options={downtimeReasons.map((d) => ({
                value: d.name,
                label: `${d.code} — ${d.name}`,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Impact on Production"
              required
              value={impact}
              onChange={(e) => setImpact(e.target.value as IssueImpact)}
              options={ISSUE_IMPACT_OPTIONS.map((i) => ({
                value: i,
                label: i,
              }))}
            />
            <Input
              label="Assigned Owner / Department"
              value={assignedOwner}
              onChange={(e) => setAssignedOwner(e.target.value)}
            />
          </div>

          <Textarea
            label="Issue Description"
            placeholder="Describe what happened, affected batch/work centre, and immediate action needed..."
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setCreateError(null);
            }}
            error={createError ?? undefined}
            required
          />
        </form>
      </Modal>

      {/* Issue Details & Resolution Modal */}
      <Modal
        open={Boolean(selectedIssue)}
        onClose={() => setSelectedIssue(null)}
        title={selectedIssue ? `Issue ${selectedIssue.issueNumber}` : 'Issue'}
        subtitle={
          selectedIssue
            ? `${selectedIssue.orderNumber} · ${selectedIssue.productName}`
            : undefined
        }
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setSelectedIssue(null)}>
              Close
            </Button>
            {canResolve &&
              selectedIssue &&
              selectedIssue.status !== 'Resolved' && (
                <Button
                  variant="primary"
                  type="submit"
                  form="issue-resolve-form"
                  disabled={submitting}
                >
                  {submitting ? 'Updating...' : 'Save Resolution Update'}
                </Button>
              )}
          </>
        }
      >
        {selectedIssue && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border-subtle bg-surface-muted p-3">
              <div>
                <span className="text-text-secondary">
                  Operation &amp; Work Centre
                </span>
                <p className="font-semibold text-primary-navy">
                  {selectedIssue.operationName} · {selectedIssue.workCentreName}
                </p>
              </div>
              <div>
                <span className="text-text-secondary">Current Status</span>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={selectedIssue.status} />
                  <StatusBadge status={selectedIssue.impact} />
                </div>
              </div>
              <div>
                <span className="text-text-secondary">Reported By</span>
                <p className="text-text-primary">
                  {selectedIssue.reportedBy} (
                  {formatDateTime(selectedIssue.reportedAt)})
                </p>
              </div>
              <div>
                <span className="text-text-secondary">Assigned Owner</span>
                <p className="text-text-primary">{selectedIssue.assignedOwner}</p>
              </div>
            </div>

            <div>
              <p className="font-semibold text-primary-navy">Description</p>
              <p className="mt-1 rounded-lg border border-border-subtle p-3 text-text-secondary">
                {selectedIssue.description}
              </p>
            </div>

            {selectedIssue.status === 'Resolved' ? (
              <div>
                <p className="font-semibold text-[#15803D]">
                  Resolution Remarks
                </p>
                <p className="mt-1 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7]/30 p-3 text-text-primary">
                  {selectedIssue.resolutionRemarks}
                </p>
                {selectedIssue.resolvedAt && (
                  <p className="mt-1 text-[11px] text-text-muted">
                    Resolved at {formatDateTime(selectedIssue.resolvedAt)}
                  </p>
                )}
              </div>
            ) : canResolve ? (
              <form
                id="issue-resolve-form"
                onSubmit={handleUpdateIssueForm}
                noValidate
                className="space-y-3 border-t border-border-subtle pt-3"
              >
                <Select
                  label="Update Resolution Status"
                  required
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as IssueStatus)}
                  options={[
                    { value: 'In Progress', label: 'In Progress' },
                    { value: 'Resolved', label: 'Resolved' },
                  ]}
                />
                <Textarea
                  label="Resolution Remarks"
                  placeholder="Enter corrective action taken..."
                  value={resolutionRemarks}
                  onChange={(e) => {
                    setResolutionRemarks(e.target.value);
                    setResolveError(null);
                  }}
                  error={resolveError ?? undefined}
                  required={nextStatus === 'Resolved'}
                />
              </form>
            ) : null}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmResolveOpen}
        onCancel={() => setConfirmResolveOpen(false)}
        onConfirm={executeIssueUpdate}
        isSubmitting={submitting}
        title="Confirm Issue Resolution"
        confirmLabel="Mark as Resolved"
        message={
          selectedIssue ? (
            <p>
              Mark issue <strong>{selectedIssue.issueNumber}</strong> on{' '}
              <strong>{selectedIssue.orderNumber}</strong> as{' '}
              <strong>Resolved</strong>?
            </p>
          ) : null
        }
      />
    </div>
  );
}
