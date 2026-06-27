import { useState, useMemo, useEffect } from 'react';
import { Printer, Flag, ChevronDown, ChevronRight } from 'lucide-react';
import { useProjects } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import { useEmployees } from '../hooks/useEmployees';
import { openGanttPrintWindow } from '../utils/ganttPrint';
import { buildWeekColumns, autoCellsForTask, cellKey, weekOfDay } from '../utils/weekGrid';
import { isBusinessDay } from '../utils/dateHelpers';

// นับวันทำการจาก start ถึง finish ให้ตรงกับ addBusinessDays(start, durationDays-1) ใน ProjectContext
// ProjectContext ใช้ finish = addBusinessDays(start, durationDays-1) → durationDays ต้องเท่ากับ biz-days + 1
const businessDaysBetween = (startISO, finishISO) => {
  const s = new Date(startISO); const f = new Date(finishISO);
  if (isNaN(s.getTime()) || isNaN(f.getTime()) || f <= s) return 1;
  let count = 0; const d = new Date(s);
  let guard = 0;
  while (d < f && guard < 2000) { d.setDate(d.getDate() + 1); if (isBusinessDay(d)) count++; guard++; }
  return count + 1;
};

// ค่าคงที่ของบริษัท (header ฝั่งซ้าย)
const COMPANY_TEL = '02-000-7722, 092-646-8682';
const COMPANY_LINE = '@perfumefactory';

const fmtDate = (v) => {
  if (!v) return '-';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '-';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

const roleColor = (role) => ({
  SA: 'var(--accent)', RD: 'var(--purple)', PC: 'var(--blue)', PD: 'var(--blue)',
  QC: 'var(--green)', LG: 'var(--amber)', WH: 'var(--text-2)', ALL: 'var(--red)',
}[role] || 'var(--text-2)');

// ช่อง input: รายงานค่าทุกครั้งที่พิมพ์ (onInput) เพื่อให้ "พิมพ์เอกสาร" ใช้ค่าล่าสุดได้แม้ยังไม่ blur
// และ commit ลงฐานข้อมูลเมื่อ blur (เฉพาะเมื่อค่าเปลี่ยน)
function EditField({ value, onInput, onCommit, placeholder, disabled, style }) {
  return (
    <input
      className="premium-input"
      value={value ?? ''}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => onInput(e.target.value)}
      onBlur={(e) => onCommit(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      style={{ height: '30px', fontSize: '13px', padding: '4px 10px', borderRadius: '6px', ...style }}
    />
  );
}

// dropdown รายชื่อพนักงาน (เก็บค่าเป็นชื่อ) — กรองตามตำแหน่งของหัวข้อนั้น ๆ
function EmployeeSelect({ value, employees, position, disabled, onCommit, style }) {
  const opts = position ? employees.filter((e) => e.position === position) : employees;
  return (
    <select
      className="premium-select"
      value={value || ''}
      disabled={disabled}
      onChange={(e) => onCommit(e.target.value)}
      style={{ height: '30px', fontSize: '13px', width: '100%', borderRadius: '6px', ...style }}
    >
      <option value="">— เลือก —</option>
      {value && !opts.find((e) => e.name === value) && <option value={value}>{value} (เดิม)</option>}
      {opts.map((emp) => (
        <option key={emp.id} value={emp.name}>
          {emp.name}{emp.nickname ? ` (${emp.nickname})` : ''}
        </option>
      ))}
    </select>
  );
}

export default function ProjectDocumentView({ project }) {
  const { updateProject, updateTaskDetails } = useProjects();
  const { isEditor } = useAuth();
  const { employees } = useEmployees();
  const activeEmployees = useMemo(
    () => (employees || []).filter((e) => e.status === 'Active').sort((a, b) => (a.name || '').localeCompare(b.name || '', 'th')),
    [employees]
  );
  const [headerExpanded, setHeaderExpanded] = useState(false); // default: ย่อ เพื่อให้เห็น chart เต็ม ๆ
  const [nowMs] = useState(() => Date.now()); // เวลา ณ ตอน mount — ใช้เป็น fallback แบบ pure (ไม่เรียก Date.now() ตอน render)
  const [collapsedPhases, setCollapsedPhases] = useState(new Set()); // เก็บ phase ที่ถูกย่อ
  const togglePhase = (phase) => setCollapsedPhases(prev => {
    const next = new Set(prev);
    next.has(phase) ? next.delete(phase) : next.add(phase);
    return next;
  });

  const tasks = project.tasks || [];

  // draft overlay สำหรับฟิลด์หัว/ท้ายเอกสาร — พิมพ์ได้ลื่น + ปุ่มพิมพ์ใช้ค่าล่าสุดทันที
  const [draft, setDraft] = useState({});
  useEffect(() => { setDraft({}); }, [project.id]); // รีเซ็ตเมื่อสลับโปรเจกต์
  const pv = (field) => (field in draft ? draft[field] : (project[field] || ''));
  const onField = (field) => (v) => setDraft((d) => ({ ...d, [field]: v }));
  const commitField = (field) => (v) => {
    setDraft((d) => ({ ...d, [field]: v }));
    if ((v ?? '') !== (project[field] || '')) updateProject(project.id, { [field]: v });
  };
  const printProject = { ...project, ...draft };

  // ── ขอบเขตเวลา → คอลัมน์สัปดาห์ ──
  const { columns, months } = useMemo(() => {
    const starts = tasks.map(t => new Date(t.startDate).getTime()).filter(t => !isNaN(t));
    const finishes = tasks.map(t => new Date(t.finishDate).getTime()).filter(t => !isNaN(t));
    const startMs = starts.length ? Math.min(...starts) : (project.startDate ? new Date(project.startDate).getTime() : nowMs);
    const endMs = finishes.length ? Math.max(...finishes) : startMs + 30 * 86400000;
    return buildWeekColumns(startMs, endMs);
  }, [tasks, project.startDate, nowMs]);

  // ── จัดกลุ่มตามเฟส (คงลำดับ) ──
  const phaseGroups = useMemo(() => {
    const order = [];
    tasks.forEach(t => { const p = t.phase || '—'; if (!order.includes(p)) order.push(p); });
    return order.map((phase, i) => ({
      phase, phaseNum: i + 1,
      tasks: tasks.filter(t => (t.phase || '—') === phase),
    }));
  }, [tasks]);

  const cellW = 20; // px ต่อช่องสัปดาห์ (แคบลงเพื่อให้เห็น chart ได้มากขึ้น)

  // ── วัดความกว้างข้อความจริงด้วย Canvas API ──
  const descW = useMemo(() => {
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return 220;
      ctx.font = '12px IBM Plex Sans Thai, system-ui, sans-serif';
      const maxPx = tasks.reduce((max, t) => {
        const nameW = ctx.measureText(t.name || '').width;
        const iconW = t.isMilestone ? 18 : 0; // icon + gap
        return Math.max(max, nameW + iconW);
      }, 140);
      return Math.min(420, Math.max(160, Math.ceil(maxPx) + 24)); // +24 padding
    } catch { return 220; }
  }, [tasks]);

  // Freeze left offsets คำนวณจาก descW จริง
  const NO_W = 40, TEAM_W = 46, DAY_W = 50, START_W = 96;
  const freezeLeft = useMemo(() => [
    0,
    NO_W,
    NO_W + descW,
    NO_W + descW + TEAM_W,
    NO_W + descW + TEAM_W + DAY_W,
    NO_W + descW + TEAM_W + DAY_W + START_W,
  ], [descW]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 176px)', minHeight: '460px' }}>
      {/* Toolbar (สรุปบรรทัดเดียว) */}
      <div style={{ flexShrink: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap', minWidth: 0 }}>
          <span style={{ fontSize: '15px', fontWeight: 600 }}>เอกสาร Timeline (ISO)</span>
          <span style={{ fontSize: '13px', color: project.status === 'Completed' ? 'var(--green)' : 'var(--text-2)' }}>สถานะ: <strong>{project.status}</strong></span>
          <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>· แถบสัปดาห์คำนวณจากวันที่อัตโนมัติ · แก้ Day/วันที่แล้วอัพเดททันที</span>
        </div>
        <button
          onClick={() => openGanttPrintWindow(printProject)}
          className="btn btn-secondary"
          style={{ padding: '6px 14px', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px', borderRadius: '8px', whiteSpace: 'nowrap' }}
          title="เปิดเอกสาร A4 สำหรับพิมพ์ / บันทึก PDF"
        >
          <Printer size={14} /> พิมพ์เอกสาร A4
        </button>
      </div>

      {/* ── Document Header — ย่อ/ขยายได้ (default ย่อ เพื่อเห็น chart เต็ม) ── */}
      <div style={{ flexShrink: 0, border: '1px solid var(--border)', borderRadius: '10px', background: 'var(--panel)', marginBottom: '12px' }}>
        <button
          onClick={() => setHeaderExpanded((v) => !v)}
          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', background: 'var(--panel-2)', border: 'none', cursor: 'pointer', textAlign: 'left', overflow: 'hidden', transition: 'background 0.2s', borderRadius: headerExpanded ? '10px 10px 0 0' : '10px' }}
          title={headerExpanded ? 'ย่อข้อมูลเอกสาร' : 'ขยายข้อมูลเอกสาร'}
          onMouseEnter={(e) => e.currentTarget.style.background = 'color-mix(in srgb, var(--accent) 10%, var(--panel-2))'}
          onMouseLeave={(e) => e.currentTarget.style.background = 'var(--panel-2)'}
        >
          {headerExpanded ? <ChevronDown size={18} color="var(--accent)" /> : <ChevronRight size={18} color="var(--accent)" />}
          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text)', flexShrink: 0 }}>ข้อมูลเอกสารประจำโปรเจกต์</span>
          {!headerExpanded && (
            <span style={{ fontSize: '13px', color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: 0.8, marginLeft: '8px' }}>
              {[project.customer, pv('productName') || project.name, pv('docNumber'), fmtDate(project.startDate)].filter(Boolean).join('   ·   ')}
            </span>
          )}
          <span style={{ fontSize: '12px', color: 'var(--text-3)', marginLeft: 'auto', fontWeight: 500 }}>(คลิกเพื่อ{headerExpanded ? 'ย่อ' : 'ขยาย'})</span>
        </button>
        {headerExpanded && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', padding: '16px 20px', borderTop: '1px solid var(--border)' }}>
            {/* ซ้าย */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', borderRight: '1px solid var(--border)', paddingRight: '20px' }}>
              <Row label="Customer Name"><span style={{ fontSize: '13px', fontWeight: 600 }}>{project.customer || '-'}</span></Row>
              <Row label="AE Supervisor"><EmployeeSelect value={pv('aeSupervisor')} employees={activeEmployees} position="AE Supervisor" disabled={!isEditor} onCommit={commitField('aeSupervisor')} /></Row>
              <Row label="Account Executive"><EmployeeSelect value={pv('keyAccountExec')} employees={activeEmployees} position="Account Executive" disabled={!isEditor} onCommit={commitField('keyAccountExec')} /></Row>
              <Row label="เบอร์ติดต่อ"><span style={{ fontSize: '13px', color: 'var(--text-2)' }}>{COMPANY_TEL}</span></Row>
              <Row label="Line Official"><span style={{ fontSize: '13px', color: 'var(--text-2)' }}>{COMPANY_LINE}</span></Row>
              <Row label="Email"><EditField value={pv('customerEmail')} disabled={!isEditor} onInput={onField('customerEmail')} onCommit={commitField('customerEmail')} /></Row>
            </div>
            {/* ขวา */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <Row label="เลขที่เอกสาร"><EditField value={pv('docNumber')} disabled={!isEditor} onInput={onField('docNumber')} onCommit={commitField('docNumber')} /></Row>
              <Row label="วันที่"><span style={{ fontSize: '13px', fontWeight: 600 }}>{fmtDate(project.startDate)}</span></Row>
              <Row label="Product Name"><EditField value={pv('productName')} placeholder={project.name} disabled={!isEditor} onInput={onField('productName')} onCommit={commitField('productName')} /></Row>
              <Row label="Product Code"><EditField value={pv('productCode')} disabled={!isEditor} onInput={onField('productCode')} onCommit={commitField('productCode')} /></Row>
              <Row label="ปริมาณการสั่งซื้อ"><EditField value={pv('orderQty')} disabled={!isEditor} onInput={onField('orderQty')} onCommit={commitField('orderQty')} /></Row>
              <Row label="ปริมาณการผลิต"><EditField value={pv('productionQty')} disabled={!isEditor} onInput={onField('productionQty')} onCommit={commitField('productionQty')} /></Row>
            </div>
          </div>
        )}
      </div>

      {/* ── ตาราง + ลายเซ็น — ให้ตารางมี scroll ของตัวเอง เพื่อ freeze header ได้ ── */}
      <div style={{ flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', border: '1px solid var(--border)', borderRadius: '10px', background: 'var(--panel)', overflow: 'hidden' }}>
        <div style={{ flex: '1 1 auto', overflow: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: '13px', tableLayout: 'fixed', width: '100%', minWidth: 'max-content' }}>
            <colgroup>
              <col style={{ width: `${NO_W}px`, minWidth: `${NO_W}px` }} />
              <col style={{ width: `${descW}px`, minWidth: `${descW}px` }} />
              <col style={{ width: `${TEAM_W}px`, minWidth: `${TEAM_W}px` }} />
              <col style={{ width: `${DAY_W}px`, minWidth: `${DAY_W}px` }} />
              <col style={{ width: `${START_W}px`, minWidth: `${START_W}px` }} />
              <col style={{ width: '96px', minWidth: '96px' }} />
              {columns.map(c => <col key={c.key} style={{ width: `${cellW}px`, minWidth: `${cellW}px` }} />)}
            </colgroup>
            <thead>
              <tr style={{ background: 'var(--panel-2)' }}>
                <Th w={NO_W} freeze={freezeLeft[0]}>no.</Th>
                <Th w={descW} align="left" freeze={freezeLeft[1]}>Work Description</Th>
                <Th w={TEAM_W} freeze={freezeLeft[2]}>Team</Th>
                <Th w={DAY_W} freeze={freezeLeft[3]}>Day</Th>
                <Th w={START_W} freeze={freezeLeft[4]}>Start</Th>
                <Th w={96} freeze={freezeLeft[5]}>Finish</Th>
                {months.map(m => (
                  <th key={m.key} colSpan={m.weeks.length} style={thStyle(0)}>{m.label}</th>
                ))}
              </tr>
              <tr style={{ background: 'var(--panel-2)' }}>
                <Th w={NO_W} top={HROW1} freeze={freezeLeft[0]}></Th><Th w={descW} top={HROW1} freeze={freezeLeft[1]}></Th><Th w={TEAM_W} top={HROW1} freeze={freezeLeft[2]}></Th><Th w={DAY_W} top={HROW1} freeze={freezeLeft[3]}></Th><Th w={START_W} top={HROW1} freeze={freezeLeft[4]}></Th><Th w={96} top={HROW1} freeze={freezeLeft[5]}></Th>
                {columns.map(c => (
                  <th key={c.key} style={{ ...thStyle(HROW1), width: cellW, minWidth: cellW, fontSize: '10px' }}>W{c.week}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {phaseGroups.map(group => (
                <PhaseBlock
                  key={group.phase}
                  group={group}
                  columns={columns}
                  cellW={cellW}
                  freezeLeft={freezeLeft}
                  collapsed={collapsedPhases.has(group.phase)}
                  onToggleCollapse={() => togglePhase(group.phase)}
                  isEditor={isEditor}
                  onCommitTask={(taskId, updates) => updateTaskDetails(project.id, taskId, updates)}
                />
              ))}
            </tbody>
          </table>

          {/* ── ลายเซ็น ── */}
          <div style={{ position: 'sticky', left: 0, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-around', gap: '32px', padding: '24px 20px', borderTop: '1px solid var(--border)', background: 'var(--panel-2)', zIndex: 1, width: '100%', minWidth: 'min-content' }}>
            <SignBlock label="ผู้จัดทำ" role="ตำแหน่ง ACCOUNT COORDINATOR" value={pv('preparedBy')} employees={activeEmployees} position="Account Coordinate" disabled={!isEditor} onCommit={commitField('preparedBy')} />
            <SignBlock label="ผู้ตรวจสอบ" role="ตำแหน่ง AE SUPERVISOR" value={pv('reviewedBy')} employees={activeEmployees} position="AE Supervisor" disabled={!isEditor} onCommit={commitField('reviewedBy')} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ── helpers ──
function Row({ label, children }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: '12px' }}>
      <span style={{ fontSize: '12px', color: 'var(--text-3)', fontWeight: 500 }}>{label}</span>
      <div>{children}</div>
    </div>
  );
}

const HROW1 = 30; // ความสูงแถวหัวแรกโดยประมาณ (px) ใช้ offset sticky แถวสอง
const thStyle = (top = 0) => ({
  border: '1px solid var(--border)', padding: '6px 10px', fontSize: '12px',
  fontWeight: 600, color: 'var(--text-2)', textAlign: 'center', whiteSpace: 'nowrap',
  position: 'sticky', top, background: 'var(--panel-2)', zIndex: 2,
});
// freeze: ถ้ามีค่า จะ sticky left ด้วย (freeze pane จนถึง Finish)
function Th({ children, w, align = 'center', top = 0, freeze }) {
  const freezeStyle = freeze != null ? { position: 'sticky', left: freeze, zIndex: 4, background: 'var(--panel-2)' } : {};
  return <th style={{ ...thStyle(top), width: w ? `${w}px` : undefined, minWidth: w ? `${w}px` : undefined, textAlign: align, ...freezeStyle }}>{children}</th>;
}

const freezeTd = (left, extra = {}) => ({
  border: '1px solid var(--border)', padding: '4px 8px', verticalAlign: 'middle',
  position: 'sticky', left, zIndex: 1, background: 'var(--panel)', ...extra,
});

function PhaseBlock({ group, columns, cellW, freezeLeft, collapsed, onToggleCollapse, isEditor, onCommitTask }) {
  const tdBase = { border: '1px solid var(--border)', padding: '4px 8px', verticalAlign: 'middle' };
  const phaseBg = 'color-mix(in srgb, var(--accent) 8%, var(--panel))';
  return (
    <>
      <tr style={{ background: phaseBg, cursor: 'pointer' }} onClick={onToggleCollapse} title={collapsed ? 'ขยายรายการ' : 'ย่อรายการ'}>
        <td style={{ ...freezeTd(freezeLeft[0], { textAlign: 'center', fontWeight: 600, background: phaseBg }) }}>{group.phaseNum}</td>
        <td style={{ ...freezeTd(freezeLeft[1], { fontWeight: 600, background: phaseBg }) }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {collapsed ? <ChevronRight size={16} color="var(--text-2)" style={{ flexShrink: 0 }} /> : <ChevronDown size={16} color="var(--text-2)" style={{ flexShrink: 0 }} />}
            {group.phase}
            {collapsed && <span style={{ fontSize: '11px', color: 'var(--text-3)', fontWeight: 400 }}>({group.tasks.length} รายการ)</span>}
          </div>
        </td>
        <td style={{ ...freezeTd(freezeLeft[2], { background: phaseBg }) }}></td>
        <td style={{ ...freezeTd(freezeLeft[3], { background: phaseBg }) }}></td>
        <td style={{ ...freezeTd(freezeLeft[4], { background: phaseBg }) }}></td>
        <td style={{ ...freezeTd(freezeLeft[5], { background: phaseBg }) }}></td>
        <td style={{ ...tdBase, background: phaseBg }} colSpan={columns.length}></td>
      </tr>
      {!collapsed && group.tasks.map((task, ti) => {
        const filled = autoCellsForTask(task); // แถบสัปดาห์มาจากวันที่ start/finish ล้วน (ไม่มีการระบายเอง)
        const statusColor = task.status === 'Completed' ? 'var(--green)'
          : task.status === 'In Progress' ? 'var(--accent)' : 'var(--text-3)';
        // ช่องสัปดาห์ที่เป็นวันเริ่ม → โชว์เลขวันที่ของ start
        const sd = task.startDate ? new Date(task.startDate) : null;
        const startCellKey = sd && !isNaN(sd.getTime()) ? cellKey(sd.getFullYear(), sd.getMonth(), weekOfDay(sd.getDate())) : null;
        const startDay = sd && !isNaN(sd.getTime()) ? sd.getDate() : null;
        return (
          <tr key={task.id}>
            <td style={{ ...freezeTd(freezeLeft[0], { textAlign: 'center', color: 'var(--text-3)', fontSize: '12px' }) }}>{group.phaseNum}.{ti + 1}</td>
            <td style={{ ...freezeTd(freezeLeft[1]) }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {task.isMilestone && <Flag size={14} color="var(--amber)" style={{ flexShrink: 0 }} />}
                <input
                  className="premium-input"
                  defaultValue={task.name}
                  disabled={!isEditor}
                  onBlur={(e) => { if (e.target.value !== task.name) onCommitTask(task.id, { name: e.target.value }); }}
                  style={{ height: '30px', fontSize: '13px', padding: '2px 8px', border: 'none', background: 'transparent', width: '100%', whiteSpace: 'nowrap' }}
                />
              </div>
            </td>
            <td style={{ ...freezeTd(freezeLeft[2], { textAlign: 'center' }) }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: roleColor(task.role) }}>{task.role}</span>
            </td>
            <td style={{ ...freezeTd(freezeLeft[3], { textAlign: 'center' }) }}>
              <input
                type="number" min="1"
                className="premium-input"
                defaultValue={task.durationDays}
                disabled={!isEditor}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                onBlur={(e) => { const n = parseInt(e.target.value, 10) || 1; if (n !== task.durationDays) onCommitTask(task.id, { durationDays: n }); }}
                title="พิมพ์จำนวนวันแล้วกด Enter เพื่ออัพเดท"
                style={{ height: '30px', fontSize: '13px', padding: '2px 4px', width: '48px', textAlign: 'center', border: 'none', background: 'transparent' }}
              />
            </td>
            <td style={{ ...freezeTd(freezeLeft[4], { textAlign: 'center', padding: '2px 4px' }) }}>
              <input
                key={`s-${task.startDate || ''}`}
                type="date"
                defaultValue={task.startDate || ''}
                disabled={!isEditor}
                onBlur={(e) => { const v = e.target.value; if (v && v !== task.startDate) onCommitTask(task.id, { startDate: v }); }}
                title="เลือกวันเริ่ม → ออกจากช่องเพื่ออัพเดท + เลื่อนขั้นถัดไปทั้งหมดตาม"
                style={{ border: 'none', background: 'transparent', fontSize: '11px', width: '100%', textAlign: 'center', color: 'var(--text-2)', cursor: isEditor ? 'pointer' : 'default' }}
              />
            </td>
            <td style={{ ...freezeTd(freezeLeft[5], { textAlign: 'center', padding: '2px 4px' }) }}>
              <input
                key={`f-${task.finishDate || ''}`}
                type="date"
                defaultValue={task.finishDate || ''}
                disabled={!isEditor}
                min={task.startDate || undefined}
                onBlur={(e) => { const f = e.target.value; if (f && f !== task.finishDate) onCommitTask(task.id, { durationDays: businessDaysBetween(task.startDate, f) }); }}
                title="เลือกวันจบ → ออกจากช่องเพื่ออัพเดท + ปรับจำนวนวันทำการให้อัตโนมัติ"
                style={{ border: 'none', background: 'transparent', fontSize: '11px', width: '100%', textAlign: 'center', color: 'var(--text-2)', cursor: isEditor ? 'pointer' : 'default' }}
              />
            </td>
            {columns.map(c => {
              const on = filled.has(c.key);
              const isStart = on && c.key === startCellKey;
              return (
                <td
                  key={c.key}
                  style={{
                    border: '1px solid var(--border)', width: cellW, minWidth: cellW, height: '32px', padding: 0,
                    background: on
                      ? (task.isMilestone && !isStart ? 'transparent' : `color-mix(in srgb, ${statusColor} 55%, transparent)`)
                      : 'transparent',
                    textAlign: 'center',
                  }}
                >
                  {isStart
                    ? <span style={{ fontSize: '10.5px', fontWeight: 600, color: task.status === 'Pending' ? 'var(--text)' : '#fff' }}>{startDay}</span>
                    : (on && task.isMilestone && <span style={{ color: 'var(--amber)', fontSize: '13px' }}>◆</span>)}
                </td>
              );
            })}
          </tr>
        );
      })}
    </>
  );
}

function SignBlock({ label, role, value, employees, position, disabled, onCommit }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
      <span style={{ fontSize: '13px', color: 'var(--text-2)', fontWeight: 500 }}>{label}</span>
      <EmployeeSelect value={value} employees={employees} position={position} disabled={disabled} onCommit={onCommit} style={{ width: '220px' }} />
      <span style={{ fontSize: '12px', color: 'var(--text-3)', fontWeight: 500 }}>({role})</span>
    </div>
  );
}
