import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button, Card } from '@/components/common';
import type { ProductionPermission } from '@/constants/permissions';
import { useAuth } from '@/context/AuthContext';

interface ProtectedRouteProps {
  permission: ProductionPermission;
  sectionLabel: string;
  children: ReactNode;
}

export function ProtectedRoute({
  permission,
  sectionLabel,
  children,
}: ProtectedRouteProps) {
  const { hasPermission, user } = useAuth();

  if (!hasPermission(permission)) {
    return (
      <Card
        title="Access Restricted for Current Role"
        subtitle={`Section: ${sectionLabel}`}
      >
        <div className="flex flex-col items-start gap-4 py-4 sm:flex-row sm:items-center">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--te-status-warning-bg)] text-[var(--te-status-warning-text)]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-primary-navy">
              {user.roleLabel} does not have permission to access {sectionLabel}.
            </p>
            <p className="text-xs text-text-secondary">
              Switch the development role preview in the top-right profile menu or
              return to an authorized Production section.
            </p>
            <div className="pt-2">
              <Link to="/">
                <Button variant="primary" size="sm">
                  Return to Dashboard
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  return <>{children}</>;
}
