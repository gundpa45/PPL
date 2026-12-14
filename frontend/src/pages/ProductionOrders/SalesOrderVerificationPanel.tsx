import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  History,
  PlayCircle,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/common';
import { SALES_ORDER_VERIFICATION_STATUS_OPTIONS } from '@/constants/production';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  fetchSalesOrderVerificationDetails,
  fetchSalesOrdersForVerification,
  submitInboundSalesOrder,
  verifySalesOrderDecision,
} from '@/services/production';
import type {
  ProductionOrder,
  SalesOrderBomFeasibilityLine,
  SalesOrderVerificationItem,
  SalesOrderVerificationLog,
  SalesOrderVerificationStatus,
  SharedProductReference,
} from '@/types';
import {
  formatDateTime,
  formatNumber,
  formatShortDate,
  getTodayIsoDate,
} from '@/utils/formatters';

interface SalesOrderVerificationPanelProps {
  products: SharedProductReference[];
  canVerify: boolean;
  canCreateManual: boolean;
  refreshSignal: number;
  onVerificationChanged: () => void;
  onReleaseFromSalesOrder: (item: SalesOrderVerificationItem) => void;
}

type VerificationDecision = Exclude<
  SalesOrderVerificationStatus,
  'Pending Verification'
>;

export function SalesOrderVerificationPanel({
  products,
  canVerify,
  canCreateManual,
  refreshSignal,
  onVerificationChanged,
  onReleaseFromSalesOrder,
}: SalesOrderVerificationPanelProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<SalesOrderVerificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Review & Verification Modal state
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailItem, setDetailItem] =
    useState<SalesOrderVerificationItem | null>(null);
  const [bomLines, setBomLines] = useState<SalesOrderBomFeasibilityLine[]>([]);
  const [linkedOrders, setLinkedOrders] = useState<ProductionOrder[]>([]);
  const [historyLogs, setHistoryLogs] = useState<SalesOrderVerificationLog[]>(
    [],
  );

  const [decision, setDecision] = useState<VerificationDecision>('Verified');
  const [remarks, setRemarks] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  // Inbound Sales & CRM Simulation Modal
  const [inboundOpen, setInboundOpen] = useState(false);
  const [inboundRef, setInboundRef] = useState('');
  const [inboundCustomer, setInboundCustomer] = useState('');
  const [inboundProduct, setInboundProduct] = useState('');
  const [inboundQty, setInboundQty] = useState('100');
  const [inboundDate, setInboundDate] = useState(getTodayIsoDate());
  const [inboundRemarks, setInboundRemarks] = useState('');
  const [submittingInbound, setSubmittingInbound] = useState(false);

  const loadSalesOrders = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchSalesOrdersForVerification();
      setItems(list);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load Sales Orders sent from Sales & CRM.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSalesOrders();
  }, [loadSalesOrders, refreshSignal]);

  const openVerificationModal = async (item: SalesOrderVerificationItem) => {
    setSelectedRef(item.salesOrderRef);
    setDetailItem(item);
    setBomLines([]);
    setLinkedOrders([]);
    setHistoryLogs([]);
    setDetailError(null);
    setDecision(
      item.verificationStatus === 'Clarification Requested' ||
        item.verificationStatus === 'Rejected'
        ? item.verificationStatus
        : 'Verified',
    );
    setRemarks(item.verificationRemarks ?? '');
    setDetailLoading(true);

    try {
      const details = await fetchSalesOrderVerificationDetails(
        item.salesOrderRef,
      );
      setDetailItem(details.salesOrder);
      setBomLines(details.bomLines);
      setLinkedOrders(details.linkedOrders);
      setHistoryLogs(details.history);
    } catch (err) {
      setDetailError(
        err instanceof Error
          ? err.message
          : 'Unable to load Sales Order verification details.',
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailItem || submittingDecision) return;

    if (
      (decision === 'Clarification Requested' || decision === 'Rejected') &&
      !remarks.trim()
    ) {
      setDetailError(
        `Please enter remarks explaining why ${detailItem.salesOrderRef} is marked '${decision}'.`,
      );
      return;
    }

    setDetailError(null);
    setSubmittingDecision(true);
    try {
      const updated = await verifySalesOrderDecision({
        salesOrderRef: detailItem.salesOrderRef,
        decision,
        remarks: remarks.trim(),
        verifiedBy: user.name,
      });
      setItems((prev) =>
        prev.map((row) =>
          row.salesOrderRef === updated.salesOrderRef ? updated : row,
        ),
      );
      setSelectedRef(null);
      onVerificationChanged();
      showToast({
        tone: decision === 'Verified' ? 'success' : 'info',
        title: `${updated.salesOrderRef} — ${decision}`,
        description:
          decision === 'Verified'
            ? 'Sales Order verified by Production and unlocked for order release.'
            : 'Verification feedback recorded for Sales & CRM follow-up.',
      });
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'Unable to save verification decision.',
      );
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleOpenInboundModal = () => {
    const randomNum = Math.floor(8900 + Math.random() * 900);
    setInboundRef(`SO-2026-${randomNum}`);
    setInboundCustomer('');
    setInboundProduct(products[0]?.productCode ?? '');
    setInboundQty('100');
    setInboundDate(getTodayIsoDate());
    setInboundRemarks('Confirmed order dispatched from Sales & CRM for feasibility check.');
    setInboundOpen(true);
  };

  const handleSubmitInbound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingInbound) return;
    const qtyNum = Number(inboundQty);
    if (!inboundRef.trim() || !inboundCustomer.trim() || !inboundProduct) {
      showToast({
        tone: 'error',
        title: 'Missing Sales Order Fields',
        description: 'Enter Sales Order Ref, Customer Name, and Product.',
      });
      return;
    }
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      showToast({
        tone: 'error',
        title: 'Invalid Quantity',
        description: 'Ordered quantity must be a positive whole number.',
      });
      return;
    }

    setSubmittingInbound(true);
    try {
      const created = await submitInboundSalesOrder({
        salesOrderRef: inboundRef.trim().toUpperCase(),
        customerName: inboundCustomer.trim(),
        productCode: inboundProduct,
        orderedQty: qtyNum,
        promisedDate: inboundDate,
        remarks: inboundRemarks.trim() || undefined,
      });
      setInboundOpen(false);
      await loadSalesOrders();
      onVerificationChanged();
      showToast({
        tone: 'success',
        title: `${created.salesOrderRef} Received in Verification Queue`,
        description: 'Ready for Engineering BOM, Routing, and SCM feasibility review.',
      });
    } catch (err) {
      showToast({
        tone: 'error',
        title: 'Unable to Receive Sales Order',
        description:
          err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setSubmittingInbound(false);
    }
  };

  const summary = useMemo(() => {
    const pending = items.filter(
      (i) => i.verificationStatus === 'Pending Verification',
    ).length;
    const verified = items.filter(
      (i) => i.verificationStatus === 'Verified',
    ).length;
    const attention = items.filter(
      (i) =>
        i.verificationStatus === 'Clarification Requested' ||
        i.verificationStatus === 'Rejected',
    ).length;
    return {
      total: items.length,
      pending,
      verified,
      attention,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (
        statusFilter !== 'ALL' &&
        item.verificationStatus !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.salesOrderRef.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.productCode.toLowerCase().includes(q) ||
        item.productName.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="te-card border-l-4 border-l-[#D97706] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-text-secondary">Pending Verification</p>
            <Clock className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {summary.pending}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            Sent from Sales &amp; CRM
          </p>
        </div>
        <div className="te-card border-l-4 border-l-[#15803D] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-text-secondary">Verified Ready</p>
            <CheckCircle2 className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-2xl font-bold text-[#15803D]">
            {summary.verified}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            Approved for Production release
          </p>
        </div>
        <div className="te-card border-l-4 border-l-[#B91C1C] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-text-secondary">
              Clarification / Rejected
            </p>
            <ShieldAlert className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-2xl font-bold text-[#B91C1C]">
            {summary.attention}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            Held pending Sales &amp; CRM alignment
          </p>
        </div>
        <div className="te-card border-l-4 border-l-brand-teal p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-text-secondary">Total Synced Orders</p>
            <FileCheck2 className="h-4 w-4 text-deep-teal" aria-hidden="true" />
          </div>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {summary.total}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            Confirmed Sales Orders tracked
          </p>
        </div>
      </div>

      {/* Filter + Inbound Sync Trigger */}
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="Search Sales Orders"
                placeholder="Search by SO Reference, Customer, Product Code, or Name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            <Select
              label="Verification Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Verification Statuses' },
                ...SALES_ORDER_VERIFICATION_STATUS_OPTIONS.map((s) => ({
                  value: s,
                  label: s,
                })),
              ]}
            />
          </div>
          {canVerify && (
            <Button
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={handleOpenInboundModal}
            >
              Receive Sales Order (CRM)
            </Button>
          )}
        </div>
      </Card>

      {loadError ? (
        <ErrorState message={loadError} onRetry={loadSalesOrders} />
      ) : (
        <Card noPadding>
          {loading ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              Loading Sales Orders from Sales &amp; CRM queue...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ClipboardCheck className="h-6 w-6" />}
                title="No matching Sales Orders"
                description="No Sales Orders match your current filter or search."
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('ALL');
                    }}
                  >
                    Clear Filters
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left text-sm">
                <thead className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-text-secondary">
                  <tr>
                    <th className="px-5 py-3.5">Sales Order &amp; Customer</th>
                    <th className="px-4 py-3.5">Product &amp; BOM</th>
                    <th className="px-4 py-3.5 text-right">Ordered Qty</th>
                    <th className="px-4 py-3.5">Promised Date</th>
                    <th className="px-4 py-3.5">Feasibility Check</th>
                    <th className="px-4 py-3.5">Verification Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredItems.map((item) => (
                    <tr
                      key={item.salesOrderRef}
                      className="transition-colors hover:bg-surface-muted/60"
                    >
                      <td className="px-5 py-3.5 align-middle">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-primary-navy">
                            {item.salesOrderRef}
                          </span>
                          <StatusBadge status={item.salesStatus} showIcon={false} />
                        </div>
                        <p className="mt-0.5 text-xs text-text-secondary">
                          {item.customerName}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <p className="font-medium text-text-primary">
                          {item.productName}
                        </p>
                        <p className="text-xs font-mono text-text-secondary">
                          {item.productCode} · {item.approvedBomRef} ({item.bomRevision})
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right font-semibold text-primary-navy">
                        {formatNumber(item.orderedQty)} {item.uom}
                        {item.linkedOrdersCount > 0 && (
                          <p className="text-[11px] font-normal text-deep-teal">
                            Allocated: {formatNumber(item.allocatedProductionQty)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-middle text-xs text-text-secondary whitespace-nowrap">
                        {formatShortDate(item.promisedDate)}
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={item.materialFeasibility} />
                          <Badge tone={item.hasActiveRouting ? 'navy' : 'warning'}>
                            {item.hasActiveRouting ? 'Routing Active' : 'Default Step'}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <StatusBadge status={item.verificationStatus} />
                        {item.verifiedBy && (
                          <p className="mt-1 text-[11px] text-text-secondary">
                            By {item.verifiedBy}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            size="sm"
                            variant={
                              item.verificationStatus === 'Pending Verification' &&
                              canVerify
                                ? 'primary'
                                : 'outline'
                            }
                            leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
                            onClick={() => openVerificationModal(item)}
                          >
                            {canVerify &&
                            item.verificationStatus !== 'Verified'
                              ? 'Verify Order'
                              : 'Review'}
                          </Button>

                          {item.verificationStatus === 'Verified' &&
                            item.salesStatus !== 'Cancelled' &&
                            canCreateManual && (
                              <Button
                                size="sm"
                                variant="secondary"
                                leftIcon={<PlayCircle className="h-3.5 w-3.5" />}
                                onClick={() => onReleaseFromSalesOrder(item)}
                              >
                                Release PO
                              </Button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Verify / Review Sales Order Modal */}
      <Modal
        open={Boolean(selectedRef)}
        onClose={() => setSelectedRef(null)}
        title={
          detailItem
            ? `Sales Order Verification — ${detailItem.salesOrderRef}`
            : 'Sales Order Verification'
        }
        subtitle="Verify Engineering BOM, Routing readiness, and SCM material availability before Production Order release."
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setSelectedRef(null)}
              disabled={submittingDecision}
            >
              Close
            </Button>
            {canVerify && (
              <Button
                variant="primary"
                type="submit"
                form="so-verify-form"
                disabled={submittingDecision || detailLoading || !detailItem}
              >
                {submittingDecision ? 'Saving Decision...' : 'Save Verification'}
              </Button>
            )}
          </>
        }
      >
        {detailLoading && !detailItem ? (
          <div className="py-6 text-center text-sm text-text-secondary">
            Loading Sales Order feasibility details...
          </div>
        ) : detailItem ? (
          <div className="space-y-5">
            {detailError && (
              <div
                role="alert"
                className="rounded-lg border border-[#FECACA] bg-[#FEE2E2]/50 px-3 py-2 text-xs font-medium text-[#991B1B]"
              >
                {detailError}
              </div>
            )}

            {/* Order Metadata */}
            <div className="rounded-xl border border-border-subtle bg-surface-muted/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                <div>
                  <p className="text-sm font-bold text-primary-navy">
                    {detailItem.customerName}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {detailItem.productName} ({detailItem.productCode}) ·{' '}
                    {formatNumber(detailItem.orderedQty)} {detailItem.uom} · Promised{' '}
                    {formatShortDate(detailItem.promisedDate)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={detailItem.salesStatus} showIcon={false} />
                  <StatusBadge status={detailItem.verificationStatus} />
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <p className="text-text-secondary">Approved BOM</p>
                  <p className="font-semibold text-primary-navy">
                    {detailItem.approvedBomRef} ({detailItem.bomRevision})
                  </p>
                </div>
                <div>
                  <p className="text-text-secondary">Routing Master</p>
                  <p className="font-semibold text-primary-navy">
                    {detailItem.hasActiveRouting
                      ? 'Active Routing Configured'
                      : 'Fallback Standard Machining Step'}
                  </p>
                </div>
                <div>
                  <p className="text-text-secondary">SCM Material Feasibility</p>
                  <div className="mt-0.5">
                    <StatusBadge status={detailItem.materialFeasibility} />
                  </div>
                </div>
              </div>
              {detailItem.specifications && (
                <p className="mt-2.5 text-xs text-text-secondary">
                  {detailItem.specifications}
                </p>
              )}
            </div>

            {/* BOM Material Feasibility Breakdown */}
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary-navy">
                BOM Material Feasibility Check (vs SCM Available Stock)
              </h4>
              {bomLines.length === 0 ? (
                <p className="rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-xs text-text-secondary">
                  No shared BOM material lines recorded for this product; standard kit fallback applies on release.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border-subtle">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                      <tr>
                        <th className="px-3.5 py-2.5">Material</th>
                        <th className="px-3.5 py-2.5 text-right">Required Qty</th>
                        <th className="px-3.5 py-2.5 text-right">Available in SCM</th>
                        <th className="px-3.5 py-2.5 text-right">Shortage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {bomLines.map((line) => (
                        <tr key={line.materialCode}>
                          <td className="px-3.5 py-2.5">
                            <span className="font-medium text-primary-navy">
                              {line.materialName}
                            </span>
                            <span className="ml-1.5 font-mono text-[11px] text-text-secondary">
                              ({line.materialCode})
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-semibold text-primary-navy">
                            {formatNumber(line.requiredQty)} {line.uom}
                          </td>
                          <td className="px-3.5 py-2.5 text-right text-deep-teal font-semibold">
                            {formatNumber(line.availableInScm)} {line.uom}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            {line.shortageQty > 0 ? (
                              <Badge tone="danger">
                                Short {formatNumber(line.shortageQty)} {line.uom}
                              </Badge>
                            ) : (
                              <Badge tone="success">Sufficient</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Linked Production Orders */}
            {linkedOrders.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary-navy">
                  Linked Production Orders ({linkedOrders.length})
                </h4>
                <div className="flex flex-wrap gap-2">
                  {linkedOrders.map((po) => (
                    <Link
                      key={po.id}
                      to={`/orders/${po.id}`}
                      onClick={() => setSelectedRef(null)}
                      className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-xs hover:border-brand-teal hover:bg-light-aqua-soft/40"
                    >
                      <span className="font-semibold text-primary-navy">
                        {po.orderNumber}
                      </span>
                      <span className="text-text-secondary">
                        ({formatNumber(po.targetQty)} {po.uom})
                      </span>
                      <StatusBadge status={po.status} showIcon={false} />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Decision Form */}
            {canVerify && (
              <form
                id="so-verify-form"
                onSubmit={handleSubmitDecision}
                className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
              >
                <Select
                  label="Verification Decision"
                  value={decision}
                  onChange={(e) =>
                    setDecision(e.target.value as VerificationDecision)
                  }
                  options={[
                    {
                      value: 'Verified',
                      label: 'Verified — Approve for Production Order Release',
                    },
                    {
                      value: 'Clarification Requested',
                      label: 'Clarification Requested — Hold for Sales & CRM Response',
                    },
                    {
                      value: 'Rejected',
                      label: 'Rejected — Cannot Fulfill in Production',
                    },
                  ]}
                  required
                />

                <Textarea
                  label={
                    decision === 'Verified'
                      ? 'Verification Remarks (Optional)'
                      : 'Clarification / Rejection Reason (Required)'
                  }
                  placeholder={
                    decision === 'Verified'
                      ? 'e.g., BOM, routing capacity, and SCM stock verified for promised delivery.'
                      : 'Explain material gap, specification question, or delivery constraint for Sales & CRM...'
                  }
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  required={decision !== 'Verified'}
                />
              </form>
            )}

            {/* Audit History */}
            {historyLogs.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary-navy">
                  <History className="h-3.5 w-3.5 text-deep-teal" />
                  <span>Verification Audit Trail</span>
                </div>
                <ul className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {historyLogs.map((log) => (
                    <li
                      key={log.id}
                      className="rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-primary-navy">
                          {log.action}
                        </span>
                        <span className="text-[11px] text-text-muted">
                          {formatDateTime(log.timestamp)} · {log.actorName}
                        </span>
                      </div>
                      {log.remarks && (
                        <p className="mt-1 text-text-secondary">{log.remarks}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Simulate / Receive Inbound Sales Order Modal */}
      <Modal
        open={inboundOpen}
        onClose={() => setInboundOpen(false)}
        title="Receive Sales Order from Sales & CRM"
        subtitle="Log or simulate a Confirmed Sales Order sent from Sales & CRM for Production verification."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setInboundOpen(false)}
              disabled={submittingInbound}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="inbound-so-form"
              leftIcon={<Plus className="h-4 w-4" />}
              disabled={submittingInbound}
            >
              {submittingInbound ? 'Submitting...' : 'Push to Verification Queue'}
            </Button>
          </>
        }
      >
        <form
          id="inbound-so-form"
          onSubmit={handleSubmitInbound}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Sales Order Reference"
              placeholder="SO-2026-8901"
              value={inboundRef}
              onChange={(e) => setInboundRef(e.target.value)}
              required
            />
            <Input
              label="Promised Delivery Date"
              type="date"
              value={inboundDate}
              onChange={(e) => setInboundDate(e.target.value)}
              required
            />
          </div>

          <Input
            label="Customer Name"
            placeholder="e.g., Meridian Heavy Engineering"
            value={inboundCustomer}
            onChange={(e) => setInboundCustomer(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Shared ERP Product"
              value={inboundProduct}
              onChange={(e) => setInboundProduct(e.target.value)}
              options={products.map((p) => ({
                value: p.productCode,
                label: `${p.productName} (${p.productCode})`,
              }))}
              required
            />
            <Input
              label="Ordered Quantity"
              type="number"
              min={1}
              step={1}
              value={inboundQty}
              onChange={(e) => setInboundQty(e.target.value)}
              required
            />
          </div>

          <Textarea
            label="Sales & CRM Handoff Notes (Optional)"
            placeholder="Customer priority or special delivery notes..."
            value={inboundRemarks}
            onChange={(e) => setInboundRemarks(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
