import type { ProductionPermission, ProductionRole } from '@/constants/permissions';

export type NavSectionId =
  | 'dashboard'
  | 'production-orders'
  | 'production-execution'
  | 'quality-rework'
  | 'production-issues'
  | 'finished-goods-handover'
  | 'production-masters'
  | 'reports';

export interface NavItem {
  id: NavSectionId;
  label: string;
  path: string;
  description: string;
  requiredPermission: ProductionPermission;
}

export interface UserProfile {
  id: string;
  name: string;
  role: ProductionRole;
  roleLabel: string;
  department: string;
  initials: string;
  email: string;
}
