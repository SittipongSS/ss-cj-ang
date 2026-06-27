import { useState, useMemo, useEffect } from 'react';
import { Search, X, CheckCircle, Package, Filter } from 'lucide-react';
import { useTracking } from '../context/TrackingContext';

export default function ProductPickerModal({
  open,
  onClose,
  onConfirm,
  multiSelect = false,
  initialSelected = [],
  title = 'เลือกสินค้า',
  description = 'ค้นหา / กรองหมวด เลือกสินค้าที่ต้องการ',
  excludeSkus = []
}) {
  const { products, forecasts, pos } = useTracking();
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selected, setSelected] = useState(new Set(initialSelected));

  useEffect(() => {
    if (open) {
      setSelected(new Set(initialSelected));
      setSearchTerm('');
      setCategoryFilter('All');
    }
  }, [open]);

  const categories = useMemo(() => {
    const set = new Set();
    products.forEach(p => { if (p.category) set.add(p.category); });
    return ['All', ...Array.from(set).sort()];
  }, [products]);

  const stats = useMemo(() => {
    const map = {};
    products.forEach(p => {
      const fcCount = forecasts.filter(f => f.productSku === p.sku).length;
      const fcMonths = new Set(forecasts.filter(f => f.productSku === p.sku).map(f => f.effectiveMonth)).size;
      const poCount = pos.filter(po => po.productSku === p.sku).length;
      map[p.sku] = { fcCount, fcMonths, poCount };
    });
    return map;
  }, [products, forecasts, pos]);

  const filtered = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return products
      .filter(p => !excludeSkus.includes(p.sku))
      .filter(p => categoryFilter === 'All' || p.category === categoryFilter)
      .filter(p => {
        if (!term) return true;
        return (
          p.sku.toLowerCase().includes(term) ||
          p.name.toLowerCase().includes(term) ||
          (p.category && p.category.toLowerCase().includes(term))
        );
      });
  }, [products, searchTerm, categoryFilter, excludeSkus]);

  if (!open) return null;

  const toggleSku = (sku) => {
    if (multiSelect) {
      setSelected(prev => {
        const next = new Set(prev);
        if (next.has(sku)) next.delete(sku);
        else next.add(sku);
        return next;
      });
    } else {
      onConfirm([sku]);
      onClose();
    }
  };

  const handleConfirm = () => {
    onConfirm(Array.from(selected));
    onClose();
  };

  const formatPrice = (val) =>
    typeof val === 'number'
      ? val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : val;

  return (
    <div
      className="overlay"
      style={{ zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
      onClick={onClose}
    >
      <div
        className="glass-panel glow-gold"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '900px',
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          borderRadius: 'var(--radius)',
          overflow: 'hidden'
        }}
      >
        {/* Header */}
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <Package size={18} style={{ color: 'var(--amber)' }} />
              <h3 style={{ margin: 0, fontSize: '16px' }}>{title}</h3>
              {multiSelect && (
                <span className="status-pill info" style={{ fontSize: '10px', marginLeft: '8px' }}>
                  เลือกได้หลายตัว
                </span>
              )}
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-2)', margin: 0 }}>{description}</p>
          </div>
          <button className="btn btn-secondary" onClick={onClose} style={{ flexShrink: 0, padding: '6px 10px' }}>
            <X size={14} />
          </button>
        </div>

        {/* Filter bar */}
        <div style={{ padding: '14px 24px', borderBottom: '1px solid var(--border)', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', background: 'var(--panel-2)' }}>
          <div style={{ position: 'relative', flexGrow: 1, minWidth: '220px' }}>
            <input
              type="text"
              className="premium-input"
              style={{ width: '100%', paddingLeft: '2.4rem' }}
              placeholder="ค้นหา SKU / ชื่อ / หมวด..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
            />
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-2)' }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={13} style={{ color: 'var(--text-2)' }} />
            <select
              className="premium-input premium-select"
              style={{ padding: '0.45rem 0.9rem', fontSize: '12.5px' }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              {categories.map(c => (
                <option key={c} value={c}>{c === 'All' ? 'ทุกหมวด' : c}</option>
              ))}
            </select>
          </div>
          <span style={{ fontSize: '11.5px', color: 'var(--text-3)' }}>
            พบ <strong style={{ color: 'var(--text)' }}>{filtered.length}</strong> รายการ
          </span>
        </div>

        {/* Product list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-2)' }}>
              <Package size={28} style={{ opacity: 0.3, marginBottom: '8px' }} />
              <p style={{ fontSize: '12.5px', margin: 0 }}>ไม่พบสินค้าที่ตรงกับการค้นหา</p>
            </div>
          ) : (
            <table className="premium-table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  {multiSelect && <th style={{ width: '40px', textAlign: 'center' }}></th>}
                  <th style={{ width: '110px' }}>SKU</th>
                  <th>ชื่อสินค้า</th>
                  <th style={{ width: '100px' }}>หมวด</th>
                  <th style={{ width: '90px', textAlign: 'right' }}>ราคา</th>
                  <th style={{ width: '90px', textAlign: 'center' }}>FC ที่มี</th>
                  <th style={{ width: '70px', textAlign: 'center' }}>PO</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(p => {
                  const isSel = selected.has(p.sku);
                  const st = stats[p.sku] || { fcCount: 0, fcMonths: 0, poCount: 0 };
                  return (
                    <tr
                      key={p.sku}
                      onClick={() => toggleSku(p.sku)}
                      className="clickable-row"
                      style={{
                        background: isSel ? 'color-mix(in oklab, var(--amber) 12%, var(--panel))' : undefined,
                        borderLeft: isSel ? '3px solid var(--amber)' : '3px solid transparent'
                      }}
                    >
                      {multiSelect && (
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={isSel}
                            onChange={() => toggleSku(p.sku)}
                            onClick={(e) => e.stopPropagation()}
                            style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--amber)' }}
                          />
                        </td>
                      )}
                      <td><span style={{ fontFamily: 'monospace', fontSize: '11.5px', fontWeight: 'bold' }}>{p.sku}</span></td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '13px' }}>{p.name}</div>
                        {p.volume && (
                          <div style={{ fontSize: '10.5px', color: 'var(--text-3)' }}>{p.volume}</div>
                        )}
                      </td>
                      <td><span style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>{p.category || '-'}</span></td>
                      <td align="right"><span style={{ color: 'var(--amber)', fontWeight: 600, fontSize: '12.5px' }}>{formatPrice(p.price)}</span></td>
                      <td align="center">
                        {st.fcMonths > 0
                          ? <span className="status-pill info" style={{ fontSize: '10px' }}>{st.fcMonths} เดือน</span>
                          : <span style={{ fontSize: '10.5px', color: 'var(--text-3)' }}>ยังไม่มี</span>
                        }
                      </td>
                      <td align="center">
                        {st.poCount > 0
                          ? <span className="status-pill success" style={{ fontSize: '10px' }}>{st.poCount}</span>
                          : <span style={{ fontSize: '10.5px', color: 'var(--text-3)' }}>-</span>
                        }
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel-2)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>
            {multiSelect ? (
              <>เลือกแล้ว <strong style={{ color: 'var(--amber)' }}>{selected.size}</strong> รายการ</>
            ) : (
              <>คลิกที่แถวเพื่อเลือก</>
            )}
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn btn-secondary" onClick={onClose}>ยกเลิก</button>
            {multiSelect && (
              <button
                className="btn btn-primary"
                onClick={handleConfirm}
                disabled={selected.size === 0}
                style={{ opacity: selected.size === 0 ? 0.5 : 1 }}
              >
                <CheckCircle size={14} />
                <span>เลือก ({selected.size})</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
