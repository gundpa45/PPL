export type ProductionRole =
  | 'PRODUCTION_MANAGER'
  | 'PRODUCTION_SUPERVISOR'
  | 'OPERATOR'
  | 'QUALITY_INSPECTOR';

export type ProductionPermission =
  | 'dashboard:view'
  | 'orders:view'
  | 'orders:create_manual'
  | 'orders:verify_sales'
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

export const ROLE_DEFINITIONS: Record<ProductionRole, RoleDefinition> = {
  PRODUCTION_MANAGER: {
    role: 'PRODUCTION_MANAGER',
    label: 'Production Manager',
    department: 'Production Management',
    summary:
      'Verifies incoming Sales Orders from Sales & CRM, releases production orders, authorizes handovers, and configures masters.',
    permissions: [
      'dashboard:view',
      'orders:view',
      'orders:create_manual',
      'orders:verify_sales',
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
  PRODUCTION_SUPERVISOR: {
    role: 'PRODUCTION_SUPERVISOR',
    label: 'Production Supervisor',
    department: 'Shop Floor Supervision',
    summary:
      'Verifies Sales Order feasibility, releases manual production orders, controls operations, resolves issues, and submits handovers.',
    permissions: [
      'dashboard:view',
      'orders:view',
      'orders:create_manual',
      'orders:verify_sales',
      'execution:view',
      'execution:start_pause_resume',
      'execution:record_output',
      'execution:complete_operation',
      'quality:view',
      'issues:view',
      'issues:report',
      'issues:resolve',
      'handover:view',
      'handover:submit',
      'masters:view',
      'reports:view',
    ],
  },
  OPERATOR: {
    role: 'OPERATOR',
    label: 'Operator',
    department: 'Manufacturing Floor',
    summary:
      'Views assigned orders and active operations, enters permitted output updates, and reports shop floor issues.',
    permissions: [
      'dashboard:view',
      'orders:view',
      'execution:view',
      'execution:record_output',
      'issues:view',
      'issues:report',
      'quality:view',
    ],
  },
  QUALITY_INSPECTOR: {
    role: 'QUALITY_INSPECTOR',
    label: 'Quality Inspector',
    department: 'Quality Assurance',
    summary:
      'Performs inspections, records accepted/rejected quantities, logs defects, and manages rework & reinspection.',
    permissions: [
      'dashboard:view',
      'orders:view',
      'quality:view',
      'quality:inspect',
      'quality:rework',
      'issues:view',
      'issues:report',
    ],
  },
};
