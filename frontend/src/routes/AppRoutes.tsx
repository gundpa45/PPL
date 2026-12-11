import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { LoginScreen } from '@/components/auth/LoginScreen';
import { ProtectedRoute } from '@/components/common';
import { useAuth } from '@/context/AuthContext';
import { ProductionLayout } from '@/layouts/ProductionLayout';

const DashboardPage = lazy(() =>
  import('@/pages/Dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
);
const ProductionOrdersPage = lazy(() =>
  import('@/pages/ProductionOrders/ProductionOrdersPage').then((m) => ({
    default: m.ProductionOrdersPage,
  })),
);
const ProductionOrderDetailPage = lazy(() =>
  import('@/pages/ProductionOrders/ProductionOrderDetailPage').then((m) => ({
    default: m.ProductionOrderDetailPage,
  })),
);
const ProductionExecutionPage = lazy(() =>
  import('@/pages/Execution/ProductionExecutionPage').then((m) => ({
    default: m.ProductionExecutionPage,
  })),
);
const QualityReworkPage = lazy(() =>
  import('@/pages/Quality/QualityReworkPage').then((m) => ({
    default: m.QualityReworkPage,
  })),
);
const ProductionIssuesPage = lazy(() =>
  import('@/pages/Issues/ProductionIssuesPage').then((m) => ({
    default: m.ProductionIssuesPage,
  })),
);
const FinishedGoodsHandoverPage = lazy(() =>
  import('@/pages/Handover/FinishedGoodsHandoverPage').then((m) => ({
    default: m.FinishedGoodsHandoverPage,
  })),
);
const ProductionMastersPage = lazy(() =>
  import('@/pages/Masters/ProductionMastersPage').then((m) => ({
    default: m.ProductionMastersPage,
  })),
);
const ProductionReportsPage = lazy(() =>
  import('@/pages/Reports/ProductionReportsPage').then((m) => ({
    default: m.ProductionReportsPage,
  })),
);

function RouteLoadingFallback() {
  return (
    <div
      className="space-y-4 py-4"
      role="status"
      aria-label="Loading module view"
    >
      <div className="te-card h-20 animate-pulse bg-surface" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="te-card h-28 animate-pulse bg-surface" />
        <div className="te-card h-28 animate-pulse bg-surface" />
        <div className="te-card h-28 animate-pulse bg-surface" />
      </div>
    </div>
  );
}

export function AppRoutes() {
  const { isApiMode, isAuthenticated, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <RouteLoadingFallback />
      </div>
    );
  }

  if (isApiMode && !isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route element={<ProductionLayout />}>
          <Route
            path="/"
            element={
              <ProtectedRoute
                permission="dashboard:view"
                sectionLabel="Dashboard"
              >
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute
                permission="orders:view"
                sectionLabel="Production Orders"
              >
                <ProductionOrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/:orderId"
            element={
              <ProtectedRoute
                permission="orders:view"
                sectionLabel="Production Order Details"
              >
                <ProductionOrderDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/execution"
            element={
              <ProtectedRoute
                permission="execution:view"
                sectionLabel="Production Execution"
              >
                <ProductionExecutionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/quality"
            element={
              <ProtectedRoute
                permission="quality:view"
                sectionLabel="Quality & Rework"
              >
                <QualityReworkPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/issues"
            element={
              <ProtectedRoute
                permission="issues:view"
                sectionLabel="Production Issues"
              >
                <ProductionIssuesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/handover"
            element={
              <ProtectedRoute
                permission="handover:view"
                sectionLabel="Finished Goods Handover"
              >
                <FinishedGoodsHandoverPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/masters"
            element={<Navigate to="/masters/operations" replace />}
          />
          <Route
            path="/masters/:section"
            element={
              <ProtectedRoute
                permission="masters:view"
                sectionLabel="Production Masters"
              >
                <ProductionMastersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute permission="reports:view" sectionLabel="Reports">
                <ProductionReportsPage />
              </ProtectedRoute>
            }
          />

          {/* Phase 1 path aliases preserved cleanly */}
          <Route
            path="/shop-floor"
            element={<Navigate to="/execution" replace />}
          />
          <Route path="/materials" element={<Navigate to="/orders" replace />} />
          <Route
            path="/completion-reports"
            element={<Navigate to="/reports" replace />}
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
