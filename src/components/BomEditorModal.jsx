import { useState, useEffect } from 'react';
import { useTracking } from '../context/TrackingContext';
import { Package, Plus, Trash2, X, Save } from 'lucide-react';

export default function BomEditorModal({ isOpen, onClose, productSku, productName }) {
  const { components, productBom, saveProductBom } = useTracking();
  const [items, setItems] = useState([]);
  const [isSaving, setIsSaving] = useState(false);

  // Initialize items when modal opens
  useEffect(() => {
    if (isOpen && productSku) {
      const existing = productBom.filter(b => b.productSku === productSku);
      setItems(existing.map(b => ({ id: b.id, componentId: b.componentId, quantity: b.quantity })));
    }
  }, [isOpen, productSku, productBom]);

  if (!isOpen) return null;

  const handleAddItem = () => {
    setItems([...items, { id: `temp-${Date.now()}`, componentId: '', quantity: 1 }]);
  };

  const handleRemoveItem = (index) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleChangeItem = (index, field, value) => {
    const newItems = [...items];
    if (field === 'quantity') {
      newItems[index][field] = Number(value);
    } else {
      newItems[index][field] = value;
    }
    setItems(newItems);
  };

  const handleSave = async () => {
    // Validate
    const validItems = items.filter(item => item.componentId && item.quantity > 0);
    
    // Check for duplicates
    const uniqueIds = new Set(validItems.map(item => item.componentId));
    if (uniqueIds.size !== validItems.length) {
      alert('มี PM ซ้ำกันในรายการ กรุณาตรวจสอบ');
      return;
    }

    setIsSaving(true);
    // Prepare for DB (remove temp ids)
    const bomToSave = validItems.map(item => ({
      componentId: item.componentId,
      quantity: item.quantity
    }));

    const success = await saveProductBom(productSku, bomToSave);
    setIsSaving(false);
    if (success) {
      onClose();
    }
  };

  // Find components not yet selected (for dropdown)
  const availableComponents = components.filter(c => c.isActive !== false).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="overlay" style={{ zIndex: 2000 }} onClick={onClose}>
      <div className="glass-panel" style={{
        width: '100%', maxWidth: '600px', maxHeight: '90vh',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
        borderRadius: '16px'
      }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel-2)' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 600 }}>
              <div style={{ background: 'var(--accent)', color: '#fff', padding: '8px', borderRadius: '10px', display: 'flex' }}>
                <Package size={20} />
              </div>
              จัดการสูตรและส่วนประกอบ (BOM)
            </h2>
            <p style={{ margin: '8px 0 0 42px', fontSize: '13px', color: 'var(--text-2)' }}>{productName} (SKU: {productSku})</p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onClose} style={{ padding: '8px' }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '32px', overflowY: 'auto', flex: 1 }}>
          {items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', border: '1px dashed var(--border)', borderRadius: '12px', color: 'var(--text-3)', background: 'var(--panel-2)' }}>
              <Package size={48} style={{ opacity: 0.3, marginBottom: '16px' }} />
              <p style={{ fontSize: '15px' }}>ยังไม่มีรายการ PM ใน BOM</p>
              <button type="button" className="btn btn-primary" style={{ marginTop: '16px', padding: '10px 20px', borderRadius: '12px', boxShadow: '0 4px 12px color-mix(in srgb, var(--accent) 30%, transparent)' }} onClick={handleAddItem}>
                <Plus size={16} />
                เพิ่ม PM รายการแรก
              </button>
            </div>
          ) : (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px 60px', gap: '12px', marginBottom: '8px', padding: '0 8px', fontSize: '13px', color: 'var(--text-2)', fontWeight: 'bold' }}>
                <div>PM (Packaging Material)</div>
                <div style={{ textAlign: 'right' }}>จำนวน (ต่อ 1 ชิ้น)</div>
                <div></div>
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {items.map((item, idx) => (
                  <div key={item.id} style={{ display: 'grid', gridTemplateColumns: '1fr 140px 60px', gap: '12px', alignItems: 'center', background: 'var(--panel-2)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border)' }}>
                    <div>
                      <select
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', fontSize: '14px', outline: 'none', transition: 'border 0.2s' }}
                        onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                        onBlur={e => e.target.style.borderColor = 'var(--border)'}
                        value={item.componentId}
                        onChange={(e) => handleChangeItem(idx, 'componentId', e.target.value)}
                      >
                        <option value="">-- เลือก PM --</option>
                        {availableComponents.map(c => (
                          <option key={c.id} value={c.id}>{c.code} - {c.name} ({c.unit})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <input
                        type="number"
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', fontSize: '14px', outline: 'none', transition: 'border 0.2s', textAlign: 'right' }}
                        onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                        onBlur={e => e.target.style.borderColor = 'var(--border)'}
                        min="0"
                        step="0.0001"
                        value={item.quantity === 0 ? '' : item.quantity}
                        onChange={(e) => handleChangeItem(idx, 'quantity', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        style={{ background: 'var(--red-soft)', border: 'none', color: 'var(--red)', cursor: 'pointer', padding: '10px', borderRadius: '10px', display: 'inline-flex' }}
                        onClick={() => handleRemoveItem(idx)}
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: '24px' }}>
                <button type="button" className="btn btn-secondary" style={{ fontSize: '14px', padding: '10px 20px', borderRadius: '10px', color: 'var(--accent)', border: '1px solid var(--accent)' }} onClick={handleAddItem}>
                  <Plus size={16} /> เพิ่ม PM
                </button>
              </div>
            </div>
          )}
        </div>

        <div style={{ padding: '24px 32px', borderTop: '1px solid var(--border)', background: 'var(--panel-2)', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <button type="button" className="btn btn-secondary" style={{ padding: '12px 24px', borderRadius: '12px', fontWeight: 600 }} onClick={onClose} disabled={isSaving}>
            ยกเลิก
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={isSaving} style={{ padding: '12px 32px', borderRadius: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 12px color-mix(in srgb, var(--accent) 30%, transparent)' }}>
            {isSaving ? <span className="loading-spinner" style={{ width: '16px', height: '16px', borderWidth: '2px' }} /> : <Save size={18} />}
            <span>บันทึก BOM</span>
          </button>
        </div>
      </div>
    </div>
  );
}
