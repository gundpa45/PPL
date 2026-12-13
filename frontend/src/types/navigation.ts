import type { ProductionPermission, ProductionRole } from '@/constants/permissions';

export type NavSectionId =
  | 'home'
  | 'my-orders'
  | 'quality-check'
  | 'send-to-store'
  | 'more';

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
