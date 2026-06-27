import { Plus, Search, X, Edit2 } from 'lucide-react';
import { useTracking } from '../../context/TrackingContext';
import { getMonthRange } from '../../utils/dateHelpers';

export default function ForecastAddForm({ 
  newFcEntries,
  newFcDate,
  setNewFcDate,
  addFcRow,
  removeFcRow,
  handleFcEntryChange,
  handleAddSubmit,
  setPickerOpenForRow, 
  setPickerOpenForBatch,
  onClose
}) {
  const { products } = useTracking();
  const months = getMonthRange(8);

  const formatMonth = (ym) => {
    const dt = new Date(ym + '-02');
    return `${dt.toLocaleDateString('th-TH', { month: 'long' })} ${dt.getFullYear()}`;
  };

  return (
    <div className="glass-panel glow-emerald" style={{ padding: '24px', marginBottom: '24px' }}>
      <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Edit2 size={16} /> บันทึก / อัปเดตรายการ Forecast (กรอกพร้อมกันได้หลายรายการ)
      </h3>
      <p style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '1.5rem' }}>
        กรอกข้อมูลอัปเดต Forecast รายเดือน โดยท่านสามารถเพิ่มหรือลบแถวเพื่อกรอกข้อมูลหลายรายการพร้อมกันได้ ยอดที่ซ้ำในเดือนเดียวกันจะสร้างเวอร์ชันประวัติอัปเดตอัตโนมัติ
      </p>
      <form onSubmit={handleAddSubmit}>
        <div className="form-group" style={{ marginBottom: '1.25rem', maxWidth: '300px' }}>
          <label>วันที่ส่ง/อัปเดตข้อมูล (สำหรับทุกรายการในชุดนี้)</label>
          <input type="date" className="premium-input" value={newFcDate} onChange={(e) => setNewFcDate(e.target.value)} />
        </div>
        <div className="premium-table-wrapper" style={{ marginBottom: '1.5rem' }}>
          <table className="premium-table form-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th style={{ width: '45%' }}>รายการสินค้า</th>
                <th style={{ width: '30%' }}>สำหรับเป้าหมายเดือน</th>
                <th style={{ width: '20%', textAlign: 'right' }}>จำนวนที่ต้องการ (ชิ้น)</th>
                <th style={{ width: '5%', textAlign: 'center' }}></th>
              </tr>
            </thead>
            <tbody>
              {newFcEntries.map((entry, index) => {
                const selProd = products.find(p => p.sku === entry.productSku);
                return (
                <tr key={index}>
                  <td data-label="รายการสินค้า">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setPickerOpenForRow(index)}
                      style={{
                        width: '100%',
                        padding: '0.45rem 10px',
                        background: 'var(--panel-2)',
                        border: '1px solid var(--border)',
                        borderRadius: '6px',
                        justifyContent: 'space-between',
                        textAlign: 'left',
                        color: selProd ? 'var(--text)' : 'var(--text-3)',
                        fontSize: '12.5px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      {selProd ? (
                        <span style={{ overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column', gap: '1px', alignItems: 'flex-start' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--text-3)' }}>{selProd.sku}</span>
                            <strong style={{ fontSize: '12.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selProd.name}</strong>
                          </span>
                          <span style={{ display: 'flex', gap: '4px' }}>
                            {selProd.category && (
                              <span style={{ fontSize: '9px', fontWeight: 600, color: 'var(--blue)', background: 'var(--blue-soft)', borderRadius: '4px', padding: '1px 5px' }}>{selProd.category}</span>
                            )}
                            {selProd.volume && (
                              <span style={{ fontSize: '9px', fontWeight: 600, color: 'var(--text-2)', background: 'var(--panel-2)', borderRadius: '4px', padding: '1px 5px' }}>{selProd.volume}</span>
                            )}
                          </span>
                        </span>
                      ) : (
                        <span>เลือกสินค้า...</span>
                      )}
                      <Search size={12} style={{ color: 'var(--text-3)', flexShrink: 0 }} />
                    </button>
                  </td>
                  <td data-label="สำหรับเป้าหมายเดือน">
                    <select className="premium-input premium-select" style={{ width: '100%', padding: '0.4rem 10px' }} value={entry.month} onChange={(e) => handleFcEntryChange(index, 'month', e.target.value)}>
                      {months.map(m => (<option key={m} value={m}>{formatMonth(m)}</option>))}
                    </select>
                  </td>
                  <td data-label="จำนวนที่ต้องการ (ชิ้น)">
                    <input type="number" className="premium-input" style={{ textAlign: 'right', width: '100%' }} placeholder="เช่น 1500" required value={entry.quantity} onChange={(e) => handleFcEntryChange(index, 'quantity', e.target.value)} />
                  </td>
                  <td data-label="การจัดการ" align="center">
                    <button type="button" className="btn" style={{ padding: '6px', minWidth: 'auto', height: 'auto', background: 'rgba(244, 63, 94, 0.15)', color: 'var(--red)', border: 'none', borderRadius: '4px', cursor: 'pointer', width: '100%', justifyContent: 'center' }} disabled={newFcEntries.length === 1} onClick={() => removeFcRow(index)}>
                      <X size={14} />
                      <span className="mobile-only-inline" style={{ marginLeft: '6px', fontSize: '12px' }}>ลบรายการนี้</span>
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={addFcRow}>
              <Plus size={14} /><span>เพิ่มรายการ</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setPickerOpenForBatch(true)} style={{ borderColor: 'var(--amber)', color: 'var(--amber)' }}>
              <Search size={14} /><span>เพิ่มหลายสินค้าทีเดียว</span>
            </button>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="submit" className="btn btn-primary">บันทึกข้อมูลทั้งหมด ({newFcEntries.length} รายการ)</button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>ยกเลิก</button>
          </div>
        </div>
      </form>
    </div>
  );
}
