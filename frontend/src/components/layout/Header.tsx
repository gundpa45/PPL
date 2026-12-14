import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { Badge, BrandMark } from '@/components/common';
import { ROLE_DEFINITIONS, type ProductionRole } from '@/constants/permissions';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/utils/cn';

interface HeaderProps {
  onOpenMobileSidebar: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

const SAMPLE_NOTIFICATIONS = [
  {
    id: 'n1',
    title: 'Order PO-2026-0101: 15 Units Still to Complete',
    detail: '65 of 80 Precision Steel Brackets completed; 5 units awaiting Quality Check.',
    time: 'Today',
    link: '/orders/ord-1',
  },
  {
    id: 'n2',
    title: 'Quality Check & Repair Updates',
    detail: '5 brackets need repair and 3 valve housings are ready to Check Again.',
    time: 'Today',
    link: '/quality',
  },
  {
    id: 'n3',
    title: 'Passed Products Ready for Store',
    detail: '27 passed units across active orders are ready to send to Store (SCM).',
    time: 'Today',
    link: '/handover',
  },
];

function resolveBreadcrumb(pathname: string): Array<{ label: string; to?: string }> {
  if (pathname === '/') return [{ label: 'Home' }];
  if (pathname === '/orders') return [{ label: 'My Production Orders' }];
  if (/^\/orders\/[^/]+/.test(pathname)) {
    return [
      { label: 'My Production Orders', to: '/orders' },
      { label: 'Order Details' },
    ];
  }
  if (pathname.startsWith('/execution')) {
    return [
      { label: 'My Production Orders', to: '/orders' },
      { label: 'Update Production' },
    ];
  }
  if (pathname.startsWith('/quality')) return [{ label: 'Quality Check' }];
  if (pathname.startsWith('/handover')) return [{ label: 'Send to Store' }];
  if (pathname.startsWith('/reports')) {
    return [{ label: 'More' }, { label: 'Reports' }];
  }
  if (pathname.startsWith('/masters')) {
    return [{ label: 'More' }, { label: 'Production Settings' }];
  }
  if (pathname.startsWith('/issues')) {
    return [{ label: 'More' }, { label: 'Production Issues History' }];
  }
  return [{ label: 'Home' }];
}

export function Header({
  onOpenMobileSidebar,
  searchQuery,
  onSearchChange,
}: HeaderProps) {
  const location = useLocation();
  const {
    user,
    isApiMode,
    isDevelopmentRolePreview,
    switchPreviewRole,
    logout,
  } = useAuth();
  const { showToast } = useToast();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notificationsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(target)
      ) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotificationsOpen(false);
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const crumbs = resolveBreadcrumb(location.pathname);
  const showSearch =
    location.pathname === '/' || location.pathname === '/orders';

  const handleRoleSwitch = (role: ProductionRole) => {
    switchPreviewRole(role);
    setProfileOpen(false);
    showToast({
      tone: 'info',
      title: `Switched to ${ROLE_DEFINITIONS[role].label}`,
      description: 'Development preview updated.',
    });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border-subtle bg-surface px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-surface text-primary-navy hover:bg-surface-muted lg:hidden cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="lg:hidden">
          <BrandMark variant="dark" compact />
        </div>

        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-sm"
        >
          <Link
            to="/"
            className="hidden font-medium text-text-secondary hover:text-primary-navy sm:inline"
          >
            Production
          </Link>
          {crumbs.map((crumb, idx) => (
            <span key={crumb.label} className="flex items-center gap-1.5 min-w-0">
              <ChevronRight
                className={cn(
                  'h-4 w-4 shrink-0 text-text-muted',
                  idx === 0 && 'hidden sm:inline',
                )}
                aria-hidden="true"
              />
              {crumb.to ? (
                <Link
                  to={crumb.to}
                  className="truncate font-medium text-text-secondary hover:text-primary-navy"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span className="truncate font-semibold text-primary-navy">
                  {crumb.label}
                </span>
              )}
            </span>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {showSearch && (
          <div className="relative hidden md:block md:w-64 lg:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search order # or product..."
              aria-label="Search production orders"
              className="te-input h-9 pl-9 pr-3 text-xs"
            />
          </div>
        )}

        {/* Notifications */}
        <div className="relative" ref={notificationsRef}>
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            className={cn(
              'relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-surface text-text-primary transition-colors hover:bg-surface-muted cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal',
              notificationsOpen && 'border-brand-teal bg-light-aqua-soft',
            )}
            aria-label="Reminders and alerts"
            aria-expanded={notificationsOpen}
          >
            <Bell className="h-4.5 w-4.5" />
            <span
              className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-brand-teal"
              aria-hidden="true"
            />
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl border border-border-subtle bg-surface p-3 shadow-lg">
              <div className="flex items-center justify-between border-b border-border-subtle pb-2">
                <span className="text-sm font-semibold text-primary-navy">
                  Reminders
                </span>
                <Badge tone="info">{SAMPLE_NOTIFICATIONS.length} Today</Badge>
              </div>
              <ul className="mt-2 divide-y divide-border-subtle">
                {SAMPLE_NOTIFICATIONS.map((item) => (
                  <li key={item.id} className="py-2 first:pt-1 last:pb-1">
                    <Link
                      to={item.link}
                      onClick={() => setNotificationsOpen(false)}
                      className="block rounded-md p-1 hover:bg-surface-muted"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-primary-navy">
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[11px] text-text-muted">
                          {item.time}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-text-secondary">
                        {item.detail}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* User profile & Dev-only switcher */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            className={cn(
              'flex items-center gap-2.5 rounded-lg border border-border-subtle bg-surface py-1 pr-2.5 pl-1.5 text-left transition-colors hover:bg-surface-muted cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal',
              profileOpen && 'border-brand-teal bg-light-aqua-soft',
            )}
            aria-expanded={profileOpen}
            aria-label="User profile menu"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary-navy text-xs font-semibold text-white">
              {user.initials}
            </div>
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold leading-tight text-primary-navy">
                {user.name}
              </p>
              <p className="text-[11px] leading-tight text-text-secondary">
                {user.roleLabel}
              </p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-text-secondary" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-76 rounded-xl border border-border-subtle bg-surface p-3.5 shadow-lg">
              <div className="border-b border-border-subtle pb-3">
                <p className="text-sm font-semibold text-primary-navy">
                  {user.name}
                </p>
                <p className="text-xs text-text-secondary">{user.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge tone="navy">{user.roleLabel}</Badge>
                </div>
              </div>

              {isDevelopmentRolePreview && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-primary-navy uppercase tracking-wide">
                    <Users className="h-3.5 w-3.5 text-deep-teal" />
                    <span>Account Mode (Dev Preview)</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1">
                    {(Object.keys(ROLE_DEFINITIONS) as ProductionRole[]).map(
                      (roleKey) => {
                        const def = ROLE_DEFINITIONS[roleKey];
                        const isSelected = user.role === roleKey;
                        return (
                          <button
                            key={roleKey}
                            type="button"
                            onClick={() => handleRoleSwitch(roleKey)}
                            className={cn(
                              'flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer',
                              isSelected
                                ? 'border-brand-teal bg-light-aqua-soft font-semibold text-primary-navy'
                                : 'border-border-subtle bg-surface text-text-secondary hover:bg-surface-muted hover:text-primary-navy',
                            )}
                          >
                            <span>{def.label}</span>
                            {isSelected && <Badge tone="info">Active</Badge>}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-start gap-2 rounded-lg bg-surface-muted px-2.5 py-2 text-[11px] text-text-secondary">
                <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-deep-teal" />
                <span>{ROLE_DEFINITIONS[user.role].summary}</span>
              </div>

              {isApiMode && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    void logout();
                  }}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEE2E2]/40 px-3 py-2 text-xs font-semibold text-[#991B1B] transition-colors hover:bg-[#FEE2E2]/80 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
