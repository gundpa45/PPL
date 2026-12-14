export const ORDER_STATUS_OPTIONS = [
  'Pending',
  'Active',
  'Paused',
  'Delayed',
  'Completed',
] as const;

export const OPERATION_STATUS_OPTIONS = [
  'Not Started',
  'In Progress',
  'Paused',
  'Completed',
] as const;

export const ORDER_PRIORITY_OPTIONS = ['High', 'Normal', 'Low'] as const;

export const ORDER_ORIGIN_OPTIONS = ['Planning', 'Manual'] as const;

export const ISSUE_STATUS_OPTIONS = ['Open', 'In Progress', 'Resolved'] as const;

export const ISSUE_CATEGORY_OPTIONS = [
  'Machine Problem',
  'Material Shortage',
  'Production Delay',
  'Product Defect',
  'Other',
] as const;

export const ISSUE_IMPACT_OPTIONS = [
  'Low',
  'Medium',
  'High',
  'Line Stoppage',
] as const;

export const REWORK_STATUS_OPTIONS = [
  'None',
  'Pending Rework',
  'In Rework',
  'Repair Completed',
  'Reinspected - Accepted',
  'Reinspected - Scrapped',
] as const;

export const SCM_RECEIPT_STATUS_OPTIONS = [
  'Pending SCM Receipt',
  'Partially Received',
  'Received by SCM',
] as const;

export const SALES_ORDER_VERIFICATION_STATUS_OPTIONS = [
  'Pending Verification',
  'Verified',
  'Clarification Requested',
  'Rejected',
] as const;

export const MASTER_STATUS_OPTIONS = ['Active', 'Inactive'] as const;
