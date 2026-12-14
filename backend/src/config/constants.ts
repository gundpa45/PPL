export const ERP_ROLES = [
  "PRODUCTION_MANAGER",
  "PRODUCTION_SUPERVISOR",
  "OPERATOR",
  "QUALITY_INSPECTOR",
] as const;

export const ERP_PERMISSIONS = [
  "dashboard:view",
  "orders:view",
  "orders:create_manual",
  "orders:verify_sales",
  "execution:view",
  "execution:start_pause_resume",
  "execution:record_output",
  "execution:complete_operation",
  "quality:view",
  "quality:inspect",
  "quality:rework",
  "issues:view",
  "issues:report",
  "issues:resolve",
  "handover:view",
  "handover:submit",
  "masters:view",
  "masters:manage",
  "reports:view",
] as const;

export const ORDER_STATUSES = ["Pending", "Active", "Paused", "Delayed", "Completed"] as const;
export const SALES_ORDER_VERIFICATION_STATUSES = [
  "Pending Verification",
  "Verified",
  "Clarification Requested",
  "Rejected",
] as const;
export const ORDER_PRIORITIES = ["High", "Normal", "Low"] as const;
export const ORDER_ORIGINS = ["Planning", "Manual"] as const;
export const MATERIAL_READINESS_STATES = ["Ready", "Partial", "Shortage"] as const;

export const OPERATION_STATUSES = ["Not Started", "In Progress", "Paused", "Completed"] as const;

export const ISSUE_STATUSES = ["Open", "In Progress", "Resolved"] as const;
export const ISSUE_CATEGORIES = [
  "Material Shortage",
  "Equipment / Tooling",
  "Quality Hold",
  "Power / Utility",
  "Workforce Availability",
  "Specification Clarification",
] as const;
export const ISSUE_IMPACTS = ["Low", "Medium", "High", "Line Stoppage"] as const;

export const INSPECTION_STATUSES = ["Passed", "Partial Hold", "Rejected", "Reinspected"] as const;
export const REWORK_STATUSES = [
  "None",
  "Pending Rework",
  "In Rework",
  "Reinspected - Accepted",
  "Reinspected - Scrapped",
] as const;

export const SCM_RECEIPT_STATUSES = [
  "Pending SCM Receipt",
  "Partially Received",
  "Received by SCM",
] as const;

export const MASTER_STATUSES = ["Active", "Inactive"] as const;
export const DOWNTIME_CATEGORIES = ["Downtime", "Production Status", "Hold"] as const;
export const REPORT_TYPES = [
  "order-wise",
  "daily-output",
  "accepted-rejected",
  "completion",
  "pending-orders",
  "issues-downtime",
  "quality-inspection",
  "rework-summary",
] as const;
