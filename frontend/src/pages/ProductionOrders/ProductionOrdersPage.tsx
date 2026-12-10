import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  ArrowUpDown,
  ClipboardList,
  Eye,
  PlayCircle,
  Plus,
  Search,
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
  Pagination,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/common';
import {
  ORDER_ORIGIN_OPTIONS,
  ORDER_PRIORITY_OPTIONS,
  ORDER_STATUS_OPTIONS,
} from '@/constants/production';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { ProductionOutletContext } from '@/layouts/ProductionLayout';
import {
  createManualProductionOrder,
  fetchProductionOrders,
  getSharedReferences,
} from '@/services/production';
import type {
  ProductionOrder,
  SharedProductReference,
  SharedSalesOrderReference,
} from '@/types';
import {
  computeRemainingQty,
  formatNumber,
  formatShortDate,
  getTodayIsoDate,
} from '@/utils/formatters';

const manualOrderSchema = z
  .object({
    salesOrderRef: z.string().min(1, 'Select a confirmed Sales Order reference'),
    productCode: z.string().min(1, 'Select a product reference'),
    targetQty: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .positive('Target quantity must be greater than zero'),
    startDate: z.string().min(1, 'Start date is required'),
    dueDate: z.string().min(1, 'Due date is required'),
    priority: z.enum(['High', 'Normal', 'Low']),
    assignedSupervisor: z.string().min(2, 'Supervisor name is required'),
    notes: z.string().optional(),
  })
  .refine((vals) => vals.dueDate >= vals.startDate, {
    message: 'Due date cannot be earlier than start date',
    path: ['dueDate'],
  });

type ManualOrderFormValues = z.infer<typeof manualOrderSchema>;
type SortField = 'orderNumber' | 'productName' | 'targetQty' | 'dueDate';

export function ProductionOrdersPage() {
  const { searchQuery: headerSearch } = useOutletContext<ProductionOutletContext>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [products, setProducts] = useState<SharedProductReference[]>([]);
  const [salesOrders, setSalesOrders] = useState<SharedSalesOrderReference[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(
    searchParams.get('status') || 'ALL',
  );
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [originFilter, setOriginFilter] = useState('ALL');
  const [sortField, setSortField] = useState<SortField>('dueDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [orderList, refs] = await Promise.all([
        fetchProductionOrders(),
        getSharedReferences(),
      ]);
      setOrders(orderList);
      setProducts(refs.products);
      setSalesOrders(refs.salesOrders);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to load production orders.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    if (paramStatus) {
      setStatusFilter(paramStatus);
    }
  }, [searchParams]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ManualOrderFormValues>({
    resolver: zodResolver(manualOrderSchema),
    defaultValues: {
      salesOrderRef: '',
      productCode: '',
      targetQty: 100,
      startDate: getTodayIsoDate(),
      dueDate: getTodayIsoDate(),
      priority: 'Normal',
      assignedSupervisor: 'Meera Kulkarni',
      notes: '',
    },
  });

  const watchedProductCode = watch('productCode');
  const watchedSalesOrder = watch('salesOrderRef');

  const selectedProductRef = useMemo(
    () => products.find((p) => p.productCode === watchedProductCode),
    [products, watchedProductCode],
  );

  useEffect(() => {
    if (!watchedSalesOrder) return;
    const so = salesOrders.find((s) => s.salesOrderRef === watchedSalesOrder);
    if (so) {
      setValue('productCode', so.productCode);
      setValue('targetQty', so.orderedQty);
      setValue('dueDate', so.promisedDate);
    }
  }, [watchedSalesOrder, salesOrders, setValue]);

  const combinedSearch = (localSearch || headerSearch).trim().toLowerCase();
  const hasActiveFilters =
    Boolean(combinedSearch) ||
    statusFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    originFilter !== 'ALL';

  const resetAllFilters = () => {
    setLocalSearch('');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setOriginFilter('ALL');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const filteredAndSorted = useMemo(() => {
    const filtered = orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && o.priority !== priorityFilter) return false;
      if (originFilter !== 'ALL' && o.origin !== originFilter) return false;
      if (!combinedSearch) return true;
      return (
        o.orderNumber.toLowerCase().includes(combinedSearch) ||
        o.salesOrderRef.toLowerCase().includes(combinedSearch) ||
        o.productCode.toLowerCase().includes(combinedSearch) ||
        o.productName.toLowerCase().includes(combinedSearch) ||
        o.customerName.toLowerCase().includes(combinedSearch)
      );
    });

    return [...filtered].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'targetQty') return (a.targetQty - b.targetQty) * mul;
      return String(a[sortField]).localeCompare(String(b[sortField])) * mul;
    });
  }, [
    orders,
    statusFilter,
    priorityFilter,
    originFilter,
    combinedSearch,
    sortField,
    sortDir,
  ]);

  const pagedOrders = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, page]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const onSubmitManualOrder = async (values: ManualOrderFormValues) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const created = await createManualProductionOrder(values, user.name);
      setOrders((prev) => [created, ...prev]);
      setCreateOpen(false);
      reset();
      showToast({
        tone: 'success',
        title: `Manual Order ${created.orderNumber} Released`,
        description:
          'Created in session mock store. Tagged as Manual (Pre-Planning) until Planning integration is live.',
      });
    } catch (err) {
      showToast({
        tone: 'error',
        title: 'Unable to Create Order',
        description:
          err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const canCreateManual = hasPermission('orders:create_manual');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Production Orders"
        description="View Planning-released orders and manage controlled temporary manual orders linked to Sales & CRM and approved BOMs."
        actions={
          canCreateManual && (
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setCreateOpen(true)}
            >
              Create Manual Order
            </Button>
          )
        }
      />

      <MockModeNotice contextNote="Showing Planning-released and temporary manual orders from session storage. Sales Order & Product/BOM references are read-only from shared ERP masters." />

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <Input
              label="Search Orders"
              placeholder="Order #, Sales Order, Product Code or Name..."
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <Select
            label="Production Status"
            value={statusFilter}
            onChange={(e) => {
              const val = e.target.value;
              setStatusFilter(val);
              setPage(1);
              if (val === 'ALL') {
                searchParams.delete('status');
              } else {
                searchParams.set('status', val);
              }
              setSearchParams(searchParams, { replace: true });
            }}
            options={[
              { value: 'ALL', label: 'All Statuses' },
              ...ORDER_STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
            ]}
          />
          <Select
            label="Priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'All Priorities' },
              ...ORDER_PRIORITY_OPTIONS.map((p) => ({ value: p, label: p })),
            ]}
          />
          <Select
            label="Order Source"
            value={originFilter}
            onChange={(e) => {
              setOriginFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'Planning & Manual' },
              ...ORDER_ORIGIN_OPTIONS.map((o) => ({
                value: o,
                label:
                  o === 'Planning'
                    ? 'Planning-Released'
                    : 'Manual (Pre-Planning)',
              })),
            ]}
          />
        </div>
        {hasActiveFilters && (
          <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
            <span className="text-text-secondary">
              Showing <strong className="text-primary-navy">{filteredAndSorted.length}</strong> matching order(s)
            </span>
            <Button variant="ghost" size="sm" onClick={resetAllFilters}>
              Clear All Filters
            </Button>
          </div>
        )}
      </Card>

      {loadError ? (
        <ErrorState message={loadError} onRetry={loadOrders} />
      ) : (
      <Card noPadding>
        {loading ? (
          <div className="p-8 text-center text-sm text-text-secondary">
            Loading production orders...
          </div>
        ) : filteredAndSorted.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ClipboardList className="h-6 w-6" />}
              title="No matching production orders"
              description="Clear or adjust your search and filter criteria to view production orders."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setLocalSearch('');
                    setStatusFilter('ALL');
                    setPriorityFilter('ALL');
                    setOriginFilter('ALL');
                    setSearchParams({}, { replace: true });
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
              <table className="w-full min-w-[1160px] text-left text-xs">
                <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('orderNumber')}
                        className="inline-flex items-center gap-1 hover:text-primary-navy cursor-pointer"
                      >
                        <span>Production Order #</span>
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-3 py-3">Source Sales Order</th>
                    <th className="px-3 py-3">Product Code</th>
                    <th className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('productName')}
                        className="inline-flex items-center gap-1 hover:text-primary-navy cursor-pointer"
                      >
                        <span>Product Name</span>
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('targetQty')}
                        className="inline-flex items-center gap-1 hover:text-primary-navy cursor-pointer"
                      >
                        <span>Target</span>
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right">Produced</th>
                    <th className="px-3 py-3 text-right">Accepted</th>
                    <th className="px-3 py-3 text-right">Rejected</th>
                    <th className="px-3 py-3 text-right">Remaining</th>
                    <th className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('dueDate')}
                        className="inline-flex items-center gap-1 hover:text-primary-navy cursor-pointer"
                      >
                        <span>Due Date</span>
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-3 py-3">Priority</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {pagedOrders.map((order) => {
                    const remaining = computeRemainingQty(
                      order.targetQty,
                      order.producedQty,
                    );
                    return (
                      <tr
                        key={order.id}
                        className="transition-colors hover:bg-surface-muted/60"
                      >
                        <td className="px-4 py-3 align-top">
                          <Link
                            to={`/orders/${order.id}`}
                            className="font-semibold text-primary-navy hover:text-brand-teal"
                          >
                            {order.orderNumber}
                          </Link>
                          <div className="mt-1">
                            <StatusBadge status={order.origin} />
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <p className="font-medium text-text-primary">
                            {order.salesOrderRef}
                          </p>
                          <p className="text-[11px] text-text-secondary truncate max-w-[140px]">
                            {order.customerName}
                          </p>
                        </td>
                        <td className="px-3 py-3 align-top font-mono text-[11px] text-text-primary">
                          {order.productCode}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <p className="font-medium text-text-primary">
                            {order.productName}
                          </p>
                          <p className="text-[11px] text-text-secondary">
                            {order.approvedBomRef} ({order.bomRevision})
                          </p>
                        </td>
                        <td className="px-3 py-3 align-top text-right font-semibold text-primary-navy">
                          {formatNumber(order.targetQty)}
                        </td>
                        <td className="px-3 py-3 align-top text-right font-medium text-text-primary">
                          {formatNumber(order.producedQty)}
                        </td>
                        <td className="px-3 py-3 align-top text-right font-medium text-[#15803D]">
                          {formatNumber(order.acceptedQty)}
                        </td>
                        <td className="px-3 py-3 align-top text-right font-medium text-[#B91C1C]">
                          {formatNumber(order.rejectedQty)}
                        </td>
                        <td className="px-3 py-3 align-top text-right font-semibold text-deep-teal">
                          {formatNumber(remaining)}
                        </td>
                        <td className="px-3 py-3 align-top whitespace-nowrap text-text-secondary">
                          {formatShortDate(order.dueDate)}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <StatusBadge status={order.priority} />
                        </td>
                        <td className="px-3 py-3 align-top">
                          <StatusBadge status={order.status} />
                        </td>
                        <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link to={`/orders/${order.id}`}>
                              <Button
                                size="sm"
                                variant="outline"
                                leftIcon={<Eye className="h-3.5 w-3.5" />}
                              >
                                Details
                              </Button>
                            </Link>
                            {order.status !== 'Completed' && (
                              <Link to={`/execution?orderId=${order.id}`}>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  leftIcon={<PlayCircle className="h-3.5 w-3.5" />}
                                >
                                  Execute
                                </Button>
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              page={page}
              pageSize={pageSize}
              totalItems={filteredAndSorted.length}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Temporary Manual Production Order"
        subtitle="Controlled fallback until the Production Planning module is active. Tagged distinctly as Manual."
        maxWidthClass="max-w-2xl"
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
              form="manual-order-form"
              disabled={submitting}
            >
              {submitting ? 'Releasing Order...' : 'Release Manual Order'}
            </Button>
          </>
        }
      >
        <form
          id="manual-order-form"
          onSubmit={handleSubmit(onSubmitManualOrder)}
          className="space-y-4"
        >
          <div className="rounded-lg border border-light-aqua bg-light-aqua-soft p-3 text-xs text-deep-teal">
            <strong className="text-primary-navy">ERP Boundary Note:</strong>{' '}
            Select from confirmed Sales &amp; CRM orders and shared ERP
            Product/BOM masters. Approved BOM revision is read-only.
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Confirmed Sales Order (Sales & CRM)"
              placeholderOption="Select Sales Order..."
              required
              options={salesOrders.map((so) => ({
                value: so.salesOrderRef,
                label: `${so.salesOrderRef} — ${so.customerName}`,
              }))}
              error={errors.salesOrderRef?.message}
              {...register('salesOrderRef')}
            />
            <Select
              label="Product Reference (Shared Master)"
              placeholderOption="Select Product..."
              required
              options={products.map((p) => ({
                value: p.productCode,
                label: `${p.productCode} — ${p.productName}`,
              }))}
              error={errors.productCode?.message}
              {...register('productCode')}
            />
          </div>

          {selectedProductRef && (
            <div className="rounded-lg border border-border-subtle bg-surface-muted p-3 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-primary-navy">
                  Approved BOM: {selectedProductRef.approvedBomRef} (
                  {selectedProductRef.bomRevision})
                </span>
                <Badge tone="navy">Read-Only BOM Reference</Badge>
              </div>
              <p className="text-text-secondary">
                {selectedProductRef.specifications}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Target Quantity"
              type="number"
              min={1}
              step={1}
              error={errors.targetQty?.message}
              {...register('targetQty')}
            />
            <Select
              label="Priority"
              options={ORDER_PRIORITY_OPTIONS.map((p) => ({
                value: p,
                label: p,
              }))}
              error={errors.priority?.message}
              {...register('priority')}
            />
            <Input
              label="Assigned Supervisor"
              error={errors.assignedSupervisor?.message}
              {...register('assignedSupervisor')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Start Date"
              type="date"
              error={errors.startDate?.message}
              {...register('startDate')}
            />
            <Input
              label="Due Date"
              type="date"
              error={errors.dueDate?.message}
              {...register('dueDate')}
            />
          </div>

          <Textarea
            label="Release Remarks / Justification"
            placeholder="Reason for manual release prior to Planning module integration..."
            {...register('notes')}
          />
        </form>
      </Modal>
    </div>
  );
}
