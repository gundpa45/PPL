import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight, HelpCircle, Lock, Settings, X } from 'lucide-react';
import { BrandMark } from '@/components/common';
import { useAuth } from '@/context/AuthContext';
import { PRODUCTION_NAV_ITEMS } from '@/routes/navigation';
import { cn } from '@/utils/cn';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSettingsNotice: () => void;
}

export function Sidebar({
  mobileOpen,
  onCloseMobile,
  onOpenSettingsNotice,
}: SidebarProps) {
  const location = useLocation();
  const { hasPermission } = useAuth();
  const [mastersExpanded, setMastersExpanded] = useState(
    location.pathname.startsWith('/masters'),
  );

  const navContent = (
    <div className="flex h-full flex-col bg-primary-navy text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <BrandMark variant="light" />
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-white/55 uppercase">
          Production Module
        </p>
        <nav aria-label="Primary navigation" className="space-y-1">
          {PRODUCTION_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const allowed = hasPermission(item.requiredPermission);
            const hasChildren = Boolean(item.children?.length);
            const isMastersActive =
              item.id === 'production-masters' &&
              location.pathname.startsWith('/masters');

            if (!allowed) {
              return (
                <div
                  key={item.id}
                  title="Not available for the active role"
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-white/40 cursor-not-allowed"
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon className="h-4.5 w-4.5 shrink-0 text-white/35" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <Lock className="h-3.5 w-3.5 shrink-0 text-white/35" />
                </div>
              );
            }

            if (hasChildren && item.children) {
              return (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center gap-1">
                    <NavLink
                      to={item.path}
                      onClick={() => {
                        setMastersExpanded(true);
                        onCloseMobile();
                      }}
                      className={() =>
                        cn(
                          'group flex flex-1 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150',
                          isMastersActive
                            ? 'bg-brand-teal text-white shadow-xs'
                            : 'text-white/80 hover:bg-white/10 hover:text-white',
                        )
                      }
                    >
                      <Icon
                        className={cn(
                          'h-4.5 w-4.5 shrink-0',
                          isMastersActive
                            ? 'text-white'
                            : 'text-light-aqua/80 group-hover:text-white',
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                    <button
                      type="button"
                      onClick={() => setMastersExpanded((prev) => !prev)}
                      className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                      aria-label="Toggle Production Masters sub-navigation"
                      aria-expanded={mastersExpanded}
                    >
                      {mastersExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {mastersExpanded && (
                    <div className="ml-4 space-y-0.5 border-l border-white/15 pl-3">
                      {item.children.map((child) => (
                        <NavLink
                          key={child.id}
                          to={child.path}
                          onClick={onCloseMobile}
                          className={({ isActive }) =>
                            cn(
                              'block rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                              isActive
                                ? 'bg-white/15 text-light-aqua'
                                : 'text-white/70 hover:bg-white/8 hover:text-white',
                            )
                          }
                        >
                          {child.label}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === '/'}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150',
                    isActive
                      ? 'bg-brand-teal text-white shadow-xs'
                      : 'text-white/80 hover:bg-white/10 hover:text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        'h-4.5 w-4.5 shrink-0',
                        isActive
                          ? 'text-white'
                          : 'text-light-aqua/80 group-hover:text-white',
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-white/10 p-3 space-y-1">
        <button
          type="button"
          onClick={onOpenSettingsNotice}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs text-white/75 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <Settings className="h-4 w-4 shrink-0 text-light-aqua/80" />
          <span>ERP Module Architecture</span>
        </button>
        <button
          type="button"
          onClick={onOpenSettingsNotice}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs text-white/75 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <HelpCircle className="h-4 w-4 shrink-0 text-light-aqua/80" />
          <span>Ownership &amp; Integration Guide</span>
        </button>

        <div className="mt-2 rounded-lg bg-white/6 px-3 py-2 text-[11px] leading-relaxed text-white/70">
          <p className="font-semibold text-light-aqua">TalentEdge Infinity ERP</p>
          <p className="mt-0.5">
            Plan Smarter. Coordinate Better. Deliver with Confidence.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[260px]">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-primary-navy/45"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[260px] max-w-[85vw] shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
