import { useState, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProjects } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import { useTracking } from '../context/TrackingContext';
import { Plus, Search, Calendar, Briefcase, CheckCircle2, Clock, LayoutGrid, List, Edit2, Trash2, AlertTriangle, ChevronDown, ChevronRight, History } from 'lucide-react';
import ProjectTimelineModal from './ProjectTimelineModal';
import GlobalUpdatesFeed from './GlobalUpdatesFeed';
import { useEmployees } from '../hooks/useEmployees';
import SearchableSelect from './common/SearchableSelect';

const URGENCY_COLUMNS = [
  { key: 'Do Now', label: '🔥 Do Now (งานด่วน)' },
  { key: 'Schedule', label: '📅 Schedule (งานตามแผน)' },
  { key: 'Delegate', label: '👥 Delegate (มอบหมาย)' }
];

// dropdown รายชื่อพนักงานตามตำแหน่ง (เก็บค่าเป็นชื่อ) — ใช้ในฟอร์มข้อมูลเอกสาร
function StaffSelect({ value, onChange, options }) {
  return (
    <select className="premium-select" style={{ width: '100%' }} value={value || ''} onChange={e => onChange(e.target.value)}>
      <option value="">— เลือก —</option>
      {value && !options.find(o => o.name === value) && <option value={value}>{value} (เดิม)</option>}
      {options.map(o => <option key={o.id} value={o.name}>{o.name}{o.nickname ? ` (${o.nickname})` : ''}</option>)}
    </select>
  );
}

const todayISO = () => new Date().toISOString().slice(0, 10);
const emptyForm = {
  code: '', name: '', customer: '', type: 'NPD', ae: '', urgency: 'Do Now',
  startDate: '', dueDate: '', productMainCategory: '', productSubCategory: '',
  // ── ISO Timeline header/footer ──
  docNumber: '', productCode: '', orderQty: '', productionQty: '',
  aeSupervisor: '', keyAccountExec: '', customerEmail: '', preparedBy: '', reviewedBy: ''
};

// type badge color (ใช้สีที่มีในธีม: NPD=accent, RE-ORDER=blue)
const typeStyle = (type) => type === 'NPD'
  ? { background: 'var(--accent-soft)', color: 'var(--accent)' }
  : { background: 'var(--blue-soft)', color: 'var(--blue)' };

const statusDotColor = (status) => status === 'Completed' ? 'var(--green)' : status === 'In Progress' ? 'var(--accent)' : status === 'On Hold' ? 'var(--amber)' : status === 'Dropped' ? 'var(--red)' : 'var(--text-3)';

// ===== progress helpers =====
const getProgress = (p) => {
  const total = p.tasks?.length || 0;
  const done = p.tasks?.filter(t => t.status === 'Completed').length || 0;
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
};

const getCurrentStep = (p) => {
  if (p.status === 'Completed') return 'เสร็จสิ้นทุกขั้นตอน';
  const active = p.tasks?.find(t => t.status === 'In Progress');
  return active ? active.name : (p.tasks?.find(t => t.status === 'Pending')?.name || '-');
};

const getOverdueCount = (p) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return (p.tasks || []).filter(t => t.status !== 'Completed' && t.finishDate && new Date(t.finishDate) < today).length;
};

export default function ProjectsManager() {
  const { id: routeId } = useParams();
  const navigate = useNavigate();
  const { projects, loading, addProject, updateProject, deleteProject, showConfirm } = useProjects();
  const { isAdmin } = useAuth();
  const { customers, productTypes } = useTracking();
  const { employees } = useEmployees();

  // รายชื่อลูกค้าจากฐานข้อมูล (เรียงตามชื่อ) สำหรับ dropdown
  const customerOptions = useMemo(() => {
    const names = (customers || []).map(c => c.name).filter(Boolean);
    return Array.from(new Set(names)).sort((a, b) => a.localeCompare(b, 'th'));
  }, [customers]);

  // หมวดหลัก (unique main_category_name เรียงตามรหัสหมวด) — ดึงจาก product_types
  const mainCategoryOptions = useMemo(() => {
    const seen = new Map();
    (productTypes || [])
      .slice()
      .sort((a, b) => (a.main_category_code || '').localeCompare(b.main_category_code || ''))
      .forEach(pt => { if (pt.main_category_name && !seen.has(pt.main_category_name)) seen.set(pt.main_category_name, true); });
    return Array.from(seen.keys());
  }, [productTypes]);

  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('portfolio'); // 'board' | 'portfolio' | 'feed'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null); // null = create mode
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  const [showArchive, setShowArchive] = useState(false);

  // พนักงาน Active ทั้งหมด (เรียงตามชื่อ) + ตัวกรองตามตำแหน่ง
  const activeStaff = useMemo(
    () => employees.filter(e => e.status === 'Active').sort((a, b) => (a.name || '').localeCompare(b.name || '', 'th')),
    [employees]
  );
  const staffByPosition = useCallback((pos) => activeStaff.filter(e => e.position === pos), [activeStaff]);
  // ผู้ดูแลโปรเจกต์ (Assignee) — เฉพาะ AE (ตำแหน่ง Account Executive)
  const activeOwners = useMemo(() => staffByPosition('Account Executive'), [staffByPosition]);

  // หมวดรอง — รายการประเภทสินค้าภายใต้หมวดหลักที่เลือก (cascade)
  const subCategoryOptions = useMemo(() => {
    if (!formData.productMainCategory) return [];
    return (productTypes || [])
      .filter(pt => pt.main_category_name === formData.productMainCategory)
      .map(pt => {
        const en = (pt.name || '').trim();
        const th = (pt.name_th || '').trim();
        const value = th || en;            // เก็บชื่อไทยถ้ามี ไม่งั้นใช้อังกฤษ
        const label = en && th ? `${th} (${en})` : (value || `รหัส ${pt.type_code}`);
        return { id: pt.id, value, label };
      })
      .filter(o => o.value);               // ตัดแถวที่ไม่มีชื่อทั้งสองภาษา
  }, [productTypes, formData.productMainCategory]);

  const filteredProjects = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return projects.filter(p =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.code || '').toLowerCase().includes(q) ||
      (p.customer || '').toLowerCase().includes(q)
    );
  }, [projects, searchTerm]);

  // Full-page timeline view via route /projects/:id
  const routeProject = routeId ? projects.find(p => p.id === routeId) || null : null;

  const openCreate = () => { setEditingId(null); setFormData(emptyForm); setIsModalOpen(true); };
  const openEdit = (p) => {
    setEditingId(p.id);
    setFormData({
      code: p.code, name: p.name, customer: p.customer, type: p.type, ae: p.ae || p.keyAccountExec || '', urgency: p.urgency,
      startDate: p.startDate || todayISO(), dueDate: p.dueDate || '',
      productMainCategory: p.productMainCategory || '', productSubCategory: p.productSubCategory || '',
      docNumber: p.docNumber || '', productCode: p.productCode || '', orderQty: p.orderQty || '', productionQty: p.productionQty || '',
      aeSupervisor: p.aeSupervisor || p.reviewedBy || '', keyAccountExec: '', customerEmail: p.customerEmail || '',
      preparedBy: p.preparedBy || '', reviewedBy: ''
    });
    setIsModalOpen(true);
  };

  const duplicateCode = !editingId && formData.code.trim() && projects.some(p => p.code.trim().toLowerCase() === formData.code.trim().toLowerCase());

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving || duplicateCode) return;
    setSaving(true);
    // รวมฟิลด์ซ้ำ: keyAccountExec = ae (ผู้ดูแล), reviewedBy = aeSupervisor (ผู้ตรวจสอบ)
    const merged = { ...formData, keyAccountExec: formData.ae, reviewedBy: formData.aeSupervisor };
    if (editingId) {
      await updateProject(editingId, {
        code: merged.code, name: merged.name, customer: merged.customer, type: merged.type, ae: merged.ae, urgency: merged.urgency,
        startDate: merged.startDate, dueDate: merged.dueDate,
        productMainCategory: merged.productMainCategory, productSubCategory: merged.productSubCategory,
        docNumber: merged.docNumber, productCode: merged.productCode, orderQty: merged.orderQty, productionQty: merged.productionQty,
        aeSupervisor: merged.aeSupervisor, keyAccountExec: merged.keyAccountExec, customerEmail: merged.customerEmail,
        preparedBy: merged.preparedBy, reviewedBy: merged.reviewedBy
      });
    } else {
      await addProject(merged);
    }
    setSaving(false);
    setIsModalOpen(false);
    setFormData(emptyForm);
    setEditingId(null);
  };

  const handleDelete = async (p) => {
    const ok = await showConfirm('ยืนยันการลบโปรเจกต์', `ต้องการลบโปรเจกต์ "${p.code} — ${p.name}" และขั้นตอนทั้งหมดใช่หรือไม่?`);
    if (ok) await deleteProject(p.id);
  };

  // ===== Kanban card =====
  const renderCard = (p) => {
    const { pct } = getProgress(p);
    const overdue = getOverdueCount(p);
    return (
      <div key={p.id} className="glass-panel hover-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <span style={{ fontSize: '11px', ...typeStyle(p.type), padding: '4px 8px', borderRadius: '6px', fontWeight: 600 }}>{p.type}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>{p.code}</span>
            <button onClick={() => openEdit(p)} title="แก้ไข" style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: '2px' }}><Edit2 size={13} /></button>
            {isAdmin && <button onClick={() => handleDelete(p)} title="ลบ (Admin)" style={{ background: 'none', border: 'none', color: 'var(--red)', cursor: 'pointer', padding: '2px' }}><Trash2 size={13} /></button>}
          </div>
        </div>

        <div style={{ cursor: 'pointer' }} onClick={() => navigate(`/projects/${p.id}`)}>
          <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text)', marginBottom: '4px', lineHeight: 1.4 }}>{p.name}</div>
          <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>{p.customer}</div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-3)', marginBottom: '4px' }}>
            <span>ความคืบหน้า {pct}%</span>
            {overdue > 0 && <span style={{ color: 'var(--red)', display: 'flex', alignItems: 'center', gap: '2px' }}><AlertTriangle size={10} /> เลย {overdue}</span>}
          </div>
          <div style={{ height: '5px', background: 'var(--bg)', borderRadius: '3px', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${pct}%`, background: p.status === 'Completed' ? 'var(--green)' : 'var(--accent)', transition: 'width 0.3s' }} />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
          <span className={`status-pill ${p.status === 'Completed' ? 'success' : p.status === 'Dropped' ? 'danger' : ''}`}>
            {p.status === 'Completed' ? <CheckCircle2 size={12} /> : <Clock size={12} />} {p.status}
          </span>
          <div style={{ fontSize: '11px', color: 'var(--text-2)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Calendar size={12} /> {p.dueDate ? new Date(p.dueDate).toLocaleDateString('th-TH') : '-'}
          </div>
        </div>

        {p.status === 'Dropped' && p.lossReason && (
          <div style={{ fontSize: '11px', color: 'var(--red)', marginTop: '4px', background: 'var(--panel)', padding: '4px 8px', borderRadius: '4px', border: '1px solid var(--red)' }}>
            <strong>เหตุผล:</strong> {p.lossReason}
          </div>
        )}

        {p.status !== 'Completed' && p.status !== 'Dropped' && (
          <select
            value={p.urgency}
            onChange={(e) => updateProject(p.id, { urgency: e.target.value })}
            className="premium-select"
            style={{ width: '100%', fontSize: '12px', marginTop: '2px' }}
            title="ย้ายไปคอลัมน์อื่น"
          >
            <option value="Do Now">🔥 Do Now</option>
            <option value="Schedule">📅 Schedule</option>
            <option value="Delegate">👥 Delegate</option>
          </select>
        )}
      </div>
    );
  };

  const renderBoardColumn = (title, urgencyKey) => {
    const colProjects = filteredProjects.filter(p => p.status !== 'Completed' && p.status !== 'Dropped' && p.urgency === urgencyKey);
    return (
      <div key={urgencyKey} style={{ flex: 1, minWidth: '280px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '15px', color: 'var(--text)', fontWeight: 600 }}>{title}</h3>
          <span style={{ background: 'var(--panel-2)', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', color: 'var(--text-2)' }}>{colProjects.length}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {colProjects.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', background: 'var(--panel)', borderRadius: '12px', border: '1px dashed var(--border)', color: 'var(--text-3)', fontSize: '13px' }}>
              ไม่มีโปรเจกต์ในหมวดหมู่นี้
            </div>
          ) : colProjects.map(renderCard)}
        </div>
      </div>
    );
  };

  const completedProjects = filteredProjects.filter(p => p.status === 'Completed');
  const droppedProjects = filteredProjects.filter(p => p.status === 'Dropped');

  const ToggleBtn = ({ mode, icon: Icon, label }) => (
    <button onClick={() => setViewMode(mode)} className="btn" style={{ background: viewMode === mode ? 'var(--panel)' : 'transparent', color: viewMode === mode ? 'var(--text)' : 'var(--text-2)', border: viewMode === mode ? '1px solid var(--border)' : '1px solid transparent', boxShadow: 'none' }}>
      <Icon size={14} /> {label}
    </button>
  );

  // ===== Full-page timeline (route /projects/:id) =====
  if (routeId) {
    if (loading) return <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-3)' }}>กำลังโหลดข้อมูล...</div>;
    if (!routeProject) {
      return (
        <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-3)' }}>
          ไม่พบโปรเจกต์นี้
          <div style={{ marginTop: '16px' }}>
            <button className="btn btn-secondary" onClick={() => navigate('/projects')}>← กลับไปหน้า Projects</button>
          </div>
        </div>
      );
    }
    return <ProjectTimelineModal project={routeProject} fullPage onClose={() => navigate('/projects')} />;
  }

  return (
    <div>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><Briefcase size={22} /></span> Projects</h1>
          <p>ระบบจัดการโปรเจกต์และติดตามงาน (NPD &amp; Re-Order)</p>
        </div>
        <div className="header-content" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', background: 'var(--bg)', borderRadius: 'var(--radius)', padding: '4px', border: '1px solid var(--border)', gap: '4px' }}>
            <ToggleBtn mode="board" icon={LayoutGrid} label="Board" />
            <ToggleBtn mode="portfolio" icon={List} label="Portfolio" />
            <ToggleBtn mode="feed" icon={History} label="Feed & Update" />
          </div>
          <div className="search-glass" style={{ width: '220px' }}>
            <Search size={18} color="var(--text-3)" />
            <input type="text" placeholder="ค้นหาโปรเจกต์..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
          </div>
          <button className="btn btn-primary" onClick={openCreate} style={{ padding: '0 18px', fontWeight: 600 }}>
            <Plus size={16} /> สร้างโปรเจกต์ใหม่
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-3)' }}>กำลังโหลดข้อมูล...</div>
      ) : viewMode === 'feed' ? (
        <GlobalUpdatesFeed />
      ) : viewMode === 'board' ? (
        <div>
          <div style={{ display: 'flex', gap: '24px', overflowX: 'auto', paddingBottom: '20px', alignItems: 'flex-start' }}>
            {URGENCY_COLUMNS.map(col => renderBoardColumn(col.label, col.key))}
          </div>

          {/* แถบคลังเก็บ — โปรเจกต์ที่ปิดงานแล้ว (พับเก็บได้เพื่อให้ board โล่ง) */}
          <div className="glass-panel" style={{ marginTop: '8px', padding: 0, overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setShowArchive(v => !v)}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 18px', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text)', fontSize: '14px', fontWeight: 600 }}
            >
              {showArchive ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              <span>โปรเจกต์ที่ปิดงานแล้ว</span>
              <span style={{ background: 'var(--green-soft, var(--panel-2))', color: 'var(--green)', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', fontWeight: 600 }}>✅ {completedProjects.length}</span>
              <span style={{ background: 'var(--red-soft, var(--panel-2))', color: 'var(--red)', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', fontWeight: 600 }}>❌ {droppedProjects.length}</span>
            </button>

            {showArchive && (
              <div style={{ padding: '4px 18px 20px', borderTop: '1px solid var(--border)' }}>
                <div style={{ fontSize: '13px', color: 'var(--text-2)', fontWeight: 600, margin: '16px 0 10px' }}>✅ เสร็จสิ้น (Completed)</div>
                {completedProjects.length === 0 ? (
                  <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-3)', fontSize: '13px' }}>ยังไม่มีโปรเจกต์ที่เสร็จสิ้น</div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>{completedProjects.map(renderCard)}</div>
                )}

                <div style={{ fontSize: '13px', color: 'var(--text-2)', fontWeight: 600, margin: '24px 0 10px' }}>❌ ยกเลิก (Dropped)</div>
                {droppedProjects.length === 0 ? (
                  <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-3)', fontSize: '13px' }}>ไม่มีโปรเจกต์ที่ถูกยกเลิก</div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>{droppedProjects.map(renderCard)}</div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="premium-glass-table table-responsive">
          <table className="premium-table">
            <thead>
              <tr>
                <th>โปรเจกต์</th>
                <th>ลูกค้า</th>
                <th>ประเภท</th>
                <th>หมวดสินค้า</th>
                <th>ผู้ดูแล</th>
                <th>ความคืบหน้า</th>
                <th>ขั้นตอนปัจจุบัน</th>
                <th>กำหนดส่ง</th>
                <th>สถานะ</th>
                <th style={{ width: '70px', textAlign: 'center' }}>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {filteredProjects.length === 0 ? (
                <tr><td colSpan={10} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-3)' }}>ไม่มีโปรเจกต์</td></tr>
              ) : filteredProjects.map(p => {
                const { pct, done, total } = getProgress(p);
                const overdue = getOverdueCount(p);
                return (
                  <tr key={p.id} className="premium-row" style={{ cursor: 'pointer' }} onClick={() => navigate(`/projects/${p.id}`)}>
                    <td>
                      <div style={{ fontSize: '11px', color: 'var(--text-3)' }}>{p.code}</div>
                      <div style={{ fontSize: '13px', fontWeight: 500 }}>{p.name}</div>
                    </td>
                    <td>{p.customer}</td>
                    <td><span style={{ fontSize: '11px', ...typeStyle(p.type), padding: '2px 8px', borderRadius: '6px', fontWeight: 600 }}>{p.type}</span></td>
                    <td style={{ fontSize: '12px', maxWidth: '180px' }}>
                      {p.productSubCategory || p.productMainCategory ? (
                        <div>
                          {p.productSubCategory && <div style={{ fontWeight: 500 }}>{p.productSubCategory}</div>}
                          {p.productMainCategory && <div style={{ fontSize: '11px', color: 'var(--text-3)' }}>{p.productMainCategory}</div>}
                        </div>
                      ) : <span style={{ color: 'var(--text-3)' }}>-</span>}
                    </td>
                    <td style={{ fontSize: '12px' }}>{p.ae || '-'}</td>
                    <td style={{ minWidth: '120px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ flex: 1, height: '5px', background: 'var(--bg)', borderRadius: '3px', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${pct}%`, background: p.status === 'Completed' ? 'var(--green)' : 'var(--accent)' }} />
                        </div>
                        <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>{done}/{total}</span>
                      </div>
                      {overdue > 0 && <div style={{ fontSize: '10px', color: 'var(--red)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '2px' }}><AlertTriangle size={10} /> เลยกำหนด {overdue} งาน</div>}
                    </td>
                    <td style={{ fontSize: '12px', maxWidth: '200px' }}>{getCurrentStep(p)}</td>
                    <td style={{ fontSize: '12px' }}>{p.dueDate ? (() => {
                      const d = new Date(p.dueDate);
                      if (isNaN(d.getTime())) return '-';
                      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
                    })() : '-'}</td>
                    <td>
                      <span className={`status-pill ${p.status === 'Completed' ? 'success' : p.status === 'On Hold' ? 'warning' : p.status === 'Dropped' ? 'danger' : ''}`}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: statusDotColor(p.status) }} />
                        {p.status}
                      </span>
                      {p.status === 'Dropped' && p.lossReason && <div style={{ fontSize: '10px', color: 'var(--red)', marginTop: '4px' }}>{p.lossReason}</div>}
                    </td>
                    <td onClick={e => e.stopPropagation()} style={{ textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button onClick={() => openEdit(p)} title="แก้ไข" style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: '2px' }}><Edit2 size={14} /></button>
                        {isAdmin && <button onClick={() => handleDelete(p)} title="ลบ (Admin)" style={{ background: 'none', border: 'none', color: 'var(--red)', cursor: 'pointer', padding: '2px' }}><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="overlay" style={{ zIndex: 1000 }} onClick={() => setIsModalOpen(false)}>
          <div className="glass-panel" style={{ width: '720px', maxWidth: '95vw', maxHeight: '92vh', overflowY: 'auto', padding: '0' }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border)', background: 'var(--panel-2)' }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Plus size={20} className="text-gradient-gold" /> {editingId ? 'แก้ไขโปรเจกต์' : 'สร้างโปรเจกต์ใหม่'}
              </h2>
            </div>
            <form onSubmit={handleSave} style={{ padding: '32px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>รหัสเอกสาร / Q <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(ไม่บังคับ — ใส่ภายหลังเมื่อโปรเจกต์ได้ไปต่อ)</span></label>
                  <input type="text" className="premium-input" value={formData.code} onChange={e => setFormData({ ...formData, code: e.target.value })} placeholder="เช่น Q#260518-0008 (เว้นว่างได้)" />
                  {duplicateCode && <div style={{ color: 'var(--red)', fontSize: '12px', marginTop: '4px' }}>รหัสนี้มีอยู่แล้วในระบบ</div>}
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>ชื่อโปรเจกต์ / สินค้า</label>
                  <input required type="text" className="premium-input" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>บริษัทลูกค้า <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(ไม่บังคับ — พิมพ์เพื่อค้นหา)</span></label>
                  <SearchableSelect
                    value={formData.customer}
                    onChange={val => setFormData({ ...formData, customer: val })}
                    options={customerOptions}
                    placeholder="พิมพ์เพื่อค้นหา / เลือกลูกค้า"
                  />
                  {customerOptions.length === 0 && (
                    <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '4px' }}>ยังไม่มีข้อมูลลูกค้า — เพิ่มได้ที่เมนู Customers</div>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>ประเภทงาน</label>
                    <select className="premium-select" style={{ width: '100%' }} value={formData.type} onChange={e => setFormData({ ...formData, type: e.target.value })} disabled={!!editingId}>
                      <option value="NPD">NPD (สินค้าใหม่)</option>
                      <option value="RE-ORDER">Re-order (ผลิตซ้ำ)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>ความเร่งด่วน</label>
                    <select className="premium-select" style={{ width: '100%' }} value={formData.urgency} onChange={e => setFormData({ ...formData, urgency: e.target.value })}>
                      <option value="Do Now">Do Now (ด่วนมาก)</option>
                      <option value="Schedule">Schedule (ตามแผน)</option>
                      <option value="Delegate">Delegate (มอบหมาย)</option>
                    </select>
                  </div>
                </div>
                {/* เพิ่มสินค้า (ถ้ามี) — หมวดหลัก → หมวดรอง ดึงจากฐานข้อมูล product_types */}
                <div style={{ border: '1px dashed var(--border)', borderRadius: 'var(--radius)', padding: '14px 16px', background: 'var(--panel)' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-2)', fontWeight: 600, marginBottom: '12px' }}>เพิ่มสินค้า (ถ้ามี)</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>หมวดหลัก <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(พิมพ์ค้นหา)</span></label>
                      <SearchableSelect
                        value={formData.productMainCategory}
                        onChange={val => setFormData({ ...formData, productMainCategory: val, productSubCategory: '' })}
                        options={mainCategoryOptions}
                        placeholder="พิมพ์ค้นหา / ไม่ระบุ"
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>หมวดรอง <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(พิมพ์ค้นหา)</span></label>
                      <SearchableSelect
                        value={formData.productSubCategory}
                        onChange={val => setFormData({ ...formData, productSubCategory: val })}
                        disabled={!formData.productMainCategory}
                        options={subCategoryOptions}
                        placeholder={formData.productMainCategory ? 'พิมพ์ค้นหา / เลือกหมวดรอง' : 'เลือกหมวดหลักก่อน'}
                      />
                    </div>
                  </div>
                  {productTypes.length === 0 && (
                    <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '8px' }}>ยังไม่มีข้อมูลประเภทสินค้า — เพิ่มได้ที่ table product_types</div>
                  )}
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>ผู้ดูแล (AE) <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(ไม่บังคับ — เฉพาะ Account Executive)</span></label>
                  <select className="premium-select" style={{ width: '100%' }} value={formData.ae} onChange={e => setFormData({ ...formData, ae: e.target.value })}>
                    <option value="">— เลือก AE — (ไม่บังคับ)</option>
                    {formData.ae && !activeOwners.find(e => e.name === formData.ae) && (
                      <option value={formData.ae}>{formData.ae} (เดิม)</option>
                    )}
                    {activeOwners.map(emp => <option key={emp.id} value={emp.name}>{emp.name}{emp.nickname ? ` (${emp.nickname})` : ''}{emp.position ? ` - ${emp.position}` : ''}</option>)}
                  </select>
                  {activeOwners.length === 0 && (
                    <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '4px' }}>ยังไม่มีพนักงานตำแหน่ง Account Executive — เพิ่ม/ตั้งตำแหน่งได้ที่เมนู Staff</div>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>
                      วันที่เริ่มโปรเจกต์
                      <span style={{ color: 'var(--text-3)', fontWeight: 400, marginLeft: '4px' }}>(เว้นว่างเพื่อคำนวณถอยหลัง)</span>
                    </label>
                    <input type="date" className="premium-input" value={formData.startDate || ''} onChange={e => setFormData({ ...formData, startDate: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>
                      Due Date 
                      <span style={{ color: 'var(--text-3)', fontWeight: 400, marginLeft: '4px' }}>(กำหนดส่งลูกค้า)</span>
                    </label>
                    <input type="date" className="premium-input" value={formData.dueDate || ''} onChange={e => setFormData({ ...formData, dueDate: e.target.value })} />
                  </div>
                </div>
                {/* ── ข้อมูลเอกสาร ISO (Timeline document) ── */}
                <div style={{ border: '1px dashed var(--border)', borderRadius: 'var(--radius)', padding: '14px 16px', background: 'var(--panel)' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-2)', fontWeight: 600, marginBottom: '12px' }}>ข้อมูลเอกสาร ISO <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(ไม่บังคับ — แก้ได้ภายหลังในมุมเอกสาร)</span></div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>เลขที่เอกสาร</label>
                      <input type="text" className="premium-input" value={formData.docNumber} onChange={e => setFormData({ ...formData, docNumber: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>Product Code</label>
                      <input type="text" className="premium-input" value={formData.productCode} onChange={e => setFormData({ ...formData, productCode: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>ปริมาณการสั่งซื้อ</label>
                      <input type="text" className="premium-input" value={formData.orderQty} onChange={e => setFormData({ ...formData, orderQty: e.target.value })} placeholder="เช่น 5,000 ชิ้น" />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>ปริมาณการผลิต</label>
                      <input type="text" className="premium-input" value={formData.productionQty} onChange={e => setFormData({ ...formData, productionQty: e.target.value })} placeholder="เช่น 5,200 ชิ้น" />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>AE Supervisor <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(= ผู้ตรวจสอบ)</span></label>
                      <StaffSelect value={formData.aeSupervisor} onChange={v => setFormData({ ...formData, aeSupervisor: v })} options={staffByPosition('AE Supervisor')} />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>ผู้จัดทำ <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(Account Coordinator)</span></label>
                      <StaffSelect value={formData.preparedBy} onChange={v => setFormData({ ...formData, preparedBy: v })} options={staffByPosition('Account Coordinate')} />
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>อีเมลลูกค้า</label>
                      <input type="email" className="premium-input" style={{ width: '100%' }} value={formData.customerEmail} onChange={e => setFormData({ ...formData, customerEmail: e.target.value })} />
                    </div>
                  </div>
                </div>
                {!editingId && (
                  <div style={{ fontSize: '12px', color: 'var(--text-3)' }}>
                    * ระบบจะสร้างขั้นตอน (Timeline) ตามเทมเพลต {formData.type} ให้อัตโนมัติ — ปรับแก้ได้ภายหลัง
                  </div>
                )}
              </div>
              <div style={{ marginTop: '28px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>ยกเลิก</button>
                <button type="submit" className="btn btn-primary" disabled={saving || duplicateCode}>{saving ? 'กำลังบันทึก...' : (editingId ? 'บันทึกการแก้ไข' : 'บันทึกโปรเจกต์')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
