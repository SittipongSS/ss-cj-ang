import { Menu, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import GlobalSearch from './common/GlobalSearch';
import NotificationBell from './NotificationBell';

export default function Topbar({ onMenuClick }) {
  const { user, logout, role } = useAuth();

  return (
    <div className="topbar">
      <button
        type="button"
        className="btn ghost icon-only menu-btn"
        onClick={onMenuClick}
        aria-label="เปิดเมนู"
      >
        <Menu size={16} strokeWidth={1.75} />
      </button>



      <div style={{ flexGrow: 1, display: 'flex', justifyContent: 'flex-start', paddingLeft: '16px' }}>
        <GlobalSearch />
      </div>

      {/* User info & logout */}
      <div className="topbar-actions" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <NotificationBell />
        {user && (
          <div className="topbar-user-info">
            <span className="topbar-user-email">
              {user.email}
            </span>
            <span className={`topbar-user-role ${role === 'admin' ? 'admin' : role === 'editor' ? 'editor' : 'viewer'}`}>
              {role === 'admin' ? 'Admin' : role === 'editor' ? 'Editor' : 'Viewer'}
            </span>
          </div>
        )}
        <button
          type="button"
          className="btn ghost topbar-logout-btn"
          onClick={logout}
          aria-label="ออกจากระบบ"
          title={`ออกจากระบบ (${user?.email})`}
        >
          <LogOut size={14} strokeWidth={1.75} />
          <span>ออกจากระบบ</span>
        </button>
      </div>
    </div>
  );
}
