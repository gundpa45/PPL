import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw, Search, ShieldCheck } from 'lucide-react';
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
  Pagination,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
  type TabOption,
} from '@/components/common';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  createQualityInspection,
  fetchQualityWorkspaceData,
  updateReworkAndReinspect,
} from '@/services/production';
import type {
  DefectReasonMaster,
  OrderOperation,
  ProductionOrder,
  QualityInspection,
  QualityParameterMaster,
  ReworkStatus,
} from '@/types';
import {
  formatNumber,
  formatShortDate,
  getTodayIsoDate,
} from '@/utils/formatters';

type QualityTab = 'inspections' | 'rework';

export function QualityReworkPage() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<QualityTab>('inspections');
  const [inspections, setInspections] = useState<QualityInspection[]>([]);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [operations, setOperations] = useState<OrderOperation[]>([]);
  const [parameters, setParameters] = useState<QualityParameterMaster[]>([]);
  const [defectReasons, setDefectReasons] = useState<DefectReasonMaster[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // New Inspection Modal
  const [inspectOpen, setInspectOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState('');
  const [operationCode, setOperationCode] = useState('');
  const [parameterSummary, setParameterSummary] = useState('');
  const [inspectedQty, setInspectedQty] = useState('50');
  const [acceptedQty, setAcceptedQty] = useState('48');
  const [rejectedQty, setRejectedQty] = useState('2');
  const [reworkQty, setReworkQty] = useState('2');
  const [defectCategory, setDefectCategory] = useState('');
  const [remarks, setRemarks] = useState('');
  const [inspectionDate, setInspectionDate] = useState(getTodayIsoDate());

  // Rework / Reinspection Modal
  const [reworkTarget, setReworkTarget] = useState<QualityInspection | null>(
    null,
  );
  const [nextReworkStatus, setNextReworkStatus] =
    useState<ReworkStatus>('In Rework');
  const [reworkRemarks, setReworkRemarks] = useState('');
  const [reworkError, setReworkError] = useState<string | null>(null);
  const [confirmReinspectOpen, setConfirmReinspectOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchQualityWorkspaceData();
      setInspections(data.inspections);
      setOrders(data.orders);
      setOperations(data.operations);
      setParameters(data.qualityParameters);
      setDefectReasons(data.defectReasons);

      if (data.orders.length > 0 && !orderId) {
        setOrderId(data.orders[0].id);
      }
      if (data.qualityParameters.length > 0 && !parameterSummary) {
        setParameterSummary(data.qualityParameters[0].name);
      }
      if (data.defectReasons.length > 0 && !defectCategory) {
        setDefectCategory(data.defectReasons[0].name);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load quality records.',
      );
    } finally {
      setLoading(false);
    }
  }, [defectCategory, orderId, parameterSummary]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === orderId) ?? null,
    [orders, orderId],
  );

  const selectedOrderOps = useMemo(
    () => operations.filter((op) => op.orderId === orderId),
    [operations, orderId],
  );

  useEffect(() => {
    if (selectedOrderOps.length > 0) {
      setOperationCode(selectedOrderOps[0].operationCode);
    }
  }, [selectedOrderOps]);

  const filteredInspections = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return inspections.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.inspectionNumber.toLowerCase().includes(q) ||
        item.orderNumber.toLowerCase().includes(q) ||
        item.productName.toLowerCase().includes(q) ||
        item.defectCategory.toLowerCase().includes(q)
      );
    });
  }, [inspections, searchTerm, statusFilter]);

  const pagedInspections = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredInspections.slice(start, start + pageSize);
  }, [filteredInspections, page]);

  const reworkItems = useMemo(
    () => inspections.filter((item) => item.reworkStatus !== 'None'),
    [inspections],
  );

  const canInspect = hasPermission('quality:inspect');
  const canRework = hasPermission('quality:rework');

  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const inspNum = Number(inspectedQty);
    const accNum = Number(acceptedQty);
    const rejNum = Number(rejectedQty);
    const rewNum = Number(reworkQty);

    if (
      !Number.isInteger(inspNum) ||
      inspNum <= 0 ||
      accNum < 0 ||
      rejNum < 0 ||
      rewNum < 0
    ) {
      setFormError('Quantities must be valid non-negative whole numbers.');
      return;
    }
    if (accNum + rejNum > inspNum) {
      setFormError(
        `Accepted (${accNum}) + Rejected (${rejNum}) cannot exceed Inspected quantity (${inspNum}).`,
      );
      return;
    }
    if (rewNum > rejNum) {
      setFormError(
        `Rework quantity (${rewNum}) cannot exceed Rejected quantity (${rejNum}).`,
      );
      return;
    }
    if (!remarks.trim()) {
      setFormError('Inspection remarks are required.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const created = await createQualityInspection({
        orderId,
        operationCode,
        parameterSummary,
        inspectedQty: inspNum,
        acceptedQty: accNum,
        rejectedQty: rejNum,
        reworkQty: rewNum,
        defectCategory: rejNum > 0 ? defectCategory : 'None',
        remarks,
        inspector: user.name,
        inspectionDate,
      });
      setInspectOpen(false);
      setRemarks('');
      showToast({
        tone: 'success',
        title: `Inspection ${created.inspectionNumber} Recorded`,
        description: `${created.acceptedQty} accepted, ${created.rejectedQty} rejected.`,
      });
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Validation failed.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const executeReworkUpdate = async () => {
    if (!reworkTarget || submitting) return;
    setSubmitting(true);
    try {
      await updateReworkAndReinspect({
        inspectionId: reworkTarget.id,
        reworkStatus: nextReworkStatus,
        reworkRemarks,
        reinspectedBy: user.name,
      });
      setConfirmReinspectOpen(false);
      setReworkTarget(null);
      setReworkRemarks('');
      showToast({
        tone: 'success',
        title: 'Rework & Reinspection Updated',
        description: `${reworkTarget.inspectionNumber} moved to ${nextReworkStatus}.`,
      });
      await loadData();
    } catch (err) {
      setConfirmReinspectOpen(false);
      const msg = err instanceof Error ? err.message : 'Validation error.';
      setReworkError(msg);
      showToast({
        tone: 'error',
        title: 'Update Failed',
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReworkFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reworkTarget) return;
    if (!reworkRemarks.trim()) {
      setReworkError('Please enter rework or reinspection remarks.');
      return;
    }
    setReworkError(null);
    if (
      nextReworkStatus === 'Reinspected - Accepted' ||
      nextReworkStatus === 'Reinspected - Scrapped'
    ) {
      setConfirmReinspectOpen(true);
      return;
    }
    void executeReworkUpdate();
  };

  const tabs: TabOption<QualityTab>[] = [
    {
      id: 'inspections',
      label: 'Quality Inspections',
      count: inspections.length,
    },
    {
      id: 'rework',
      label: 'Rework & Reinspection Queue',
      count: reworkItems.length,
    },
  ];

  if (loadError) {
    return <ErrorState message={loadError} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quality & Rework"
        description="Record production quality inspections, accepted and rejected quantities, defect categories, and rework reinspection results."
        actions={
          canInspect ? (
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setFormError(null);
                setInspectOpen(true);
              }}
            >
              Record Inspection
            </Button>
          ) : (
            <Badge tone="neutral">Read-Only for {user.roleLabel}</Badge>
          )
        }
      />

      <MockModeNotice contextNote="Quality inspections and rework records use configured Quality Parameter & Defect Reason masters in session mock mode." />

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {activeTab === 'inspections' && (
        <>
          <Card>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input
                  label="Search Inspections"
                  placeholder="Inspection #, Order #, Product, or Defect..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setPage(1);
                  }}
                  leftIcon={<Search className="h-4 w-4" />}
                />
              </div>
              <Select
                label="Inspection Status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                options={[
                  { value: 'ALL', label: 'All Statuses' },
                  { value: 'Passed', label: 'Passed' },
                  { value: 'Partial Hold', label: 'Partial Hold' },
                  { value: 'Rejected', label: 'Rejected' },
                  { value: 'Reinspected', label: 'Reinspected' },
                ]}
              />
            </div>
          </Card>

          <Card noPadding>
            {loading ? (
              <div className="p-8 text-center text-sm text-text-secondary">
                Loading quality inspections...
              </div>
            ) : filteredInspections.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<ShieldCheck className="h-6 w-6" />}
                  title="No quality inspections found"
                  description="No inspection records match your current search or filter."
                />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left text-xs">
                    <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                      <tr>
                        <th className="px-4 py-3">Inspection #</th>
                        <th className="px-3 py-3">Production Order</th>
                        <th className="px-3 py-3">Product</th>
                        <th className="px-3 py-3">Operation / Stage</th>
                        <th className="px-3 py-3 text-right">Inspected</th>
                        <th className="px-3 py-3 text-right">Accepted</th>
                        <th className="px-3 py-3 text-right">Rejected</th>
                        <th className="px-3 py-3">Defect &amp; Rework</th>
                        <th className="px-3 py-3">Date</th>
                        <th className="px-3 py-3">Inspector</th>
                        <th className="px-4 py-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {pagedInspections.map((qi) => (
                        <tr key={qi.id} className="hover:bg-surface-muted/50">
                          <td className="px-4 py-3 font-semibold text-primary-navy">
                            {qi.inspectionNumber}
                          </td>
                          <td className="px-3 py-3">
                            <Link
                              to={`/orders/${qi.orderId}`}
                              className="font-semibold text-deep-teal hover:text-brand-teal"
                            >
                              {qi.orderNumber}
                            </Link>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-text-primary">
                              {qi.productName}
                            </p>
                            <p className="font-mono text-[11px] text-text-secondary">
                              {qi.productCode}
                            </p>
                          </td>
                          <td className="px-3 py-3">
                            <p className="text-text-primary">
                              {qi.operationName}
                            </p>
                            <p className="text-[11px] text-text-secondary">
                              {qi.parameterSummary}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-primary-navy">
                            {formatNumber(qi.inspectedQty)}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-[#15803D]">
                            {formatNumber(qi.acceptedQty)}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-[#B91C1C]">
                            {formatNumber(qi.rejectedQty)}
                          </td>
                          <td className="px-3 py-3">
                            <p className="text-text-primary">
                              {qi.defectCategory}
                            </p>
                            {qi.reworkStatus !== 'None' && (
                              <div className="mt-1">
                                <StatusBadge status={qi.reworkStatus} />
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-text-secondary">
                            {formatShortDate(qi.inspectionDate)}
                          </td>
                          <td className="px-3 py-3 text-text-primary">
                            {qi.inspector}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <StatusBadge status={qi.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  totalItems={filteredInspections.length}
                  onPageChange={setPage}
                />
              </>
            )}
          </Card>
        </>
      )}

      {activeTab === 'rework' && (
        <Card
          title="Rework & Reinspection Queue"
          subtitle="Items flagged for rework, associated with their order and operation"
          noPadding
        >
          {reworkItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<RefreshCw className="h-6 w-6" />}
                title="No rework items queued"
                description="Rejected units marked for rework during inspection will appear here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Inspection &amp; Order</th>
                    <th className="px-3 py-3">Product &amp; Operation</th>
                    <th className="px-3 py-3 text-right">Rework Qty</th>
                    <th className="px-3 py-3">Defect &amp; Remarks</th>
                    <th className="px-3 py-3">Rework Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {reworkItems.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-muted/50">
                      <td className="px-4 py-3 align-top">
                        <p className="font-semibold text-primary-navy">
                          {item.inspectionNumber}
                        </p>
                        <Link
                          to={`/orders/${item.orderId}`}
                          className="text-deep-teal hover:underline"
                        >
                          {item.orderNumber}
                        </Link>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <p className="font-medium text-text-primary">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-text-secondary">
                          {item.operationName} ({item.operationCode})
                        </p>
                      </td>
                      <td className="px-3 py-3 align-top text-right font-bold text-primary-navy">
                        {formatNumber(item.reworkQty)}
                      </td>
                      <td className="px-3 py-3 align-top max-w-xs">
                        <p className="font-medium text-text-primary">
                          {item.defectCategory}
                        </p>
                        <p className="mt-0.5 text-text-secondary">
                          {item.reworkRemarks || item.remarks}
                        </p>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <StatusBadge status={item.reworkStatus} />
                        {item.reinspectedBy && (
                          <p className="mt-1 text-[11px] text-text-muted">
                            Reinspected by {item.reinspectedBy}
                            {item.reinspectionDate
                              ? ` on ${formatShortDate(item.reinspectionDate)}`
                              : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top text-right">
                        {canRework &&
                        (item.reworkStatus === 'Pending Rework' ||
                          item.reworkStatus === 'In Rework') ? (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              setReworkTarget(item);
                              setNextReworkStatus(
                                item.reworkStatus === 'Pending Rework'
                                  ? 'In Rework'
                                  : 'Reinspected - Accepted',
                              );
                              setReworkRemarks('');
                              setReworkError(null);
                            }}
                          >
                            Update / Reinspect
                          </Button>
                        ) : (
                          <Badge tone="neutral">
                            {canRework ? 'Closed' : 'Inspector Only'}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* New Quality Inspection Modal */}
      <Modal
        open={inspectOpen}
        onClose={() => setInspectOpen(false)}
        title="Record Quality Inspection"
        subtitle="Accepted + Rejected cannot exceed Inspected Quantity"
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setInspectOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="quality-inspection-form"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Submit Inspection'}
            </Button>
          </>
        }
      >
        <form
          id="quality-inspection-form"
          onSubmit={handleCreateInspection}
          noValidate
          className="space-y-4"
        >
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-[#FECACA] bg-[#FEE2E2]/50 px-3 py-2 text-xs font-medium text-[#991B1B]"
            >
              {formError}
            </div>
          )}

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
            <Input
              label="Product"
              value={
                selectedOrder
                  ? `${selectedOrder.productCode} · ${selectedOrder.productName}`
                  : ''
              }
              disabled
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Operation"
              required
              value={operationCode}
              onChange={(e) => setOperationCode(e.target.value)}
              options={selectedOrderOps.map((op) => ({
                value: op.operationCode,
                label: `${op.operationCode} — ${op.operationName}`,
              }))}
            />
            <Select
              label="Quality Parameter (Master)"
              required
              value={parameterSummary}
              onChange={(e) => setParameterSummary(e.target.value)}
              options={parameters.map((p) => ({
                value: p.name,
                label: `${p.code} — ${p.name}`,
              }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Input
              label="Inspection Qty"
              type="number"
              min={1}
              step={1}
              value={inspectedQty}
              onChange={(e) => {
                setInspectedQty(e.target.value);
                setFormError(null);
              }}
              required
            />
            <Input
              label="Accepted Qty"
              type="number"
              min={0}
              step={1}
              value={acceptedQty}
              onChange={(e) => {
                setAcceptedQty(e.target.value);
                setFormError(null);
              }}
              required
            />
            <Input
              label="Rejected Qty"
              type="number"
              min={0}
              step={1}
              value={rejectedQty}
              onChange={(e) => {
                setRejectedQty(e.target.value);
                setFormError(null);
              }}
              required
            />
            <Input
              label="Rework Qty"
              type="number"
              min={0}
              step={1}
              value={reworkQty}
              onChange={(e) => {
                setReworkQty(e.target.value);
                setFormError(null);
              }}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="Defect Category (Master)"
              value={defectCategory}
              onChange={(e) => setDefectCategory(e.target.value)}
              options={defectReasons.map((d) => ({
                value: d.name,
                label: `${d.code} — ${d.name}`,
              }))}
            />
            <Input label="Inspector" value={user.name} disabled />
            <Input
              label="Inspection Date"
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
              required
            />
          </div>

          <Textarea
            label="Inspection Remarks"
            placeholder="Record measurement observations, defect locations, or rework instructions..."
            value={remarks}
            onChange={(e) => {
              setRemarks(e.target.value);
              setFormError(null);
            }}
            required
          />
        </form>
      </Modal>

      {/* Rework / Reinspection Modal */}
      <Modal
        open={Boolean(reworkTarget)}
        onClose={() => setReworkTarget(null)}
        title="Update Rework & Record Reinspection"
        subtitle={
          reworkTarget
            ? `${reworkTarget.inspectionNumber} · ${reworkTarget.orderNumber} (${reworkTarget.reworkQty} units)`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setReworkTarget(null)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="rework-update-form"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Save Rework Decision'}
            </Button>
          </>
        }
      >
        <form
          id="rework-update-form"
          onSubmit={handleReworkFormSubmit}
          noValidate
          className="space-y-4"
        >
          <Select
            label="Rework / Reinspection Decision"
            required
            value={nextReworkStatus}
            onChange={(e) => setNextReworkStatus(e.target.value as ReworkStatus)}
            options={[
              { value: 'In Rework', label: 'In Rework (Assigned to Floor)' },
              {
                value: 'Reinspected - Accepted',
                label: 'Reinspected - Accepted',
              },
              {
                value: 'Reinspected - Scrapped',
                label: 'Reinspected - Scrapped',
              },
            ]}
          />
          <Textarea
            label="Rework / Reinspection Remarks"
            placeholder="Describe rework performed and final reinspection verification..."
            value={reworkRemarks}
            onChange={(e) => {
              setReworkRemarks(e.target.value);
              setReworkError(null);
            }}
            error={reworkError ?? undefined}
            required
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmReinspectOpen}
        onCancel={() => setConfirmReinspectOpen(false)}
        onConfirm={executeReworkUpdate}
        isSubmitting={submitting}
        tone={
          nextReworkStatus === 'Reinspected - Scrapped' ? 'danger' : 'primary'
        }
        title="Confirm Final Reinspection Decision"
        confirmLabel="Confirm Decision"
        message={
          reworkTarget ? (
            <p>
              Record <strong>{nextReworkStatus}</strong> for{' '}
              <strong>{reworkTarget.reworkQty} units</strong> on{' '}
              <strong>{reworkTarget.inspectionNumber}</strong>? This updates the
              order&apos;s final accepted/rejected counts.
            </p>
          ) : null
        }
      />
    </div>
  );
}
