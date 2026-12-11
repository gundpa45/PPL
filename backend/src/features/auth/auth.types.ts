import type { AuthenticatedUser, ProductionPermission, ProductionRole } from "../../types/domain.js";

export interface UserWithRoleRow {
  id: string;
  employee_code: string | null;
  email: string;
  password_hash: string;
  full_name: string;
  initials: string;
  role_code: ProductionRole;
  role_label: string;
  department: string;
  is_active: boolean;
  created_at: Date;
  permissions: ProductionPermission[];
}

export interface RoleDefinitionDto {
  role: ProductionRole;
  label: string;
  department: string;
  summary: string;
  permissions: ProductionPermission[];
}

export interface AuthResult {
  user: AuthenticatedUser;
  token: string;
  expiresAt: Date;
}
