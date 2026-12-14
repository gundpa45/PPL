import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  ArrowUpDown,
  ClipboardCheck,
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
  Tabs,
  Textarea,
  type TabOption,
} from '@/components/common';
import {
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
  SalesOrderVerificationItem,
  SharedProductReference,
  SharedSalesOrderReference,
} from '@/types';
import {
  computeCompletionPercent,
  formatNumber,
  formatShortDate,
  getTodayIsoDate,
} from '@/utils/formatters';
import { SalesOrderVerificationPanel } from './SalesOrderVerificationPanel';

const manualOrderSchema = z
  .object({
    salesOrderRef: z.string().min(1, 'Select a customer Sales Order'),
    productCode: z.string().min(1, 'Select a product'),
    targetQty: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .positive('Quantity to make must be greater than zero'),
    startDate: z.string().min(1, 'Start date is required'),
    dueDate: z.string().min(1, 'Due date is required'),
    priority: z.enum(['High', 'Normal', 'Low']),
    assignedSupervisor: z.string().min(2, 'Person in-charge name is required'),
    notes: z.string().optional(),
  })
  .refine((vals) => vals.dueDate >= vals.startDate, {
    message: 'Due date cannot be earlier than start date',
    path: ['dueDate'],
  });

type ManualOrderFormValues = z.infer<typeof manualOrderSchema>;
type SortField = 'orderNumber' | 'productName' | 'targetQty' | 'dueDate';
type OrdersPageTab = 'orders' | 'verification';

export function ProductionOrdersPage() {
  const { searchQuery: headerSearch } = useOutletContext<ProductionOutletContext>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<OrdersPageTab>(
    searchParams.get('tab') === 'verification' ? 'verification' : 'orders',
  );
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [products, setProducts] = useState<SharedProductReference[]>([]);
  const [salesOrders, setSalesOrders] = useState<SharedSalesOrderReference[]>([]);
  const [verificationRefresh, setVerificationRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(
    searchParams.get('status') || 'ALL',
  );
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
        err instanceof Error ? err.message : 'Unable to load production orders.',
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
    const paramTab = searchParams.get('tab');
    if (paramTab === 'verification' || paramTab === 'orders') {
      setActiveTab(paramTab);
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
      targetQty: 25,
      startDate: getTodayIsoDate(),
      dueDate: getTodayIsoDate(),
      priority: 'Normal',
      assignedSupervisor: user.name,
      notes: '',
    },
  });

  const watchedProductCode = watch('productCode');
  const watchedSalesOrder = watch('salesOrderRef');

  const selectedProductRef = useMemo(
    () => products.find((p) => p.productCode === watchedProductCode),
    [products, watchedProductCode],
  );

  const selectedSalesOrderRef = useMemo(
    () => salesOrders.find((so) => so.salesOrderRef === watchedSalesOrder),
    [salesOrders, watchedSalesOrder],
  );

  const selectedSalesOrderUnverified = Boolean(
    selectedSalesOrderRef &&
      selectedSalesOrderRef.verificationStatus &&
      selectedSalesOrderRef.verificationStatus !== 'Verified',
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
  const hasActiveFilters = Boolean(combinedSearch) || statusFilter !== 'ALL';

  const resetAllFilters = () => {
    setLocalSearch('');
    setStatusFilter('ALL');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const filteredAndSorted = useMemo(() => {
    const filtered = orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (!combinedSearch) return true;
      return (
        o.orderNumber.toLowerCase().includes(combinedSearch) ||
        o.productName.toLowerCase().includes(combinedSearch) ||
        o.salesOrderRef.toLowerCase().includes(combinedSearch) ||
        o.customerName.toLowerCase().includes(combinedSearch)
      );
    });

    return [...filtered].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'targetQty') return (a.targetQty - b.targetQty) * mul;
      return String(a[sortField]).localeCompare(String(b[sortField])) * mul;
    });
  }, [orders, statusFilter, combinedSearch, sortField, sortDir]);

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
      setVerificationRefresh((n) => n + 1);
      await loadOrders();
      setCreateOpen(false);
      reset();
      showToast({
        tone: 'success',
        title: `Order ${created.orderNumber} Created`,
        description: 'Ready to review materials and start work.',
      });
    } catch (err) {
      showToast({
        tone: 'error',
        title: 'Unable to Create Order',
        description: err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTabChange = (nextTab: OrdersPageTab) => {
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'verification') {
      nextParams.set('tab', 'verification');
    } else {
      nextParams.delete('tab');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleReleaseFromSalesOrder = (item: SalesOrderVerificationItem) => {
    reset({
      salesOrderRef: item.salesOrderRef,
      productCode: item.productCode,
      targetQty: item.orderedQty,
      startDate: getTodayIsoDate(),
      dueDate: item.promisedDate,
      priority: 'Normal',
      assignedSupervisor: user.name,
      notes: `Released after Sales Order verification (${item.salesOrderRef}).`,
    });
    setCreateOpen(true);
  };

  const canCreateManual = hasPermission('orders:create_manual');
  const canVerifySalesOrders = hasPermission('orders:verify_sales');
  const pendingVerificationCount = useMemo(
    () =>
      salesOrders.filter(
        (so) =>
          so.verificationStatus === 'Pending Verification' ||
          so.verificationStatus === 'Clarification Requested',
      ).length,
    [salesOrders],
  );

  const pageTabs: TabOption<OrdersPageTab>[] = [
    {
      id: 'orders',
      label: 'Production Orders',
      count: orders.length,
      icon: <ClipboardList className="h-3.5 w-3.5" />,
    },
    {
      id: 'verification',
      label: 'Sales Order Verification',
      count: pendingVerificationCount,
      icon: <ClipboardCheck className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Production Orders"
        description="Verify incoming Confirmed Sales Orders from Sales & CRM and manage released manufacturing orders."
        actions={
          canCreateManual && (
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setCreateOpen(true)}
            >
              New Production Order
            </Button>
          )
        }
      />

      <MockModeNotice contextNote="Showing sample orders and Sales Order verification queue for this session." />

      <Tabs
        tabs={pageTabs}
        activeTab={activeTab}
        onChange={handleTabChange}
      />

      {activeTab === 'verification' ? (
        <SalesOrderVerificationPanel
          products={products}
          canVerify={canVerifySalesOrders}
          canCreateManual={canCreateManual}
          refreshSignal={verificationRefresh}
          onVerificationChanged={() => {
            void loadOrders();
          }}
          onReleaseFromSalesOrder={handleReleaseFromSalesOrder}
        />
      ) : (
        <>

      {/* Simple Search + Status Filter */}
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Search Orders"
              placeholder="Search by Order Number, Product Name, or Customer..."
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <Select
            label="Current Status"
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
        </div>
        {hasActiveFilters && (
          <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
            <span className="text-text-secondary">
              Showing{' '}
              <strong className="text-primary-navy">
                {filteredAndSorted.length}
              </strong>{' '}
              order(s)
            </span>
            <Button variant="ghost" size="sm" onClick={resetAllFilters}>
              Show All Orders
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
                description="Try clearing your search or status filter."
                action={
                  <Button variant="outline" onClick={resetAllFilters}>
                    Show All Orders
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-text-secondary">
                    <tr>
                      <th className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleSort('orderNumber')}
                          className="inline-flex items-center gap-1 hover:text-primary-navy cursor-pointer"
                        >
                          <span>Order Number</span>
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleSort('productName')}
                          className="inline-flex items-center gap-1 hover:text-primary-navy cursor-pointer"
                        >
                          <span>Product Name</span>
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort('targetQty')}
                          className="inline-flex items-center gap-1 hover:text-primary-navy cursor-pointer"
                        >
                          <span>Quantity to Make</span>
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5 text-right">Fully Completed Units</th>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleSort('dueDate')}
                          className="inline-flex items-center gap-1 hover:text-primary-navy cursor-pointer"
                        >
                          <span>Due Date</span>
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">Current Status</th>
                      <th className="px-5 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {pagedOrders.map((order) => {
                      const pct = computeCompletionPercent(
                        order.producedQty,
                        order.targetQty,
                      );
                      return (
                        <tr
                          key={order.id}
                          className="transition-colors hover:bg-surface-muted/60"
                        >
                          <td className="px-5 py-3.5 align-middle">
                            <Link
                              to={`/orders/${order.id}`}
                              className="font-semibold text-primary-navy hover:text-brand-teal"
                            >
                              {order.orderNumber}
                            </Link>
                            <p className="text-xs text-text-secondary">
                              {order.customerName}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 align-middle">
                            <p className="font-medium text-text-primary">
                              {order.productName}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 align-middle text-right font-semibold text-primary-navy">
                            {formatNumber(order.targetQty)}
                          </td>
                          <td className="px-4 py-3.5 align-middle text-right">
                            <span className="font-semibold text-deep-teal">
                              {formatNumber(order.producedQty)}
                            </span>
                            <span className="ml-1.5 text-xs text-text-secondary">
                              ({pct}%)
                            </span>
                          </td>
                          <td className="px-4 py-3.5 align-middle text-xs text-text-secondary whitespace-nowrap">
                            {formatShortDate(order.dueDate)}
                          </td>
                          <td className="px-4 py-3.5 align-middle">
                            <StatusBadge status={order.status} />
                          </td>
                          <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <Link to={`/orders/${order.id}`}>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                                >
                                  Open Order
                                </Button>
                              </Link>
                              {order.status !== 'Completed' && (
                                <Link to={`/execution?orderId=${order.id}`}>
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    leftIcon={
                                      <PlayCircle className="h-3.5 w-3.5" />
                                    }
                                  >
                                    Update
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
        </>
      )}

      {/* Controlled New Manual Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Production Order"
        subtitle="Select the customer Sales Order and product to release a manual production order."
        maxWidthClass="max-w-xl"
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
              disabled={submitting || selectedSalesOrderUnverified}
            >
              {submitting ? 'Creating...' : 'Create Order'}
            </Button>
          </>
        }
      >
        <form
          id="manual-order-form"
          onSubmit={handleSubmit(onSubmitManualOrder)}
          noValidate
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Customer Sales Order"
              placeholderOption="Select Verified Sales Order..."
              required
              options={salesOrders.map((so) => ({
                value: so.salesOrderRef,
                label: `${so.salesOrderRef} — ${so.customerName}${
                  so.verificationStatus ? ` (${so.verificationStatus})` : ''
                }`,
              }))}
              error={errors.salesOrderRef?.message}
              {...register('salesOrderRef')}
            />
            <Select
              label="Product to Make"
              placeholderOption="Select Product..."
              required
              options={products.map((p) => ({
                value: p.productCode,
                label: `${p.productName} (${p.productCode})`,
              }))}
              error={errors.productCode?.message}
              {...register('productCode')}
            />
          </div>

          {selectedSalesOrderUnverified && selectedSalesOrderRef && (
            <div className="flex flex-col gap-2 rounded-lg border border-[#FDE68A] bg-[#FEF3C7]/60 px-3.5 py-2.5 text-xs text-[#92400E] sm:flex-row sm:items-center sm:justify-between">
              <span>
                <strong>{selectedSalesOrderRef.salesOrderRef}</strong> has verification
                status <strong>{selectedSalesOrderRef.verificationStatus}</strong>. Verify
                it in the Sales Order Verification tab before releasing a production order.
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setCreateOpen(false);
                  handleTabChange('verification');
                }}
              >
                Verify Now
              </Button>
            </div>
          )}

          {selectedProductRef && (
            <div className="rounded-lg border border-border-subtle bg-surface-muted p-3 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-primary-navy">
                  Approved Material List: {selectedProductRef.approvedBomRef} (
                  {selectedProductRef.bomRevision})
                </span>
                <Badge tone="navy">Read-Only</Badge>
              </div>
              <p className="text-text-secondary">
                {selectedProductRef.specifications}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Quantity to Make"
              type="number"
              min={1}
              step={1}
              required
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
              label="Person In-charge"
              required
              error={errors.assignedSupervisor?.message}
              {...register('assignedSupervisor')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Start Date"
              type="date"
              required
              error={errors.startDate?.message}
              {...register('startDate')}
            />
            <Input
              label="Due Date"
              type="date"
              required
              error={errors.dueDate?.message}
              {...register('dueDate')}
            />
          </div>

          <Textarea
            label="Notes (Optional)"
            placeholder="Any special instructions for this order..."
            {...register('notes')}
          />
        </form>
      </Modal>
    </div>
  );
}
