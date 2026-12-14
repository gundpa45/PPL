import type {
  DOWNTIME_CATEGORIES,
  ERP_PERMISSIONS,
  ERP_ROLES,
  INSPECTION_STATUSES,
  ISSUE_CATEGORIES,
  ISSUE_IMPACTS,
  ISSUE_STATUSES,
  MASTER_STATUSES,
  MATERIAL_READINESS_STATES,
  OPERATION_STATUSES,
  ORDER_ORIGINS,
  ORDER_PRIORITIES,
  ORDER_STATUSES,
  REPORT_TYPES,
  REWORK_STATUSES,
  SALES_ORDER_VERIFICATION_STATUSES,
  SCM_RECEIPT_STATUSES,
} from "../config/constants.js";

export type ProductionRole = (typeof ERP_ROLES)[number];
export type ProductionPermission = (typeof ERP_PERMISSIONS)[number];

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type SalesOrderVerificationStatus = (typeof SALES_ORDER_VERIFICATION_STATUSES)[number];
export type OrderPriority = (typeof ORDER_PRIORITIES)[number];
export type OrderOrigin = (typeof ORDER_ORIGINS)[number];
export type MaterialReadinessState = (typeof MATERIAL_READINESS_STATES)[number];
export type OperationStatus = (typeof OPERATION_STATUSES)[number];
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];
export type IssueImpact = (typeof ISSUE_IMPACTS)[number];
export type InspectionStatus = (typeof INSPECTION_STATUSES)[number];
export type ReworkStatus = (typeof REWORK_STATUSES)[number];
export type ScmReceiptStatus = (typeof SCM_RECEIPT_STATUSES)[number];
export type MasterStatus = (typeof MASTER_STATUSES)[number];
export type DowntimeCategory = (typeof DOWNTIME_CATEGORIES)[number];
export type ReportType = (typeof REPORT_TYPES)[number];

export interface AuthenticatedUser {
  id: string;
  employeeCode: string | null;
  email: string;
  name: string;
  initials: string;
  role: ProductionRole;
  roleLabel: string;
  department: string;
  permissions: ProductionPermission[];
  createdAt: string;
}

export interface SharedProductReference {
  productCode: string;
  productName: string;
  uom: string;
  approvedBomRef: string;
  bomRevision: string;
  specifications: string;
}

export interface SharedSalesOrderReference {
  salesOrderRef: string;
  customerName: string;
  productCode: string;
  orderedQty: number;
  promisedDate: string;
  salesStatus?: string;
  verificationStatus?: SalesOrderVerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationRemarks?: string;
}

export interface SalesOrderBomFeasibilityLine {
  materialCode: string;
  materialName: string;
  uom: string;
  requiredQty: number;
  availableInScm: number;
  shortageQty: number;
}

export interface SalesOrderVerificationItem {
  salesOrderRef: string;
  customerName: string;
  productCode: string;
  productName: string;
  uom: string;
  approvedBomRef: string;
  bomRevision: string;
  specifications: string;
  orderedQty: number;
  promisedDate: string;
  salesStatus: string;
  sourceModule: string;
  sentToProductionAt: string;
  verificationStatus: SalesOrderVerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationRemarks?: string;
  hasActiveProduct: boolean;
  hasActiveRouting: boolean;
  materialFeasibility: MaterialReadinessState;
  allocatedProductionQty: number;
  linkedOrdersCount: number;
}

export interface SalesOrderVerificationLog {
  id: string;
  salesOrderRef: string;
  action: string;
  previousStatus?: string;
  newStatus: string;
  actorName: string;
  remarks: string;
  timestamp: string;
}

export interface SalesOrderVerificationSummary {
  salesOrderRef: string;
  salesStatus: string;
  verificationStatus: SalesOrderVerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationRemarks?: string;
}

export interface OrderMaterialItem {
  id: string;
  materialCode: string;
  materialName: string;
  uom: string;
  requiredQty: number;
  availableInScm: number;
  reservedQty: number;
  issuedQty: number;
  shortageQty: number;
  pendingRequestRef?: string;
  issueReference?: string;
}

export interface OrderOperation {
  id: string;
  orderId: string;
  sequence: number;
  operationCode: string;
  operationName: string;
  workCentreCode: string;
  workCentreName: string;
  targetQty: number;
  producedQty: number;
  status: OperationStatus;
  lastUpdatedAt: string;
  lastUpdatedBy: string;
  pauseReason?: string;
}

export interface OrderHistoryEvent {
  id: string;
  orderId: string;
  orderNumber: string;
  operationCode?: string;
  operationName?: string;
  action: string;
  previousStatus?: string;
  newStatus?: string;
  quantityUpdated?: number;
  updatedBy: string;
  timestamp: string;
  remarks: string;
}

export interface ProductionOrder {
  id: string;
  orderNumber: string;
  salesOrderRef: string;
  customerName: string;
  productCode: string;
  productName: string;
  uom: string;
  approvedBomRef: string;
  bomRevision: string;
  specifications: string;
  origin: OrderOrigin;
  targetQty: number;
  producedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  reworkQty: number;
  handedOverQty: number;
  startDate: string;
  dueDate: string;
  priority: OrderPriority;
  status: OrderStatus;
  materialReadiness: MaterialReadinessState;
  assignedSupervisor: string;
  notes?: string;
}

export interface QualityInspection {
  id: string;
  inspectionNumber: string;
  orderId: string;
  orderNumber: string;
  productCode: string;
  productName: string;
  operationCode: string;
  operationName: string;
  parameterSummary: string;
  inspectedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  reworkQty: number;
  defectCategory: string;
  remarks: string;
  inspector: string;
  inspectionDate: string;
  status: InspectionStatus;
  reworkStatus: ReworkStatus;
  reworkRemarks?: string;
  reinspectedBy?: string;
  reinspectionDate?: string;
}

export interface ProductionIssue {
  id: string;
  issueNumber: string;
  orderId: string;
  orderNumber: string;
  productCode: string;
  productName: string;
  operationCode: string;
  operationName: string;
  workCentreName: string;
  category: string;
  downtimeReason: string;
  description: string;
  reportedBy: string;
  reportedAt: string;
  impact: IssueImpact;
  assignedOwner: string;
  status: IssueStatus;
  resolutionRemarks?: string;
  resolvedAt?: string;
}

export interface FinishedGoodsHandover {
  id: string;
  handoverRef: string;
  orderId: string;
  orderNumber: string;
  productCode: string;
  productName: string;
  uom: string;
  acceptedQty: number;
  previouslyHandedOverQty: number;
  currentHandoverQty: number;
  handoverDate: string;
  submittedBy: string;
  scmReceiptStatus: ScmReceiptStatus;
  scmReceiptRef?: string;
  remarks: string;
}

export interface OperationMaster {
  id: string;
  code: string;
  name: string;
  description: string;
  status: MasterStatus;
}

export interface RoutingStep {
  sequence: number;
  operationCode: string;
  operationName: string;
  workCentreCode: string;
  workCentreName: string;
}

export interface RoutingMaster {
  id: string;
  code: string;
  productCode: string;
  productName: string;
  name: string;
  steps: RoutingStep[];
  status: MasterStatus;
}

export interface WorkCentreMaster {
  id: string;
  code: string;
  name: string;
  location: string;
  description: string;
  status: MasterStatus;
}

export interface QualityParameterMaster {
  id: string;
  code: string;
  name: string;
  applicableTo: string;
  inspectionCriteria: string;
  acceptanceCriteria: string;
  status: MasterStatus;
}

export interface DefectReasonMaster {
  id: string;
  code: string;
  name: string;
  description: string;
  status: MasterStatus;
}

export interface DowntimeReasonMaster {
  id: string;
  code: string;
  name: string;
  category: DowntimeCategory;
  description: string;
  status: MasterStatus;
}

export interface OutputTrendPoint {
  dateLabel: string;
  plannedUnits: number;
  actualUnits: number;
}

export interface ProductionAlert {
  id: string;
  title: string;
  description: string;
  sourceModule: "Production" | "SCM" | "Sales & CRM" | "Quality";
  severity: "critical" | "warning" | "info";
  timestamp: string;
  targetPath: string;
}

export interface ProductionKpiSummary {
  totalActiveOrders: number;
  ordersDueToday: number;
  overdueOrders: number;
  completedOrders: number;
  todaysProductionOutput: number;
  pendingQualityInspections: number;
  openProductionIssues: number;
}

export interface DashboardSnapshot {
  isMockMode: boolean;
  referenceDate: string;
  kpis: ProductionKpiSummary;
  statusBreakdown: Array<{ status: OrderStatus; count: number }>;
  outputTrend: OutputTrendPoint[];
  activeOrders: ProductionOrder[];
  attentionOrders: ProductionOrder[];
  upcomingDueOrders: ProductionOrder[];
  recentActivities: OrderHistoryEvent[];
  qualityAlerts: QualityInspection[];
  openIssues: ProductionIssue[];
  alerts: ProductionAlert[];
}
