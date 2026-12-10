import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Info, X } from 'lucide-react';
import { Header, Sidebar } from '@/components/layout';
import { Button } from '@/components/common';
import { useSidebar } from '@/hooks/useSidebar';

export interface ProductionOutletContext {
  searchQuery: string;
}

export function ProductionLayout() {
  const { mobileOpen, openMobileSidebar, closeMobileSidebar } = useSidebar();
  const [searchQuery, setSearchQuery] = useState('');
  const [infoModalOpen, setInfoModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-app-bg text-text-primary">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={closeMobileSidebar}
        onOpenSettingsNotice={() => {
          closeMobileSidebar();
          setInfoModalOpen(true);
        }}
      />

      <div className="flex min-h-screen flex-col lg:pl-[260px]">
        <Header
          onOpenMobileSidebar={openMobileSidebar}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ searchQuery } satisfies ProductionOutletContext} />
          </div>
        </main>

        <footer className="border-t border-border-subtle bg-surface px-4 py-3 text-xs text-text-secondary sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span>
              TalentEdge Infinity ERP · Production Module (Phase 2)
            </span>
            <span>
              One Platform. Connected Operations. Better Business Management.
            </span>
          </div>
        </footer>
      </div>

      {infoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-primary-navy/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="erp-info-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-border-subtle bg-surface p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-light-aqua text-deep-teal">
                  <Info className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="erp-info-title"
                    className="text-base font-semibold text-primary-navy"
                  >
                    TalentEdge Infinity · Production Boundaries
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Inter-module data ownership &amp; API integration overview
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                className="rounded-lg p-1 text-text-secondary hover:bg-surface-muted hover:text-primary-navy cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-text-secondary">
              <p>
                Production manages manufacturing execution, operation progress,
                output logging, quality &amp; rework, issues, finished goods
                handover requests, and Production-owned masters.
              </p>
              <div className="rounded-lg border border-border-subtle bg-surface-muted p-3 text-xs space-y-1.5">
                <p>
                  <strong className="text-primary-navy">Sales &amp; CRM:</strong>{' '}
                  Owns Customers &amp; Sales Orders (read by Production).
                </p>
                <p>
                  <strong className="text-primary-navy">SCM:</strong> Owns Material
                  Master, Vendors, Purchasing, Inventory &amp; Finished Goods Receipt.
                </p>
                <p>
                  <strong className="text-primary-navy">WPMS:</strong> Owns
                  Employees, Attendance, Shifts &amp; Workforce Submissions.
                </p>
                <p>
                  <strong className="text-primary-navy">Production Planning:</strong>{' '}
                  Separate future module; controlled manual release is enabled until Planning goes live.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <Button variant="primary" onClick={() => setInfoModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
