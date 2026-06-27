import React, { useMemo, useRef, useState } from 'react';
import { useTracking } from '../context/TrackingContext';
import { Boxes, ChevronDown, ChevronRight, AlertTriangle, CheckCircle2, PackageX, ClipboardList, X, Package } from 'lucide-react';
import ExportControls from './common/ExportControls';
import { computePmReservations } from '../utils/pmReservation';

// ============================================================
// PM Planning — วางแผนสั่ง PM (บรรจุภัณฑ์) ตาม Forecast
//   แกนหลัก = SKU, drill-down = PM ที่แต่ละ SKU ใช้
//   เลือกได้หลายเดือน (FC อัปเดตทีเดียวหลายเดือน → สั่ง PM ครอบคลุมทั้งชุด)
// ============================================================

const formatMonthShort = (ym) => {
  const dt = new Date(ym + '-02');
  return dt.toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });
};

const fmt = (n) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function PMPlanning() {
  const { products, forecasts, productBom, components, pos, productionTracking } = useTracking();
  const reportRef = useRef(null);
  const [expanded, setExpanded] = useState({}); // sku -> bool
  const [pmDetailId, setPmDetailId] = useState(null); // componentId ของ PM ที่เปิดดู detail

  const productMap = useMemo(() => {
    const m = {};
    products.forEach((p) => { m[p.sku] = p; });
    return m;
  }, [products]);

  const componentMap = useMemo(() => {
    const m = {};
    components.forEach((c) => { m[c.id] = c; });
    return m;
  }, [components]);

  // เดือนทั้งหมดที่มี FC (effectiveMonth) > 0 — เรียงจากน้อยไปมาก
  const availableMonths = useMemo(() => {
    const set = new Set();
    forecasts.forEach((f) => {
      if (f.effectiveMonth && Number(f.quantity) > 0) set.add(f.effectiveMonth);
    });
    return [...set].sort();
  }, [forecasts]);

  // เดือนที่เลือก (default = ทุกเดือนที่มี FC)
  const [selectedMonths, setSelectedMonths] = useState(null);
  const activeMonths = useMemo(() => {
    if (selectedMonths === null) return new Set(availableMonths); // ยังไม่เคยแตะ → เลือกหมด
    return selectedMonths;
  }, [selectedMonths, availableMonths]);

  const toggleMonth = (m) => {
    setSelectedMonths((prev) => {
      const base = prev === null ? new Set(availableMonths) : new Set(prev);
      if (base.has(m)) base.delete(m); else base.add(m);
      return base;
    });
  };

  // ===== คำนวณความต้องการ PM =====
  const planning = useMemo(() => {
    // 1. รวม FC ต่อ SKU ในเดือนที่เลือก
    const fcBySku = {}; // sku -> { total, byMonth }
    forecasts.forEach((f) => {
      if (!activeMonths.has(f.effectiveMonth)) return;
      const qty = Number(f.quantity) || 0;
      if (qty <= 0) return;
      if (!fcBySku[f.productSku]) fcBySku[f.productSku] = { total: 0, byMonth: {} };
      fcBySku[f.productSku].total += qty;
      fcBySku[f.productSku].byMonth[f.effectiveMonth] =
        (fcBySku[f.productSku].byMonth[f.effectiveMonth] || 0) + qty;
    });

    // 2. ความต้องการ PM รวมทุก SKU (componentId -> totalRequired)
    const compRequired = {};
    const skuRows = [];
    Object.entries(fcBySku).forEach(([sku, info]) => {
      const bom = productBom.filter((b) => b.productSku === sku);
      const pmLines = bom.map((b) => {
        const required = Number(b.quantity) * info.total;
        compRequired[b.componentId] = (compRequired[b.componentId] || 0) + required;
        return { componentId: b.componentId, perUnit: Number(b.quantity), required };
      });
      skuRows.push({
        sku,
        name: productMap[sku]?.name || sku,
        fcTotal: info.total,
        byMonth: info.byMonth,
        pmLines,
        hasBom: bom.length > 0,
      });
    });
    skuRows.sort((a, b) => a.sku.localeCompare(b.sku));

    // 3. รวมต่อ PM เทียบ stock → ขาด/พอ (stock เป็นของกลาง ใช้ยอดรวมทุก SKU)
    const compStatus = {}; // componentId -> { totalRequired, currentStock, shortfall }
    Object.entries(compRequired).forEach(([cid, req]) => {
      const c = componentMap[cid];
      const stock = Number(c?.currentStock) || 0;
      compStatus[cid] = {
        totalRequired: req,
        currentStock: stock,
        shortfall: Math.max(0, req - stock),
      };
    });

    // 4. รายการที่ต้องสั่ง (shortfall > 0)
    const toOrder = Object.entries(compStatus)
      .filter(([, s]) => s.shortfall > 0)
      .map(([cid, s]) => ({ component: componentMap[cid], ...s }))
      .sort((a, b) => (a.component?.code || '').localeCompare(b.component?.code || ''));

    return { skuRows, compStatus, toOrder };
  }, [forecasts, productBom, componentMap, productMap, activeMonths]);

  // คิวการจอง PM ตาม PO (เรียงตามวันรับ PO) — ดูภาพรวมว่า PO ไหนจองเท่าไหร่ เหลือว่างเท่าไหร่
  const reservation = useMemo(
    () => computePmReservations({ pos, productionTracking, productBom, components }),
    [pos, productionTracking, productBom, components]
  );

  // เฉพาะ PM ที่มีคิวจอง (มี PO active ใช้อยู่) เรียงตามรหัส
  const reservedComps = useMemo(() => {
    return Object.keys(reservation.queueByComp)
      .map((cid) => ({ comp: componentMap[cid], queue: reservation.queueByComp[cid] }))
      .filter((x) => x.comp)
      .sort((a, b) => (a.comp.code || '').localeCompare(b.comp.code || ''));
  }, [reservation, componentMap]);

  // รายละเอียด PM ที่กดเปิด — รวม SKU ที่ใช้ PM นี้ + สถานะสต๊อก + คิวจอง PO
  const pmDetail = useMemo(() => {
    if (!pmDetailId) return null;
    const comp = componentMap[pmDetailId];
    const status = planning.compStatus[pmDetailId] || {
      totalRequired: 0,
      currentStock: Number(comp?.currentStock) || 0,
      shortfall: 0,
    };
    const skuUsage = planning.skuRows
      .map((row) => {
        const line = row.pmLines.find((l) => l.componentId === pmDetailId);
        if (!line) return null;
        return { sku: row.sku, name: row.name, fcTotal: row.fcTotal, perUnit: line.perUnit, required: line.required };
      })
      .filter(Boolean)
      .sort((a, b) => b.required - a.required);
    const queue = reservation.queueByComp?.[pmDetailId] || [];
    return { comp, status, skuUsage, queue };
  }, [pmDetailId, componentMap, planning, reservation]);

  const monthsLabel = [...activeMonths].sort().map(formatMonthShort).join(', ') || '—';

  return (
    <div className="pm-planning">
      <style>{`
        .pmp-month-chip {
          padding: 6px 14px; border-radius: 20px; font-size: 13px; font-weight: 600;
          border: 1px solid var(--border); background: var(--panel-2); color: var(--text-2);
          cursor: pointer; transition: all 0.15s; user-select: none;
        }
        .pmp-month-chip.active {
          background: var(--accent); color: #fff; border-color: var(--accent);
        }
        .pmp-sku-row { cursor: pointer; }
        .pmp-sku-row:hover { background: var(--panel-2); }
        .pmp-clickable-row:hover { background: var(--panel-2); }
        .pmp-pm-line {
          display: grid; grid-template-columns: 2fr 1fr 1fr 1fr 1.2fr;
          gap: 12px; padding: 8px 16px 8px 48px; font-size: 13px;
          border-bottom: 1px dashed var(--border); align-items: center;
        }
        .pmp-badge { font-size: 11px; padding: 2px 10px; border-radius: 20px; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; }
        .pmp-badge.ok   { background: color-mix(in srgb, var(--green) 14%, transparent); color: var(--green); }
        .pmp-badge.warn { background: color-mix(in srgb, var(--red) 14%, transparent); color: var(--red); }
        .pmp-badge.nobom{ background: color-mix(in srgb, var(--amber) 14%, transparent); color: var(--amber); }
        @media print { .pmp-no-print { display: none !important; } }
      `}</style>

      {/* ===== Header ===== */}
      <div className="premium-header" style={{ marginBottom: '1.5rem' }}>
        <div className="header-content">
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: 0, fontSize: '24px', fontWeight: 700, color: 'var(--text)' }}>
            <div style={{ background: 'var(--accent)', color: '#fff', padding: '10px', borderRadius: '12px', display: 'flex' }}>
              <Boxes size={22} />
            </div>
            วางแผนสั่ง PM ตาม Forecast
          </h1>
          <p style={{ margin: '8px 0 0 54px', color: 'var(--text-2)', fontSize: '14px' }}>
            ดูความต้องการ PM (บรรจุภัณฑ์) ตาม FC แต่ละ SKU เทียบกับสต๊อกคงเหลือ และสรุปยอดที่ต้องสั่งเพิ่ม
          </p>
        </div>
        <div className="header-content pmp-no-print" style={{ display: 'flex', alignItems: 'center' }}>
          {planning.skuRows.length > 0 && (
            <ExportControls targetRef={reportRef} filename="PM-Planning" />
          )}
        </div>
      </div>

      {/* ===== Month selector ===== */}
      <div className="glass-panel pmp-no-print" style={{ padding: '16px 20px', marginBottom: '1.5rem' }}>
        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-3)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
          เลือกเดือน FC ที่จะวางแผนสั่ง
        </div>
        {availableMonths.length === 0 ? (
          <span style={{ color: 'var(--text-3)', fontSize: '13px' }}>ยังไม่มีข้อมูล Forecast</span>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {availableMonths.map((m) => (
              <button
                key={m}
                className={`pmp-month-chip ${activeMonths.has(m) ? 'active' : ''}`}
                onClick={() => toggleMonth(m)}
              >
                {formatMonthShort(m)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ===== Printable Report ===== */}
      <div ref={reportRef}>
        {/* PDF header (เห็นชัดเวลา export) */}
        <div style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text)' }}>
            ใบสรุปความต้องการ PM ตาม Forecast
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-2)' }}>
            เดือน FC ที่ใช้: <strong>{monthsLabel}</strong> &middot; วันที่ออกเอกสาร: {new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>

        {/* ===== SKU table ===== */}
        <div className="premium-glass-table table-responsive" style={{ marginBottom: '1.5rem' }}>
          <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--panel-2)', borderBottom: '2px solid var(--border)' }}>
                <th style={{ padding: '14px 16px', textAlign: 'left', color: 'var(--text-2)' }}>SKU / สินค้า</th>
                <th style={{ padding: '14px 16px', textAlign: 'right', color: 'var(--text-2)' }}>FC รวม (ชิ้น)</th>
                <th style={{ padding: '14px 16px', textAlign: 'center', color: 'var(--text-2)' }}>PM พร้อม</th>
                <th style={{ padding: '14px 16px', textAlign: 'center', color: 'var(--text-2)' }}>สถานะ</th>
              </tr>
            </thead>
            <tbody>
              {planning.skuRows.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-3)' }}>
                    <Boxes size={40} style={{ opacity: 0.2, margin: '0 auto 12px' }} />
                    <p style={{ fontSize: '15px' }}>ไม่มี Forecast ในเดือนที่เลือก</p>
                  </td>
                </tr>
              ) : (
                planning.skuRows.map((row) => {
                  const isOpen = !!expanded[row.sku];
                  const totalPm = row.pmLines.length;
                  const readyPm = row.pmLines.filter((l) => (planning.compStatus[l.componentId]?.shortfall || 0) <= 0).length;
                  const allReady = row.hasBom && readyPm === totalPm;
                  return (
                    <React.Fragment key={row.sku}>
                      <tr
                        className="pmp-sku-row"
                        style={{ borderBottom: '1px solid var(--border)' }}
                        onClick={() => setExpanded((p) => ({ ...p, [row.sku]: !p[row.sku] }))}
                      >
                        <td style={{ padding: '14px 16px', color: 'var(--text)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {row.hasBom ? (isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />) : <span style={{ width: 16 }} />}
                            <div>
                              <div style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--text-3)' }}>{row.sku}</div>
                              <strong>{row.name}</strong>
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: 600, color: 'var(--accent)' }}>{fmt(row.fcTotal)}</td>
                        <td style={{ padding: '14px 16px', textAlign: 'center', color: 'var(--text-2)' }}>
                          {row.hasBom ? `${readyPm}/${totalPm}` : '—'}
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          {!row.hasBom ? (
                            <span className="pmp-badge nobom"><PackageX size={12} /> ยังไม่มี BOM</span>
                          ) : allReady ? (
                            <span className="pmp-badge ok"><CheckCircle2 size={12} /> PM พร้อม</span>
                          ) : (
                            <span className="pmp-badge warn"><AlertTriangle size={12} /> PM ขาด</span>
                          )}
                        </td>
                      </tr>
                      {isOpen && row.hasBom && (
                        <tr>
                          <td colSpan={4} style={{ padding: 0, background: 'var(--panel-2)' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1.2fr', gap: '12px', padding: '8px 16px 8px 48px', fontSize: '11px', fontWeight: 600, color: 'var(--text-3)', textTransform: 'uppercase', borderBottom: '1px solid var(--border)' }}>
                              <span>PM</span>
                              <span style={{ textAlign: 'right' }}>SKU นี้ใช้</span>
                              <span style={{ textAlign: 'right' }}>ต้องการรวม</span>
                              <span style={{ textAlign: 'right' }}>มีอยู่</span>
                              <span style={{ textAlign: 'right' }}>สถานะ</span>
                            </div>
                            {row.pmLines.map((line) => {
                              const c = componentMap[line.componentId];
                              const st = planning.compStatus[line.componentId] || {};
                              const short = (st.shortfall || 0) > 0;
                              return (
                                <div
                                  key={line.componentId}
                                  className="pmp-pm-line pmp-clickable-row"
                                  style={{ cursor: c ? 'pointer' : 'default' }}
                                  onClick={() => c && setPmDetailId(line.componentId)}
                                >
                                  <span>
                                    <span style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--text-3)', marginRight: 6 }}>{c?.code}</span>
                                    {c?.name || '(PM ถูกลบ)'}
                                  </span>
                                  <span style={{ textAlign: 'right', color: 'var(--text-2)' }}>{fmt(line.required)} {c?.unit}</span>
                                  <span style={{ textAlign: 'right', color: 'var(--text-2)' }}>{fmt(st.totalRequired)}</span>
                                  <span style={{ textAlign: 'right', color: 'var(--text-2)' }}>{fmt(st.currentStock)}</span>
                                  <span style={{ textAlign: 'right' }}>
                                    {short
                                      ? <span className="pmp-badge warn">ขาด {fmt(st.shortfall)}</span>
                                      : <span className="pmp-badge ok">พอ</span>}
                                  </span>
                                </div>
                              );
                            })}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ===== สรุปต้องสั่ง ===== */}
        <div className="glass-panel" style={{ padding: '20px 24px' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text)' }}>
            <AlertTriangle size={18} style={{ color: 'var(--red)' }} /> PM ที่ต้องสั่งเพิ่ม
          </h3>
          {planning.toOrder.length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--green)', fontSize: '14px', fontWeight: 600 }}>
              <CheckCircle2 size={18} /> สต๊อก PM เพียงพอกับ FC ที่เลือกทั้งหมด ไม่ต้องสั่งเพิ่ม
            </div>
          ) : (
            <table className="premium-table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>รหัส PM</th>
                  <th style={{ textAlign: 'left' }}>ชื่อ PM</th>
                  <th style={{ textAlign: 'right' }}>ต้องการรวม</th>
                  <th style={{ textAlign: 'right' }}>มีอยู่</th>
                  <th style={{ textAlign: 'right' }}>ต้องสั่งเพิ่ม</th>
                  <th style={{ textAlign: 'left' }}>หน่วย</th>
                </tr>
              </thead>
              <tbody>
                {planning.toOrder.map((o) => (
                  <tr
                    key={o.component?.id}
                    className="pmp-clickable-row"
                    onClick={() => o.component && setPmDetailId(o.component.id)}
                    style={{ cursor: o.component ? 'pointer' : 'default' }}
                  >
                    <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{o.component?.code}</td>
                    <td>{o.component?.name}</td>
                    <td style={{ textAlign: 'right', color: 'var(--text-2)' }}>{fmt(o.totalRequired)}</td>
                    <td style={{ textAlign: 'right', color: 'var(--text-2)' }}>{fmt(o.currentStock)}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--red)' }}>{fmt(o.shortfall)}</td>
                    <td style={{ color: 'var(--text-2)' }}>{o.component?.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ===== สถานะการจอง PM (คิว PO ที่รอผลิต) ===== */}
      <div className="glass-panel" style={{ padding: '20px 24px', marginTop: '1.5rem' }}>
        <h3 style={{ margin: '0 0 6px', fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text)' }}>
          <ClipboardList size={18} style={{ color: 'var(--accent)' }} /> สถานะการจอง PM (PO ที่รอผลิต)
        </h3>
        <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--text-2)' }}>
          PM ถูก "กัก" ตามคิว PO ที่รับเข้ามา (ยังไม่ตัดสต๊อกจริงจนกว่าจะผลิตเสร็จ) — PO ที่รับก่อนได้จองก่อน
        </p>
        {reservedComps.length === 0 ? (
          <div style={{ color: 'var(--text-3)', fontSize: '13px' }}>ยังไม่มี PO ที่รอผลิตจอง PM อยู่</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {reservedComps.map(({ comp, queue }) => (
              <div key={comp.id} style={{ border: '1px solid var(--border)', borderRadius: '12px', overflow: 'hidden' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 16px', background: 'var(--panel-2)', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ fontWeight: 700, color: 'var(--text)' }}>
                    <span style={{ fontFamily: 'monospace', fontSize: '12px', color: 'var(--text-3)', marginRight: 8 }}>{comp.code}</span>
                    {comp.name}
                  </span>
                  <span style={{ fontSize: '13px', color: 'var(--text-2)' }}>
                    สต๊อกจริง: <strong style={{ color: 'var(--text)' }}>{fmt(comp.currentStock)}</strong> {comp.unit}
                  </span>
                </div>
                <table className="premium-table" style={{ width: '100%', margin: 0, fontSize: '13px' }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left' }}>PO / SKU</th>
                      <th style={{ textAlign: 'right' }}>จำนวนสั่ง</th>
                      <th style={{ textAlign: 'right' }}>จอง PM</th>
                      <th style={{ textAlign: 'right' }}>ว่างก่อนจอง</th>
                      <th style={{ textAlign: 'right' }}>เหลือหลังจอง</th>
                      <th style={{ textAlign: 'center' }}>LD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {queue.map((q, i) => (
                      <tr key={q.poId + '-' + i}>
                        <td>
                          <span style={{ fontWeight: 600 }}>{q.poNumber}</span>
                          <span style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--text-3)', marginLeft: 6 }}>{q.sku}</span>
                        </td>
                        <td style={{ textAlign: 'right', color: 'var(--text-2)' }}>{fmt(q.qty)}</td>
                        <td style={{ textAlign: 'right', color: 'var(--text-2)' }}>{fmt(q.required)}</td>
                        <td style={{ textAlign: 'right', color: 'var(--text-2)' }}>{fmt(q.availableBefore)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600, color: q.remainingAfter < 0 ? 'var(--red)' : 'var(--text)' }}>{fmt(q.remainingAfter)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`pmp-badge ${q.sufficient ? 'ok' : 'warn'}`}>{q.sufficient ? '60' : '90'}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ===== PM Detail Modal — รายละเอียด PM + SKU ที่ใช้ ===== */}
      {pmDetail && (
        <div className="premium-modal-backdrop" onClick={() => setPmDetailId(null)}>
          <div className="premium-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '760px', width: '100%' }}>
            {/* Header */}
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', background: 'var(--panel-2)' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text)' }}>
                  <Package size={22} color="var(--accent)" />
                  รายละเอียด PM: <span style={{ fontFamily: 'monospace', color: 'var(--accent)' }}>{pmDetail.comp?.code || '—'}</span>
                </h2>
                <p style={{ margin: '6px 0 0 32px', fontSize: '13px', color: 'var(--text-2)' }}>
                  {pmDetail.comp?.name || '(PM ถูกลบ)'} {pmDetail.comp?.unit ? `· หน่วย: ${pmDetail.comp.unit}` : ''}
                </p>
              </div>
              <button
                onClick={() => setPmDetailId(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', transition: 'background 0.2s' }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--border)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '24px 32px', maxHeight: '64vh', overflowY: 'auto' }}>
              {/* Summary cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
                <div style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px 16px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '4px' }}>ต้องการรวม</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--accent)' }}>{fmt(pmDetail.status.totalRequired)}</div>
                </div>
                <div style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px 16px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '4px' }}>มีอยู่ (สต๊อก)</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text)' }}>{fmt(pmDetail.status.currentStock)}</div>
                </div>
                <div style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px 16px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '4px' }}>ต้องสั่งเพิ่ม</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: (pmDetail.status.shortfall || 0) > 0 ? 'var(--red)' : 'var(--green)' }}>
                    {(pmDetail.status.shortfall || 0) > 0 ? fmt(pmDetail.status.shortfall) : 'พอ'}
                  </div>
                </div>
              </div>

              {/* SKU usage */}
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Boxes size={16} color="var(--accent)" /> SKU ที่ใช้ PM นี้ ({pmDetail.skuUsage.length})
              </div>
              {pmDetail.skuUsage.length === 0 ? (
                <div style={{ color: 'var(--text-3)', fontSize: '13px', padding: '12px 0' }}>ไม่มี SKU ใน FC ที่เลือกใช้ PM นี้</div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', marginBottom: '8px' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)' }}>
                      <th style={{ padding: '10px 8px', textAlign: 'left', color: 'var(--text-2)' }}>SKU / สินค้า</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--text-2)' }}>FC รวม</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--text-2)' }}>ใช้ / ชิ้น</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--text-2)' }}>ต้องการรวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pmDetail.skuUsage.map((u) => (
                      <tr key={u.sku} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '12px 8px', color: 'var(--text)' }}>
                          <div style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--text-3)' }}>{u.sku}</div>
                          <strong>{u.name}</strong>
                        </td>
                        <td style={{ padding: '12px 8px', textAlign: 'right', color: 'var(--text-2)' }}>{fmt(u.fcTotal)}</td>
                        <td style={{ padding: '12px 8px', textAlign: 'right', color: 'var(--text-2)' }}>{fmt(u.perUnit)}</td>
                        <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 600, color: 'var(--accent)' }}>{fmt(u.required)} {pmDetail.comp?.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Reservation queue */}
              {pmDetail.queue.length > 0 && (
                <>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', margin: '22px 0 10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <ClipboardList size={16} color="var(--accent)" /> คิวจอง PM (PO ที่รอผลิต)
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--border)' }}>
                        <th style={{ padding: '10px 8px', textAlign: 'left', color: 'var(--text-2)' }}>PO / SKU</th>
                        <th style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--text-2)' }}>จอง PM</th>
                        <th style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--text-2)' }}>เหลือหลังจอง</th>
                        <th style={{ padding: '10px 8px', textAlign: 'center', color: 'var(--text-2)' }}>LD</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pmDetail.queue.map((q, i) => (
                        <tr key={q.poId + '-' + i} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '12px 8px' }}>
                            <span style={{ fontWeight: 600 }}>{q.poNumber}</span>
                            <span style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--text-3)', marginLeft: 6 }}>{q.sku}</span>
                          </td>
                          <td style={{ padding: '12px 8px', textAlign: 'right', color: 'var(--text-2)' }}>{fmt(q.required)}</td>
                          <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 600, color: q.remainingAfter < 0 ? 'var(--red)' : 'var(--text)' }}>{fmt(q.remainingAfter)}</td>
                          <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                            <span className={`pmp-badge ${q.sufficient ? 'ok' : 'warn'}`}>{q.sufficient ? '60' : '90'}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>

            <div style={{ padding: '18px 32px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', background: 'var(--panel-2)' }}>
              <button
                onClick={() => setPmDetailId(null)}
                style={{ padding: '10px 24px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--border)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--bg)')}
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
