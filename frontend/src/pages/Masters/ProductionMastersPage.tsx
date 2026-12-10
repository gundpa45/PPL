import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Database,
  Edit2,
  Eye,
  Layers,
  Plus,
  Power,
  Search,
  Trash2,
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
import { MASTER_STATUS_OPTIONS } from '@/constants/production';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  fetchAllProductionMasters,
  saveDefectReasonMaster,
  saveDowntimeReasonMaster,
  saveOperationMaster,
  saveQualityParameterMaster,
  saveRoutingMaster,
  saveWorkCentreMaster,
  toggleMasterStatus,
} from '@/services/production';
import type {
  DefectReasonMaster,
  DowntimeReasonMaster,
  MasterStatus,
  OperationMaster,
  QualityParameterMaster,
  RoutingMaster,
  RoutingStep,
  SharedProductReference,
  WorkCentreMaster,
} from '@/types';

type MasterTab =
  | 'operations'
  | 'routings'
  | 'work-centres'
  | 'quality-parameters'
  | 'defect-reasons'
  | 'downtime-reasons';

const VALID_TABS: MasterTab[] = [
  'operations',
  'routings',
  'work-centres',
  'quality-parameters',
  'defect-reasons',
  'downtime-reasons',
];

export function ProductionMastersPage() {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const activeTab: MasterTab = VALID_TABS.includes(section as MasterTab)
    ? (section as MasterTab)
    : 'operations';

  const [operations, setOperations] = useState<OperationMaster[]>([]);
  const [workCentres, setWorkCentres] = useState<WorkCentreMaster[]>([]);
  const [routings, setRoutings] = useState<RoutingMaster[]>([]);
  const [qualityParams, setQualityParams] = useState<QualityParameterMaster[]>(
    [],
  );
  const [defectReasons, setDefectReasons] = useState<DefectReasonMaster[]>([]);
  const [downtimeReasons, setDowntimeReasons] = useState<DowntimeReasonMaster[]>(
    [],
  );
  const [sharedProducts, setSharedProducts] = useState<SharedProductReference[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [pendingToggle, setPendingToggle] = useState<{
    masterType:
      | 'operations'
      | 'workCentres'
      | 'routings'
      | 'qualityParameters'
      | 'defectReasons'
      | 'downtimeReasons';
    id: string;
    name: string;
    currentStatus: MasterStatus;
  } | null>(null);

  // Detail modal
  const [detailTitle, setDetailTitle] = useState('');
  const [detailRows, setDetailRows] = useState<
    Array<{ label: string; value: string }>
  >([]);
  const [detailOpen, setDetailOpen] = useState(false);

  // Create/Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<MasterStatus>('Active');
  // Extra fields by master type
  const [location, setLocation] = useState('');
  const [applicableTo, setApplicableTo] = useState('');
  const [inspectionCriteria, setInspectionCriteria] = useState('');
  const [acceptanceCriteria, setAcceptanceCriteria] = useState('');
  const [downtimeCategory, setDowntimeCategory] = useState<
    'Downtime' | 'Production Status' | 'Hold'
  >('Downtime');
  const [routingProductCode, setRoutingProductCode] = useState('');
  const [routingSteps, setRoutingSteps] = useState<RoutingStep[]>([]);
  const [stepOpCode, setStepOpCode] = useState('');
  const [stepWcCode, setStepWcCode] = useState('');

  const canManage = hasPermission('masters:manage');

  const loadMasters = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchAllProductionMasters();
      setOperations(data.operations);
      setWorkCentres(data.workCentres);
      setRoutings(data.routings);
      setQualityParams(data.qualityParameters);
      setDefectReasons(data.defectReasons);
      setDowntimeReasons(data.downtimeReasons);
      setSharedProducts(data.sharedProducts);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load production masters.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  const handleTabChange = (nextTab: MasterTab) => {
    setSearchTerm('');
    setStatusFilter('ALL');
    navigate(`/masters/${nextTab}`);
  };

  const openCreateModal = () => {
    setEditId(undefined);
    setCode('');
    setName('');
    setDescription('');
    setStatus('Active');
    setLocation('');
    setApplicableTo('');
    setInspectionCriteria('');
    setAcceptanceCriteria('');
    setDowntimeCategory('Downtime');
    setRoutingProductCode(sharedProducts[0]?.productCode ?? '');
    setRoutingSteps([]);
    setStepOpCode(operations[0]?.code ?? '');
    setStepWcCode(workCentres[0]?.code ?? '');
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEditOperation = (item: OperationMaster) => {
    setEditId(item.id);
    setCode(item.code);
    setName(item.name);
    setDescription(item.description);
    setStatus(item.status);
    setEditorOpen(true);
  };

  const openEditWorkCentre = (item: WorkCentreMaster) => {
    setEditId(item.id);
    setCode(item.code);
    setName(item.name);
    setLocation(item.location);
    setDescription(item.description);
    setStatus(item.status);
    setEditorOpen(true);
  };

  const openEditRouting = (item: RoutingMaster) => {
    setEditId(item.id);
    setCode(item.code);
    setName(item.name);
    setRoutingProductCode(item.productCode);
    setRoutingSteps([...item.steps]);
    setStatus(item.status);
    setStepOpCode(operations[0]?.code ?? '');
    setStepWcCode(workCentres[0]?.code ?? '');
    setEditorOpen(true);
  };

  const openEditQualityParam = (item: QualityParameterMaster) => {
    setEditId(item.id);
    setCode(item.code);
    setName(item.name);
    setApplicableTo(item.applicableTo);
    setInspectionCriteria(item.inspectionCriteria);
    setAcceptanceCriteria(item.acceptanceCriteria);
    setStatus(item.status);
    setEditorOpen(true);
  };

  const openEditDefect = (item: DefectReasonMaster) => {
    setEditId(item.id);
    setCode(item.code);
    setName(item.name);
    setDescription(item.description);
    setStatus(item.status);
    setEditorOpen(true);
  };

  const openEditDowntime = (item: DowntimeReasonMaster) => {
    setEditId(item.id);
    setCode(item.code);
    setName(item.name);
    setDowntimeCategory(item.category);
    setDescription(item.description);
    setStatus(item.status);
    setEditorOpen(true);
  };

  const handleAddRoutingStep = () => {
    const op = operations.find((o) => o.code === stepOpCode);
    const wc = workCentres.find((w) => w.code === stepWcCode);
    if (!op || !wc) return;
    setRoutingSteps((prev) => [
      ...prev,
      {
        sequence: (prev.length + 1) * 10,
        operationCode: op.code,
        operationName: op.name,
        workCentreCode: wc.code,
        workCentreName: wc.name,
      },
    ]);
  };

  const handleMoveStep = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= routingSteps.length) return;
    const copy = [...routingSteps];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    setRoutingSteps(
      copy.map((step, i) => ({ ...step, sequence: (i + 1) * 10 })),
    );
  };

  const handleRemoveStep = (index: number) => {
    setRoutingSteps((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((step, i) => ({ ...step, sequence: (i + 1) * 10 })),
    );
  };

  const handleSaveMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!code.trim() || !name.trim()) {
      setEditorError('Code and Name are required.');
      return;
    }
    if (activeTab === 'routings' && routingSteps.length === 0) {
      setEditorError('Add at least one operation step to this routing.');
      return;
    }
    setEditorError(null);
    setSubmitting(true);
    try {
      if (activeTab === 'operations') {
        await saveOperationMaster({ id: editId, code, name, description, status });
      } else if (activeTab === 'work-centres') {
        await saveWorkCentreMaster({
          id: editId,
          code,
          name,
          location,
          description,
          status,
        });
      } else if (activeTab === 'routings') {
        const prod = sharedProducts.find(
          (p) => p.productCode === routingProductCode,
        );
        await saveRoutingMaster({
          id: editId,
          code,
          name,
          productCode: routingProductCode,
          productName: prod?.productName ?? routingProductCode,
          steps: routingSteps,
          status,
        });
      } else if (activeTab === 'quality-parameters') {
        await saveQualityParameterMaster({
          id: editId,
          code,
          name,
          applicableTo,
          inspectionCriteria,
          acceptanceCriteria,
          status,
        });
      } else if (activeTab === 'defect-reasons') {
        await saveDefectReasonMaster({
          id: editId,
          code,
          name,
          description,
          status,
        });
      } else if (activeTab === 'downtime-reasons') {
        await saveDowntimeReasonMaster({
          id: editId,
          code,
          name,
          category: downtimeCategory,
          description,
          status,
        });
      }

      setEditorOpen(false);
      showToast({
        tone: 'success',
        title: editId ? 'Master Record Updated' : 'Master Record Created',
        description: `${code} — ${name} saved in session master store.`,
      });
      await loadMasters();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Validation failed.';
      setEditorError(msg);
      showToast({
        tone: 'error',
        title: 'Save Failed',
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const requestToggle = (
    masterType:
      | 'operations'
      | 'workCentres'
      | 'routings'
      | 'qualityParameters'
      | 'defectReasons'
      | 'downtimeReasons',
    id: string,
    itemName: string,
    currentStatus: MasterStatus,
  ) => {
    setPendingToggle({ masterType, id, name: itemName, currentStatus });
  };

  const confirmToggle = async () => {
    if (!pendingToggle || submitting) return;
    setSubmitting(true);
    try {
      const next: MasterStatus =
        pendingToggle.currentStatus === 'Active' ? 'Inactive' : 'Active';
      await toggleMasterStatus(pendingToggle.masterType, pendingToggle.id, next);
      showToast({
        tone: 'info',
        title: `${pendingToggle.name} set to ${next}`,
      });
      setPendingToggle(null);
      await loadMasters();
    } finally {
      setSubmitting(false);
    }
  };

  const tabs: TabOption<MasterTab>[] = [
    { id: 'operations', label: 'Operation Master', count: operations.length },
    { id: 'routings', label: 'Routing / Process', count: routings.length },
    { id: 'work-centres', label: 'Work Centres', count: workCentres.length },
    {
      id: 'quality-parameters',
      label: 'Quality Parameters',
      count: qualityParams.length,
    },
    {
      id: 'defect-reasons',
      label: 'Defect / Rejection Reasons',
      count: defectReasons.length,
    },
    {
      id: 'downtime-reasons',
      label: 'Status & Downtime Reasons',
      count: downtimeReasons.length,
    },
  ];

  const filterList = <
    T extends { code: string; name: string; status: MasterStatus },
  >(
    list: T[],
  ): T[] => {
    const q = searchTerm.trim().toLowerCase();
    return list.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      if (loadError) {
    return <ErrorState message={loadError} onRetry={loadMasters} />;
  }

  return (
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q)
      );
    });
  };

  const filteredOps = useMemo(
    () => filterList(operations),
    [operations, searchTerm, statusFilter],
  );
  const filteredWcs = useMemo(
    () => filterList(workCentres),
    [workCentres, searchTerm, statusFilter],
  );
  const filteredRoutings = useMemo(
    () => filterList(routings),
    [routings, searchTerm, statusFilter],
  );
  const filteredQuality = useMemo(
    () => filterList(qualityParams),
    [qualityParams, searchTerm, statusFilter],
  );
  const filteredDefects = useMemo(
    () => filterList(defectReasons),
    [defectReasons, searchTerm, statusFilter],
  );
  const filteredDowntime = useMemo(
    () => filterList(downtimeReasons),
    [downtimeReasons, searchTerm, statusFilter],
  );

  const openDetail = (
    title: string,
    rows: Array<{ label: string; value: string }>,
  ) => {
    setDetailTitle(title);
    setDetailRows(rows);
    setDetailOpen(true);
  };

  if (loadError) {
    return <ErrorState message={loadError} onRetry={loadMasters} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Production Masters"
        description="Maintain Production-owned operations, routings, work centres, quality parameters, defect codes, and downtime reasons."
        actions={
          canManage ? (
            <Button
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreateModal}
            >
              Add Master Record
            </Button>
          ) : (
            <Badge tone="neutral">Read-Only for {user.roleLabel}</Badge>
          )
        }
      />

      <MockModeNotice contextNote="Production Masters updates persist in session storage and immediately populate dropdowns in Execution, Quality, and Issues." />

      {/* Shared Master Ownership Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-border-subtle bg-surface p-4 text-xs text-text-secondary">
        <Layers className="mt-0.5 h-4 w-4 shrink-0 text-deep-teal" />
        <div>
          <p className="font-semibold text-primary-navy">
            Master Ownership Boundaries Respected
          </p>
          <p className="mt-0.5">
            Product Master, Approved BOM (read-only), UOM, Material/Inventory/Vendor
            Masters (SCM), and Shifts/Attendance (WPMS) are consumed from their
            owning ERP modules and are never duplicated here.
          </p>
        </div>
      </div>

      <Tabs tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Search Master Records"
              placeholder="Search by code or name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <Select
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Statuses' },
              ...MASTER_STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
            ]}
          />
        </div>
      </Card>

      <Card noPadding>
        {loading ? (
          <div className="p-8 text-center text-sm text-text-secondary">
            Loading master data...
          </div>
        ) : (
          <div className="overflow-x-auto">
            {/* A. Operation Master */}
            {activeTab === 'operations' &&
              (filteredOps.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Database className="h-6 w-6" />}
                    title="No operations found"
                    description="Adjust search filters or add a new Operation Master."
                  />
                </div>
              ) : (
                <table className="w-full min-w-[700px] text-left text-xs">
                  <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                    <tr>
                      <th className="px-4 py-3">Operation Code</th>
                      <th className="px-3 py-3">Operation Name</th>
                      <th className="px-3 py-3">Description</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredOps.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-muted/50">
                        <td className="px-4 py-3 font-mono font-semibold text-primary-navy">
                          {item.code}
                        </td>
                        <td className="px-3 py-3 font-semibold text-text-primary">
                          {item.name}
                        </td>
                        <td className="px-3 py-3 text-text-secondary">
                          {item.description}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() =>
                              openDetail(item.name, [
                                { label: 'Operation Code', value: item.code },
                                { label: 'Operation Name', value: item.name },
                                { label: 'Description', value: item.description },
                                { label: 'Status', value: item.status },
                              ])
                            }
                          >
                            View
                          </Button>
                          {canManage && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                                onClick={() => openEditOperation(item)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                leftIcon={<Power className="h-3.5 w-3.5" />}
                                onClick={() =>
                                  requestToggle(
                                    'operations',
                                    item.id,
                                    item.name,
                                    item.status,
                                  )
                                }
                              >
                                {item.status === 'Active'
                                  ? 'Deactivate'
                                  : 'Activate'}
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}

            {/* B. Routing / Process Master */}
            {activeTab === 'routings' &&
              (filteredRoutings.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Database className="h-6 w-6" />}
                    title="No routings found"
                    description="Create a Routing / Process Master linking product operations and work centres."
                  />
                </div>
              ) : (
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                    <tr>
                      <th className="px-4 py-3">Routing Code</th>
                      <th className="px-3 py-3">Product Reference</th>
                      <th className="px-3 py-3">Routing Name</th>
                      <th className="px-3 py-3">Ordered Sequence</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredRoutings.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-muted/50">
                        <td className="px-4 py-3 font-mono font-semibold text-primary-navy">
                          {item.code}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-medium text-text-primary">
                            {item.productName}
                          </p>
                          <p className="font-mono text-[11px] text-text-secondary">
                            {item.productCode}
                          </p>
                        </td>
                        <td className="px-3 py-3 font-semibold text-primary-navy">
                          {item.name}
                        </td>
                        <td className="px-3 py-3 space-y-1">
                          {item.steps.map((s) => (
                            <div
                              key={s.sequence}
                              className="text-[11px] text-text-secondary"
                            >
                              <strong className="text-primary-navy">
                                {s.sequence}.
                              </strong>{' '}
                              {s.operationName} ({s.workCentreCode})
                            </div>
                          ))}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() =>
                              openDetail(item.name, [
                                { label: 'Routing Code', value: item.code },
                                {
                                  label: 'Product',
                                  value: `${item.productCode} — ${item.productName}`,
                                },
                                {
                                  label: 'Operations',
                                  value: item.steps
                                    .map(
                                      (s) =>
                                        `${s.sequence}: ${s.operationName} @ ${s.workCentreName}`,
                                    )
                                    .join(' | '),
                                },
                                { label: 'Status', value: item.status },
                              ])
                            }
                          >
                            View
                          </Button>
                          {canManage && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                                onClick={() => openEditRouting(item)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  requestToggle(
                                    'routings',
                                    item.id,
                                    item.name,
                                    item.status,
                                  )
                                }
                              >
                                {item.status === 'Active'
                                  ? 'Deactivate'
                                  : 'Activate'}
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}

            {/* C. Work Centre Master */}
            {activeTab === 'work-centres' &&
              (filteredWcs.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Database className="h-6 w-6" />}
                    title="No work centres found"
                    description="Adjust search filters or add a Work Centre Master."
                  />
                </div>
              ) : (
                <table className="w-full min-w-[740px] text-left text-xs">
                  <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                    <tr>
                      <th className="px-4 py-3">Work Centre Code</th>
                      <th className="px-3 py-3">Work Centre Name</th>
                      <th className="px-3 py-3">Location</th>
                      <th className="px-3 py-3">Description</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredWcs.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-muted/50">
                        <td className="px-4 py-3 font-mono font-semibold text-primary-navy">
                          {item.code}
                        </td>
                        <td className="px-3 py-3 font-semibold text-text-primary">
                          {item.name}
                        </td>
                        <td className="px-3 py-3 text-deep-teal font-medium">
                          {item.location}
                        </td>
                        <td className="px-3 py-3 text-text-secondary">
                          {item.description}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() =>
                              openDetail(item.name, [
                                { label: 'Work Centre Code', value: item.code },
                                { label: 'Work Centre Name', value: item.name },
                                { label: 'Location', value: item.location },
                                { label: 'Description', value: item.description },
                                { label: 'Status', value: item.status },
                              ])
                            }
                          >
                            View
                          </Button>
                          {canManage && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                                onClick={() => openEditWorkCentre(item)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  requestToggle(
                                    'workCentres',
                                    item.id,
                                    item.name,
                                    item.status,
                                  )
                                }
                              >
                                {item.status === 'Active'
                                  ? 'Deactivate'
                                  : 'Activate'}
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}

            {/* D. Quality Parameter Master */}
            {activeTab === 'quality-parameters' &&
              (filteredQuality.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Database className="h-6 w-6" />}
                    title="No quality parameters found"
                    description="Define inspection criteria and acceptance tolerances here."
                  />
                </div>
              ) : (
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                    <tr>
                      <th className="px-4 py-3">Parameter Code</th>
                      <th className="px-3 py-3">Parameter Name</th>
                      <th className="px-3 py-3">Applicable Product / Op</th>
                      <th className="px-3 py-3">Inspection Criteria</th>
                      <th className="px-3 py-3">Acceptance Criteria</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredQuality.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-muted/50">
                        <td className="px-4 py-3 font-mono font-semibold text-primary-navy">
                          {item.code}
                        </td>
                        <td className="px-3 py-3 font-semibold text-text-primary">
                          {item.name}
                        </td>
                        <td className="px-3 py-3 text-text-secondary">
                          {item.applicableTo}
                        </td>
                        <td className="px-3 py-3 text-text-secondary">
                          {item.inspectionCriteria}
                        </td>
                        <td className="px-3 py-3 font-medium text-deep-teal">
                          {item.acceptanceCriteria}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() =>
                              openDetail(item.name, [
                                { label: 'Parameter Code', value: item.code },
                                { label: 'Parameter Name', value: item.name },
                                { label: 'Applicable To', value: item.applicableTo },
                                {
                                  label: 'Inspection Criteria',
                                  value: item.inspectionCriteria,
                                },
                                {
                                  label: 'Acceptance Criteria',
                                  value: item.acceptanceCriteria,
                                },
                                { label: 'Status', value: item.status },
                              ])
                            }
                          >
                            View
                          </Button>
                          {canManage && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                                onClick={() => openEditQualityParam(item)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  requestToggle(
                                    'qualityParameters',
                                    item.id,
                                    item.name,
                                    item.status,
                                  )
                                }
                              >
                                {item.status === 'Active'
                                  ? 'Deactivate'
                                  : 'Activate'}
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}

            {/* E. Defect / Rejection Reason Master */}
            {activeTab === 'defect-reasons' &&
              (filteredDefects.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Database className="h-6 w-6" />}
                    title="No defect reasons found"
                    description="Add standardized defect and rejection codes."
                  />
                </div>
              ) : (
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                    <tr>
                      <th className="px-4 py-3">Reason Code</th>
                      <th className="px-3 py-3">Reason Name</th>
                      <th className="px-3 py-3">Description</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredDefects.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-muted/50">
                        <td className="px-4 py-3 font-mono font-semibold text-primary-navy">
                          {item.code}
                        </td>
                        <td className="px-3 py-3 font-semibold text-text-primary">
                          {item.name}
                        </td>
                        <td className="px-3 py-3 text-text-secondary">
                          {item.description}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() =>
                              openDetail(item.name, [
                                { label: 'Reason Code', value: item.code },
                                { label: 'Reason Name', value: item.name },
                                { label: 'Description', value: item.description },
                                { label: 'Status', value: item.status },
                              ])
                            }
                          >
                            View
                          </Button>
                          {canManage && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                                onClick={() => openEditDefect(item)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  requestToggle(
                                    'defectReasons',
                                    item.id,
                                    item.name,
                                    item.status,
                                  )
                                }
                              >
                                {item.status === 'Active'
                                  ? 'Deactivate'
                                  : 'Activate'}
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}

            {/* F. Status & Downtime Reason Master */}
            {activeTab === 'downtime-reasons' &&
              (filteredDowntime.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Database className="h-6 w-6" />}
                    title="No status or downtime reasons found"
                    description="Configure production pause, hold, and downtime codes."
                  />
                </div>
              ) : (
                <table className="w-full min-w-[740px] text-left text-xs">
                  <thead className="border-b border-border-subtle bg-surface-muted font-semibold text-text-secondary">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-3 py-3">Name</th>
                      <th className="px-3 py-3">Category</th>
                      <th className="px-3 py-3">Description</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredDowntime.map((item) => (
                      <tr key={item.id} className="hover:bg-surface-muted/50">
                        <td className="px-4 py-3 font-mono font-semibold text-primary-navy">
                          {item.code}
                        </td>
                        <td className="px-3 py-3 font-semibold text-text-primary">
                          {item.name}
                        </td>
                        <td className="px-3 py-3">
                          <Badge tone="navy">{item.category}</Badge>
                        </td>
                        <td className="px-3 py-3 text-text-secondary">
                          {item.description}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() =>
                              openDetail(item.name, [
                                { label: 'Code', value: item.code },
                                { label: 'Name', value: item.name },
                                { label: 'Category', value: item.category },
                                { label: 'Description', value: item.description },
                                { label: 'Status', value: item.status },
                              ])
                            }
                          >
                            View
                          </Button>
                          {canManage && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                                onClick={() => openEditDowntime(item)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  requestToggle(
                                    'downtimeReasons',
                                    item.id,
                                    item.name,
                                    item.status,
                                  )
                                }
                              >
                                {item.status === 'Active'
                                  ? 'Deactivate'
                                  : 'Activate'}
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
          </div>
        )}
      </Card>

      {/* Master Detail Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detailTitle}
        maxWidthClass="max-w-md"
        footer={
          <Button variant="primary" onClick={() => setDetailOpen(false)}>
            Close
          </Button>
        }
      >
        <dl className="space-y-3 text-xs">
          {detailRows.map((r) => (
            <div key={r.label}>
              <dt className="font-semibold text-primary-navy">{r.label}</dt>
              <dd className="mt-0.5 text-text-secondary">{r.value}</dd>
            </div>
          ))}
        </dl>
      </Modal>

      {/* Create / Edit Master Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editId ? 'Edit Master Record' : 'Create Master Record'}
        maxWidthClass={activeTab === 'routings' ? 'max-w-2xl' : 'max-w-lg'}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setEditorOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="master-editor-form"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Save Master Record'}
            </Button>
          </>
        }
      >
        <form
          id="master-editor-form"
          onSubmit={handleSaveMaster}
          noValidate
          className="space-y-4"
        >
          {editorError && (
            <div
              role="alert"
              className="rounded-lg border border-[#FECACA] bg-[#FEE2E2]/50 px-3 py-2 text-xs font-medium text-[#991B1B]"
            >
              {editorError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Code"
              placeholder="e.g. OP-WLD"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <Input
              label="Name"
              placeholder="Master record name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          {activeTab === 'work-centres' && (
            <Input
              label="Location"
              placeholder="e.g. Shop Floor · Bay F"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
          )}

          {activeTab === 'quality-parameters' && (
            <>
              <Input
                label="Applicable Product or Operation"
                value={applicableTo}
                onChange={(e) => setApplicableTo(e.target.value)}
                required
              />
              <Textarea
                label="Inspection Criteria"
                value={inspectionCriteria}
                onChange={(e) => setInspectionCriteria(e.target.value)}
                required
              />
              <Textarea
                label="Acceptance Criteria"
                value={acceptanceCriteria}
                onChange={(e) => setAcceptanceCriteria(e.target.value)}
                required
              />
            </>
          )}

          {activeTab === 'downtime-reasons' && (
            <Select
              label="Category"
              value={downtimeCategory}
              onChange={(e) =>
                setDowntimeCategory(
                  e.target.value as 'Downtime' | 'Production Status' | 'Hold',
                )
              }
              options={[
                { value: 'Downtime', label: 'Downtime' },
                { value: 'Hold', label: 'Hold' },
                { value: 'Production Status', label: 'Production Status' },
              ]}
            />
          )}

          {activeTab === 'routings' && (
            <div className="space-y-3 rounded-lg border border-border-subtle p-3">
              <Select
                label="Product Reference (Shared ERP Product Master)"
                value={routingProductCode}
                onChange={(e) => setRoutingProductCode(e.target.value)}
                options={sharedProducts.map((p) => ({
                  value: p.productCode,
                  label: `${p.productCode} — ${p.productName}`,
                }))}
              />

              <div className="space-y-2">
                <p className="text-xs font-semibold text-primary-navy">
                  Ordered Sequence of Operations
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Select
                    value={stepOpCode}
                    onChange={(e) => setStepOpCode(e.target.value)}
                    options={operations.map((o) => ({
                      value: o.code,
                      label: `${o.code} — ${o.name}`,
                    }))}
                  />
                  <Select
                    value={stepWcCode}
                    onChange={(e) => setStepWcCode(e.target.value)}
                    options={workCentres.map((w) => ({
                      value: w.code,
                      label: `${w.code} — ${w.name}`,
                    }))}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddRoutingStep}
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Add Step
                  </Button>
                </div>

                {routingSteps.length === 0 ? (
                  <p className="text-xs text-text-secondary">
                    Add at least one operation step to this routing.
                  </p>
                ) : (
                  <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
                    {routingSteps.map((step, idx) => (
                      <li
                        key={`${step.operationCode}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <span>
                          <strong className="text-primary-navy">
                            Seq {step.sequence}:
                          </strong>{' '}
                          {step.operationName} → {step.workCentreName}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveStep(idx, -1)}
                            disabled={idx === 0}
                            className="rounded p-1 text-text-secondary hover:bg-surface-muted disabled:opacity-40 cursor-pointer"
                            aria-label="Move step up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveStep(idx, 1)}
                            disabled={idx === routingSteps.length - 1}
                            className="rounded p-1 text-text-secondary hover:bg-surface-muted disabled:opacity-40 cursor-pointer"
                            aria-label="Move step down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveStep(idx)}
                            className="rounded p-1 text-[#B91C1C] hover:bg-[#FEE2E2]/40 cursor-pointer"
                            aria-label="Remove step"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab !== 'routings' && activeTab !== 'quality-parameters' && (
            <Textarea
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          )}

          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as MasterStatus)}
            options={MASTER_STATUS_OPTIONS.map((s) => ({
              value: s,
              label: s,
            }))}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        onCancel={() => setPendingToggle(null)}
        onConfirm={confirmToggle}
        isSubmitting={submitting}
        tone={pendingToggle?.currentStatus === 'Active' ? 'danger' : 'primary'}
        title={
          pendingToggle?.currentStatus === 'Active'
            ? 'Confirm Deactivate Master Record'
            : 'Confirm Activate Master Record'
        }
        confirmLabel={
          pendingToggle?.currentStatus === 'Active' ? 'Deactivate' : 'Activate'
        }
        message={
          pendingToggle ? (
            <p>
              Are you sure you want to{' '}
              <strong>
                {pendingToggle.currentStatus === 'Active'
                  ? 'deactivate'
                  : 'activate'}
              </strong>{' '}
              <strong>{pendingToggle.name}</strong>? Deactivated records are
              excluded from new selections in Execution, Quality, and Issues.
            </p>
          ) : null
        }
      />
    </div>
  );
}
