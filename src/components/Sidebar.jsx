import {
  Briefcase,
  LayoutDashboard,
  BarChart3,
  FileSpreadsheet,
  FileCheck,
  Package,
  Menu,
  X,
  Clock,
  Settings,
  Building2,
  Box,
  Boxes,
  ListTodo,
  GanttChartSquare,
  Users,
  CalendarDays
} from 'lucide-react';
import { useTracking } from '../context/TrackingContext';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';

export default function Sidebar({
  activeTab,
  theme,
  setTheme,
  sidebarMode,
  setSidebarMode,
  mobileSidebarOpen,
  setMobileSidebarOpen,
}) {
  const { products, forecasts, pos } = useTracking();
  const { isAdmin } = useAuth();
  const collapsed = sidebarMode === 'icon';

  const navGroups = [
    {
      label: 'Overview',
      items: [
        { id: 'dashboard', name: 'Dashboard', icon: LayoutDashboard },
      ],
    },
    {
      label: 'Planning & Sales',
      items: [
        { id: 'forecasts', name: 'Forecasts', icon: FileSpreadsheet, count: forecasts?.length },
        { id: 'pos', name: 'POs', icon: FileCheck, count: pos?.length },
        { id: 'reconciliation', name: 'Reconciliation', icon: BarChart3 },
      ],
    },
    {
      label: 'Project Management',
      items: [
        { id: 'projects', name: 'Projects', icon: Briefcase },
        { id: 'tasks', name: 'My Tasks', icon: ListTodo },
        { id: 'timeline', name: 'Team Timeline', icon: GanttChartSquare },
      ],
    },
    {
      label: 'Master Data',
      items: [
        { id: 'products', name: 'Products', icon: Package, count: products?.length },
        { id: 'customers', name: 'Customers', icon: Building2 },
        { id: 'components', name: 'PM', icon: Box },
        { id: 'pm-planning', name: 'PM Planning', icon: Boxes },
      ],
    },
    ...(isAdmin ? [{
      label: 'System',
      items: [
        { id: 'holidays', name: 'Calendar / Holidays', icon: CalendarDays },
        { id: 'staff', name: 'Staff & Roles', icon: Users },
        { id: 'audit-log', name: 'ประวัติการใช้งาน', icon: Clock },
        { id: 'settings', name: 'Settings', icon: Settings },
      ],
    }] : []),
  ];

  const handleThemeToggle = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1000px)').matches) {
      setMobileSidebarOpen && setMobileSidebarOpen(false);
    } else if (setSidebarMode) {
      setSidebarMode(collapsed ? 'expanded' : 'icon');
    }
  };

  const handleSelectTab = () => {
    if (setMobileSidebarOpen) setMobileSidebarOpen(false);
  };

  return (
    <aside className={`sidebar ${mobileSidebarOpen ? 'mobile-open' : ''}`}>
      <div className="brand-section">
        <Link to="/dashboard" className="brand-info-link">
          <img src="/logo.png" alt="Scent & Sense" className="brand-logo-img" />
          <div className="brand-info">
            <h2 className="brand-title">SS · SAHAMIT</h2>
            <span className="brand-subtitle">Scent &amp; Sense</span>
          </div>
        </Link>
        <button
          className="sidebar-toggle"
          onClick={handleToggleSidebar}
          title={collapsed ? 'ขยายเมนู' : 'ยุบเมนู'}
        >
          {collapsed ? <Menu size={14} strokeWidth={1.5} /> : <X size={14} strokeWidth={1.5} />}
        </button>
      </div>

      {/* Removed sidebar search as requested */}

      <ul className="nav-links">
        {navGroups.map((group, gi) => (
          <li key={gi} className="nav-group">
            {!collapsed && <div className="nav-section">{group.label}</div>}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <Link
                  to={`/${item.id}`}
                  key={item.id}
                  className={`nav-item ${active ? 'active' : ''}`}
                  onClick={() => handleSelectTab(item.id)}
                  title={collapsed ? item.name : undefined}
                >
                  <Icon size={18} className="ico" />
                  <span className="nav-label">{item.name}</span>
                  {item.count != null && !collapsed && (
                    <span className="nav-count">{item.count}</span>
                  )}
                </Link>
              );
            })}
          </li>
        ))}
      </ul>

      <div className="sidebar-footer">
        <button
          className="btn ghost icon-only sidebar-theme-btn"
          onClick={handleThemeToggle}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        >
          <svg className="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="8" cy="8" r="5.5"/>
            <path d="M8 2.5V13.5"/>
            <path d="M8 2.5A5.5 5.5 0 0 1 8 13.5Z" fill="currentColor" stroke="none"/>
          </svg>
        </button>
        <span className="sidebar-footer-label">{theme === 'dark' ? 'Dark' : 'Light'}</span>
      </div>

    </aside>
  );
}

