import { useState, useMemo, useRef } from 'react';
import { useProjects } from '../context/ProjectContext';
import { GanttChartSquare, AlertTriangle, Users, ZoomIn, ZoomOut } from 'lucide-react';
import ExportControls from './common/ExportControls';

const DAY = 1000 * 60 * 60 * 24;
const fmt = (isoString) => {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '-';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

export default function TeamTimeline() {
  const { projects, loading } = useProjects();
  const chartRef = useRef(null);
  const exportRef = useRef(null);

  const [aeFilter, setAeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('Active'); // 'Active' | 'All' | 'Completed'
  const [zoomLevel, setZoomLevel] = useState(1);

  const uniqueAEs = useMemo(() => Array.from(new Set(projects.map(p => p.ae).filter(Boolean))), [projects]);

  const filtered = useMemo(() => projects.filter(p => {
    const matchAe = aeFilter === 'All' || p.ae === aeFilter;
    const matchStatus = statusFilter === 'All' ||
      (statusFilter === 'Active' && p.status !== 'Completed') ||
      (statusFilter === 'Completed' && p.status === 'Completed');
    return matchAe && matchStatus && (p.tasks || []).length > 0;
  }), [projects, aeFilter, statusFilter]);

  // project span (min start → max finish)
  const withSpan = useMemo(() => filtered.map(p => {
    const starts = p.tasks.map(t => t.startDate).filter(Boolean).map(d => new Date(d).getTime());
    const finishes = p.tasks.map(t => t.finishDate).filter(Boolean).map(d => new Date(d).getTime());
    const done = p.tasks.filter(t => t.status === 'Completed').length;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const overdue = p.tasks.filter(t => t.status !== 'Completed' && t.finishDate && new Date(t.finishDate) < today).length;
    return {
      ...p,
      spanStart: starts.length ? Math.min(...starts) : null,
      spanEnd: finishes.length ? Math.max(...finishes) : null,
      pct: p.tasks.length ? Math.round((done / p.tasks.length) * 100) : 0,
      overdue
    };
  }), [filtered]);

  const domain = useMemo(() => {
    const starts = withSpan.map(p => p.spanStart).filter(Boolean);
    const ends = withSpan.map(p => p.spanEnd).filter(Boolean);
    if (!starts.length) return null;
    const min = Math.min(...starts);
    const max = Math.max(...ends);
    return { min, max, total: Math.max(DAY, max - min) };
  }, [withSpan]);

  // group by AE (swimlane)
  const grouped = useMemo(() => {
    const m = {};
    withSpan.forEach(p => { (m[p.ae || '— ไม่ระบุ AE —'] ||= []).push(p); });
    return m;
  }, [withSpan]);

  // workload per assignee (active tasks only)
  const workload = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const m = {};
    projects.forEach(p => (p.tasks || []).forEach(t => {
      if (t.status === 'Completed') return;
      const who = t.assignee || 'ยังไม่มอบหมาย';
      const w = (m[who] ||= { name: who, active: 0, overdue: 0 });
      w.active++;
      if (t.finishDate && new Date(t.finishDate) < today && t.status !== 'Completed') w.overdue++;
    }));
    return Object.values(m).sort((a, b) => b.active - a.active);
  }, [projects]);

  const getTodayMarker = () => {
    if (!domain) return null;
    const now = new Date().getTime();
    if (now < domain.min || now > domain.max) return null;
    return ((now - domain.min) / domain.total) * 100;
  };
  const todayMarker = getTodayMarker();

  const handleZoom = (newZoom) => {
    if (!chartRef.current) {
      setZoomLevel(newZoom);
      return;
    }
    const container = chartRef.current;
    let targetPct = todayMarker != null && todayMarker >= 0 && todayMarker <= 100 ? todayMarker / 100 : 0.5;

    const oldTotalWidth = container.scrollWidth;
    const oldScrollLeft = container.scrollLeft;
    const todayPxOld = oldTotalWidth * targetPct;
    const offsetFromScrollLeft = todayPxOld - oldScrollLeft;

    setZoomLevel(newZoom);

    setTimeout(() => {
      if (!chartRef.current) return;
      const newTotalWidth = chartRef.current.scrollWidth;
      const todayPxNew = newTotalWidth * targetPct;
      chartRef.current.scrollLeft = todayPxNew - offsetFromScrollLeft;
    }, 0);
  };

  const barColor = (p) => p.status === 'Completed' ? 'var(--green)' : p.overdue > 0 ? 'var(--red)' : 'var(--accent)';
  const todayMid = new Date(); todayMid.setHours(0, 0, 0, 0);

  const dailyLines = useMemo(() => {
    const lines = [];
    if (domain) {
      for (let d = new Date(domain.min); d.getTime() <= domain.max; d.setDate(d.getDate() + 1)) {
        lines.push(new Date(d));
      }
    }
    return lines;
  }, [domain]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><GanttChartSquare size={22} /></span> Team Timeline</h1>
          <p>ไทม์ไลน์รวมทุกโปรเจกต์ + ภาระงานของแต่ละคน</p>
        </div>
        <div className="header-content" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <ExportControls targetRef={exportRef} filename="Team_Timeline_Gantt" />
          <select className="premium-select" value={aeFilter} onChange={e => setAeFilter(e.target.value)} style={{ width: '160px' }}>
            <option value="All">AE ทั้งหมด</option>
            {uniqueAEs.map(ae => <option key={ae} value={ae}>{ae}</option>)}
          </select>
          <select className="premium-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ width: '150px' }}>
            <option value="Active">กำลังดำเนินการ</option>
            <option value="Completed">เสร็จสิ้น</option>
            <option value="All">ทั้งหมด</option>
          </select>
        </div>
      </div>

      {/* Workload summary */}
      <div className="glass-panel" style={{ padding: '16px 20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 600, marginBottom: '12px' }}>
          <Users size={16} /> ภาระงานที่ยังไม่เสร็จ (Workload)
        </div>
        {workload.length === 0 ? (
          <div style={{ color: 'var(--text-3)', fontSize: '13px' }}>ไม่มีงานค้าง</div>
        ) : (
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            {workload.map(w => (
              <div key={w.name} style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px 14px', minWidth: '140px' }}>
                <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>{w.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>
                  {w.active} งานค้าง
                  {w.overdue > 0 && <span style={{ color: 'var(--red)', marginLeft: '6px', display: 'inline-flex', alignItems: 'center', gap: '2px' }}><AlertTriangle size={11} /> เลย {w.overdue}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Gantt */}
      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-3)' }}>กำลังโหลดข้อมูล...</div>
      ) : !domain ? (
        <div className="glass-panel" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-3)' }}>ไม่มีโปรเจกต์ที่จะแสดงในช่วงนี้</div>
      ) : (
        <div className="glass-panel" style={{ padding: '0', background: 'var(--panel)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '20px 20px 0 20px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '11.5px', color: 'var(--text-2)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '7px', height: '7px', borderRadius: '50%', border: '2px solid var(--accent)', display: 'inline-block' }} /> งาน (Task)
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '9px', height: '9px', background: 'var(--amber)', transform: 'rotate(45deg)', display: 'inline-block' }} /> Milestone
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', padding: '2px' }}>
              <button onClick={() => handleZoom(Math.max(0.5, zoomLevel - 0.25))} className="btn" style={{ padding: '4px 8px', background: 'transparent', border: 'none', color: 'var(--text-2)' }} title="ย่อ"><ZoomOut size={16} /></button>
              <span style={{ fontSize: '12px', width: '40px', textAlign: 'center', color: 'var(--text)' }}>{Math.round(zoomLevel * 100)}%</span>
              <button onClick={() => handleZoom(Math.min(3, zoomLevel + 0.25))} className="btn" style={{ padding: '4px 8px', background: 'transparent', border: 'none', color: 'var(--text-2)' }} title="ขยาย"><ZoomIn size={16} /></button>
            </div>
          </div>
          
          <div style={{ display: 'flex', borderTop: '1px solid var(--border)' }}>
            {/* LEFT PANE */}
            <div style={{ width: '240px', minWidth: '240px', borderRight: '1px solid var(--border)', background: 'var(--panel)', zIndex: 20, padding: '0 12px 20px 20px' }}>
              <div style={{ height: '36px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', fontSize: '12px', fontWeight: 600, color: 'var(--text-2)' }}>
                โปรเจกต์
              </div>
              {Object.entries(grouped).map(([ae, projs], idx) => (
                <div key={ae}>
                  <div style={{ height: '36px', fontSize: '12px', fontWeight: 700, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '6px', paddingTop: idx === 0 ? '16px' : '10px' }}>
                    <Users size={13} /> {ae} <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>({projs.length})</span>
                  </div>
                  {projs.map(p => (
                    <div key={p.id} style={{ height: '36px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <div style={{ fontSize: '12px', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={p.name}>{p.name}</div>
                      <div style={{ fontSize: '10px', color: 'var(--text-3)' }}>{p.code} · {p.pct}%{p.overdue > 0 ? ` · เลย ${p.overdue}` : ''}</div>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {/* RIGHT PANE */}
            <div ref={chartRef} style={{ flex: 1, overflowX: 'auto', padding: '0 20px 20px 0', background: 'var(--panel)', position: 'relative' }}>
              <div style={{ minWidth: Math.max(600, 1000 * zoomLevel) + 'px', position: 'relative', minHeight: '100%' }}>
                {/* axis */}
                <div style={{ height: '36px', borderBottom: '1px solid var(--border)', position: 'relative', fontSize: '11px', color: 'var(--text-3)', display: 'flex', alignItems: 'center' }}>
                  <span style={{ position: 'absolute', left: 0 }}>{fmt(domain.min)}</span>
                  {dailyLines.map((d, i) => {
                    if (d.getDate() === 1) {
                      const pos = ((d.getTime() - domain.min) / domain.total) * 100;
                      return (
                        <div key={i} style={{ position: 'absolute', left: `${Math.max(0, Math.min(100, pos))}%`, fontSize: '10px', color: 'var(--text-3)', fontWeight: 600, transform: 'translateX(-50%)' }}>
                          {d.toLocaleDateString('th-TH', { month: 'short' })}
                        </div>
                      );
                    }
                    return null;
                  })}
                  <span style={{ position: 'absolute', right: 0 }}>{fmt(domain.max)}</span>
                </div>

                {/* Grid Lines */}
                <div style={{ position: 'absolute', top: '36px', left: 0, right: 0, bottom: 0, pointerEvents: 'none', zIndex: 0 }}>
                  {dailyLines.map((d, i) => {
                    const pos = ((d.getTime() - domain.min) / domain.total) * 100;
                    const isMonthStart = d.getDate() === 1;
                    const isWeekStart = d.getDay() === 1;
                    return (
                      <div 
                        key={i} 
                        style={{ 
                          position: 'absolute', left: `${Math.max(0, Math.min(100, pos))}%`, top: 0, bottom: 0, width: '1px', 
                          background: d.getDay() === 0 || d.getDay() === 6 ? 'var(--gantt-line-weekend)' : 'var(--gantt-line)',
                          borderLeft: isMonthStart ? '2px solid rgba(0,0,0,0.2)' : isWeekStart ? '1px solid rgba(0,0,0,0.1)' : 'none',
                          zIndex: isMonthStart ? 1 : 0
                        }} 
                      >
                        {(isWeekStart || isMonthStart) && (
                          <div style={{ position: 'absolute', top: '4px', left: '4px', fontSize: '10px', color: 'var(--text-3)', fontWeight: 500 }}>
                            {d.getDate()}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Today Line */}
                <div style={{ position: 'absolute', top: '36px', left: 0, right: 0, bottom: 0, pointerEvents: 'none', zIndex: 10 }}>
                  {todayMarker != null && todayMarker >= 0 && todayMarker <= 100 && (
                    <div style={{ position: 'absolute', left: `${todayMarker}%`, top: 0, bottom: 0, width: '2px', background: 'var(--red)', zIndex: 10 }}>
                      <div style={{ position: 'absolute', top: '-18px', left: '-50%', transform: 'translateX(-50%)', background: 'var(--red)', color: '#fff', fontSize: '10px', padding: '2px 4px', borderRadius: '4px', whiteSpace: 'nowrap' }}>
                        วันนี้ ({fmt(new Date().getTime())})
                      </div>
                    </div>
                  )}
                </div>

                {/* Bars */}
                <div style={{ position: 'relative', zIndex: 2 }}>
                  {Object.entries(grouped).map(([ae, projs], idx) => (
                    <div key={ae}>
                      <div style={{ height: '36px', paddingTop: idx === 0 ? '16px' : '10px' }}></div>
                      {projs.map(p => {
                        const left = ((p.spanStart - domain.min) / domain.total) * 100;
                        const width = Math.max(1.5, ((p.spanEnd - p.spanStart) / domain.total) * 100);
                        return (
                          <div key={p.id} style={{ height: '36px', display: 'flex', alignItems: 'center' }}>
                            <div style={{ width: '100%', position: 'relative', height: '26px', background: 'var(--bg)', borderRadius: '13px' }}>
                              <div
                                style={{ position: 'absolute', left: `${left}%`, width: `${width}%`, height: '100%', background: `color-mix(in srgb, ${barColor(p)} 18%, transparent)`, border: `1px solid ${barColor(p)}`, borderRadius: '13px', overflow: 'hidden' }}
                                title={`${p.name}\n${fmt(p.spanStart)} - ${fmt(p.spanEnd)}\nคืบหน้า ${p.pct}%`}
                              >
                                <div style={{ height: '100%', width: `${p.pct}%`, background: `color-mix(in srgb, ${barColor(p)} 38%, transparent)` }} />
                              </div>
                              {/* จุดแต่ละ task + Milestone (เพชร) */}
                              {(p.tasks || []).map((t, ti) => {
                                const dateStr = t.finishDate || t.startDate;
                                if (!dateStr) return null;
                                const tms = new Date(dateStr).getTime();
                                if (isNaN(tms)) return null;
                                const mp = ((tms - domain.min) / domain.total) * 100;
                                if (mp < 0 || mp > 100) return null;
                                const done = t.status === 'Completed';
                                const overdue = !done && new Date(dateStr) < todayMid;
                                const c = done ? 'var(--green)' : overdue ? 'var(--red)' : 'var(--accent)';
                                if (t.isMilestone) {
                                  return (
                                    <div key={ti} title={`🌟 ${t.name}: ${fmt(dateStr)}`}
                                      style={{ position: 'absolute', left: `${mp}%`, top: '50%', transform: 'translate(-50%, -50%) rotate(45deg)', width: '11px', height: '11px', background: done ? 'var(--amber)' : 'var(--panel)', border: '2px solid var(--amber)', zIndex: 6, boxShadow: '0 0 0 1px var(--bg)' }} />
                                  );
                                }
                                return (
                                  <div key={ti} title={`${t.name}: ${fmt(dateStr)}`}
                                    style={{ position: 'absolute', left: `${mp}%`, top: '50%', transform: 'translate(-50%, -50%)', width: '7px', height: '7px', borderRadius: '50%', background: done ? c : 'var(--panel)', border: `2px solid ${c}`, zIndex: 5, boxShadow: '0 0 0 1px var(--bg)' }} />
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
