import { useState, useMemo } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2, X, Check } from 'lucide-react';
import { useTracking } from '../context/TrackingContext';
import { useAuth } from '../context/AuthContext';
import { useConfirmDialog } from '../hooks/useConfirmDialog';
import ConfirmDialog from './ui/ConfirmDialog';
import { toLocalISODate } from '../utils/dateHelpers';

const WEEKDAY_LABELS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const MONTH_LABELS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

export default function HolidaysManager() {
  const { holidays, addHoliday, deleteHoliday } = useTracking();
  const { isAdmin } = useAuth();
  const { showConfirm, confirmDialogProps } = useConfirmDialog();

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-11
  const [newName, setNewName] = useState('');
  const [pendingDate, setPendingDate] = useState(null); // วันที่กำลังจะเพิ่ม (รอใส่ชื่อ)

  // map วันที่ -> ชื่อวันหยุด เพื่อ lookup เร็ว
  const holidayMap = useMemo(() => {
    const m = new Map();
    holidays.forEach((h) => m.set(h.date, h.name || ''));
    return m;
  }, [holidays]);

  const todayISO = toLocalISODate(today);

  // วันหยุดเฉพาะเดือนที่กำลังดู (เรียงตามวันที่)
  const monthHolidays = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    return holidays
      .filter((h) => h.date.startsWith(prefix))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [holidays, viewYear, viewMonth]);

  // สร้างตารางวัน (รวมช่องว่างต้นเดือน)
  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay(); // 0=อา
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const arr = [];
    for (let i = 0; i < firstDay; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(viewYear, viewMonth, d).getDay();
      arr.push({ day: d, iso, isWeekend: dow === 0 || dow === 6, isHoliday: holidayMap.has(iso) });
    }
    return arr;
  }, [viewYear, viewMonth, holidayMap]);

  const goPrev = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); }
    else setViewMonth((m) => m - 1);
  };
  const goNext = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); }
    else setViewMonth((m) => m + 1);
  };
  const goToday = () => { setViewYear(today.getFullYear()); setViewMonth(today.getMonth()); };

  const handleDayClick = (cell) => {
    if (!isAdmin || !cell) return;
    if (cell.isHoliday) return; // ลบผ่านปุ่มในรายการ/ปุ่มยืนยันด้านล่าง
    setPendingDate(cell.iso);
    setNewName('');
  };

  const handleConfirmAdd = async () => {
    if (!pendingDate) return;
    const ok = await addHoliday(pendingDate, newName.trim());
    if (ok) { setPendingDate(null); setNewName(''); }
  };

  const handleDelete = async (date, name) => {
    const confirmed = await showConfirm(
      'ยืนยันการลบวันหยุด',
      `ต้องการลบวันหยุด ${formatThai(date)}${name ? ` (${name})` : ''} หรือไม่?`
    );
    if (confirmed) await deleteHoliday(date);
  };

  return (
    <div>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><CalendarDays size={22} /></span> ปฏิทินวันหยุด (Holidays)</h1>
          <p>วันหยุดที่ตั้งไว้จะถูกใช้คำนวณ “วันทำการ” ทั้งระบบ (เช่น Lead Time ผลิต 60/90 วันทำการ)</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: '20px', alignItems: 'start' }}>
        {/* ===== ปฏิทิน ===== */}
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button className="action-btn" onClick={goPrev} title="เดือนก่อนหน้า"><ChevronLeft size={18} /></button>
              <h2 style={{ fontSize: '18px', margin: 0, minWidth: '170px', textAlign: 'center' }}>
                {MONTH_LABELS[viewMonth]} {viewYear + 543}
              </h2>
              <button className="action-btn" onClick={goNext} title="เดือนถัดไป"><ChevronRight size={18} /></button>
            </div>
            <button className="btn btn-secondary" onClick={goToday} style={{ fontSize: '12px' }}>วันนี้</button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
            {WEEKDAY_LABELS.map((w, i) => (
              <div key={w} style={{ textAlign: 'center', fontSize: '12px', fontWeight: 600, color: i === 0 || i === 6 ? 'var(--rose, #e11d48)' : 'var(--text-2)', padding: '4px 0' }}>{w}</div>
            ))}
            {cells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} />;
              const name = holidayMap.get(cell.iso);
              const isToday = cell.iso === todayISO;
              const bg = cell.isHoliday ? 'var(--rose-soft, rgba(225,29,72,0.12))'
                : cell.isWeekend ? 'var(--panel-2)' : 'transparent';
              const color = (cell.isHoliday || cell.isWeekend) ? 'var(--rose, #e11d48)' : 'var(--text-1)';
              return (
                <div
                  key={cell.iso}
                  onClick={() => handleDayClick(cell)}
                  title={cell.isHoliday ? (name || 'วันหยุด') : (isAdmin && !cell.isHoliday ? 'คลิกเพื่อตั้งเป็นวันหยุด' : undefined)}
                  style={{
                    minHeight: '64px', borderRadius: '10px', padding: '6px 8px',
                    background: bg,
                    border: isToday ? '2px solid var(--navy)' : '1px solid var(--border)',
                    cursor: isAdmin && !cell.isHoliday ? 'pointer' : 'default',
                    display: 'flex', flexDirection: 'column', gap: '2px', overflow: 'hidden'
                  }}
                >
                  <span style={{ fontSize: '13px', fontWeight: isToday ? 700 : 500, color }}>{cell.day}</span>
                  {cell.isHoliday && (
                    <span style={{ fontSize: '10px', lineHeight: 1.2, color: 'var(--rose, #e11d48)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {name || 'วันหยุด'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* ฟอร์มยืนยันเพิ่มวันหยุดหลังคลิกวัน */}
          {pendingDate && (
            <div className="glass-panel" style={{ marginTop: '16px', padding: '14px', background: 'var(--panel-2)', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span className="status-pill warning">ตั้งวันหยุด: {formatThai(pendingDate)}</span>
              <input
                type="text"
                className="premium-input"
                style={{ flex: 1, minWidth: '180px' }}
                placeholder="ชื่อวันหยุด (เช่น วันหยุดบริษัท)"
                value={newName}
                autoFocus
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleConfirmAdd()}
              />
              <button className="btn btn-primary" onClick={handleConfirmAdd} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Check size={14} /> บันทึก
              </button>
              <button className="btn btn-secondary" onClick={() => setPendingDate(null)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <X size={14} /> ยกเลิก
              </button>
            </div>
          )}

          {isAdmin && !pendingDate && (
            <p style={{ marginTop: '14px', fontSize: '12px', color: 'var(--text-2)' }}>
              คลิกที่วันในปฏิทินเพื่อตั้งเป็นวันหยุด
            </p>
          )}
        </div>

        {/* ===== รายการวันหยุดในเดือนนี้ ===== */}
        <div className="glass-panel" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '15px', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            วันหยุดเดือน {MONTH_LABELS[viewMonth]}
            <span className="status-pill info">{monthHolidays.length}</span>
          </h3>
          {monthHolidays.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-2)', fontSize: '13px' }}>
              <CalendarDays size={28} style={{ opacity: 0.4, marginBottom: '8px' }} />
              <p>ไม่มีวันหยุดในเดือนนี้</p>
            </div>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {monthHolidays.map((h) => (
                <li key={h.date} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '10px 12px', borderRadius: '10px', background: 'var(--panel-2)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{formatThai(h.date)}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name || 'วันหยุด'}</div>
                  </div>
                  {isAdmin && (
                    <button className="action-btn delete" onClick={() => handleDelete(h.date, h.name)} title="ลบวันหยุด">
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {isAdmin && (
            <QuickAddHoliday viewYear={viewYear} viewMonth={viewMonth} onAdd={addHoliday} />
          )}
        </div>
      </div>

      {confirmDialogProps && <ConfirmDialog {...confirmDialogProps} />}
    </div>
  );
}

// แปลง 'YYYY-MM-DD' → 'D MMMM YYYY(พ.ศ.)'
function formatThai(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTH_LABELS[m - 1]} ${y + 543}`;
}

// ฟอร์มเพิ่มวันหยุดแบบเลือกวันที่เอง (default เป็นเดือนที่กำลังดู)
function QuickAddHoliday({ viewYear, viewMonth, onAdd }) {
  const defaultDate = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`;
  const [date, setDate] = useState(defaultDate);
  const [name, setName] = useState('');

  const submit = async () => {
    const ok = await onAdd(date, name.trim());
    if (ok) setName('');
  };

  return (
    <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
      <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-2)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <Plus size={14} /> เพิ่มวันหยุดเอง
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <input type="date" className="premium-input" value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="text" className="premium-input" placeholder="ชื่อวันหยุด" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        <button className="btn btn-primary" onClick={submit} disabled={!date} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
          <Plus size={14} /> เพิ่มวันหยุด
        </button>
      </div>
    </div>
  );
}
