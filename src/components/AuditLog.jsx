import { useState, useEffect, useCallback } from 'react';
import { fetchAuditLogs } from '../services/auditService';
import { RefreshCw, Search, X, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
const ACTION_LABELS = {
  CREATE: { label: 'เพิ่มข้อมูล', color: 'var(--green)' },
  UPDATE: { label: 'แก้ไขข้อมูล', color: 'var(--amber)' },
  DELETE: { label: 'ลบข้อมูล', color: 'var(--red)' },
  IMPORT: { label: 'นำเข้าข้อมูล', color: 'var(--blue)' },
  BULK_DELETE: { label: 'ลบเป็นชุด', color: 'var(--red)' },
  SHIFT: { label: 'เลื่อนเดือน', color: 'var(--violet, #7c3aed)' },
  COVERAGE: { label: 'ครอบคลุม PO', color: 'var(--teal, #0891b2)' },
};

const TABLE_LABELS = {
  products: 'สินค้า',
  forecasts: 'Forecast',
  purchase_orders: 'PO',
};

export default function AuditLog() {
  const { isAdmin } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterTable, setFilterTable] = useState('');
  const [filterAction, setFilterAction] = useState('');
  const [searchEmail, setSearchEmail] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAuditLogs({
        limit: 200,
        tableName: filterTable || undefined,
        action: filterAction || undefined,
        userEmail: searchEmail || undefined,
      });
      setLogs(data);
    } catch (err) {
      setError(err.message || 'โหลดข้อมูลไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, [filterTable, filterAction, searchEmail]);

  useEffect(() => { loadLogs(); }, [loadLogs]);

  const formatDateTime = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hr = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hr}:${min} น.`;
  };

  if (!isAdmin) {
    return (
      <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', marginTop: '20px' }}>
        <ShieldAlert size={48} color="var(--danger)" style={{ marginBottom: '16px' }} />
        <h2>Access Denied</h2>
        <p style={{ color: 'var(--text-2)' }}>เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถเข้าถึงหน้านี้ได้</p>
      </div>
    );
  }

  return (
    <div>
      <div className="top-header">
        <div className="page-title-area">
          <p>Activity History</p>
          <h1>ประวัติการใช้งาน <span className="text-gradient-gold">(Audit Log)</span></h1>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={loadLogs} disabled={loading}>
            <RefreshCw size={16} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-panel" style={{ padding: '1.25rem', marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
        <div style={{ position: 'relative', minWidth: '200px' }}>
          <input
            type="text"
            className="premium-input"
            style={{ paddingLeft: '2.5rem', width: '100%' }}
            placeholder="ค้นหาตาม email..."
            value={searchEmail}
            onChange={e => setSearchEmail(e.target.value)}
          />
          <Search size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-2)' }} />
        </div>
        <select className="premium-input" style={{ minWidth: '140px' }} value={filterTable} onChange={e => setFilterTable(e.target.value)}>
          <option value="">ทุกตาราง</option>
          <option value="products">สินค้า</option>
          <option value="forecasts">Forecast</option>
          <option value="purchase_orders">PO</option>
        </select>
        <select className="premium-input" style={{ minWidth: '160px' }} value={filterAction} onChange={e => setFilterAction(e.target.value)}>
          <option value="">ทุก Action</option>
          <option value="CREATE">เพิ่มข้อมูล</option>
          <option value="UPDATE">แก้ไขข้อมูล</option>
          <option value="DELETE">ลบข้อมูล</option>
          <option value="IMPORT">นำเข้าข้อมูล</option>
          <option value="SHIFT">เลื่อนเดือน</option>
          <option value="COVERAGE">ครอบคลุม PO</option>
        </select>
        {(filterTable || filterAction || searchEmail) && (
          <button className="btn-clear-filter"
            onClick={() => { setFilterTable(''); setFilterAction(''); setSearchEmail(''); }}>
            <X size={12} /> ล้างตัวกรอง
          </button>
        )}
        <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--text-2)' }}>
          {logs.length} รายการ
        </span>
      </div>

      {/* Log Table */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-2)' }}>กำลังโหลด...</div>
        ) : error ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--red)' }}>{error}</div>
        ) : logs.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-2)' }}>ไม่พบประวัติการใช้งาน</div>
        ) : (
          <div className="premium-table-wrapper">
            <table className="premium-table">
              <thead>
                <tr>
                  <th style={{ width: '160px' }}>วันที่/เวลา</th>
                  <th style={{ width: '180px' }}>ผู้ใช้งาน</th>
                  <th style={{ width: '110px' }}>Action</th>
                  <th style={{ width: '90px' }}>ตาราง</th>
                  <th>รายละเอียด</th>
                </tr>
              </thead>
              <tbody>
                {logs.map(log => {
                  const actionInfo = ACTION_LABELS[log.action] || { label: log.action, color: 'var(--text-2)' };
                  return (
                    <tr key={log.id}>
                      <td style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>{formatDateTime(log.created_at)}</td>
                      <td style={{ fontSize: '12px' }}>
                        <span style={{ fontFamily: 'monospace', fontSize: '11px' }}>{log.user_email || '-'}</span>
                      </td>
                      <td>
                        <span style={{
                          fontSize: '11px', fontWeight: 600, padding: '2px 8px',
                          borderRadius: '9999px', background: `color-mix(in oklab, ${actionInfo.color} 15%, transparent)`,
                          color: actionInfo.color, border: `1px solid color-mix(in oklab, ${actionInfo.color} 30%, transparent)`
                        }}>
                          {actionInfo.label}
                        </span>
                      </td>
                      <td style={{ fontSize: '12px', color: 'var(--text-2)' }}>
                        {TABLE_LABELS[log.table_name] || log.table_name}
                      </td>
                      <td style={{ fontSize: '12.5px' }}>{log.description}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
