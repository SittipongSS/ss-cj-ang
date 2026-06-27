import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// ปฏิทินกลางสำหรับมุมมอง "Calendar" ของ timeline ต่างๆ
// events: [{ dateMs:number, label:string, color:string, milestone?:boolean, sub?:string }]
// holidays: [{ date:'YYYY-MM-DD', name }]

const MONTH_LABELS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];
const WEEKDAY_LABELS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const toKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function TimelineCalendar({ events = [], holidays = [], initialMonthMs = null }) {
  const init = useMemo(() => (initialMonthMs ? new Date(initialMonthMs) : new Date()), [initialMonthMs]);
  const [vy, setVy] = useState(init.getFullYear());
  const [vm, setVm] = useState(init.getMonth());

  const holidayMap = useMemo(() => {
    const m = new Map();
    holidays.forEach((h) => m.set(h.date, h.name || ''));
    return m;
  }, [holidays]);

  const eventsByDay = useMemo(() => {
    const m = {};
    events.forEach((e) => {
      if (e.dateMs == null || isNaN(e.dateMs)) return;
      (m[toKey(e.dateMs)] ||= []).push(e);
    });
    return m;
  }, [events]);

  const cells = useMemo(() => {
    const firstDow = new Date(vy, vm, 1).getDay();
    const daysInMonth = new Date(vy, vm + 1, 0).getDate();
    const arr = [];
    for (let i = 0; i < firstDow; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${vy}-${String(vm + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(vy, vm, d).getDay();
      arr.push({ day: d, iso, isWeekend: dow === 0 || dow === 6 });
    }
    return arr;
  }, [vy, vm]);

  const [todayIso] = useState(() => toKey(Date.now()));
  const prev = () => { if (vm === 0) { setVm(11); setVy((y) => y - 1); } else setVm((m) => m - 1); };
  const next = () => { if (vm === 11) { setVm(0); setVy((y) => y + 1); } else setVm((m) => m + 1); };
  const goToday = () => { const n = new Date(); setVy(n.getFullYear()); setVm(n.getMonth()); };

  return (
    <div className="glass-panel" style={{ padding: '16px 20px', background: 'var(--panel)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button className="action-btn" onClick={prev} title="เดือนก่อนหน้า"><ChevronLeft size={18} /></button>
          <h3 style={{ fontSize: '16px', margin: 0, minWidth: '160px', textAlign: 'center' }}>{MONTH_LABELS[vm]} {vy + 543}</h3>
          <button className="action-btn" onClick={next} title="เดือนถัดไป"><ChevronRight size={18} /></button>
        </div>
        <button className="btn btn-secondary" onClick={goToday} style={{ fontSize: '12px' }}>วันนี้</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
        {WEEKDAY_LABELS.map((w, i) => (
          <div key={w} style={{ textAlign: 'center', fontSize: '12px', fontWeight: 600, color: i === 0 || i === 6 ? 'var(--red)' : 'var(--text-2)', padding: '4px 0' }}>{w}</div>
        ))}
        {cells.map((cell, idx) => {
          if (!cell) return <div key={`e-${idx}`} />;
          const dayEvents = eventsByDay[cell.iso] || [];
          const holidayName = holidayMap.get(cell.iso);
          const isHoliday = holidayMap.has(cell.iso);
          const isToday = cell.iso === todayIso;
          return (
            <div
              key={cell.iso}
              style={{
                minHeight: '92px', borderRadius: '10px', padding: '6px', display: 'flex', flexDirection: 'column', gap: '3px',
                background: isHoliday ? 'color-mix(in srgb, var(--red) 9%, transparent)' : cell.isWeekend ? 'var(--panel-2)' : 'var(--bg)',
                border: isToday ? '2px solid var(--accent)' : '1px solid var(--border)',
                overflow: 'hidden',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', fontWeight: isToday ? 700 : 500, color: (isHoliday || cell.isWeekend) ? 'var(--red)' : 'var(--text-1)' }}>{cell.day}</span>
                {dayEvents.length > 0 && <span style={{ fontSize: '9px', color: 'var(--text-3)' }}>{dayEvents.length}</span>}
              </div>
              {isHoliday && (
                <div style={{ fontSize: '9px', color: 'var(--red)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={holidayName || 'วันหยุด'}>
                  {holidayName || 'วันหยุด'}
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', overflow: 'hidden' }}>
                {dayEvents.slice(0, 4).map((e, i) => (
                  <div
                    key={i}
                    title={`${e.label}${e.sub ? ` — ${e.sub}` : ''}`}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', lineHeight: 1.3,
                      background: `color-mix(in srgb, ${e.color} 14%, transparent)`,
                      borderLeft: `3px solid ${e.color}`, borderRadius: '4px', padding: '1px 4px',
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    }}
                  >
                    {e.milestone && (
                      <span style={{ width: '7px', height: '7px', background: e.color, transform: 'rotate(45deg)', display: 'inline-block', flexShrink: 0 }} />
                    )}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.label}</span>
                  </div>
                ))}
                {dayEvents.length > 4 && (
                  <div style={{ fontSize: '9px', color: 'var(--text-3)', paddingLeft: '4px' }}>+{dayEvents.length - 4} อื่นๆ</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
