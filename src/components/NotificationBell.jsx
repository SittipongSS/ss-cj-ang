import { useState, useRef, useEffect, useMemo } from 'react';
import { useProjects } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, MessageSquare, Flag } from 'lucide-react';

const timeAgo = (dateStr) => {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffMins = Math.round(diffMs / 60000);
  if (diffMins < 1) return 'เมื่อสักครู่';
  if (diffMins < 60) return `${diffMins} นาทีที่แล้ว`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs} ชั่วโมงที่แล้ว`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 30) return `${diffDays} วันที่แล้ว`;
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'short' }).format(new Date(dateStr));
};

export default function NotificationBell() {
  const { notifications, projects, projectUpdates, markNotificationRead, markAllNotificationsReadForUser } = useProjects();
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const userName = user?.user_metadata?.name || user?.email;
  const userEmail = user?.email;

  const myNotifications = useMemo(() => {
    if (!userName) return [];
    // กรองเอาเฉพาะอันที่เป็นของเรา (เช็คทั้งชื่อและอีเมล) และเรียงจากใหม่ไปเก่า
    return notifications
      .filter(n => n.user_name === userName || n.user_name === userEmail)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [notifications, userName, userEmail]);

  const unreadCount = myNotifications.filter(n => !n.is_read).length;

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotificationClick = (n) => {
    if (!n.is_read) {
      markNotificationRead(n.id);
    }
    setIsOpen(false);
    
    // หา project_id จาก update_id ที่อยู่ใน notification → project_updates
    if (n.update_id && projectUpdates) {
      const update = projectUpdates.find(u => u.id === n.update_id);
      if (update && update.project_id) {
        navigate(`/projects/${update.project_id}`);
        return;
      }
    }
    
    navigate('/projects');
  };

  const handleMarkAllAsRead = () => {
    if (userName) markAllNotificationsReadForUser(userName);
  };

  // หาชื่อโปรเจกต์สำหรับแสดงใน notification
  const getProjectInfo = (n) => {
    if (!n.update_id || !projectUpdates) return null;
    const update = projectUpdates.find(u => u.id === n.update_id);
    if (!update) return null;
    const proj = projects.find(p => p.id === update.project_id);
    return proj ? `${proj.code}` : null;
  };

  if (!userName) return null;

  return (
    <div style={{ position: 'relative' }} ref={containerRef}>
      <button
        type="button"
        className="btn ghost icon-only"
        onClick={() => setIsOpen(!isOpen)}
        style={{ position: 'relative', width: '36px', height: '36px', borderRadius: '50%' }}
      >
        <Bell size={18} strokeWidth={1.75} color="var(--text-1)" />
        {unreadCount > 0 && (
          <span style={{
            position: 'absolute', top: '4px', right: '4px', background: 'var(--red)', color: '#fff',
            fontSize: '10px', fontWeight: 700, width: '16px', height: '16px', borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--bg)'
          }}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div style={{
          position: 'absolute', top: '100%', right: 0, marginTop: '8px', width: '340px',
          background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '12px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000, overflow: 'hidden', display: 'flex', flexDirection: 'column'
        }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel-2)' }}>
            <span style={{ fontSize: '14px', fontWeight: 600 }}>การแจ้งเตือน</span>
            {unreadCount > 0 && (
              <button onClick={handleMarkAllAsRead} style={{ background: 'none', border: 'none', color: 'var(--blue)', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Check size={12} /> อ่านทั้งหมด
              </button>
            )}
          </div>
          
          <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
            {myNotifications.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-3)', fontSize: '13px' }}>
                ไม่มีการแจ้งเตือน
              </div>
            ) : (
              myNotifications.map(n => {
                const projCode = getProjectInfo(n);
                return (
                  <div
                    key={n.id}
                    onClick={() => handleNotificationClick(n)}
                    style={{
                      padding: '12px 16px', borderBottom: '1px solid var(--border)', cursor: 'pointer',
                      background: n.is_read ? 'transparent' : 'var(--accent-soft)',
                      display: 'flex', gap: '12px', alignItems: 'flex-start',
                      transition: 'background 0.2s'
                    }}
                    onMouseEnter={(e) => { if (n.is_read) e.currentTarget.style.background = 'var(--panel-2)'; }}
                    onMouseLeave={(e) => { if (n.is_read) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: `1px solid ${n.type === 'MENTION' ? 'var(--blue)' : 'var(--accent)'}` }}>
                      {n.type === 'MENTION' ? <Flag size={14} color="var(--blue)" /> : <MessageSquare size={14} color="var(--accent)" />}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '13px', color: 'var(--text-1)', lineHeight: 1.4 }}>
                        <span style={{ fontWeight: 600 }}>{n.sender_name}</span>{' '}
                        {n.type === 'MENTION' ? 'ได้แท็กคุณในโพสต์อัปเดต' : 'ได้คอมเมนต์ในโพสต์ที่คุณติดตาม'}
                      </div>
                      {projCode && (
                        <div style={{ fontSize: '11px', color: 'var(--blue)', marginTop: '2px', fontWeight: 600 }}>
                          📁 {projCode}
                        </div>
                      )}
                      <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '3px' }}>
                        {timeAgo(n.created_at)}
                      </div>
                    </div>
                    {!n.is_read && (
                      <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent)', marginTop: '12px' }} />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
