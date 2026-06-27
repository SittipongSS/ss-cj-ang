import { Search, FileSpreadsheet, CheckCircle, Clock, X } from 'lucide-react';
import MultiSelectDropdown from '../common/MultiSelectDropdown';

export default function ForecastGrid({
  templateDate,
  setTemplateDate,
  templateSearch,
  setTemplateSearch,
  filterCategories,
  setFilterCategories,
  filterVolumes,
  setFilterVolumes,
  uniqueCategories,
  uniqueVolumes,
  gridProducts,
  templateData,
  months,
  formatMonthShort,
  forecasts,
  getLastUpdateForCell,
  isForecastLocked,
  handleTemplateChange,
  formatDateTime,
  setActiveImport,
  handleTemplateSubmit,
  changeCount
}) {
  return (
    <div className="glass-panel glow-gold" style={{ padding: '24px', marginBottom: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <FileSpreadsheet size={18} style={{ color: 'var(--amber)' }} />
            Template Forecast Grid
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--text-2)', margin: 0 }}>
            สินค้าทั้งหมดแสดงเป็น Grid พร้อมเดือน — กรอกแค่จำนวนแล้วบันทึกได้เลย ช่องที่มีข้อมูลเดิมจะแสดงยอดล่าสุดให้อัตโนมัติ
          </p>
          <p style={{ fontSize: '11px', color: 'var(--text-3)', margin: '6px 0 0 0', fontStyle: 'italic' }}>
            ช่องว่าง = ไม่เปลี่ยนแปลง &bull; ใส่ 0 = ตั้งใจให้เป็น 0
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div className="form-group" style={{ margin: 0, maxWidth: '220px', flexGrow: 1 }}>
          <label style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '4px', display: 'block' }}>วันที่อัปเดต Forecast</label>
          <input type="date" className="premium-input" value={templateDate} onChange={(e) => setTemplateDate(e.target.value)} />
        </div>
        <div className="form-group" style={{ margin: 0, maxWidth: '260px', flexGrow: 1, position: 'relative' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '4px', display: 'block' }}>ค้นหาสินค้าใน Grid</label>
          <input type="text" className="premium-input" style={{ paddingLeft: '2.2rem' }} placeholder="ค้นหาชื่อ, SKU หรือหมวด..." value={templateSearch} onChange={(e) => setTemplateSearch(e.target.value)} />
          <Search size={14} style={{ position: 'absolute', left: '10px', bottom: '10px', color: 'var(--text-3)' }} />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '4px', display: 'block' }}>หมวดสินค้า</label>
          <MultiSelectDropdown options={uniqueCategories} selected={filterCategories} onChange={setFilterCategories} placeholder="ทั้งหมด" />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '4px', display: 'block' }}>ปริมาตร</label>
          <MultiSelectDropdown options={uniqueVolumes} selected={filterVolumes} onChange={setFilterVolumes} placeholder="ทั้งหมด" />
        </div>
        {(filterCategories.length > 0 || filterVolumes.length > 0 || templateSearch) && (
          <div className="form-group" style={{ margin: 0 }}>
            <label style={{ fontSize: '12px', color: 'transparent', marginBottom: '4px', display: 'block' }}>-</label>
            <button type="button" className="btn-clear-filter"
              onClick={() => { setFilterCategories([]); setFilterVolumes([]); setTemplateSearch(''); }}>
              <X size={12} /> ล้างตัวกรอง
            </button>
          </div>
        )}
      </div>

      <div className="scroll-x-container" style={{ marginBottom: '16px' }}>
        <table className="premium-table" style={{ minWidth: '1000px', width: '100%' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 3 }}>
            <tr>
              <th style={{ position: 'sticky', left: 0, background: 'var(--panel-2)', zIndex: 4, minWidth: '200px' }}>สินค้า</th>
              {months.map(m => (
                <th key={m} style={{ textAlign: 'center', minWidth: '100px', fontSize: '11px', background: 'var(--panel-2)' }}>
                  {formatMonthShort(m)}
                </th>
              ))}
              <th style={{ textAlign: 'right', minWidth: '90px', fontSize: '11px', background: 'var(--panel-2)', fontWeight: 700, color: 'var(--amber)' }}>รวม</th>
            </tr>
          </thead>
          <tbody>
            {gridProducts.map(p => {
              const rowTotal = months.reduce((sum, m) => {
                const val = templateData[p.sku]?.[m];
                const trimmed = String(val ?? '').trim();
                if (trimmed !== '') {
                  const n = parseInt(trimmed);
                  return sum + (isNaN(n) ? 0 : n);
                }
                const existing = forecasts.find(f => f.productSku === p.sku && f.effectiveMonth === m);
                return sum + (existing ? existing.quantity : 0);
              }, 0);

              return (
              <tr key={p.sku}>
                <td style={{ position: 'sticky', left: 0, background: 'var(--panel)', zIndex: 1, borderRight: '2px solid var(--border)' }}>
                  <div style={{ fontWeight: 600, fontSize: '12.5px', lineHeight: 1.3 }}>{p.name}</div>
                  <div style={{ fontSize: '10px', color: 'var(--text-3)', fontFamily: 'monospace', marginBottom: '3px' }}>{p.sku}</div>
                  <div style={{ display: 'flex', gap: '3px', flexWrap: 'wrap' }}>
                    {p.category && (
                      <span style={{ fontSize: '9px', fontWeight: 600, color: 'var(--blue)', background: 'var(--blue-soft)', borderRadius: '4px', padding: '1px 5px' }}>{p.category}</span>
                    )}
                    {p.volume && (
                      <span style={{ fontSize: '9px', fontWeight: 600, color: 'var(--text-2)', background: 'var(--panel-2)', borderRadius: '4px', padding: '1px 5px' }}>{p.volume}</span>
                    )}
                  </div>
                </td>
                {months.map(m => {
                  const lastUpdate = getLastUpdateForCell(p.sku, m);
                  const isLocked = isForecastLocked(forecasts, p.sku, m);
                  const currentVal = templateData[p.sku]?.[m] || '';
                  const existingFc = forecasts.find(f => f.productSku === p.sku && f.effectiveMonth === m);
                  const isChanged = existingFc ? (currentVal !== '' && parseInt(currentVal) !== existingFc.quantity) : (currentVal !== '' && parseInt(currentVal) > 0);

                  return (
                    <td key={m} style={{ padding: '4px 6px', textAlign: 'center', position: 'relative', background: isChanged ? 'color-mix(in oklab, var(--amber) 8%, var(--panel))' : 'var(--panel)' }}>
                      <input
                        type="number"
                        min="0"
                        placeholder="-"
                        value={currentVal}
                        onChange={(e) => handleTemplateChange(p.sku, m, e.target.value)}
                        style={{
                          width: '100%',
                          textAlign: 'right',
                          padding: '6px 8px',
                          fontSize: '13px',
                          fontWeight: currentVal ? 600 : 400,
                          fontVariantNumeric: 'tabular-nums',
                          background: 'transparent',
                          border: `1px solid ${isChanged ? 'var(--amber)' : 'var(--border)'}`,
                          borderRadius: '4px',
                          color: 'var(--text)',
                          outline: 'none'
                        }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2px', minHeight: '14px' }}>
                        {isLocked && <CheckCircle size={9} style={{ color: 'var(--green)' }} />}
                        {lastUpdate && (
                          <span style={{ fontSize: '8.5px', color: 'var(--text-3)', marginLeft: 'auto' }} title={`อัปเดตล่าสุด: ${formatDateTime(lastUpdate)}`}>
                            <Clock size={8} style={{ verticalAlign: 'middle', marginRight: '2px' }} />
                            {formatDateTime(lastUpdate).split(' ')[0]}
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
                <td style={{ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', fontSize: '13px', padding: '4px 10px', background: 'var(--panel)', borderLeft: '2px solid var(--border)' }}>
                  {rowTotal > 0 ? rowTotal.toLocaleString() : <span style={{ opacity: 0.2 }}>-</span>}
                </td>
              </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ borderTop: '2px solid var(--border)' }}>
              <td style={{ position: 'sticky', left: 0, background: 'var(--panel-2)', zIndex: 1, fontWeight: 700, fontSize: '12px', borderRight: '2px solid var(--border)' }}>รวมทุกสินค้า</td>
              {months.map(m => {
                const colTotal = gridProducts.reduce((sum, p) => {
                  const val = templateData[p.sku]?.[m];
                  const trimmed = String(val ?? '').trim();
                  if (trimmed !== '') {
                    const n = parseInt(trimmed);
                    return sum + (isNaN(n) ? 0 : n);
                  }
                  const existing = forecasts.find(f => f.productSku === p.sku && f.effectiveMonth === m);
                  return sum + (existing ? existing.quantity : 0);
                }, 0);
                return (
                  <td key={m} style={{ textAlign: 'center', fontWeight: 700, fontVariantNumeric: 'tabular-nums', fontSize: '12px', background: 'var(--panel-2)', padding: '8px 6px' }}>
                    {colTotal > 0 ? colTotal.toLocaleString() : '-'}
                  </td>
                );
              })}
              <td style={{ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', fontSize: '13px', color: 'var(--amber)', padding: '8px 10px', background: 'var(--panel-2)', borderLeft: '2px solid var(--border)' }}>
                {(() => {
                  const grandTotal = gridProducts.reduce((sum, p) => {
                    return sum + months.reduce((ms, m) => {
                      const val = templateData[p.sku]?.[m];
                      const trimmed = String(val ?? '').trim();
                      if (trimmed !== '') {
                        const n = parseInt(trimmed);
                        return ms + (isNaN(n) ? 0 : n);
                      }
                      const existing = forecasts.find(f => f.productSku === p.sku && f.effectiveMonth === m);
                      return ms + (existing ? existing.quantity : 0);
                    }, 0);
                  }, 0);
                  return grandTotal > 0 ? grandTotal.toLocaleString() : '-';
                })()}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', alignItems: 'center' }}>
        <button className="btn btn-secondary" onClick={() => { setActiveImport(null); setTemplateSearch(''); }}>ยกเลิก</button>
        <button className="btn btn-primary" onClick={handleTemplateSubmit} disabled={changeCount === 0}>
          <CheckCircle size={14} />
          <span>{changeCount > 0 ? `บันทึก Forecast (${changeCount} รายการที่เปลี่ยน)` : 'ไม่มีรายการที่เปลี่ยนแปลง'}</span>
        </button>
      </div>
    </div>
  );
}
