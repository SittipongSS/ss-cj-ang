import { useState } from 'react';
import {
  X,
  AlertCircle,
  Calendar,
  MessageSquare,
  ArrowRightLeft,
  Eye,
  Sparkles,
  BarChart3,
  Edit2,
  Trash2,
  Search
} from 'lucide-react';
import { useTracking } from '../context/TrackingContext';
import { useAuth } from '../context/AuthContext';
import { getMonthRange, toLocalISODate } from '../utils/dateHelpers';
import ConfirmDialog from './ui/ConfirmDialog';
import { useConfirmDialog } from '../hooks/useConfirmDialog';
import MultiSelectDropdown from './common/MultiSelectDropdown';

export default function ReconciliationGrid({ onNavigateToProduct }) {
  const { products, forecasts, getReconciliationStatus, pos, confirmCoverage, removeCoverage, getCoveredByInfo, getFcVersionChange, getFcPrediction, acknowledgePrediction, hasFcHistory, getSkuFcTotalWarning, getLatestBatchDiff, editForecast, deleteForecast, showToast } = useTracking();
  const { isAdmin, isEditor } = useAuth();
  const { showConfirm, confirmDialogProps } = useConfirmDialog();
  const months = getMonthRange(8);

  const [searchTerm, setSearchTerm] = useState('');
  const [shiftUpdateDate, setShiftUpdateDate] = useState(() => toLocalISODate(new Date()));
  const [filterCategories, setFilterCategories] = useState([]);
  const [filterVolumes, setFilterVolumes] = useState([]);
  const [sortField, setSortField] = useState('sku');
  const [sortDir, setSortDir] = useState('asc');

  const uniqueCategories = [...new Set(products.map(p => p.category).filter(Boolean))].sort();
  const uniqueVolumes = [...new Set(products.map(p => p.volume).filter(Boolean))].sort();

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const filteredProducts = products.filter(p => {
    const term = searchTerm.toLowerCase();
    const matchTerm = !term || p.sku.toLowerCase().includes(term) || p.name.toLowerCase().includes(term);
    const matchCat = filterCategories.length === 0 || filterCategories.includes(p.category);
    const matchVol = filterVolumes.length === 0 || filterVolumes.includes(p.volume);
    return matchTerm && matchCat && matchVol;
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    let va = a[sortField];
    let vb = b[sortField];
    if (typeof va === 'string') {
      return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
    }
    return 0;
  });
  
  const formatThaiDate = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
  };

  const fmtMonthYear = (ym) => {
    const dt = new Date(ym + '-02');
    return `${dt.toLocaleDateString('th-TH', { month: 'long' })} ${dt.getFullYear()}`;
  };

  // ยอดรวม FC ของแต่ละ SKU = ผลรวม FC ที่มีผล (effective) ทุกเดือนในตาราง
  // ใช้ effectiveMonth เพื่อไม่นับซ้ำกรณี FC ถูกเลื่อน/ชดเชยข้ามเดือน
  const getRowFcTotal = (sku) =>
    months.reduce((sum, m) =>
      sum + forecasts
        .filter((f) => f.productSku === sku && f.effectiveMonth === m)
        .reduce((s, f) => s + f.quantity, 0), 0);

  // Cutoff line: latest batch date across all SKUs + 3 months
  let cutoffLD60 = null;
  {
    let latestDate = null;
    products.forEach(prod => {
      const d = getLatestBatchDiff(prod.sku);
      if (!d) return;
      if (!latestDate || d.latestBatchDate > latestDate) {
        latestDate = d.latestBatchDate;
        cutoffLD60 = d.cutoffMonth;
      }
    });
  }
  // Month just before the cutoff line
  const prevCutoffMonth = (() => {
    if (!cutoffLD60) return null;
    const [y, mo] = cutoffLD60.split('-').map(Number);
    return mo === 1
      ? `${y - 1}-12`
      : `${y}-${String(mo - 1).padStart(2, '0')}`;
  })();

  const [selectedCell, setSelectedCell] = useState(null); // { sku, product, month }
  const [drawerTab, setDrawerTab] = useState('overview'); // 'overview', 'documents', 'coverage'
  
  const [editFcQty, setEditFcQty] = useState('');
  const [isEditingFc, setIsEditingFc] = useState(false);
  
  const targetFc = selectedCell ? forecasts.find(f => f.productSku === selectedCell.sku && f.month === selectedCell.month) : null;

  const handleEditFc = () => {
    if (!targetFc) return;
    setEditFcQty(targetFc.quantity.toString());
    setIsEditingFc(true);
  };

  const handleSaveFc = () => {
    const newQty = parseInt(editFcQty, 10);
    if (isNaN(newQty) || !targetFc) return;
    editForecast(targetFc.id, { quantity: newQty, month: targetFc.month, updateDate: new Date().toISOString() });
    setIsEditingFc(false);
    showToast('อัปเดต Forecast แล้ว', 'success');
  };

  const handleDeleteFc = async () => {
    if (!targetFc) return;
    if (await showConfirm('ยืนยันการลบ', `ต้องการลบ Forecast ของเดือน ${targetFc.month} ใช่หรือไม่?`)) {
      deleteForecast(targetFc.id);
      setDrawerTab('overview');
    }
  };

  const handleCellClick = (sku, product, month) => {
    setSelectedCell({ sku, product, month });
    setDrawerTab('overview');
    setIsEditingFc(false);
  };

  const filterLatestVersions = (fcs) => {
    return fcs;
  };

  const calculateCoverageStats = (res) => {
    const fc = res.fcQty || 0;
    const po = res.poQty || 0;
    const pct = fc > 0 ? Math.round((po / fc) * 100) : (po > 0 ? 100 : 0);
    const base = { pct: Math.min(pct, 100), actualPct: pct };

    // ใช้ palette เดียวกับช่องในตาราง (index.css .grid-cell-box.*) ให้สี/คำตรงกัน
    switch (res.status) {
      case 'cancelled':
        return { ...base, pct: 0, actualPct: 0, label: 'ยกเลิกแล้ว', color: 'var(--text-3)' };
      case 'covered':
        return { ...base, label: '✓ ชดเชยด้วย PO เดือนอื่นแล้ว', color: 'var(--text-3)' };
      case 'shifted':
        return { ...base, label: 'เลื่อนไปมีผลเดือนอื่น', color: 'var(--text-3)' };
      case 'match':
        return { ...base, label: 'PO ครบตามแผน', color: 'var(--green)' };
      case 'over':
        return { ...base, label: 'PO เกินแผน', color: 'var(--teal)' };
      case 'unforecasted':
        return { ...base, label: 'นอกแผน Forecast', color: 'var(--violet)' };
      case 'pending':
        return { ...base, pct: 0, actualPct: 0, label: 'รอ PO (ยังไม่สั่งซื้อ)', color: 'var(--red)' };
      case 'discrepancy':
        return { ...base, label: 'PO ไม่ครบแผน', color: 'var(--amber)' };
      default:
        if (fc === 0 && po === 0) return { ...base, label: 'ไม่มีข้อมูลเป้าหมาย', color: 'var(--text-3)' };
        if (fc === 0 && po > 0) return { ...base, label: 'นอกแผน Forecast', color: 'var(--violet)' };
        if (pct === 100) return { ...base, label: 'PO ครบตามแผน', color: 'var(--green)' };
        if (pct > 100) return { ...base, label: 'PO เกินแผน', color: 'var(--teal)' };
        return { ...base, label: 'PO ไม่ครบแผน', color: pct >= 75 ? 'var(--amber)' : 'var(--red)' };
    }
  };

  const closeDrawer = () => {
    setSelectedCell(null);
  };

  return (
    <div>
      <div className="top-header">
        <div className="page-title-area">
          <p>Reconciliation Matrix</p>
          <h1>ตารางเปรียบเทียบ <span className="text-gradient-emerald">Forecast vs PO</span></h1>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="search-glass" style={{ margin: 0, flexGrow: 1, maxWidth: '300px' }}>
          <Search size={18} color="var(--text-3)" />
          <input
            type="text"
            placeholder="ค้นหาชื่อสินค้า, SKU..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <MultiSelectDropdown options={uniqueCategories} selected={filterCategories} onChange={setFilterCategories} placeholder="ทุกหมวดหมู่" />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <MultiSelectDropdown options={uniqueVolumes} selected={filterVolumes} onChange={setFilterVolumes} placeholder="ทุกปริมาตร" />
        </div>
        {(filterCategories.length > 0 || filterVolumes.length > 0 || searchTerm) && (
          <button type="button" className="btn btn-secondary" style={{ fontSize: '11px', padding: '5px 10px', height: '38px' }}
            onClick={() => { setFilterCategories([]); setFilterVolumes([]); setSearchTerm(''); }}>
            ล้างตัวกรอง ×
          </button>
        )}
        <div style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--text-3)' }}>
          {sortedProducts.length} รายการ
        </div>
      </div>

      {/* Grid Container */}
      <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="reconciliation-container">
          <table className="reconcile-grid">
            <thead>
              <tr>
                <th onClick={() => handleSort('sku')} style={{ cursor: 'pointer' }}>
                  สินค้า / SKU
                  {sortField === 'sku' && <span style={{ marginLeft: '4px' }}>{sortDir === 'asc' ? '↑' : '↓'}</span>}
                </th>
                {months.map((m) => {
                  const label = fmtMonthYear(m);
                  const isLD60 = m === cutoffLD60;
                  const isPrevCutoff = m === prevCutoffMonth;
                  return (
                    <th key={m} style={{
                      textAlign: 'center',
                      ...(isLD60 ? { borderLeft: '2px dashed var(--amber)' } : {}),
                    }}>
                      {isPrevCutoff && (
                        <div style={{ fontSize: '8px', color: 'var(--amber)', fontWeight: 700, marginBottom: '3px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          LD 60 วัน ▶
                        </div>
                      )}
                      {isLD60 && (
                        <div style={{ fontSize: '8px', color: 'var(--amber)', fontWeight: 700, marginBottom: '3px', textAlign: 'left', whiteSpace: 'nowrap' }}>
                          ◀ LD 90 วัน
                        </div>
                      )}
                      {!isPrevCutoff && !isLD60 && <div style={{ marginBottom: '3px', height: '13px' }} />}
                      {label}
                    </th>
                  );
                })}
                <th style={{ textAlign: 'center' }}>
                  <div style={{ marginBottom: '3px', height: '13px' }} />
                  ยอดรวม FC
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedProducts.map((prod) => (
                <tr key={prod.sku}>
                  <td
                    className="clickable-product-cell"
                    onClick={() => onNavigateToProduct && onNavigateToProduct(prod.sku)}
                  >
                    <div className="product-row-info">
                      <span className="product-row-name">
                        {prod.name}
                      </span>
                      <span className="product-row-sku">{prod.sku}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '3px', flexWrap: 'wrap' }}>
                        {prod.category && (
                          <span style={{
                            fontSize: '9px',
                            fontWeight: 600,
                            color: 'var(--blue)',
                            background: 'var(--blue-soft)',
                            borderRadius: '4px',
                            padding: '1px 5px',
                            lineHeight: '1.5',
                          }}>{prod.category}</span>
                        )}
                        {prod.volume && (
                          <span style={{
                            fontSize: '9px',
                            fontWeight: 600,
                            color: 'var(--text-2)',
                            background: 'var(--panel-2)',
                            borderRadius: '4px',
                            padding: '1px 5px',
                            lineHeight: '1.5',
                          }}>{prod.volume}</span>
                        )}
                      </div>
                      {(() => {
                        const warn = getSkuFcTotalWarning(prod.sku);
                        if (!warn || !warn.hasWarning) return null;
                        return (
                          <div style={{
                            fontSize: '9px',
                            color: 'var(--red)',
                            fontWeight: 700,
                            marginTop: '2px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px'
                          }}>
                             <span>⚠️ FC รวมลด {warn.totalDiff.toLocaleString()} <span style={{ fontWeight: 400, opacity: 0.75 }}>(peak {warn.oldTotal.toLocaleString()})</span></span>
                          </div>
                        );
                      })()}
                    </div>
                  </td>
                  
                  {(() => {
                    const skuWarn = getSkuFcTotalWarning(prod.sku);
                    const skuTotalDecreased = skuWarn && skuWarn.hasWarning;
                    const latestDiff = getLatestBatchDiff(prod.sku);
                    return months.map((m) => {
                    const res = getReconciliationStatus(prod.sku, m);
                    const hadHistory = hasFcHistory(prod.sku, m);
                    const isCellEmpty = res.fcQty === 0 && res.poQty === 0 && res.status === 'none' && !hadHistory;
                    const isBrandNew = latestDiff?.brandNewMonths?.includes(m);
                    const isAddedToMatchedMonth = latestDiff?.addedToMatchedMonths?.includes(m);
                    const isLD60Cell = m === cutoffLD60;

                    // Find unconfirmed destinations (where this month is the destination/recipient, receiving forecast)
                    const unconfirmedDestinations = (res.coverageAnalysis || []).filter(ca => !ca.isConfirmed);

                    // Find unconfirmed origins (where this month is the origin/sender, sending forecast to other months)
                    const unconfirmedOrigins = [];
                    for (const otherMonth of months) {
                      if (otherMonth === m) continue;
                      const otherRes = getReconciliationStatus(prod.sku, otherMonth);
                      if (otherRes.coverageAnalysis) {
                        const match = otherRes.coverageAnalysis.find(ca => ca.month === m && !ca.isConfirmed);
                        if (match) {
                          unconfirmedOrigins.push({ sourceMonth: otherMonth, ...match });
                        }
                      }
                    }

                    return (
                      <td key={m} align="center" style={{
                        ...(isLD60Cell ? { borderLeft: '2px dashed var(--amber)' } : {}),
                      }}>
                        {!isCellEmpty ? (
                          <div
                            className={`grid-cell-box ${res.status === 'none' && hadHistory ? 'cancelled' : (res.status === 'discrepancy' && isAddedToMatchedMonth ? 'exceeded' : res.status)}`}
                            onClick={() => handleCellClick(prod.sku, prod, m)}
                            style={isBrandNew ? { borderStyle: 'dashed' } : undefined}
                          >
                            {res.fcQty === 0 && res.poQty === 0 && hadHistory ? (
                              <>
                                <div style={{ fontSize: '10px', color: 'var(--text-3)', fontStyle: 'italic' }}>ยกเลิกแล้ว</div>
                                <div style={{ fontSize: '9px', color: 'var(--text-3)' }}>คลิกดูประวัติ</div>
                              </>
                            ) : (
                              <>
                                <div className="cell-value-line">
                                  <span className="cell-lbl">FC:</span>
                                  <span className="cell-val fc" style={res.shiftedAway ? { textDecoration: 'line-through', opacity: 0.6 } : {}}>{res.fcQty.toLocaleString()}</span>
                                </div>
                                <div className="cell-value-line">
                                  <span className="cell-lbl">PO:</span>
                                  <span className="cell-val po">{res.poQty.toLocaleString()}</span>
                                </div>
                                <span className="cell-status-tag">{res.status === 'discrepancy' && isAddedToMatchedMonth ? 'FC เกิน PO' : res.label}</span>

                                {(() => {
                                  const vc = getFcVersionChange(prod.sku, m);
                                  if (!vc) return null;
                                  const isUp = vc.diff > 0;
                                  const isDown = vc.diff < 0;
                                  if (vc.isLockedBreak) {
                                    return (
                                      <div style={{ fontSize: '9px', color: 'var(--red)', fontWeight: 700, marginTop: '2px', whiteSpace: 'nowrap' }}>
                                        ⚠ {isUp ? '+' : ''}{vc.diff.toLocaleString()}
                                      </div>
                                    );
                                  }
                                  return (
                                    <div style={{
                                      fontSize: '9px',
                                      color: isUp ? 'var(--green)' : isDown ? 'var(--red)' : 'var(--text-3)',
                                      fontWeight: 600,
                                      marginTop: '2px',
                                      whiteSpace: 'nowrap'
                                    }}>
                                      {isUp ? '↑' : isDown ? '↓' : ''}FC {isUp ? '+' : ''}{vc.diff.toLocaleString()}
                                    </div>
                                  );
                                })()}

                                {(() => {
                                  if (!skuTotalDecreased) return null;
                                  if (res.poQty > 0) return null; // มี PO แล้ว ไม่ต้องคาดการณ์ว่าจะเลื่อน (กันคาดการณ์ค้าง)
                                  const pred = getFcPrediction(prod.sku, m);
                                  if (!pred) return null;
                                  const targetShort = new Date(pred.toMonth + '-02').toLocaleDateString('th-TH', { month: 'short' });
                                  if (pred.status === 'acknowledged') {
                                    return (
                                      <div style={{ fontSize: '9px', color: 'var(--text-3)', marginTop: '2px', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '2px' }}>
                                        <Eye size={9} /> →{targetShort}
                                      </div>
                                    );
                                  }
                                  return (
                                    <div style={{ fontSize: '9px', color: 'var(--violet)', fontWeight: 600, marginTop: '2px', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '2px' }}>
                                      <Sparkles size={9} /> →{targetShort}
                                    </div>
                                  );
                                })()}

                                {isBrandNew && (
                                  <div style={{ fontSize: '9px', color: 'var(--green)', fontWeight: 700, marginTop: '2px', whiteSpace: 'nowrap' }}>
                                    ✦ FC ใหม่
                                  </div>
                                )}
                              </>
                            )}

                            {unconfirmedDestinations.map(ca => {
                              const targetMonthShort = new Date(ca.month + '-02').toLocaleDateString('th-TH', { month: 'short' });
                              return (
                                <div key={ca.month} style={{ 
                                  fontSize: '9.5px', 
                                  color: 'var(--blue)', 
                                  marginTop: '2px', 
                                  fontWeight: '500',
                                  whiteSpace: 'nowrap',
                                  textAlign: 'left'
                                }}>
                                  💡 แนะนำดึงจาก {targetMonthShort} (+{ca.canCover.toLocaleString()}<small className="unit-text">ชิ้น</small>)
                                </div>
                              );
                            })}

                            {unconfirmedOrigins.map(src => {
                              const sourceMonthShort = new Date(src.sourceMonth + '-02').toLocaleDateString('th-TH', { month: 'short' });
                              return (
                                <div key={src.sourceMonth} style={{
                                  fontSize: '9.5px',
                                  color: 'var(--blue)',
                                  marginTop: '2px',
                                  fontWeight: '500',
                                  whiteSpace: 'nowrap',
                                  textAlign: 'left'
                                }}>
                                  💡 แนะนำโยกไป {sourceMonthShort} (-{src.canCover.toLocaleString()}<small className="unit-text">ชิ้น</small>)
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div style={{ color: 'var(--text-3)', fontSize: '11.5px' }}>ไม่มีรายการ</div>
                        )}
                      </td>
                    );
                  });
                  })()}
                  <td align="center">
                    <div style={{ fontWeight: 700, fontSize: '13.5px', color: 'var(--amber)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      {getRowFcTotal(prod.sku).toLocaleString()}<small className="unit-text">ชิ้น</small>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Centered detail modal */}
      {selectedCell && (
        <div className="overlay" onClick={closeDrawer}>
          <div className="drawer lg" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header" style={{ marginBottom: '14px', borderBottom: 'none', paddingBottom: '0px' }}>
              <div>
                <span className="status-pill info" style={{ marginBottom: '8px' }}>
                  <Calendar size={12} />
                  <span>Reconcile Details</span>
                </span>
                <h2 style={{ fontSize: '18px' }}>
                  {fmtMonthYear(selectedCell.month)}
                </h2>
              </div>
              <button className="drawer-close" onClick={closeDrawer}>
                <X size={16} />
              </button>
            </div>

            <div className="tabs-header" style={{ marginBottom: '16px' }}>
              <button 
                className={`tab-btn ${drawerTab === 'overview' ? 'active' : ''}`}
                onClick={() => setDrawerTab('overview')}
              >
                ภาพรวม
              </button>
              <button 
                className={`tab-btn ${drawerTab === 'documents' ? 'active' : ''}`}
                onClick={() => setDrawerTab('documents')}
              >
                เอกสารอ้างอิง
              </button>
              <button 
                className={`tab-btn ${drawerTab === 'coverage' ? 'active' : ''}`}
                onClick={() => setDrawerTab('coverage')}
              >
                ชดเชยยอดข้ามเดือน
              </button>
            </div>

            {/* Conditional Tab Rendering */}
            {drawerTab === 'overview' && (
              <>
                {/* Product Details Section */}
                <div className="drawer-section">
                  <span className="drawer-section-title">สินค้าที่เลือก</span>
                  <div className="glass-panel" style={{ padding: '14px', background: 'var(--panel-2)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <h4 style={{ fontSize: '13px', marginBottom: '4px' }}>{selectedCell.product.name}</h4>
                        <p style={{ fontSize: '11px', color: 'var(--text-2)', fontFamily: 'monospace' }}>SKU: {selectedCell.sku}</p>
                      </div>
                      {targetFc && (
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {isEditor && (
                            <button className="action-btn edit" onClick={handleEditFc} title="แก้ไข FC เดือนนี้" style={{ width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Edit2 size={14}/></button>
                          )}
                          {isAdmin && (
                            <button className="action-btn delete" onClick={handleDeleteFc} title="ลบ FC เดือนนี้" style={{ width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Trash2 size={14}/></button>
                          )}
                        </div>
                      )}
                    </div>

                    {isEditingFc ? (
                      <div style={{ marginTop: '14px', background: 'var(--bg)', padding: '10px', borderRadius: '6px' }}>
                        <div style={{ fontSize: '11px', marginBottom: '6px' }}>แก้ไขจำนวน Forecast ({selectedCell.month})</div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input type="number" className="premium-input" value={editFcQty} onChange={e => setEditFcQty(e.target.value)} style={{ width: '100px', padding: '6px 10px', fontSize: '13px' }} />
                          <button className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={handleSaveFc}>บันทึก</button>
                          <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => setIsEditingFc(false)}>ยกเลิก</button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '11px', marginTop: '14px', borderTop: '1px solid var(--border)', paddingTop: '11px' }}>
                        <div>
                          <span style={{ fontSize: '10.5px', color: 'var(--text-2)' }}>ยอด FC (มีผลเดือนนี้)</span>
                          <h3 style={{ fontSize: '16px', color: 'var(--text)' }}>
                            {getReconciliationStatus(selectedCell.sku, selectedCell.month).fcQty.toLocaleString()}<small className="unit-text">ชิ้น</small>
                          </h3>
                        </div>
                        <div>
                          <span style={{ fontSize: '10.5px', color: 'var(--text-2)' }}>ยอดสั่งซื้อตาม PO</span>
                          <h3 style={{ fontSize: '16px', color: 'var(--green)' }}>
                            {getReconciliationStatus(selectedCell.sku, selectedCell.month).poQty.toLocaleString()}<small className="unit-text">ชิ้น</small>
                          </h3>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Progress bar / Matching status */}
                <div className="drawer-section">
                  <span className="drawer-section-title">สถานะความสอดคล้องและการครอบคลุม</span>
                  {(() => {
                    const res = getReconciliationStatus(selectedCell.sku, selectedCell.month);
                    const stats = calculateCoverageStats(res);
                    const fc = res.fcQty || 0;
                    const po = res.poQty || 0;
                    
                    let diffText = '';
                    let diffColor = 'var(--text-3)';
                    if (res.status === 'cancelled') {
                      diffText = 'แผนผลิตถูกยกเลิก';
                      diffColor = 'var(--red)';
                    } else if (res.status === 'covered') {
                      diffText = 'ยอดนี้ถูกชดเชยด้วย PO เดือนอื่นแล้ว';
                      diffColor = 'var(--text-3)';
                    } else if (res.status === 'shifted') {
                      diffText = 'แผนถูกเลื่อนไปมีผลเดือนอื่น';
                      diffColor = 'var(--text-3)';
                    } else if (fc === 0 && po === 0) {
                      diffText = 'ไม่มีแผนและใบสั่งซื้อ';
                    } else if (fc === 0 && po > 0) {
                      diffText = `สั่งซื้อนอกแผน +${po.toLocaleString()} ชิ้น`;
                      diffColor = 'var(--violet)';
                    } else if (po === fc) {
                      diffText = 'สั่งซื้อครบถ้วนพอดี';
                      diffColor = 'var(--green)';
                    } else if (po > fc) {
                      diffText = `สั่งซื้อเกินแผน +${(po - fc).toLocaleString()} ชิ้น`;
                      diffColor = 'var(--teal)';
                    } else if (po === 0) {
                      diffText = `ยังไม่มี PO (รอสั่งซื้อ ${fc.toLocaleString()} ชิ้น)`;
                      diffColor = 'var(--red)';
                    } else {
                      diffText = `ขาดอีก ${(fc - po).toLocaleString()} ชิ้น (สั่งซื้อไม่ครบแผน)`;
                      diffColor = 'var(--amber)';
                    }

                    return (
                      <div className="glass-panel" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {/* Status Label Badge */}
                        <div style={{
                          width: '100%',
                          background: `color-mix(in oklab, ${stats.color} 8%, transparent)`,
                          border: `1px solid ${stats.color}`,
                          borderRadius: 'var(--radius)',
                          padding: '8px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          justifyContent: 'center'
                        }}>
                          <span style={{ fontSize: '13px', color: stats.color, fontWeight: '600' }}>{stats.label}</span>
                        </div>

                        {/* Numeric Comparison Card */}
                        <div style={{ background: 'var(--panel-2)', borderRadius: '6px', padding: '10px 12px', border: '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '11px', color: 'var(--text-2)' }}>
                            <span>สั่งซื้อแล้ว</span>
                            <span>แผน Forecast</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '8px' }}>
                            <span style={{ fontSize: '16px', fontWeight: 'bold', color: 'var(--text)' }}>
                              {po.toLocaleString()} <small style={{ fontSize: '10px', fontWeight: 'normal', color: 'var(--text-3)' }}>ชิ้น</small>
                            </span>
                            <span style={{ fontSize: '14px', color: 'var(--text-2)' }}>
                              / {fc.toLocaleString()} <small style={{ fontSize: '10px', color: 'var(--text-3)' }}>ชิ้น</small>
                            </span>
                          </div>
                          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px' }}>
                            <span style={{ color: 'var(--text-3)' }}>ส่วนต่างยอดสั่งซื้อ:</span>
                            <strong style={{ color: diffColor }}>{diffText}</strong>
                          </div>
                        </div>

                        {/* Progress Bar Container */}
                        {fc > 0 && (
                          <div style={{ marginTop: '2px' }}>
                            <div style={{
                              width: '100%',
                              height: '8px',
                              background: 'var(--panel-2)',
                              borderRadius: '4px',
                              overflow: 'hidden',
                              border: '1px solid var(--border)'
                            }}>
                              <div style={{
                                width: `${stats.pct}%`,
                                height: '100%',
                                background: stats.color,
                                borderRadius: '4px',
                                transition: 'width 0.3s ease-in-out'
                              }} />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* FC Cancelled Summary — show when status is cancelled */}
                {(() => {
                  const res = getReconciliationStatus(selectedCell.sku, selectedCell.month);
                  if (res.status !== 'cancelled' || !res.fcs || res.fcs.length === 0) return null;
                  return (
                    <div className="drawer-section">
                      <span className="drawer-section-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><X size={12} style={{ color: 'var(--red)' }} /> รายละเอียดการยกเลิก Forecast</span>
                      <div className="glass-panel" style={{ padding: '14px', background: 'var(--panel-2)', borderColor: 'var(--border)' }}>
                        <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-3)', marginBottom: '8px' }}>
                          แผน Forecast สำหรับรอบเดือนนี้ถูกยกเลิกแล้ว:
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {res.fcs.map((fc) => (
                            <div key={fc.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--text-2)' }}>
                              <span>ยอดเดิม: <strong>{fc.quantity.toLocaleString()}</strong> ชิ้น</span>
                              <span>เวอร์ชันล่าสุด: <strong>V{fc.version}</strong></span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* FC Total Change Summary — only when SKU total FC decreased */}
                {(() => {
                  const skuWarn = getSkuFcTotalWarning(selectedCell.sku);
                  if (!skuWarn || !skuWarn.hasWarning) return null;
                  const cellBreakdown = skuWarn.breakdown.filter(b =>
                    b.month === selectedCell.month || b.fromMonth === selectedCell.month || b.toMonth === selectedCell.month
                  );
                  return (
                    <div className="drawer-section">
                      <span className="drawer-section-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><BarChart3 size={12} /> FC ต่ำกว่า peak ที่เคย commit</span>
                      <div className="glass-panel" style={{ padding: '14px', background: 'var(--red-soft)', borderColor: 'var(--red)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>Peak ที่เคย commit</span>
                          <strong style={{ fontSize: '12px' }}>{skuWarn.oldTotal.toLocaleString()}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>FC ปัจจุบัน</span>
                          <span style={{ fontSize: '12px' }}>
                            <strong>{skuWarn.newTotal.toLocaleString()}</strong>
                            <span style={{ fontWeight: 700, color: 'var(--red)', marginLeft: '6px' }}>({skuWarn.totalDiff.toLocaleString()})</span>
                          </span>
                        </div>
                        {cellBreakdown.length > 0 && (
                          <div style={{ fontSize: '11px', color: 'var(--text-2)', display: 'flex', flexDirection: 'column', gap: '3px', borderTop: '1px dashed color-mix(in oklab, var(--red) 30%, transparent)', paddingTop: '6px' }}>
                            <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--red)' }}>ผลกระทบเดือนนี้:</div>
                            {cellBreakdown.map((b, i) => (
                              <div key={i} style={{ paddingLeft: '8px', color: b.change < 0 ? 'var(--red)' : 'var(--green)' }}>
                                {b.type === 'decrease' && `↓ ลด: ${b.oldQty.toLocaleString()}→${b.newQty.toLocaleString()} (${b.change.toLocaleString()})`}
                                {b.type === 'removed' && `✕ หายไป: ${b.oldQty.toLocaleString()} ชิ้น`}
                                {b.type === 'increase' && `↑ เพิ่ม: ${b.oldQty.toLocaleString()}→${b.newQty.toLocaleString()} (+${b.change.toLocaleString()})`}
                                {b.type === 'added' && `✦ เพิ่มใหม่: ${b.newQty.toLocaleString()} ชิ้น`}
                                {b.type === 'shift' && `⇀ เลื่อนจากเดือนนี้ (${b.fromQty.toLocaleString()} ชิ้น)`}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* FC Prediction Section — only when SKU total FC decreased */}
                {(() => {
                  const skuWarn = getSkuFcTotalWarning(selectedCell.sku);
                  if (!skuWarn || !skuWarn.hasWarning) return null;
                  const predRes = getReconciliationStatus(selectedCell.sku, selectedCell.month);
                  if (predRes.poQty > 0) return null; // มี PO แล้ว ไม่ต้องคาดการณ์ว่าจะเลื่อน
                  const pred = getFcPrediction(selectedCell.sku, selectedCell.month);
                  if (!pred) return null;
                  const targetLabel = fmtMonthYear(pred.toMonth);
                  const urgencyColors = { high: 'var(--red)', medium: 'var(--amber)', low: 'var(--text-3)' };
                  const urgencyLabels = { high: 'สูง', medium: 'ปานกลาง', low: 'ต่ำ' };
                  const urgencyBg = { high: 'var(--red-soft)', medium: 'var(--amber-soft)', low: 'var(--panel-2)' };

                  return (
                    <div className="drawer-section">
                      <span className="drawer-section-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><Sparkles size={12} /> คาดการณ์การเลื่อน FC</span>
                      <div className="glass-panel" style={{ padding: '14px', background: urgencyBg[pred.urgency], borderColor: urgencyColors[pred.urgency] }}>
                        <div style={{ fontSize: '12.5px', fontWeight: 600, marginBottom: '8px', color: urgencyColors[pred.urgency] }}>
                          เดือนนี้มีโอกาสเลื่อน: {urgencyLabels[pred.urgency]}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11.5px', color: 'var(--text-2)' }}>
                          <div>• Pattern: FC เลื่อน {pred.pattern} ทุกรอบ</div>
                          <div>• เหลือ {pred.daysLeft} วัน ยังไม่มี PO</div>
                          <div>• ปลายทางที่แนะนำ: <strong style={{ color: 'var(--violet)' }}>{targetLabel}</strong></div>
                        </div>
                        <div style={{ marginTop: '10px', display: 'flex', gap: '8px' }}>
                          {pred.status === 'pending' ? (
                            isEditor ? (
                              <button className="btn btn-secondary" style={{ fontSize: '11px', padding: '5px 12px' }}
                                onClick={() => acknowledgePrediction(selectedCell.sku, selectedCell.month)}>
                                <Eye size={12} /> รับทราบ
                              </button>
                            ) : (
                              <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>รอการรับทราบจาก Editor</span>
                            )
                          ) : (
                            <span style={{ fontSize: '11px', color: 'var(--green)', fontWeight: 600 }}>✓ รับทราบแล้ว</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            {drawerTab === 'documents' && (
              <>
                {/* Forecast details */}
                <div className="drawer-section">
                  <span className="drawer-section-title">ข้อมูล Forecast จากสหมิตร</span>
                  {(() => {
                    const activeForecasts = filterLatestVersions(forecasts);
                    const fcForMonth = activeForecasts.filter(f => f.productSku === selectedCell.sku && f.month === selectedCell.month);
                    const shiftedInFcs = activeForecasts.filter(f => f.productSku === selectedCell.sku && f.effectiveMonth === selectedCell.month && f.month !== selectedCell.month);

                    if (fcForMonth.length === 0 && shiftedInFcs.length === 0) {
                      return (
                        <div style={{ textAlign: 'center', padding: '24px 14px', border: '1px dashed var(--border)', borderRadius: '8px', color: 'var(--text-2)', fontSize: '12px' }}>
                          <AlertCircle size={24} style={{ color: 'var(--amber)', marginBottom: '8px' }} />
                          <p>ไม่พบ Forecast สำหรับรอบเดือนนี้</p>
                          <p style={{ fontSize: '11px', marginTop: '4px' }}>สหมิตรยังไม่ได้ส่ง Forecast มาสำหรับเดือนนี้</p>
                        </div>
                      );
                    }

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        {fcForMonth.map((fc) => {
                          const isShifted = fc.effectiveMonth !== fc.month;
                          return (
                            <div key={fc.id} className="glass-panel" style={{ padding: '14px', background: isShifted ? 'var(--shift-soft)' : 'var(--panel-2)', borderColor: isShifted ? 'var(--shift-color)' : 'var(--border)', opacity: isShifted ? 0.9 : 1 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                <span style={{ fontWeight: '700', fontSize: '12.5px', color: isShifted ? 'var(--shift-color)' : 'var(--amber)', textDecoration: isShifted ? 'line-through' : 'none' }}>
                                  FC {new Date(fc.month + '-02').toLocaleDateString('th-TH', { month: 'short' })} — {fc.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small>
                                </span>
                                <span className={`status-pill ${isShifted ? 'info' : 'success'}`} style={{ fontSize: '10px' }}>
                                  {isShifted ? 'เลื่อนเดือนแล้ว' : 'ยังอยู่เดือนเดิม'}
                                </span>
                              </div>
                              
                              <div style={{ fontSize: '11.5px', color: 'var(--text-2)', marginBottom: '8px' }}>
                                <span>จำนวน: <strong style={{ color: isShifted ? 'var(--text-2)' : 'var(--text)', textDecoration: isShifted ? 'line-through' : 'none' }}>{fc.quantity.toLocaleString()}</strong><small className="unit-text">ชิ้น</small></span>
                                <span style={{ marginLeft: '12px' }}>Version: <strong>{fc.version}</strong></span>
                              </div>

                              {isShifted && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--shift-color)', marginBottom: '8px', fontWeight: '500' }}>
                                  <ArrowRightLeft size={12} />
                                  <span>FC ถูกเลื่อนไปมีผลเดือน {fmtMonthYear(fc.effectiveMonth)}</span>
                                </div>
                              )}

                              {fc.shiftNote && (
                                <div style={{ display: 'flex', gap: '4px', background: 'color-mix(in oklab, var(--shift-color) 8%, transparent)', padding: '8px', borderRadius: '6px', fontSize: '11px', color: 'var(--text-2)', marginBottom: '8px' }}>
                                  <MessageSquare size={12} style={{ flexShrink: 0, marginTop: '2px' }} />
                                  <span style={{ fontStyle: 'italic' }}>บันทึก: {fc.shiftNote}</span>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {shiftedInFcs.map((fc) => (
                          <div key={fc.id} className="glass-panel" style={{ padding: '14px', background: 'var(--shift-soft)', borderStyle: 'dashed', borderColor: 'var(--shift-color)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                              <span style={{ fontWeight: '700', fontSize: '12.5px', color: 'var(--shift-color)' }}>
                                FC จากเดือน {new Date(fc.month + '-02').toLocaleDateString('th-TH', { month: 'short' })} — {fc.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small>
                              </span>
                              <span className="status-pill info" style={{ fontSize: '10px' }}>เลื่อนเข้ามา</span>
                            </div>
                            <p style={{ fontSize: '11px', color: 'var(--text-2)', marginBottom: '8px' }}>
                              FC ยอด <strong>{fc.quantity.toLocaleString()}</strong><small className="unit-text">ชิ้น</small> ถูกเลื่อนจากเดือน{' '}
                              <strong style={{ color: 'var(--shift-color)' }}>
                                {fmtMonthYear(fc.month)}
                              </strong>{' '}
                              มามีผลในเดือนนี้แทน
                            </p>
                            {fc.shiftNote && (
                              <div style={{ fontStyle: 'italic', fontSize: '11px', color: 'var(--text-2)', background: 'color-mix(in oklab, var(--shift-color) 8%, transparent)', padding: '6px', borderRadius: '4px' }}>
                                เหตุผล: {fc.shiftNote}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Purchase Orders */}
                <div className="drawer-section">
                  <span className="drawer-section-title">เอกสาร PO จากสหมิตร (เดือนนี้)</span>
                  {(() => {
                    const activePOs = pos.filter(p => p.productSku === selectedCell.sku && p.deliveryMonth === selectedCell.month);

                    if (activePOs.length === 0) {
                      return (
                        <div style={{ textAlign: 'center', padding: '18px 14px', border: '1px dashed var(--border)', borderRadius: '8px', color: 'var(--text-2)', fontSize: '12px' }}>
                          <AlertCircle size={20} style={{ color: 'var(--red)', marginBottom: '6px' }} />
                          <p>ไม่พบ PO ที่ส่งของในเดือนนี้</p>
                        </div>
                      );
                    }

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {activePOs.map((po) => (
                          <div key={po.id} className="glass-panel" style={{ padding: '12px', background: 'var(--panel-2)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                              <span style={{ fontWeight: '700', fontSize: '12.5px', color: 'var(--green)' }}>{po.poNumber}</span>
                              <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>
                                กำหนดรับของ: {
                                  po.deliveryDate 
                                    ? formatThaiDate(po.deliveryDate + 'T12:00:00')
                                    : '-'
                                }
                              </span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px' }}>
                              <span>จำนวน: <strong>{po.quantity.toLocaleString()}</strong><small className="unit-text">ชิ้น</small></span>
                              <span>มูลค่า: <strong>{(po.quantity * po.pricePerUnit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
                            </div>
                            <div style={{ fontSize: '10.5px', color: 'var(--text-3)', borderTop: '1px solid var(--border)', paddingTop: '6px', marginTop: '6px' }}>
                              วันที่สั่งซื้อ: {formatThaiDate(po.orderDate + 'T12:00:00')}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </>
            )}

            {drawerTab === 'coverage' && (
              <>
                {(() => {
                  const res = getReconciliationStatus(selectedCell.sku, selectedCell.month);
                  const coveredBy = getCoveredByInfo(selectedCell.sku, selectedCell.month);

                  const isMatched = res.status === 'match';
                  
                  const hasAnalysis = res.coverageAnalysis && res.coverageAnalysis.length > 0;
                  const hasConfirmedSource = res.confirmedCoverage && res.confirmedCoverage.length > 0;
                  
                  const potentialSources = [];
                  for (const m of months) {
                    if (m === selectedCell.month) continue;
                    const otherRes = getReconciliationStatus(selectedCell.sku, m);
                    if (otherRes.coverageAnalysis) {
                      const match = otherRes.coverageAnalysis.find(ca => ca.month === selectedCell.month && !ca.isConfirmed);
                      if (match) {
                        potentialSources.push({ sourceMonth: m, ...match });
                      }
                    }
                  }
                  
                  const hasConfirmedDest = coveredBy && coveredBy.length > 0;
                  const hasPotentialDest = potentialSources && potentialSources.length > 0;
                  
                  const showSourceSection = !isMatched && (hasAnalysis || hasConfirmedSource);
                  const showDestSection = !isMatched && (hasConfirmedDest || hasPotentialDest);
                  
                  if (!showSourceSection && !showDestSection) {
                    return (
                      <div style={{ textAlign: 'center', padding: '32px 14px', border: '1px dashed var(--border)', borderRadius: '8px', color: 'var(--text-3)', fontSize: '12px' }}>
                        <ArrowRightLeft size={24} style={{ color: 'var(--text-3)', marginBottom: '8px', opacity: 0.7 }} />
                        <p>ไม่มีข้อมูลการจับคู่หรือชดเชยยอดข้ามเดือน</p>
                        <p style={{ fontSize: '11px', marginTop: '4px', opacity: 0.8 }}>ฟังก์ชันนี้ใช้งานเมื่อมียอดสั่งซื้อ PO เกิน หรือยอด Forecast ขาดแคลน</p>
                      </div>
                    );
                  }
                  
                  return (
                    <>
                      {(showSourceSection || showDestSection) && isEditor && (
                        <div className="drawer-section" style={{ paddingBottom: '0', marginBottom: '8px' }}>
                          <div className="form-group" style={{ maxWidth: '200px', margin: 0 }}>
                            <label style={{ fontSize: '11px', color: 'var(--text-2)', marginBottom: '4px', display: 'block' }}>วันที่อัปเดตการเลื่อนยอด</label>
                            <input type="date" className="premium-input" style={{ fontSize: '12px', padding: '6px 10px', height: 'auto' }} value={shiftUpdateDate} onChange={e => setShiftUpdateDate(e.target.value)} />
                          </div>
                        </div>
                      )}
                      {showSourceSection && (
                        <div className="drawer-section">
                          <span className="drawer-section-title">วิเคราะห์และจัดการการครอบคลุมของ PO</span>
                          <div className="glass-panel" style={{ padding: '14px', background: 'var(--panel-2)', borderColor: 'var(--teal)' }}>
                            {(() => {
                              const confirmedQtyTotal = res.confirmedCoverage ? res.confirmedCoverage.reduce((s, c) => s + c.confirmedQty, 0) : 0;
                              const maxExcess = res.status === 'unforecasted' 
                                ? res.poQty 
                                : Math.max(0, res.poQty - res.fcQty + confirmedQtyTotal);
                              const remainingExcess = res.excess || 0;
                              
                              return (
                                <>
                                  <p style={{ fontSize: '11.5px', color: 'var(--text-2)', marginBottom: '12px' }}>
                                    ยอด PO ส่วนเกินเดือนนี้ทั้งหมด: <strong style={{ color: 'var(--teal)' }}>{maxExcess.toLocaleString()}</strong><small className="unit-text">ชิ้น</small>
                                    {remainingExcess > 0 ? (
                                      <span> (เหลือให้จัดสรรเพิ่ม: <strong style={{ color: 'var(--green)' }}>{remainingExcess.toLocaleString()}</strong><small className="unit-text">ชิ้น</small>)</span>
                                    ) : (
                                      <span style={{ color: 'var(--green)', fontWeight: 'bold' }}> (จัดสรรครบถ้วนแล้ว)</span>
                                    )}
                                  </p>
                                  
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    {res.coverageAnalysis.map((ca) => {
                                      const isConfirmed = ca.isConfirmed;
                                      return (
                                        <div key={ca.month} style={{ 
                                          padding: '10px 12px', 
                                          borderRadius: 'var(--radius)', 
                                          border: `1px solid ${isConfirmed ? 'var(--green)' : 'var(--border)'}`,
                                          background: isConfirmed ? 'var(--green-soft)' : 'var(--panel)',
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center',
                                          gap: '8px'
                                        }}>
                                          <div>
                                            <div style={{ fontSize: '12px', fontWeight: '600', color: isConfirmed ? 'var(--green)' : 'var(--text)' }}>
                                              {(() => {
                                                const monthLabelShort = new Date(ca.month + '-02').toLocaleDateString('th-TH', { month: 'short' });
                                                return isConfirmed
                                                  ? <span>FC จาก {monthLabelShort} (+{ca.canCover.toLocaleString()}<small className="unit-text">ชิ้น</small>)</span>
                                                  : <span>💡 แนะนำดึงจาก {monthLabelShort} (+{ca.canCover.toLocaleString()}<small className="unit-text">ชิ้น</small>)</span>;
                                              })()}
                                            </div>
                                            <div style={{ fontSize: '10.5px', color: 'var(--text-2)', marginTop: '2px' }}>
                                              ยอด FC ปลายทางที่ต้องการชดเชย: {ca.fcQty.toLocaleString()}<small className="unit-text">ชิ้น</small>
                                            </div>
                                          </div>
                                          {isConfirmed ? (
                                            isAdmin && (
                                              <button
                                                className="btn btn-secondary"
                                                style={{ fontSize: '10px', padding: '4px 8px', height: 'auto', flexShrink: 0 }}
                                                onClick={() => removeCoverage(selectedCell.sku, selectedCell.month, ca.month)}
                                              >
                                                ยกเลิก
                                              </button>
                                            )
                                          ) : (
                                            isEditor && (
                                              <button
                                                className="btn btn-primary"
                                                style={{ fontSize: '10px', padding: '4px 8px', height: 'auto', flexShrink: 0 }}
                                                onClick={() => confirmCoverage(selectedCell.sku, selectedCell.month, ca.month, ca.canCover, shiftUpdateDate)}
                                              >
                                                ยืนยัน
                                              </button>
                                            )
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </>
                              );
                            })()}
                          </div>
                        </div>
                      )}

                      {showDestSection && (
                        <div className="drawer-section">
                          <span className="drawer-section-title">ข้อมูลการครอบคลุมและแหล่งที่มา (ฝั่งปลายทาง)</span>
                          <div className="glass-panel" style={{ padding: '14px', background: 'var(--panel-2)', borderColor: 'var(--green)', borderStyle: 'dashed' }}>
                            
                            {hasConfirmedDest && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: hasPotentialDest ? '12px' : '0' }}>
                                <p style={{ fontSize: '11.5px', color: 'var(--green)', fontWeight: '600' }}>
                                  ยอดนี้ได้รับการครอบคลุมจาก PO เดือนอื่นแล้ว:
                                </p>
                                {coveredBy.map((c) => {
                                  return (
                                    <div key={c.sourceMonth} style={{ 
                                      padding: '10px 12px', 
                                      borderRadius: 'var(--radius)', 
                                      border: '1px solid var(--green)',
                                      background: 'var(--green-soft)',
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      gap: '8px'
                                    }}>
                                      <div>
                                        <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--green)' }}>
                                          {(() => {
                                            const srcLabelShort = new Date(c.sourceMonth + '-02').toLocaleDateString('th-TH', { month: 'short' });
                                            return (
                                              <>
                                                FC ไป {srcLabelShort} (-{c.confirmedQty.toLocaleString()}<small className="unit-text">ชิ้น</small>)
                                              </>
                                            );
                                          })()}
                                        </div>
                                        <div style={{ fontSize: '10.5px', color: 'var(--text-2)', marginTop: '2px' }}>
                                          ดึงยอดไปสนับสนุนส่งของรอบเดือนนี้ล่วงหน้า
                                        </div>
                                      </div>
                                      {isAdmin && (
                                        <button
                                          className="btn btn-secondary"
                                          style={{ fontSize: '10px', padding: '4px 8px', height: 'auto', flexShrink: 0 }}
                                          onClick={() => removeCoverage(selectedCell.sku, c.sourceMonth, selectedCell.month)}
                                        >
                                          ยกเลิก
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            
                            {hasPotentialDest && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: hasConfirmedDest ? '1px solid var(--border)' : 'none', paddingTop: hasConfirmedDest ? '12px' : '0' }}>
                                <p style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>
                                  พบ PO ส่วนเกินจากเดือนอื่นที่สามารถนำมาครอบคลุมยอดนี้ได้:
                                </p>
                                {potentialSources.map((src) => {
                                  return (
                                    <div key={src.sourceMonth} style={{
                                      padding: '10px 12px',
                                      borderRadius: 'var(--radius)',
                                      border: '1px solid var(--border)',
                                      background: 'var(--panel)',
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      gap: '8px'
                                    }}>
                                      <div>
                                        <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text)' }}>
                                          {(() => {
                                            const srcLabelShort = new Date(src.sourceMonth + '-02').toLocaleDateString('th-TH', { month: 'short' });
                                            return (
                                              <>
                                                💡 แนะนำโยกไป {srcLabelShort} (-{src.canCover.toLocaleString()}<small className="unit-text">ชิ้น</small>)
                                              </>
                                            );
                                          })()}
                                        </div>
                                        <div style={{ fontSize: '10.5px', color: 'var(--text-2)', marginTop: '2px' }}>
                                          ดึงยอดมาสนับสนุนส่งของรอบเดือนนี้ล่วงหน้าได้
                                        </div>
                                      </div>
                                      {isEditor && (
                                        <button
                                          className="btn btn-primary"
                                          style={{ fontSize: '10px', padding: '4px 10px', height: 'auto', flexShrink: 0 }}
                                          onClick={() => confirmCoverage(selectedCell.sku, src.sourceMonth, selectedCell.month, src.canCover, shiftUpdateDate)}
                                        >
                                          ยืนยัน
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </>
            )}

          </div>
        </div>
      )}

      {confirmDialogProps && <ConfirmDialog {...confirmDialogProps} />}
    </div>
  );
}
