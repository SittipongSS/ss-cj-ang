import { Plus, Search, X, MapPin } from 'lucide-react';
import { useTracking } from '../../context/TrackingContext';
import { getDefaultDeliveryDate } from '../../utils/dateHelpers';

// สถานที่ส่งสินค้า — ตรงกับที่ใช้ใน ProductionTracker
const DESTINATION_OPTIONS = [
  { value: 'บางปะกง',  label: 'บางปะกง' },
  { value: 'โพธาราม',  label: 'โพธาราม' },
  { value: 'ขอนแก่น',  label: 'ขอนแก่น' },
];

export default function POAddForm({
  newPoNumber,
  setNewPoNumber,
  newPoDate,
  setNewPoDate,
  newPoReceivedDate,
  setNewPoReceivedDate,
  newPoQuoteRef,
  setNewPoQuoteRef,
  newPoEntries,
  setNewPoEntries,
  handlePoEntryChange,
  addPoRow,
  removePoRow,
  handleAddSubmit,
  setPickerOpenForRow,
  setPickerOpenForBatch,
  setShowAddForm
}) {
  const { products } = useTracking();

  return (
    <div className="glass-panel glow-gold" style={{ padding: '2rem', marginBottom: '2rem' }}>
      <h3>✍️ บันทึกรายการ Purchase Order (PO) จากสหมิตร (กรอกพร้อมกันได้หลายรายการ)</h3>
      <p style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '1.5rem' }}>กรอกรายละเอียดใบสั่งซื้อสั่งของจริง โดยท่านสามารถกดเพิ่มหรือลบแถวเพื่อบันทึกทีละหลายรายการได้</p>

      <form onSubmit={handleAddSubmit}>
        {/* ===== Header fields ===== */}
        <div style={{ display: 'flex', gap: '14px', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
          {/* เลข PO — ใส่ที่เดียวสำหรับทุกรายการในชุดนี้ */}
          <div className="form-group" style={{ flex: '1 1 180px' }}>
            <label>เลขที่ใบ PO <span style={{ color: 'var(--red)', fontWeight: 700 }}>*</span></label>
            <input
              type="text"
              className="premium-input"
              required
              placeholder="เช่น PO-2606-050"
              value={newPoNumber}
              onChange={(e) => setNewPoNumber(e.target.value)}
            />
          </div>
          <div className="form-group" style={{ flex: '1 1 180px' }}>
            <label>วันที่ออกเอกสารสั่งซื้อ</label>
            <input
              type="date"
              className="premium-input"
              required
              value={newPoDate}
              onChange={(e) => setNewPoDate(e.target.value)}
            />
          </div>
          <div className="form-group" style={{ flex: '1 1 180px' }}>
            <label>วันที่ได้รับ PO จริง <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: '11px' }}>— Lead Time</span></label>
            <input
              type="date"
              className="premium-input"
              required
              value={newPoReceivedDate}
              onChange={(e) => setNewPoReceivedDate(e.target.value)}
            />
          </div>
          <div className="form-group" style={{ flex: '1 1 200px' }}>
            <label>เลขที่ใบเสนอราคา <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: '11px' }}>— optional</span></label>
            <input
              type="text"
              className="premium-input"
              placeholder="เช่น QT-2606-001"
              value={newPoQuoteRef}
              onChange={(e) => setNewPoQuoteRef(e.target.value)}
            />
          </div>
        </div>

        {/* ===== Rows table ===== */}
        <div className="premium-table-wrapper" style={{ marginBottom: '1.5rem' }}>
          <table className="premium-table form-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th style={{ width: '35%' }}>รายการสินค้า</th>
                <th style={{ width: '14%', textAlign: 'right' }}>จำนวน (ชิ้น)</th>
                <th style={{ width: '22%' }}>วันกำหนดรับของ</th>
                <th style={{ width: '24%' }}>สถานที่ส่ง</th>
                <th style={{ width: '5%', textAlign: 'center' }}></th>
              </tr>
            </thead>
            <tbody>
              {newPoEntries.map((entry, index) => {
                const selProd = products.find(p => p.sku === entry.productSku);
                return (
                  <tr key={index}>
                    {/* สินค้า */}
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
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                            <span style={{ fontFamily: 'monospace', fontSize: '10.5px', color: 'var(--text-3)', marginRight: '6px' }}>{selProd.sku}</span>
                            <strong>{selProd.name}</strong>
                          </span>
                        ) : (
                          <span>เลือกสินค้า...</span>
                        )}
                        <Search size={12} style={{ color: 'var(--text-3)', flexShrink: 0 }} />
                      </button>
                    </td>

                    {/* จำนวน */}
                    <td data-label="จำนวน (ชิ้น)">
                      <input
                        type="number"
                        className="premium-input"
                        style={{ textAlign: 'right', width: '100%' }}
                        placeholder="เช่น 1000"
                        required
                        value={entry.quantity}
                        onChange={(e) => handlePoEntryChange(index, 'quantity', e.target.value)}
                      />
                    </td>

                    {/* วันรับของ */}
                    <td data-label="วันกำหนดรับของ">
                      <input
                        type="date"
                        className="premium-input"
                        style={{ width: '100%' }}
                        required
                        value={entry.deliveryDate}
                        onChange={(e) => handlePoEntryChange(index, 'deliveryDate', e.target.value)}
                      />
                    </td>

                    {/* สถานที่ส่ง — styled button group */}
                    <td data-label="สถานที่ส่ง">
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {DESTINATION_OPTIONS.map((opt) => {
                          const selected = (entry.destination || 'บางปะกง') === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => handlePoEntryChange(index, 'destination', opt.value)}
                              style={{
                                flex: 1,
                                padding: '4px 6px',
                                fontSize: '11px',
                                fontWeight: selected ? 700 : 400,
                                borderRadius: '6px',
                                border: `1px solid ${selected ? 'var(--teal)' : 'var(--border)'}`,
                                background: selected ? 'var(--teal-soft)' : 'var(--panel-2)',
                                color: selected ? 'var(--teal)' : 'var(--text-2)',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '3px',
                                transition: 'all 0.12s'
                              }}
                            >
                              {selected && <MapPin size={10} />}
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>

                    {/* ลบแถว */}
                    <td data-label="การจัดการ" align="center">
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '6px', minWidth: 'auto', height: 'auto', background: 'rgba(244, 63, 94, 0.15)', color: 'var(--red)', border: 'none', borderRadius: '4px', cursor: 'pointer', width: '100%', justifyContent: 'center' }}
                        disabled={newPoEntries.length === 1}
                        onClick={() => removePoRow(index)}
                      >
                        <X size={14} />
                        <span className="mobile-only-inline" style={{ marginLeft: '6px', fontSize: '12px' }}>ลบ</span>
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
            <button type="button" className="btn btn-secondary" onClick={addPoRow}>
              <Plus size={14} />
              <span>เพิ่มรายการ</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setPickerOpenForBatch(true)} style={{ borderColor: 'var(--green)', color: 'var(--green)' }}>
              <Search size={14} />
              <span>เพิ่มหลายสินค้าทีเดียว</span>
            </button>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="submit" className="btn btn-primary">บันทึกข้อมูล PO ทั้งหมด ({newPoEntries.length} รายการ)</button>
            <button type="button" className="btn btn-secondary" onClick={() => {
              setShowAddForm(false);
              setNewPoNumber('');
              setNewPoEntries([{ productSku: products[0]?.sku || '', quantity: '', deliveryDate: getDefaultDeliveryDate(), destination: 'บางปะกง' }]);
              setNewPoQuoteRef('');
            }}>ยกเลิก</button>
          </div>
        </div>
      </form>
    </div>
  );
}
