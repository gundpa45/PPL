export type ProductionRole = 'PRODUCTION_IN_CHARGE' | 'ERP_ADMIN';

export type ProductionPermission =
  | 'dashboard:view'
  | 'orders:view'
  | 'orders:create_manual'
  | 'execution:view'
  | 'execution:start_pause_resume'
  | 'execution:record_output'
  | 'execution:complete_operation'
  | 'quality:view'
  | 'quality:inspect'
  | 'quality:rework'
  | 'issues:view'
  | 'issues:report'
  | 'issues:resolve'
  | 'handover:view'
  | 'handover:submit'
  | 'masters:view'
  | 'masters:manage'
  | 'reports:view';

export interface RoleDefinition {
  role: ProductionRole;
  label: string;
  department: string;
  summary: string;
  permissions: ProductionPermission[];
}

/**
 * Simplified Small-Company Role Model (Phase 2.6)
 * One primary Production In-charge handles day-to-day manufacturing, quality checks,
 * repair coordination, completion, and sending goods to store.
 * ERP Admin handles system configuration & Production Settings / Masters.
 * Designed so advanced granular roles can be re-introduced later if needed.
 */
export const ROLE_DEFINITIONS: Record<ProductionRole, RoleDefinition> = {
  PRODUCTION_IN_CHARGE: {
    role: 'PRODUCTION_IN_CHARGE',
    label: 'Production In-charge',
    department: 'Production Operations',
    summary:
      'Handles orders, production updates, quality checks, repairs, problem reporting, finishing production, and sending goods to store.',
    permissions: [
      'dashboard:view',
      'orders:view',
      'orders:create_manual',
      'execution:view',
      'execution:start_pause_resume',
      'execution:record_output',
      'execution:complete_operation',
      'quality:view',
      'quality:inspect',
      'quality:rework',
      'issues:view',
      'issues:report',
      'issues:resolve',
      'handover:view',
      'handover:submit',
      'masters:view',
      'reports:view',
    ],
  },
  ERP_ADMIN: {
    role: 'ERP_ADMIN',
    label: 'ERP Admin',
    department: 'System Administration',
    summary:
      'Full access including Production Settings / Masters configuration alongside all Production activities.',
    permissions: [
      'dashboard:view',
      'orders:view',
      'orders:create_manual',
      'execution:view',
      'execution:start_pause_resume',
      'execution:record_output',
      'execution:complete_operation',
      'quality:view',
      'quality:inspect',
      'quality:rework',
      'issues:view',
      'issues:report',
      'issues:resolve',
      'handover:view',
      'handover:submit',
      'masters:view',
      'masters:manage',
      'reports:view',
    ],
  },
};
