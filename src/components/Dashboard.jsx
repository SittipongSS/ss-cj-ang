import React from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  TrendingUp,
  FileSpreadsheet,
  FileCheck,
  AlertTriangle,
  CheckCircle,
  HelpCircle,
  Lightbulb,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { useTracking } from '../context/TrackingContext';
import { getMonthRange } from '../utils/dateHelpers';
export default function Dashboard() {
  const navigate = useNavigate();
  const { forecasts, pos, products, getReconciliationStatus, loading } = useTracking();

  const months = getMonthRange(8); // Show 8 months starting from current month

  // Calculations
  const totalForecastQty = forecasts.reduce((sum, f) => sum + f.quantity, 0);
  const totalPOQty = pos.reduce((sum, p) => sum + p.quantity, 0);
  const orderFulfillmentRate = totalForecastQty > 0 
    ? Math.round((totalPOQty / totalForecastQty) * 100) 
    : 0;

  // Track reconciliation status counts
  let perfectMatchesCount = 0;
  let overCount = 0;
  let discrepanciesCount = 0;
  let shiftsCount = 0;
  let missingPOsCount = 0;
  let unforecastedCount = 0;

  products.forEach((prod) => {
    months.forEach((m) => {
      const res = getReconciliationStatus(prod.sku, m);
      if (res.status === 'match') perfectMatchesCount++;
      else if (res.status === 'over') overCount++;
      else if (res.status === 'discrepancy') discrepanciesCount++;
      else if (res.status === 'shifted') shiftsCount++;
      else if (res.status === 'pending') missingPOsCount++;
      else if (res.status === 'unforecasted') unforecastedCount++;
    });
  });

  // Dynamically calculate monthly data for the chart
  const monthlyData = months.map((month) => {
    let fcVal = 0;
    products.forEach((prod) => {
      const res = getReconciliationStatus(prod.sku, month);
      fcVal += res.fcQty;
    });

    // Total PO with deliveryMonth matching this month
    const poVal = pos
      .filter((p) => p.deliveryMonth === month)
      .reduce((sum, p) => sum + p.quantity, 0);

    return { month, fc: fcVal, po: poVal };
  });

  // Calculate coordinates for the SVG chart
  const paddingX = 80;
  const paddingY = 40;
  const chartWidth = 600;
  const chartHeight = 200;
  
  const maxVal = Math.max(...monthlyData.map(d => Math.max(d.fc, d.po, 1000))) * 1.15;

  const getX = (index) => paddingX + (index * (chartWidth - paddingX * 2)) / (months.length - 1);
  const getY = (value) => chartHeight - paddingY - (value * (chartHeight - paddingY * 2)) / maxVal;

  // Generate paths
  const fcPoints = monthlyData.map((d, i) => `${getX(i)},${getY(d.fc)}`).join(' ');
  const poPoints = monthlyData.map((d, i) => `${getX(i)},${getY(d.po)}`).join(' ');

  // Alerts List (Unmatched, shifted or missing)
  const alertsList = [];
  products.forEach((prod) => {
    months.forEach((m) => {
      const res = getReconciliationStatus(prod.sku, m);
      const _dmDt = new Date(m + '-02');
      const displayMonth = `${_dmDt.toLocaleDateString('th-TH', { month: 'long' })} ${_dmDt.getFullYear()}`;
      if (res.status === 'pending') {
        alertsList.push({
          type: 'danger',
          icon: AlertTriangle,
          title: `ค้างรับ PO (Missing PO)`,
          desc: `สินค้า ${prod.name} ในเดือน ${displayMonth} มี Forecast ${res.fcQty.toLocaleString()} ชิ้น แต่สหมิตรยังไม่ได้ส่ง PO มา`,
        });
      } else if (res.status === 'shifted') {
        const shiftedFc = res.fcs?.[0];
        const targetMonth = shiftedFc ? new Date(shiftedFc.effectiveMonth + '-02').toLocaleDateString('th-TH', { month: 'long' }) : '';
        alertsList.push({
          type: 'info',
          icon: Clock,
          title: `FC เลื่อนเดือน (Forecast Shift)`,
          desc: `สินค้า ${prod.name} มี Forecast ที่ถูกเลื่อน${targetMonth ? ` ไปมีผลเดือน${targetMonth}` : ''} ${shiftedFc?.shiftNote ? `— ${shiftedFc.shiftNote}` : ''}`,
        });
      } else if (res.status === 'discrepancy') {
        const diff = res.poQty - res.fcQty;
        alertsList.push({
          type: 'warning',
          icon: AlertTriangle,
          title: `ยอดสั่งไม่ตรงกับยอดคาดการณ์`,
          desc: `สินค้า ${prod.name} ในเดือน ${displayMonth} ยอดสั่ง PO (${res.poQty.toLocaleString()} ชิ้น) ต่างจาก Forecast (${res.fcQty.toLocaleString()} ชิ้น) อยู่ ${Math.abs(diff).toLocaleString()} ชิ้น`,
        });
      } else if (res.status === 'unforecasted') {
        alertsList.push({
          type: 'plan',
          icon: AlertTriangle,
          title: `PO นอกแผน (Unforecasted PO)`,
          desc: `สินค้า ${prod.name} ในเดือน ${displayMonth} มี PO ${res.poQty.toLocaleString()} ชิ้น โดยไม่มี Forecast รองรับ — กระทบกำลังผลิต/วัตถุดิบ`,
        });
      }
    });
  });

  // สีของ alert แต่ละชนิด ให้ตรงกับ palette ของตาราง Reconciliation
  const alertColorMap = {
    danger:  { soft: 'var(--red-soft)',    solid: 'var(--red)' },
    warning: { soft: 'var(--amber-soft)',  solid: 'var(--amber)' },
    info:    { soft: 'var(--blue-soft)',   solid: 'var(--blue)' },
    plan:    { soft: 'var(--violet-soft)', solid: 'var(--violet)' },
  };

  // นับเฉพาะจุดที่ต้องลงมือจริง (ไม่รวม shifted ที่จัดการเรียบร้อยแล้ว)
  const actionableAlertsCount = missingPOsCount + discrepanciesCount + unforecastedCount;

  return (
    <div>
      <div className="top-header">
        <div className="page-title-area">
          <p>ยินดีต้อนรับสู่ระบบติดตามข้อมูล</p>
          <h1>ภาพรวมการวิเคราะห์ข้อมูล <span className="text-gradient-gold">Forecast & PO</span></h1>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={() => navigate('/reconciliation')}>
            <span>เช็คตาราง Reconciliation</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="metrics-row">
        <div className="glass-panel metric-card glow-gold">
          <div className="metric-header">
            <span>Forecast ทั้งหมด (สะสม)</span>
            <div className="metric-icon-box" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
              <FileSpreadsheet size={18} />
            </div>
          </div>
          <div className="metric-value">{totalForecastQty.toLocaleString()}<small className="unit-text">ชิ้น</small></div>
          <div className="metric-trend" style={{ color: 'var(--amber)' }}>
            <span>ยอดจากสหมิตรที่มีการอัปเดต</span>
          </div>
        </div>

        <div className="glass-panel metric-card glow-emerald">
          <div className="metric-header">
            <span>PO ที่ได้รับจริง (สะสม)</span>
            <div className="metric-icon-box" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}>
              <FileCheck size={18} />
            </div>
          </div>
          <div className="metric-value">{totalPOQty.toLocaleString()}<small className="unit-text">ชิ้น</small></div>
          <div className="metric-trend" style={{ color: 'var(--green)' }}>
            <span>มีผลต่อกำลังผลิตในโรงงาน</span>
          </div>
        </div>

        <div className="glass-panel metric-card" style={{ boxShadow: 'var(--shadow-sm)' }}>
          <div className="metric-header">
            <span>อัตราส่วนสั่งซื้อจริง vs คาดการณ์</span>
            <div className="metric-icon-box" style={{ background: 'var(--blue-soft)', color: 'var(--blue)' }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="metric-value">{orderFulfillmentRate}%</div>
          <div className="metric-trend">
            <div style={{ width: '100%', background: 'var(--border)', height: '4px', borderRadius: '2px' }}>
              <div style={{ width: `${Math.min(orderFulfillmentRate, 100)}%`, background: 'var(--green)', height: '100%', borderRadius: '2px', boxShadow: '0 0 8px var(--green)' }}></div>
            </div>
          </div>
        </div>

        <div className="glass-panel metric-card" style={{ borderColor: actionableAlertsCount > 0 ? 'var(--amber)' : 'var(--border)' }}>
          <div className="metric-header">
            <span>จุดที่มียอดคลาดเคลื่อน (Alerts)</span>
            <div className="metric-icon-box" style={{ background: 'var(--red-soft)', color: 'var(--red)' }}>
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="metric-value" style={{ color: actionableAlertsCount > 0 ? 'var(--amber)' : 'var(--text)' }}>
            {actionableAlertsCount} <span style={{ fontSize: '12.5px', color: 'var(--text-2)' }}>จุด</span>
          </div>
          <div className="metric-trend" style={{ color: actionableAlertsCount > 0 ? 'var(--amber)' : shiftsCount > 0 ? 'var(--text-2)' : 'var(--green)' }}>
            {actionableAlertsCount > 0
              ? 'ต้องตรวจสอบ Forecast vs PO'
              : shiftsCount > 0
                ? `มีเฉพาะรายการเลื่อนเดือน ${shiftsCount} จุด (จัดการแล้ว)`
                : 'ข้อมูลตรงกันทุกจุด'}
          </div>
        </div>
      </div>

      {/* Reconciliation health summary — สรุปจำนวนช่องแต่ละสถานะ (สีตรงกับตาราง Reconciliation) */}
      <div className="glass-panel" style={{ padding: '12px 16px', margin: '16px 0 0', display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'center', boxShadow: 'var(--shadow-sm)' }}>
        <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>สรุปสุขภาพข้อมูล</span>
        {[
          { label: 'ตรงกัน', count: perfectMatchesCount, color: 'var(--green)' },
          { label: 'PO เกิน', count: overCount, color: 'var(--teal)' },
          { label: 'PO ไม่ครบ', count: discrepanciesCount, color: 'var(--amber)' },
          { label: 'รอ PO', count: missingPOsCount, color: 'var(--red)' },
          { label: 'PO นอกแผน', count: unforecastedCount, color: 'var(--violet)' },
          { label: 'เลื่อนเดือน', count: shiftsCount, color: 'var(--shift-color)' },
        ].map((s) => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: s.color, display: 'inline-block', flexShrink: 0 }} />
            <span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{s.label}</span>
            <strong style={{ fontSize: '13px', color: s.color }}>{s.count}</strong>
          </div>
        ))}
      </div>


      {/* Charts & Alerts Grid */}
      <div className="dashboard-grid">
        {/* Trend Chart */}
        <div className="glass-panel chart-card glow-emerald">
          <div className="chart-header">
            <div>
              <h3>แนวโน้มความสอดคล้องประเดือน</h3>
              <p style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>เปรียบเทียบยอด Forecasted (เป้าหมาย) กับ ยอดตาม PO ที่ได้รับจริง (ส่งมอบ)</p>
            </div>
            <div className="chart-legends">
              <div className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--blue)' }}></span>
                <span style={{ color: 'var(--text-2)' }}>Forecast</span>
              </div>
              <div className="legend-item">
                <span className="legend-dot" style={{ background: 'var(--green)' }}></span>
                <span style={{ color: 'var(--text-2)' }}>PO Received</span>
              </div>
            </div>
          </div>

          <div className="chart-wrapper">
            <svg className="svg-chart" viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
              {/* Y Axis Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((r, i) => {
                const yVal = paddingY + r * (chartHeight - paddingY * 2);
                return (
                  <line 
                    key={i} 
                    x1={paddingX} 
                    y1={yVal} 
                    x2={chartWidth - paddingX} 
                    y2={yVal} 
                    className="chart-grid-line" 
                  />
                );
              })}

              {/* X Labels */}
              {monthlyData.map((d, i) => {
                const dateObj = new Date(d.month + '-02');
                const label = dateObj.toLocaleDateString('th-TH', { month: 'short' });
                return (
                  <text 
                    key={i} 
                    x={getX(i)} 
                    y={chartHeight - 10} 
                    fill="var(--text-2)" 
                    fontSize="10" 
                    textAnchor="middle"
                  >
                    {label}
                  </text>
                );
              })}

              {/* Chart Lines */}
              <polyline points={fcPoints} className="chart-line-forecast" />
              <polyline points={poPoints} className="chart-line-po" />

              {/* Forecast Data Dots */}
              {monthlyData.map((d, i) => (
                <g key={`fc-dot-${i}`}>
                  <circle cx={getX(i)} cy={getY(d.fc)} r="5" className="chart-dot-forecast" />
                  <text x={getX(i)} y={getY(d.fc) - 10} fill="var(--text)" fontSize="10" textAnchor="middle" fontWeight="bold">
                    {d.fc.toLocaleString()}
                  </text>
                </g>
              ))}

              {/* PO Data Dots */}
              {monthlyData.map((d, i) => (
                <g key={`po-dot-${i}`}>
                  <circle cx={getX(i)} cy={getY(d.po)} r="5" className="chart-dot-po" />
                  <text x={getX(i)} y={getY(d.po) + 18} fill="var(--green)" fontSize="10" textAnchor="middle" fontWeight="bold">
                    {d.po.toLocaleString()}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Alerts & Notifications */}
        <div className="glass-panel chart-card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ marginBottom: '18px' }}>
            <h3>รายการที่พบความต่างของข้อมูล</h3>
            <p style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>จุดคัดกรองที่ยอดขายและกำลังผลิตคลาดเคลื่อน</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', flexGrow: 1, overflowY: 'auto', maxHeight: '250px', paddingRight: '0.2rem' }}>
            {alertsList.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem 14px', color: 'var(--text-2)' }}>
                <CheckCircle size={32} style={{ color: 'var(--green)', marginBottom: '0.5rem' }} />
                <p style={{ fontSize: '12.5px' }}>วิเศษมาก! ข้อมูล Forecast ตรงกับ PO ครบถ้วนทุกจุดในขณะนี้</p>
              </div>
            ) : (
              alertsList.map((alert, idx) => {
                const AlertIcon = alert.icon;
                const c = alertColorMap[alert.type] || alertColorMap.info;
                // เส้นประ = รายการ "เลื่อน/นอกแผน" (เพื่อทราบ, จัดการแล้ว) ให้ตรงภาษาภาพในตาราง · เส้นทึบ = alert ที่ต้องลงมือ
                const dashed = alert.type === 'info' || alert.type === 'plan';
                return (
                  <div key={idx} style={{
                    display: 'flex',
                    gap: '0.75rem',
                    padding: '0.75rem',
                    borderRadius: '8px',
                    background: c.soft,
                    border: `1px ${dashed ? 'dashed' : 'solid'} ${c.solid}`
                  }}>
                    <div style={{ color: c.solid, marginTop: '2px' }}>
                      <AlertIcon size={16} />
                    </div>
                    <div>
                      <h4 style={{ fontSize: '12px', fontWeight: '600', marginBottom: '0.15rem' }}>{alert.title}</h4>
                      <p style={{ fontSize: '11px', color: 'var(--text-2)', lineBreak: 'anywhere' }}>{alert.desc}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Guide/How to use panel */}
      <div className="glass-panel chart-card glow-gold" style={{ display: 'flex', gap: '1.5rem', alignItems: 'center', padding: '1.25rem 2rem', flexWrap: 'wrap' }}>
        <div style={{ background: 'var(--amber-soft)', color: 'var(--amber)', width: '48px', height: '48px', borderRadius: '50%', display: 'flex', alignItems: 'center', flexShrink: 0, justifyContent: 'center', margin: '0 auto' }}>
          <HelpCircle size={24} />
        </div>
        <div style={{ flex: '1 1 300px' }}>
          <h3 style={{ fontSize: '14px', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '6px' }}><Lightbulb size={14} /> เคล็ดลับในการติดตามความสอดคล้อง (Reconciliation)</h3>
          <p style={{ fontSize: '12px', color: 'var(--text-2)', lineHeight: '1.4' }}>
            เมื่อสหมิตรอัปเดต Forecast มาเรื่อยๆ ยอดจะอัปเดตและเก็บประวัติเวอร์ชันไว้ เมื่อได้ PO มา ให้มาบันทึกในระบบ หากยอดสั่งหรือเดือนการส่งไม่ตรงกัน ให้ใช้ฟีเจอร์ <strong>"Reconciliation Grid"</strong> เพื่อกดเข้าไปบันทึกการโยกย้ายเลื่อนเดือน (Month Shifting) และโน้ตบันทึกสาเหตุได้ทันที
          </p>
        </div>
      </div>
    </div>
  );
}
