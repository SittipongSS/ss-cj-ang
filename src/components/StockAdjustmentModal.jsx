import { useState } from 'react';
import { PackagePlus, PackageMinus, X } from 'lucide-react';
import { useTracking } from '../context/TrackingContext';

export default function StockAdjustmentModal({ isOpen, onClose, component }) {
  const { addInventoryMovement } = useTracking();
  const [movementType, setMovementType] = useState('in'); // 'in' or 'out'
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !component) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!quantity || quantity <= 0) {
      alert('กรุณาระบุจำนวนให้ถูกต้อง');
      return;
    }
    
    setIsSubmitting(true);
    const success = await addInventoryMovement(
      component.id,
      movementType,
      quantity,
      'manual_adjustment',
      notes
    );
    setIsSubmitting(false);

    if (success) {
      setQuantity('');
      setNotes('');
      onClose();
    }
  };

  return (
    <div className="overlay" style={{ zIndex: 2000 }} onClick={onClose}>
      <div className="glass-panel" style={{
        width: '100%', maxWidth: '500px', maxHeight: '90vh',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
        borderRadius: '16px',
        color: 'var(--text)'
      }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel-2)' }}>
          <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 600 }}>
            <div style={{
              padding: '8px', borderRadius: '10px',
              backgroundColor: 'var(--accent)', color: '#fff',
              display: 'flex', justifyContent: 'center', alignItems: 'center'
            }}>
              {movementType === 'in' ? <PackagePlus size={20} /> : <PackageMinus size={20} />}
            </div>
            ปรับปรุงสต๊อก: {component.name}
          </h2>
          <button className="btn btn-secondary" style={{ padding: '8px' }} onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '32px', overflowY: 'auto', flex: 1 }}>
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'flex', gap: '16px', marginBottom: '32px' }}>
              <button
                type="button"
                onClick={() => setMovementType('in')}
                style={{
                  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  gap: '8px', padding: '24px 16px', borderRadius: '12px',
                  border: `2px solid ${movementType === 'in' ? 'var(--green)' : 'var(--border)'}`,
                  backgroundColor: movementType === 'in' ? 'var(--green-soft)' : 'var(--bg)',
                  cursor: 'pointer', transition: 'border-color 0.2s, background 0.2s, color 0.2s, box-shadow 0.2s',
                  color: movementType === 'in' ? 'var(--green)' : 'var(--text-3)',
                  boxShadow: movementType === 'in' ? '0 8px 24px rgba(74, 222, 128, 0.15)' : 'none'
                }}
              >
                <PackagePlus size={32} />
                <span style={{ fontWeight: 600, fontSize: '15px' }}>รับเข้าสต๊อก (In)</span>
              </button>
              <button
                type="button"
                onClick={() => setMovementType('out')}
                style={{
                  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  gap: '8px', padding: '24px 16px', borderRadius: '12px',
                  border: `2px solid ${movementType === 'out' ? 'var(--red)' : 'var(--border)'}`,
                  backgroundColor: movementType === 'out' ? 'var(--red-soft)' : 'var(--bg)',
                  cursor: 'pointer', transition: 'border-color 0.2s, background 0.2s, color 0.2s, box-shadow 0.2s',
                  color: movementType === 'out' ? 'var(--red)' : 'var(--text-3)',
                  boxShadow: movementType === 'out' ? '0 8px 24px rgba(248, 113, 113, 0.15)' : 'none'
                }}
              >
                <PackageMinus size={32} />
                <span style={{ fontWeight: 600, fontSize: '15px' }}>เบิกออก (Out)</span>
              </button>
            </div>

            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, color: 'var(--text-2)' }}>จำนวน ({component.unit}) <span style={{ color: 'var(--red)' }}>*</span></label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={quantity}
                onChange={e => setQuantity(e.target.value)}
                required
                style={{ width: '100%', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', fontSize: '14px', outline: 'none', transition: 'border 0.2s' }}
                onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
                placeholder="0.00"
              />
            </div>

            <div style={{ marginBottom: '32px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, color: 'var(--text-2)' }}>หมายเหตุ</label>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                style={{ width: '100%', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', fontSize: '14px', outline: 'none', transition: 'border 0.2s', minHeight: '100px', resize: 'vertical' }}
                onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
                placeholder="เช่น เบิกเทส R&D, ยอดยกมา, คืนของเสีย..."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button 
                type="button" 
                onClick={onClose} 
                style={{ padding: '12px 24px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--panel-2)', color: 'var(--text)', fontWeight: 600, cursor: 'pointer' }}
              >
                ยกเลิก
              </button>
              <button 
                type="submit" 
                disabled={isSubmitting} 
                style={{ padding: '12px 32px', borderRadius: '12px', border: 'none', background: movementType === 'in' ? 'var(--green)' : 'var(--red)', color: '#fff', fontWeight: 600, cursor: 'pointer', boxShadow: movementType === 'in' ? '0 4px 12px color-mix(in srgb, var(--green) 30%, transparent)' : '0 4px 12px color-mix(in srgb, var(--red) 30%, transparent)' }}
              >
                {isSubmitting ? 'กำลังบันทึก...' : 'บันทึกสต๊อก'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
