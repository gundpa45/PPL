import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  History,
  Plus,
  Search,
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
  formatDateTime,
  formatNumber,
  formatShortDate,
  getTodayIsoDate,
} from '@/utils/formatters';

type QualityTab = 'waiting' | 'inspected' | 'repair' | 'check-again';

export function QualityReworkPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<QualityTab>(
    initialTabParam === 'repair' ||
      initialTabParam === 'check-again' ||
      initialTabParam === 'inspected'
      ? initialTabParam
      : 'waiting',
  );

  const [inspections, setInspections] = useState<QualityInspection[]>([]);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [operations, setOperations] = useState<OrderOperation[]>([]);
  const [parameters, setParameters] = useState<QualityParameterMaster[]>([]);
  const [defectReasons, setDefectReasons] = useState<DefectReasonMaster[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Inspection Form Modal
  const [inspectOpen, setInspectOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState(searchParams.get('orderId') || '');
  const [operationCode, setOperationCode] = useState('');
  const [parameterSummary, setParameterSummary] = useState('');
  const [inspectedQty, setInspectedQty] = useState('5');
  const [acceptedQty, setAcceptedQty] = useState('5');
  const [rejectedQty, setRejectedQty] = useState('0');
  const [repairRequired, setRepairRequired] = useState<'yes' | 'no'>('no');
  const [reworkQty, setReworkQty] = useState('0');
  const [defectCategory, setDefectCategory] = useState('');
  const [remarks, setRemarks] = useState('');
  const [inspectionDate, setInspectionDate] = useState(getTodayIsoDate());

  // Repair Completion Modal (separate from Check Again)
  const [repairTarget, setRepairTarget] = useState<QualityInspection | null>(
    null,
  );
  const [repairActionStatus, setRepairActionStatus] =
    useState<ReworkStatus>('Repair Completed');
  const [repairNotes, setRepairNotes] = useState('');
  const [repairError, setRepairError] = useState<string | null>(null);

  // Check Again (Reinspection) Modal (only after Repair Completed)
  const [checkAgainTarget, setCheckAgainTarget] =
    useState<QualityInspection | null>(null);
  const [checkAgainDecision, setCheckAgainDecision] = useState<
    'Reinspected - Accepted' | 'Reinspected - Scrapped'
  >('Reinspected - Accepted');
  const [checkAgainNotes, setCheckAgainNotes] = useState('');
  const [checkAgainError, setCheckAgainError] = useState<string | null>(null);
  const [confirmCheckAgainOpen, setConfirmCheckAgainOpen] = useState(false);

  // Repair Cycle History Modal
  const [historyTarget, setHistoryTarget] = useState<QualityInspection | null>(
    null,
  );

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

      const paramOrderId = searchParams.get('orderId');
      if (paramOrderId) {
        setOrderId(paramOrderId);
      } else if (data.orders.length > 0 && !orderId) {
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
        err instanceof Error ? err.message : 'Unable to load Quality Check.',
      );
    } finally {
      setLoading(false);
    }
  }, [defectCategory, orderId, parameterSummary, searchParams]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const waitingOrders = useMemo(
    () =>
      orders
        .map((o) => {
          const checkedTotal = inspections
            .filter((q) => q.orderId === o.id)
            .reduce((sum, q) => sum + q.inspectedQty, 0);
          return {
            order: o,
            checkedTotal,
            waitingQty: Math.max(0, o.producedQty - checkedTotal),
          };
        })
        .filter((item) => item.waitingQty > 0),
    [orders, inspections],
  );

  const repairQueue = useMemo(
    () =>
      inspections.filter(
        (q) => q.reworkStatus === 'Pending Rework' || q.reworkStatus === 'In Rework',
      ),
    [inspections],
  );

  const checkAgainQueue = useMemo(
    () => inspections.filter((q) => q.reworkStatus === 'Repair Completed'),
    [inspections],
  );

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
      if (!q) return true;
      return (
        item.inspectionNumber.toLowerCase().includes(q) ||
        item.orderNumber.toLowerCase().includes(q) ||
        item.productName.toLowerCase().includes(q) ||
        item.defectCategory.toLowerCase().includes(q)
      );
    });
  }, [inspections, searchTerm]);

  const pagedInspections = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredInspections.slice(start, start + pageSize);
  }, [filteredInspections, page]);

  const canInspect = hasPermission('quality:inspect');
  const canRework = hasPermission('quality:rework');

  const openInspectModal = (targetOrder?: ProductionOrder, defaultQty?: number) => {
    if (targetOrder) {
      setOrderId(targetOrder.id);
    }
    const qtyVal = defaultQty && defaultQty > 0 ? defaultQty : 5;
    setInspectedQty(String(qtyVal));
    setAcceptedQty(String(qtyVal));
    setRejectedQty('0');
    setRepairRequired('no');
    setReworkQty('0');
    setRemarks('');
    setFormError(null);
    setInspectOpen(true);
  };

  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const inspNum = Number(inspectedQty);
    const accNum = Number(acceptedQty);
    const rejNum = Number(rejectedQty);
    const rewNum = repairRequired === 'yes' ? Number(reworkQty) : 0;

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
    if (accNum + rejNum !== inspNum) {
      setFormError(
        `Passed Quality Check (${accNum}) + Failed Quality Check (${rejNum}) must equal Units Checked (${inspNum}).`,
      );
      return;
    }
    if (repairRequired === 'yes' && rewNum <= 0) {
      setFormError('Enter how many failed units need repair.');
      return;
    }
    if (rewNum > rejNum) {
      setFormError(
        `Units to repair (${rewNum}) cannot exceed Failed Quality Check (${rejNum}).`,
      );
      return;
    }
    if (!remarks.trim()) {
      setFormError('Please enter short inspection notes.');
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
        title: `Inspection ${created.inspectionNumber} Saved`,
        description: `${created.acceptedQty} good, ${created.rejectedQty} defective.`,
      });
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Validation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRepairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repairTarget || submitting) return;
    if (!repairNotes.trim()) {
      setRepairError('Please enter repair instructions or completion notes.');
      return;
    }
    setRepairError(null);
    setSubmitting(true);
    try {
      await updateReworkAndReinspect({
        inspectionId: repairTarget.id,
        reworkStatus: repairActionStatus,
        reworkRemarks: repairNotes,
        reinspectedBy: user.name,
      });
      showToast({
        tone: 'success',
        title:
          repairActionStatus === 'Repair Completed'
            ? 'Repair Marked Completed'
            : 'Repair Started',
        description:
          repairActionStatus === 'Repair Completed'
            ? 'Moved to "Ready to Check Again". Products are NOT accepted until checked again.'
            : `${repairTarget.inspectionNumber} marked In Rework.`,
      });
      setRepairTarget(null);
      setRepairNotes('');
      await loadData();
    } catch (err) {
      setRepairError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckAgainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkAgainTarget) return;
    if (!checkAgainNotes.trim()) {
      setCheckAgainError('Please enter final Check Again inspection notes.');
      return;
    }
    setCheckAgainError(null);
    setConfirmCheckAgainOpen(true);
  };

  const executeCheckAgain = async () => {
    if (!checkAgainTarget || submitting) return;
    setSubmitting(true);
    try {
      await updateReworkAndReinspect({
        inspectionId: checkAgainTarget.id,
        reworkStatus: checkAgainDecision,
        reworkRemarks: checkAgainNotes,
        reinspectedBy: user.name,
      });
      showToast({
        tone: 'success',
        title:
          checkAgainDecision === 'Reinspected - Accepted'
            ? 'Products Accepted After Check Again'
            : 'Products Rejected / Scrapped',
        description: `${checkAgainTarget.inspectionNumber} updated.`,
      });
      setConfirmCheckAgainOpen(false);
      setCheckAgainTarget(null);
      setCheckAgainNotes('');
      await loadData();
    } catch (err) {
      setConfirmCheckAgainOpen(false);
      setCheckAgainError(err instanceof Error ? err.message : 'Failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTabChange = (nextTab: QualityTab) => {
    setActiveTab(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const tabs: TabOption<QualityTab>[] = [
    {
      id: 'waiting',
      label: 'Waiting for Inspection',
      count: waitingOrders.length,
    },
    {
      id: 'inspected',
      label: 'Inspected Products',
      count: inspections.length,
    },
    {
      id: 'repair',
      label: 'Needs Repair',
      count: repairQueue.length,
    },
    {
      id: 'check-again',
      label: 'Ready to Check Again',
      count: checkAgainQueue.length,
    },
  ];

  if (loadError) {
    return <ErrorState message={loadError} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quality Check"
        description="Inspect finished units, mark defective items for repair, and check repaired products again before sending to Store."
        actions={
          canInspect && (
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => openInspectModal()}
            >
              New Quality Check
            </Button>
          )
        }
      />

      <MockModeNotice contextNote="Completing a repair moves items to 'Ready to Check Again' — repaired products are never automatically accepted without a separate Check Again step." />

      <Tabs tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      {/* TAB 1: PRODUCTS WAITING FOR INSPECTION */}
      {activeTab === 'waiting' && (
        <Card
          title="Products Waiting for Inspection"
          subtitle="Orders that have units made not yet checked for quality"
          noPadding
        >
          {loading ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              Loading...
            </div>
          ) : waitingOrders.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<CheckCircle2 className="h-6 w-6" />}
                title="No products waiting for inspection"
                description="All units made so far have been checked."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-text-secondary">
                  <tr>
                    <th className="px-5 py-3">Order Number</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Fully Completed Units</th>
                    <th className="px-4 py-3 text-right">Units Checked</th>
                    <th className="px-4 py-3 text-right">Awaiting Quality Check</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {waitingOrders.map(({ order, checkedTotal, waitingQty }) => (
                    <tr key={order.id} className="hover:bg-surface-muted/50">
                      <td className="px-5 py-3.5 font-semibold text-primary-navy">
                        <Link
                          to={`/orders/${order.id}`}
                          className="hover:text-brand-teal"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">{order.productName}</td>
                      <td className="px-4 py-3.5 text-right">
                        {formatNumber(order.producedQty)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-text-secondary">
                        {formatNumber(checkedTotal)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-[#B45309]">
                        {formatNumber(waitingQty)} {order.uom}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {canInspect && (
                          <Button
                            size="sm"
                            variant="primary"
                            leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
                            onClick={() => openInspectModal(order, waitingQty)}
                          >
                            Check Now
                          </Button>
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

      {/* TAB 2: PREVIOUSLY INSPECTED PRODUCTS */}
      {activeTab === 'inspected' && (
        <>
          <Card>
            <Input
              label="Search Quality Checks"
              placeholder="Search by Order Number, Product, or Defect Reason..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </Card>

          <Card
            title="Previously Inspected Products"
            noPadding
          >
            {filteredInspections.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<ShieldCheck className="h-6 w-6" />}
                  title="No quality check records"
                  description="Save a quality check to see records here."
                />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-left text-xs">
                    <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                      <tr>
                        <th className="px-4 py-3">Check # &amp; Date</th>
                        <th className="px-3 py-3">Order &amp; Product</th>
                        <th className="px-3 py-3 text-right">Units Checked</th>
                        <th className="px-3 py-3 text-right">Passed Quality Check</th>
                        <th className="px-3 py-3 text-right">Failed Quality Check</th>
                        <th className="px-3 py-3">Defect Reason</th>
                        <th className="px-3 py-3">Repair Status</th>
                        <th className="px-4 py-3 text-right">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {pagedInspections.map((qi) => (
                        <tr key={qi.id} className="hover:bg-surface-muted/50">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-primary-navy">
                              {qi.inspectionNumber}
                            </p>
                            <p className="text-[11px] text-text-secondary">
                              {formatShortDate(qi.inspectionDate)}
                            </p>
                          </td>
                          <td className="px-3 py-3">
                            <Link
                              to={`/orders/${qi.orderId}`}
                              className="font-semibold text-deep-teal hover:underline"
                            >
                              {qi.orderNumber}
                            </Link>
                            <p className="text-text-primary">{qi.productName}</p>
                          </td>
                          <td className="px-3 py-3 text-right font-semibold">
                            {formatNumber(qi.inspectedQty)}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-[#15803D]">
                            {formatNumber(qi.acceptedQty)}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold text-[#B91C1C]">
                            {formatNumber(qi.rejectedQty)}
                          </td>
                          <td className="px-3 py-3">{qi.defectCategory}</td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5">
                              <StatusBadge status={qi.reworkStatus} />
                              {qi.reworkHistory && qi.reworkHistory.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setHistoryTarget(qi)}
                                  className="text-[11px] font-semibold text-deep-teal hover:underline cursor-pointer"
                                >
                                  History
                                </button>
                              )}
                            </div>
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

      {/* TAB 3: PRODUCTS REQUIRING REPAIR */}
      {activeTab === 'repair' && (
        <Card
          title="Products Requiring Repair"
          subtitle="Step 1: Complete the repair work. Step 2: Check the repaired products again in 'Ready to Check Again'."
          noPadding
        >
          {repairQueue.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Wrench className="h-6 w-6" />}
                title="No defective products waiting for repair"
                description="Defective products marked for repair will appear here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Order &amp; Product</th>
                    <th className="px-3 py-3 text-right">Units to Repair</th>
                    <th className="px-3 py-3">Defect &amp; Repair Notes</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {repairQueue.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-muted/50">
                      <td className="px-4 py-3.5 align-top">
                        <Link
                          to={`/orders/${item.orderId}`}
                          className="font-semibold text-primary-navy hover:text-brand-teal"
                        >
                          {item.orderNumber}
                        </Link>
                        <p className="text-text-secondary">
                          {item.productName} · {item.operationName}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 align-top text-right font-bold text-primary-navy">
                        {formatNumber(item.reworkQty)}
                      </td>
                      <td className="px-3 py-3.5 align-top max-w-sm">
                        <p className="font-medium text-text-primary">
                          {item.defectCategory}
                        </p>
                        <p className="mt-0.5 text-text-secondary">
                          {item.reworkRemarks || item.remarks}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <StatusBadge status={item.reworkStatus} />
                      </td>
                      <td className="px-4 py-3.5 align-top text-right whitespace-nowrap space-x-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          leftIcon={<History className="h-3.5 w-3.5" />}
                          onClick={() => setHistoryTarget(item)}
                        >
                          History
                        </Button>
                        {canRework && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              setRepairTarget(item);
                              setRepairActionStatus(
                                item.reworkStatus === 'Pending Rework'
                                  ? 'In Rework'
                                  : 'Repair Completed',
                              );
                              setRepairNotes('');
                              setRepairError(null);
                            }}
                          >
                            {item.reworkStatus === 'Pending Rework'
                              ? 'Start / Complete Repair'
                              : 'Complete Repair'}
                          </Button>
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

      {/* TAB 4: PRODUCTS READY FOR REINSPECTION ("CHECK AGAIN") */}
      {activeTab === 'check-again' && (
        <Card
          title="Products Ready to Check Again"
          subtitle="Repairs are finished — inspect these units again and decide whether to Accept or Reject / Scrap"
          noPadding
        >
          {checkAgainQueue.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ShieldCheck className="h-6 w-6" />}
                title="No repaired products waiting to be checked again"
                description="Once a repair is marked completed under 'Needs Repair', it moves here for Check Again."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Order &amp; Product</th>
                    <th className="px-3 py-3 text-right">Repaired Units</th>
                    <th className="px-3 py-3">Repair Notes</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {checkAgainQueue.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-muted/50">
                      <td className="px-4 py-3.5 align-top">
                        <Link
                          to={`/orders/${item.orderId}`}
                          className="font-semibold text-primary-navy hover:text-brand-teal"
                        >
                          {item.orderNumber}
                        </Link>
                        <p className="text-text-secondary">
                          {item.productName} ({item.inspectionNumber})
                        </p>
                      </td>
                      <td className="px-3 py-3.5 align-top text-right font-bold text-primary-navy">
                        {formatNumber(item.reworkQty)}
                      </td>
                      <td className="px-3 py-3.5 align-top max-w-sm">
                        <p className="text-text-primary">{item.reworkRemarks}</p>
                        {item.repairedBy && (
                          <p className="mt-0.5 text-[11px] text-text-muted">
                            Repaired by {item.repairedBy}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <StatusBadge status={item.reworkStatus} />
                      </td>
                      <td className="px-4 py-3.5 align-top text-right whitespace-nowrap space-x-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          leftIcon={<History className="h-3.5 w-3.5" />}
                          onClick={() => setHistoryTarget(item)}
                        >
                          History
                        </Button>
                        {canInspect && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              setCheckAgainTarget(item);
                              setCheckAgainDecision('Reinspected - Accepted');
                              setCheckAgainNotes('');
                              setCheckAgainError(null);
                            }}
                          >
                            Check Again
                          </Button>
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

      {/* Simple Inspection Modal */}
      <Modal
        open={inspectOpen}
        onClose={() => setInspectOpen(false)}
        title="Quality Check"
        subtitle={
          selectedOrder
            ? `${selectedOrder.orderNumber} · ${selectedOrder.productName}`
            : 'Enter how many units were checked, how many are good, and how many are defective.'
        }
        maxWidthClass="max-w-xl"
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
              {submitting ? 'Saving...' : 'Save Inspection'}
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
            <Select
              label="Work Step"
              required
              value={operationCode}
              onChange={(e) => setOperationCode(e.target.value)}
              options={selectedOrderOps.map((op) => ({
                value: op.operationCode,
                label: op.operationName,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Units Checked"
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
              label="Passed Quality Check"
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
              label="Failed Quality Check"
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
          </div>

          {Number(rejectedQty) > 0 && (
            <div className="grid grid-cols-1 gap-4 rounded-lg border border-border-subtle bg-surface-muted/60 p-3.5 sm:grid-cols-3">
              <Select
                label="Defect Reason"
                required
                value={defectCategory}
                onChange={(e) => setDefectCategory(e.target.value)}
                options={defectReasons.map((d) => ({
                  value: d.name,
                  label: d.name,
                }))}
              />
              <Select
                label="Repair Required?"
                value={repairRequired}
                onChange={(e) => {
                  const val = e.target.value as 'yes' | 'no';
                  setRepairRequired(val);
                  if (val === 'yes') {
                    setReworkQty(rejectedQty);
                  } else {
                    setReworkQty('0');
                  }
                }}
                options={[
                  { value: 'no', label: 'No — Reject / Scrap' },
                  { value: 'yes', label: 'Yes — Mark for Repair' },
                ]}
              />
              {repairRequired === 'yes' && (
                <Input
                  label="Units for Repair"
                  type="number"
                  min={1}
                  max={Number(rejectedQty)}
                  step={1}
                  value={reworkQty}
                  onChange={(e) => setReworkQty(e.target.value)}
                  required
                />
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Quality Check Rule"
              value={parameterSummary}
              onChange={(e) => setParameterSummary(e.target.value)}
              options={parameters.map((p) => ({
                value: p.name,
                label: p.name,
              }))}
            />
            <Input
              label="Inspection Date"
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
              required
            />
          </div>

          <Textarea
            label="Inspection Notes"
            placeholder="Write what you checked and any defect details..."
            value={remarks}
            onChange={(e) => {
              setRemarks(e.target.value);
              setFormError(null);
            }}
            required
          />
        </form>
      </Modal>

      {/* Repair Modal (Step 1: Repair Only — does NOT auto-accept) */}
      <Modal
        open={Boolean(repairTarget)}
        onClose={() => setRepairTarget(null)}
        title="Repair Defective Products"
        subtitle={
          repairTarget
            ? `${repairTarget.orderNumber} · ${repairTarget.reworkQty} defective units`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setRepairTarget(null)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="repair-update-form"
              disabled={submitting}
            >
              {submitting
                ? 'Saving...'
                : repairActionStatus === 'Repair Completed'
                  ? 'Mark Repair Completed'
                  : 'Save Repair Status'}
            </Button>
          </>
        }
      >
        <form
          id="repair-update-form"
          onSubmit={handleRepairSubmit}
          noValidate
          className="space-y-4"
        >
          <div className="rounded-lg border border-light-aqua bg-light-aqua-soft p-3 text-xs text-deep-teal">
            Marking repair completed sends these units to{' '}
            <strong>Ready to Check Again</strong>. They are never marked
            accepted automatically.
          </div>

          <Select
            label="Repair Step"
            value={repairActionStatus}
            onChange={(e) =>
              setRepairActionStatus(e.target.value as ReworkStatus)
            }
            options={[
              { value: 'In Rework', label: 'Start Repair (In Rework)' },
              {
                value: 'Repair Completed',
                label: 'Repair Completed — Send to Check Again',
              },
            ]}
          />
          <Textarea
            label="Repair Instructions / Notes"
            placeholder="Describe what repair work was done..."
            value={repairNotes}
            onChange={(e) => {
              setRepairNotes(e.target.value);
              setRepairError(null);
            }}
            error={repairError ?? undefined}
            required
          />
        </form>
      </Modal>

      {/* Check Again Modal (Step 2: Separate Reinspection) */}
      <Modal
        open={Boolean(checkAgainTarget)}
        onClose={() => setCheckAgainTarget(null)}
        title="Check Repaired Products Again"
        subtitle={
          checkAgainTarget
            ? `${checkAgainTarget.orderNumber} · ${checkAgainTarget.reworkQty} repaired units`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCheckAgainTarget(null)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="check-again-form"
              disabled={submitting}
            >
              Save Check Again Result
            </Button>
          </>
        }
      >
        <form
          id="check-again-form"
          onSubmit={handleCheckAgainSubmit}
          noValidate
          className="space-y-4"
        >
          <Select
            label="Final Decision After Checking Again"
            value={checkAgainDecision}
            onChange={(e) =>
              setCheckAgainDecision(
                e.target.value as
                  | 'Reinspected - Accepted'
                  | 'Reinspected - Scrapped',
              )
            }
            options={[
              {
                value: 'Reinspected - Accepted',
                label: 'Accept as Good Products',
              },
              {
                value: 'Reinspected - Scrapped',
                label: 'Reject / Scrap',
              },
            ]}
          />
          <Textarea
            label="Check Again Notes"
            placeholder="Confirm measurements or final inspection result..."
            value={checkAgainNotes}
            onChange={(e) => {
              setCheckAgainNotes(e.target.value);
              setCheckAgainError(null);
            }}
            error={checkAgainError ?? undefined}
            required
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmCheckAgainOpen}
        onCancel={() => setConfirmCheckAgainOpen(false)}
        onConfirm={executeCheckAgain}
        isSubmitting={submitting}
        tone={
          checkAgainDecision === 'Reinspected - Scrapped' ? 'danger' : 'primary'
        }
        title="Confirm Check Again Result"
        confirmLabel={
          checkAgainDecision === 'Reinspected - Accepted'
            ? 'Accept as Good Products'
            : 'Reject / Scrap'
        }
        message={
          checkAgainTarget ? (
            <p>
              Confirm{' '}
              <strong>
                {checkAgainDecision === 'Reinspected - Accepted'
                  ? 'Accepting'
                  : 'Rejecting / Scrapping'}
              </strong>{' '}
              <strong>{checkAgainTarget.reworkQty} repaired units</strong> for{' '}
              <strong>{checkAgainTarget.orderNumber}</strong>?
            </p>
          ) : null
        }
      />

      {/* Repair Cycle History Modal */}
      <Modal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title="Repair & Check Again History"
        subtitle={
          historyTarget
            ? `${historyTarget.inspectionNumber} · ${historyTarget.orderNumber}`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <Button variant="primary" onClick={() => setHistoryTarget(null)}>
            Close
          </Button>
        }
      >
        {historyTarget && (
          <ol className="divide-y divide-border-subtle text-xs">
            {(historyTarget.reworkHistory ?? []).length === 0 ? (
              <p className="text-text-secondary">No repair history recorded.</p>
            ) : (
              historyTarget.reworkHistory!.map((entry) => (
                <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-primary-navy">
                      {entry.action}
                    </span>
                    <Badge tone="neutral">{entry.statusAfter}</Badge>
                  </div>
                  <p className="mt-1 text-text-secondary">{entry.notes}</p>
                  <p className="mt-0.5 text-[11px] text-text-muted">
                    {entry.performedBy} · {formatDateTime(entry.timestamp)}
                  </p>
                </li>
              ))
            )}
          </ol>
        )}
      </Modal>
    </div>
  );
}
