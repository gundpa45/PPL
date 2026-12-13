import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  ROLE_DEFINITIONS,
  type ProductionPermission,
  type ProductionRole,
} from '@/constants/permissions';
import type { UserProfile } from '@/types';

const DEMO_USERS_BY_ROLE: Record<ProductionRole, UserProfile> = {
  PRODUCTION_IN_CHARGE: {
    id: 'usr-pic-01',
    name: 'Rohan Deshmukh',
    role: 'PRODUCTION_IN_CHARGE',
    roleLabel: 'Production In-charge',
    department: 'Production Operations',
    initials: 'RD',
    email: 'production@talentedge-erp.local',
  },
  ERP_ADMIN: {
    id: 'usr-adm-01',
    name: 'Admin User',
    role: 'ERP_ADMIN',
    roleLabel: 'ERP Admin',
    department: 'System Administration',
    initials: 'EA',
    email: 'admin@talentedge-erp.local',
  },
};

/**
 * Development-only role switcher guard.
 * Disabled automatically in production builds (`import.meta.env.DEV === false`).
 * Backend NestJS JWT + RBAC guards remain the authoritative security boundary.
 */
const IS_DEV_PREVIEW_ALLOWED = import.meta.env.DEV;

interface AuthContextValue {
  user: UserProfile;
  isDevelopmentRolePreview: boolean;
  permissions: ProductionPermission[];
  hasPermission: (permission: ProductionPermission) => boolean;
  switchPreviewRole: (role: ProductionRole) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [activeRole, setActiveRole] =
    useState<ProductionRole>('PRODUCTION_IN_CHARGE');

  const resolvedRole: ProductionRole = IS_DEV_PREVIEW_ALLOWED
    ? activeRole
    : 'PRODUCTION_IN_CHARGE';
  const user = DEMO_USERS_BY_ROLE[resolvedRole];
  const roleDef = ROLE_DEFINITIONS[resolvedRole];

  const hasPermission = useCallback(
    (permission: ProductionPermission) =>
      roleDef.permissions.includes(permission),
    [roleDef],
  );

  const switchPreviewRole = useCallback((role: ProductionRole) => {
    if (!IS_DEV_PREVIEW_ALLOWED) return;
    setActiveRole(role);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isDevelopmentRolePreview: IS_DEV_PREVIEW_ALLOWED,
      permissions: roleDef.permissions,
      hasPermission,
      switchPreviewRole,
    }),
    [user, roleDef.permissions, hasPermission, switchPreviewRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
