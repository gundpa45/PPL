import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers, PackageCheck, Plus, Search } from 'lucide-react';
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
  Textarea,
} from '@/components/common';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  fetchHandoverWorkspaceData,
  submitFinishedGoodsHandover,
} from '@/services/production';
import type { FinishedGoodsHandover, ProductionOrder } from '@/types';
import { formatNumber, formatShortDate } from '@/utils/formatters';

export function FinishedGoodsHandoverPage() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [handovers, setHandovers] = useState<FinishedGoodsHandover[]>([]);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [orderId, setOrderId] = useState('');
  const [handoverQty, setHandoverQty] = useState('');
  const [remarks, setRemarks] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchHandoverWorkspaceData();
      setHandovers(data.handovers);
      setOrders(data.orders);

      const eligible = data.orders.filter(
        (o) => o.acceptedQty - o.handedOverQty > 0,
      );
      if (eligible.length > 0 && !orderId) {
        setOrderId(eligible[0].id);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load Send to Store records.',
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const eligibleOrders = useMemo(
    () => orders.filter((o) => o.acceptedQty - o.handedOverQty > 0),
    [orders],
  );

  const summaryTotals = useMemo(() => {
    const totalAccepted = orders.reduce((sum, o) => sum + o.acceptedQty, 0);
    const totalSent = orders.reduce((sum, o) => sum + o.handedOverQty, 0);
    const totalAvailable = Math.max(0, totalAccepted - totalSent);
    const waitingReceipt = handovers.filter(
      (h) => h.scmReceiptStatus !== 'Received by SCM',
    ).length;
    return {
      totalAccepted,
      totalSent,
      totalAvailable,
      waitingReceipt,
    };
  }, [orders, handovers]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === orderId) ?? null,
    [orders, orderId],
  );

  const availableGoodProducts = selectedOrder
    ? Math.max(0, selectedOrder.acceptedQty - selectedOrder.handedOverQty)
    : 0;

  useEffect(() => {
    if (selectedOrder) {
      setHandoverQty(String(Math.max(0, availableGoodProducts)));
      setFormError(null);
    }
  }, [selectedOrder, availableGoodProducts]);

  const filteredHandovers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return handovers.filter((h) => {
      if (statusFilter !== 'ALL' && h.scmReceiptStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        h.handoverRef.toLowerCase().includes(q) ||
        h.orderNumber.toLowerCase().includes(q) ||
        h.productName.toLowerCase().includes(q) ||
        (h.scmReceiptRef ?? '').toLowerCase().includes(q)
      );
    });
  }, [handovers, searchTerm, statusFilter]);

  const pagedHandovers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredHandovers.slice(start, start + pageSize);
  }, [filteredHandovers, page]);

  const canSubmitHandover = hasPermission('handover:submit');

  const validateAndRequestConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) {
      setFormError('Choose an order with good products available.');
      return;
    }
    const qty = Number(handoverQty);
    if (!Number.isInteger(qty) || qty <= 0) {
      setFormError('Quantity to send must be a positive whole number.');
      return;
    }
    if (qty > availableGoodProducts) {
      setFormError(
        `Quantity to send (${qty}) cannot exceed Good Products Available (${availableGoodProducts}).`,
      );
      return;
    }
    setFormError(null);
    setConfirmOpen(true);
  };

  const handleConfirmHandover = async () => {
    if (!selectedOrder || submitting) return;
    setSubmitting(true);
    try {
      const qty = Number(handoverQty);
      const created = await submitFinishedGoodsHandover({
        orderId: selectedOrder.id,
        handoverQty: qty,
        remarks,
        submittedBy: user.name,
      });
      setConfirmOpen(false);
      setFormOpen(false);
      setRemarks('');
      showToast({
        tone: 'success',
        title: `Sent to Store (${created.handoverRef})`,
        description: `${created.currentHandoverQty} ${created.uom} sent for Store (SCM) confirmation.`,
      });
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Submission failed.');
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return <ErrorState message={loadError} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Send to Store"
        description="Send quality-checked good products from Production to Store (SCM) so Store can add them into finished-goods stock."
        actions={
          canSubmitHandover && (
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              disabled={eligibleOrders.length === 0}
              onClick={() => {
                setFormError(null);
                setFormOpen(true);
              }}
            >
              Send Products to Store
            </Button>
          )
        }
      />

      <MockModeNotice contextNote="Only good products that passed Quality Check can be sent. Store (SCM) confirms actual stock receipt." />

      {/* Simple Summary Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="te-card border-l-4 border-l-[#15803D] p-4">
          <p className="text-xs font-medium text-text-secondary">
            Passed Quality Check
          </p>
          <p className="mt-1 text-2xl font-bold text-[#15803D]">
            {formatNumber(summaryTotals.totalAccepted)}
          </p>
        </div>
        <div className="te-card border-l-4 border-l-primary-navy p-4">
          <p className="text-xs font-medium text-text-secondary">
            Previously Sent to Store
          </p>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {formatNumber(summaryTotals.totalSent)}
          </p>
        </div>
        <div className="te-card border-l-4 border-l-brand-teal bg-light-aqua-soft/40 p-4">
          <p className="text-xs font-medium text-deep-teal">
            Good Products Available Now
          </p>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {formatNumber(summaryTotals.totalAvailable)}
          </p>
        </div>
        <div className="te-card border-l-4 border-l-[#D97706] p-4">
          <p className="text-xs font-medium text-text-secondary">
            Waiting Store Confirmation
          </p>
          <p className="mt-1 text-2xl font-bold text-primary-navy">
            {formatNumber(summaryTotals.waitingReceipt)}
          </p>
        </div>
      </div>

      {/* Store Ownership Note */}
      <div className="flex items-start gap-3 rounded-xl border border-border-subtle bg-surface p-4 text-xs text-text-secondary">
        <Layers className="mt-0.5 h-4 w-4 shrink-0 text-deep-teal" />
        <div>
          <p className="font-semibold text-primary-navy">
            Store (SCM) Confirms Final Stock
          </p>
          <p className="mt-0.5">
            Good Products Available = Good Products − Previously Sent Quantity.
            You can send partial batches anytime; Store (SCM) records the final
            finished-goods stock entry upon receipt.
          </p>
        </div>
      </div>

      {/* Search & Filter */}
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Search Handovers"
              placeholder="Search by Reference, Order Number, or Product..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <Select
            label="Handover Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'All Statuses' },
              { value: 'Pending SCM Receipt', label: 'Waiting Store Receipt' },
              { value: 'Partially Received', label: 'Partially Received' },
              { value: 'Received by SCM', label: 'Received by Store (SCM)' },
            ]}
          />
        </div>
      </Card>

      {/* Handover History */}
      <Card
        title="Sent to Store History"
        noPadding
      >
        {loading ? (
          <div className="p-8 text-center text-sm text-text-secondary">
            Loading handover records...
          </div>
        ) : filteredHandovers.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<PackageCheck className="h-6 w-6" />}
              title="No handovers found"
              description="Send good products from an eligible order to see handovers here."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-3 py-3">Production Order</th>
                    <th className="px-3 py-3">Product</th>
                    <th className="px-3 py-3 text-right">Passed Quality Check</th>
                    <th className="px-3 py-3 text-right">Previously Sent</th>
                    <th className="px-3 py-3 text-right">Quantity Sent</th>
                    <th className="px-3 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Handover Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {pagedHandovers.map((ho) => (
                    <tr key={ho.id} className="hover:bg-surface-muted/50">
                      <td className="px-4 py-3 font-semibold text-primary-navy">
                        {ho.handoverRef}
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          to={`/orders/${ho.orderId}`}
                          className="font-semibold text-deep-teal hover:underline"
                        >
                          {ho.orderNumber}
                        </Link>
                      </td>
                      <td className="px-3 py-3 font-medium text-text-primary">
                        {ho.productName}
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-[#15803D]">
                        {formatNumber(ho.acceptedQty)}
                      </td>
                      <td className="px-3 py-3 text-right text-text-secondary">
                        {formatNumber(ho.previouslyHandedOverQty)}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-primary-navy">
                        {formatNumber(ho.currentHandoverQty)} {ho.uom}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-text-secondary">
                        {formatShortDate(ho.handoverDate)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={ho.scmReceiptStatus} />
                        {ho.scmReceiptRef && (
                          <p className="mt-1 font-mono text-[11px] text-text-secondary">
                            {ho.scmReceiptRef}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={pageSize}
              totalItems={filteredHandovers.length}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      {/* Send to Store Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Send Good Products to Store"
        subtitle="Only quality-accepted products can be sent to Store."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setFormOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="handover-submit-form"
              disabled={submitting}
            >
              Send to Store
            </Button>
          </>
        }
      >
        <form
          id="handover-submit-form"
          onSubmit={validateAndRequestConfirm}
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

          <Select
            label="Production Order"
            required
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            options={eligibleOrders.map((o) => ({
              value: o.id,
              label: `${o.orderNumber} — ${o.productName} (${o.acceptedQty - o.handedOverQty} available)`,
            }))}
          />

          {selectedOrder && (
            <div className="grid grid-cols-3 gap-3 rounded-lg border border-border-subtle bg-surface-muted p-3 text-xs">
              <div>
                <span className="text-text-secondary">Good Products</span>
                <p className="mt-0.5 font-bold text-[#15803D]">
                  {formatNumber(selectedOrder.acceptedQty)} {selectedOrder.uom}
                </p>
              </div>
              <div>
                <span className="text-text-secondary">Previously Sent</span>
                <p className="mt-0.5 font-bold text-primary-navy">
                  {formatNumber(selectedOrder.handedOverQty)}{' '}
                  {selectedOrder.uom}
                </p>
              </div>
              <div>
                <span className="text-text-secondary">Available to Send</span>
                <p className="mt-0.5 font-bold text-deep-teal">
                  {formatNumber(availableGoodProducts)} {selectedOrder.uom}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Product"
              value={selectedOrder ? selectedOrder.productName : ''}
              disabled
            />
            <Input
              label={`Quantity to Send (Max ${availableGoodProducts})`}
              type="number"
              min={1}
              step={1}
              value={handoverQty}
              onChange={(e) => {
                setHandoverQty(e.target.value);
                setFormError(null);
              }}
              required
            />
          </div>

          <Textarea
            label="Notes for Store (Optional)"
            placeholder="e.g. Pallet count or staging area..."
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />

          <div className="flex items-center gap-2 text-[11px] text-text-secondary">
            <Badge tone="info">Store Confirmation</Badge>
            <span>Store (SCM) will confirm receipt and update stock.</span>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmHandover}
        isSubmitting={submitting}
        title="Confirm Send to Store"
        confirmLabel="Confirm & Send"
        message={
          selectedOrder ? (
            <p>
              Send{' '}
              <strong>
                {handoverQty} {selectedOrder.uom}
              </strong>{' '}
              of <strong>{selectedOrder.productName}</strong> from{' '}
              <strong>{selectedOrder.orderNumber}</strong> to Store (SCM)?
            </p>
          ) : null
        }
      />
    </div>
  );
}
