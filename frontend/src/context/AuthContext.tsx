import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  ROLE_DEFINITIONS,
  type ProductionPermission,
  type ProductionRole,
} from '@/constants/permissions';
import { apiClient, isApiConfigured, isCrossSiteApi } from '@/services/apiClient';
import type { UserProfile } from '@/types';

const DEMO_USERS_BY_ROLE: Record<ProductionRole, UserProfile> = {
  PRODUCTION_MANAGER: {
    id: 'usr-pm-01',
    name: 'Rohan Deshmukh',
    role: 'PRODUCTION_MANAGER',
    roleLabel: 'Production Manager',
    department: 'Production Management',
    initials: 'RD',
    email: 'r.deshmukh@talentedge-erp.local',
  },
  PRODUCTION_SUPERVISOR: {
    id: 'usr-ps-02',
    name: 'Meera Kulkarni',
    role: 'PRODUCTION_SUPERVISOR',
    roleLabel: 'Production Supervisor',
    department: 'Shop Floor Supervision',
    initials: 'MK',
    email: 'm.kulkarni@talentedge-erp.local',
  },
  OPERATOR: {
    id: 'usr-op-03',
    name: 'Vikram Pawar',
    role: 'OPERATOR',
    roleLabel: 'Operator',
    department: 'Manufacturing Floor',
    initials: 'VP',
    email: 'v.pawar@talentedge-erp.local',
  },
  QUALITY_INSPECTOR: {
    id: 'usr-qi-04',
    name: 'Ananya Joshi',
    role: 'QUALITY_INSPECTOR',
    roleLabel: 'Quality Inspector',
    department: 'Quality Assurance',
    initials: 'AJ',
    email: 'a.joshi@talentedge-erp.local',
  },
};

const IS_DEV_PREVIEW_ALLOWED = import.meta.env.DEV && !isApiConfigured();

interface BackendAuthUser extends UserProfile {
  permissions: ProductionPermission[];
}

interface AuthContextValue {
  user: UserProfile;
  isApiMode: boolean;
  isAuthenticated: boolean;
  authLoading: boolean;
  isDevelopmentRolePreview: boolean;
  permissions: ProductionPermission[];
  hasPermission: (permission: ProductionPermission) => boolean;
  switchPreviewRole: (role: ProductionRole) => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const apiMode = isApiConfigured();
  const [activeRole, setActiveRole] =
    useState<ProductionRole>('PRODUCTION_MANAGER');
  const [apiUser, setApiUser] = useState<BackendAuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(apiMode);

  useEffect(() => {
    if (!apiMode) {
      setAuthLoading(false);
      return;
    }

    let cancelled = false;
    setAuthLoading(true);
    apiClient
      .get<{ data: { user: BackendAuthUser } }>('/auth/me')
      .then((res) => {
        if (!cancelled) {
          setApiUser(res.data.data.user);
        }
      })
      .catch(() => {
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem('te_access_token');
        }
        if (!cancelled) {
          setApiUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setAuthLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [apiMode]);

  const resolvedRole: ProductionRole = IS_DEV_PREVIEW_ALLOWED
    ? activeRole
    : 'PRODUCTION_MANAGER';

  const user: UserProfile = apiMode
    ? apiUser ?? DEMO_USERS_BY_ROLE.OPERATOR
    : DEMO_USERS_BY_ROLE[resolvedRole];

  const permissions = useMemo<ProductionPermission[]>(() => {
    if (apiMode) {
      return apiUser?.permissions ?? [];
    }
    return ROLE_DEFINITIONS[resolvedRole].permissions;
  }, [apiMode, apiUser, resolvedRole]);

  const hasPermission = useCallback(
    (permission: ProductionPermission) => permissions.includes(permission),
    [permissions],
  );

  const switchPreviewRole = useCallback((role: ProductionRole) => {
    if (!IS_DEV_PREVIEW_ALLOWED) return;
    setActiveRole(role);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiClient.post<{
      data: { user: BackendAuthUser; accessToken?: string };
    }>(
      '/auth/login',
      { email, password },
      isCrossSiteApi() ? { headers: { 'X-Auth-Mode': 'bearer' } } : undefined,
    );
    if (res.data.data.accessToken && typeof window !== 'undefined') {
      window.sessionStorage.setItem('te_access_token', res.data.data.accessToken);
    }
    setApiUser(res.data.data.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setApiUser(null);
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('te_access_token');
      }
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isApiMode: apiMode,
      isAuthenticated: apiMode ? Boolean(apiUser) : true,
      authLoading,
      isDevelopmentRolePreview: IS_DEV_PREVIEW_ALLOWED,
      permissions,
      hasPermission,
      switchPreviewRole,
      login,
      logout,
    }),
    [
      user,
      apiMode,
      apiUser,
      authLoading,
      permissions,
      hasPermission,
      switchPreviewRole,
      login,
      logout,
    ],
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
