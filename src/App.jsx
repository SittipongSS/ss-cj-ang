import { Suspense, lazy, useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProjectProvider } from './context/ProjectContext';
import { TrackingProvider, useTracking } from './context/TrackingContext';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SkeletonLoader } from './components/ui/SkeletonLoader';

// Lazy load all major components
const LoginPage = lazy(() => import('./components/auth/LoginPage'));
const Dashboard = lazy(() => import('./components/Dashboard'));
const ReconciliationGrid = lazy(() => import('./components/ReconciliationGrid'));
const ForecastsManager = lazy(() => import('./components/ForecastsManager'));
const POManager = lazy(() => import('./components/POManager'));
const ProductsManager = lazy(() => import('./components/ProductsManager'));
const CustomersManager = lazy(() => import('./components/CustomersManager'));
const ComponentsManager = lazy(() => import('./components/ComponentsManager'));
const PMPlanning = lazy(() => import('./components/PMPlanning'));
const AuditLog = lazy(() => import('./components/AuditLog'));
const ProjectsManager = lazy(() => import('./components/ProjectsManager'));
const TasksManager = lazy(() => import('./components/TasksManager'));
const TeamTimeline = lazy(() => import('./components/TeamTimeline'));
const StaffManager = lazy(() => import('./components/StaffManager'));
const HolidaysManager = lazy(() => import('./components/HolidaysManager'));
const SettingsManager = lazy(() => import('./components/SettingsManager'));

// Skeleton Loader component is imported from ui/SkeletonLoader
// PageLoader is kept for backwards compatibility but calls SkeletonLoader
function PageLoader() {
  return <SkeletonLoader type="page" />;
}

// Protected Route — redirects to /login if not authenticated
function ProtectedRoute({ children }) {
  const { user, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) return <PageLoader />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

// React Query Client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5 * 60 * 1000, // 5 minutes
    },
  },
});

// Main layout with sidebar + topbar
function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [theme, setTheme] = useState(() => localStorage.getItem('ss_theme') || 'light');
  const [sidebarMode, setSidebarMode] = useState(() => localStorage.getItem('ss_sidebar') || 'expanded');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [query, setQuery] = useState('');

  const { loading } = useTracking();

  // Determine active tab from current path
  const getActiveTab = () => {
    const path = location.pathname;
    if (path.startsWith('/products')) return 'products';
    if (path.startsWith('/customers')) return 'customers';
    if (path.startsWith('/projects')) return 'projects';
    if (path.startsWith('/tasks')) return 'tasks';
    if (path.startsWith('/timeline')) return 'timeline';
    if (path.startsWith('/staff')) return 'staff';
    if (path.startsWith('/pm-planning')) return 'pm-planning';
    if (path.startsWith('/holidays')) return 'holidays';
    if (path.startsWith('/components')) return 'components';
    if (path.startsWith('/forecasts')) return 'forecasts';
    if (path.startsWith('/pos')) return 'pos';
    if (path.startsWith('/reconciliation')) return 'reconciliation';
    if (path.startsWith('/audit-log')) return 'audit-log';
    if (path.startsWith('/settings')) return 'settings';
    return 'dashboard';
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ss_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-sidebar', sidebarMode);
    localStorage.setItem('ss_sidebar', sidebarMode);
  }, [sidebarMode]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const canGoBack = window.history.length > 1;
  const handleBack = () => navigate(-1);

  if (loading) {
    return (
      <div style={{ padding: '20px' }}>
        <SkeletonLoader type="page" />
      </div>
    );
  }

  return (
    <div className="app-container">
      <div
        className={`sidebar-backdrop ${mobileSidebarOpen ? 'active' : ''}`}
        onClick={() => setMobileSidebarOpen(false)}
      />
      <Sidebar
        activeTab={getActiveTab()}
        theme={theme}
        setTheme={setTheme}
        sidebarMode={sidebarMode}
        setSidebarMode={setSidebarMode}
        mobileSidebarOpen={mobileSidebarOpen}
        setMobileSidebarOpen={setMobileSidebarOpen}
        query={query}
        onSearch={setQuery}
      />
      <main className="main-content">
        <Topbar
          query={query}
          onSearch={setQuery}
          onMenuClick={() => setMobileSidebarOpen(true)}
          onBack={handleBack}
          canGoBack={canGoBack}
        />
        <div className="page">
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/products" element={<ProductsManager />} />
                <Route path="/products/:sku" element={<ProductsManager />} />
                <Route path="/customers" element={<CustomersManager />} />
                <Route path="/customers/:customerCode" element={<CustomersManager />} />
                <Route path="/projects" element={<ProjectsManager />} />
                <Route path="/projects/:id" element={<ProjectsManager />} />
                <Route path="/tasks" element={<TasksManager />} />
                <Route path="/timeline" element={<TeamTimeline />} />
                <Route path="/staff" element={<StaffManager />} />
                <Route path="/components" element={<ComponentsManager />} />
                <Route path="/pm-planning" element={<PMPlanning />} />
                <Route path="/holidays" element={<HolidaysManager />} />
                <Route path="/forecasts" element={<ForecastsManager />} />
                <Route path="/forecasts/:sku" element={<ForecastsManager />} />
                <Route path="/pos" element={<POManager />} />
                <Route path="/pos/:poNumber" element={<POManager />} />
                <Route path="/reconciliation" element={
                  <ReconciliationGrid
                    onNavigateToProduct={(sku) => navigate(`/forecasts/${sku}`)}
                  />
                } />
                <Route path="/audit-log" element={<AuditLog />} />
                <Route path="/settings" element={<SettingsManager />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}

function AppRouter() {
  const { authLoading, user } = useAuth();

  if (authLoading) {
    return (
      <div style={{ padding: '20px' }}>
        <SkeletonLoader type="page" />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          user ? <Navigate to="/dashboard" replace /> : (
            <Suspense fallback={<PageLoader />}>
              <LoginPage />
            </Suspense>
          )
        }
      />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <ProjectProvider>
        <TrackingProvider>
              <AppLayout />
            </TrackingProvider>
        </ProjectProvider>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

