import { useState, useEffect } from 'react';
import { useTracking } from '../context/TrackingContext';
import { X, ArrowDownRight, ArrowUpRight, Cpu, Clock } from 'lucide-react';

const InventoryHistoryModal = ({ component, onClose }) => {
  const { getInventoryMovements } = useTracking();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHistory = async () => {
      setLoading(true);
      const data = await getInventoryMovements(component.id);
      setHistory(data);
      setLoading(false);
    };
    fetchHistory();
  }, [component.id, getInventoryMovements]);

  const formatDate = (isoString) => {
    if (!isoString) return '-';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '-';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
  };

  const getMovementInfo = (type) => {
    switch (type) {
      case 'in': return { label: 'รับเข้า', color: 'var(--green)', icon: <ArrowDownRight size={14} /> };
      case 'out': return { label: 'เบิกออก', color: 'var(--red)', icon: <ArrowUpRight size={14} /> };
      case 'auto_deduct': return { label: 'ตัดอัตโนมัติ', color: 'var(--amber)', icon: <Cpu size={14} /> };
      default: return { label: type, color: 'var(--text)', icon: null };
    }
  };

  return (
    <div 
      className="overlay" 
      style={{ zIndex: 2000 }}
      onClick={onClose}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%', maxWidth: '600px', maxHeight: '90vh',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          borderRadius: '16px'
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel-2)' }}>
          <h2 style={{ fontSize: '20px', margin: 0, fontWeight: 600, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ background: 'var(--accent)', color: '#fff', padding: '8px', borderRadius: '10px', display: 'flex' }}>
              <Clock size={20} />
            </div>
            ประวัติการใช้ PM
          </h2>
          <button className="btn btn-secondary" style={{ padding: '8px' }} onClick={onClose}><X size={18} /></button>
        </div>
        
        <div style={{ overflowY: 'auto', flex: 1, padding: '32px' }}>
          <div style={{ marginBottom: '24px', padding: '16px 20px', background: 'var(--panel-2)', borderRadius: '12px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '13px', color: 'var(--text-2)', marginBottom: '4px' }}>PM</div>
            <div style={{ fontSize: '18px', fontWeight: 'bold', color: 'var(--text)' }}>{component.sku} - {component.name}</div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-2)' }}>กำลังโหลดประวัติ...</div>
          ) : history.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-3)' }}>ไม่มีประวัติการเคลื่อนไหว</div>
          ) : (
            <div className="table-responsive">
              <table className="premium-table" style={{ width: '100%', fontSize: '13px' }}>
                <thead style={{ position: 'sticky', top: 0, background: 'var(--bg)', zIndex: 1 }}>
                  <tr>
                    <th>วันที่ - เวลา</th>
                    <th>ประเภท</th>
                    <th style={{ textAlign: 'right' }}>จำนวน</th>
                    <th>หมายเหตุ/อ้างอิง</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(item => {
                    const info = getMovementInfo(item.movement_type);
                    return (
                      <tr key={item.id}>
                        <td style={{ color: 'var(--text-2)' }}>{formatDate(item.movement_date)}</td>
                        <td>
                          <span className={`status-pill ${item.movement_type === 'in' ? 'success' : item.movement_type === 'out' ? 'danger' : 'warning'}`} style={{ gap: '4px' }}>
                            {info.icon}
                            {info.label}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 600, color: item.movement_type === 'in' ? 'var(--green)' : item.movement_type === 'out' ? 'var(--red)' : 'var(--amber)' }}>
                          {item.movement_type === 'in' ? '+' : '-'}{item.quantity.toLocaleString()}
                        </td>
                        <td style={{ color: 'var(--text-2)' }}>
                          {item.reference_id && <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text)' }}>Ref: {item.reference_id}</div>}
                          {item.notes && <div>{item.notes}</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InventoryHistoryModal;
