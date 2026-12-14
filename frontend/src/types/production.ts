export type OrderStatus =
  | 'Active'
  | 'Pending'
  | 'Completed'
  | 'Delayed'
  | 'Paused';

export type OrderPriority = 'High' | 'Normal' | 'Low';
export type OrderOrigin = 'Planning' | 'Manual';

export type SalesOrderVerificationStatus =
  | 'Pending Verification'
  | 'Verified'
  | 'Clarification Requested'
  | 'Rejected';

export type OperationStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Paused'
  | 'Completed';

export type MaterialReadinessState = 'Ready' | 'Partial' | 'Shortage';

export type AlertSeverity = 'critical' | 'warning' | 'info';

export type IssueStatus = 'Open' | 'In Progress' | 'Resolved';
export type IssueImpact = 'Low' | 'Medium' | 'High' | 'Line Stoppage';

export type InspectionStatus =
  | 'Passed'
  | 'Partial Hold'
  | 'Rejected'
  | 'Reinspected';

export type ReworkStatus =
  | 'None'
  | 'Pending Rework'
  | 'In Rework'
  | 'Repair Completed'
  | 'Reinspected - Accepted'
  | 'Reinspected - Scrapped';

export type ScmReceiptStatus =
  | 'Pending SCM Receipt'
  | 'Partially Received'
  | 'Received by SCM';

export type MasterStatus = 'Active' | 'Inactive';

export interface ProductionKpiSummary {
  totalActiveOrders: number;
  ordersDueToday: number;
  overdueOrders: number;
  completedOrders: number;
  todaysProductionOutput: number;
  pendingQualityInspections: number;
  openProductionIssues: number;
}

export interface OutputTrendPoint {
  dateLabel: string;
  plannedUnits: number;
  actualUnits: number;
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

export interface ProductionAlert {
  id: string;
  title: string;
  description: string;
  sourceModule: 'Production' | 'SCM' | 'Sales & CRM' | 'Quality';
  severity: AlertSeverity;
  timestamp: string;
  targetPath: string;
}

export interface ReworkCycleEntry {
  id: string;
  action: string;
  statusAfter: ReworkStatus;
  notes: string;
  performedBy: string;
  timestamp: string;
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
  originalRejectedQty: number;
  reworkQty: number;
  repairedQty: number;
  defectCategory: string;
  remarks: string;
  inspector: string;
  inspectionDate: string;
  status: InspectionStatus;
  reworkStatus: ReworkStatus;
  reworkRemarks?: string;
  repairedBy?: string;
  repairCompletedAt?: string;
  reinspectedBy?: string;
  reinspectionDate?: string;
  reworkHistory?: ReworkCycleEntry[];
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
  category: 'Downtime' | 'Production Status' | 'Hold';
  description: string;
  status: MasterStatus;
}

export interface PendingHomeTask {
  id: string;
  title: string;
  subtitle: string;
  actionLabel: string;
  targetPath: string;
  category: 'production' | 'quality' | 'repair' | 'store' | 'attention';
}

export interface DashboardSnapshot {
  isMockMode: boolean;
  referenceDate: string;
  kpis: ProductionKpiSummary;
  homeSummary: {
    ongoingOrders: number;
    ordersRequiringAttention: number;
    pendingQualityChecks: number;
    productsReadyForStore: number;
  };
  pendingTasks: PendingHomeTask[];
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
