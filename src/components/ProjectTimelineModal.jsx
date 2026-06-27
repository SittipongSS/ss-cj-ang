import { useState, useMemo, Fragment } from 'react';
import { X, CheckCircle2, Clock, Calendar, FileSpreadsheet, FileText, ListTodo, Edit2, Trash2, PlusCircle, Save, User, Link as LinkIcon, ExternalLink, Factory, AlertTriangle, Flag, TrendingUp, ChevronDown, ChevronRight as ChevronRightIcon, Sparkles, History } from 'lucide-react';
import MultiSelectDropdown from './common/MultiSelectDropdown';
import ProjectDocumentView from './ProjectDocumentView';
import { supabase } from '../lib/supabase';
import { useProjects } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import { useTracking } from '../context/TrackingContext';
import { useEmployees } from '../hooks/useEmployees';
// --- production helpers (inlined after ProductionTracker was removed) ---
function parseThaiDate(str) {
  if (!str || typeof str !== 'string') return null;
  const regex = /(\d{1,2})[./](\d{1,2})[./](\d{2,4})/g;
  const matches = [...str.matchAll(regex)];
  if (matches.length === 0) return null;
  let latestDate = null;
  for (const m of matches) {
    const day = parseInt(m[1]);
    const month = parseInt(m[2]);
    let year = parseInt(m[3]);
    if (year < 100) year += 2000;
    if (year > 2500) year -= 543;
    const d = new Date(year, month - 1, day);
    if (!latestDate || d > latestDate) latestDate = d;
  }
  return latestDate;
}
function _stageValueStatus(value, today) {
  if (!value || !value.trim()) return 'pending';
  if (value.includes('ประมาณ')) return 'estimated';
  const parsed = parseThaiDate(value);
  if (parsed && parsed <= today) return 'done';
  if (parsed && parsed > today) return 'scheduled';
  if (value.includes('คลัง') || value.includes('พร้อม') || value.includes('เสร็จ') || value.includes('ส่งแล้ว') || value.includes('เรียบร้อย')) return 'done';
  return 'info';
}
function getStageProgress(item) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const isCustomerPkg = item.packagingSource === 'customer';
  const stages = [
    { key: 'packaging', label: 'สั่งสาร + บรรจุภัณฑ์', value: item.material || item.packaging || '' },
    { key: 'qc1',        label: 'QC1', value: item.qc1 },
    { key: 'production', label: 'Production', value: item.production },
    { key: 'qc2',        label: 'QC2', value: item.qc2 },
    { key: 'delivery',   label: 'Delivery', value: item.delivery },
  ];
  let completedCount = 0;
  const mapped = stages.map(s => {
    let status;
    if (s.key === 'packaging') {
      const mat = _stageValueStatus(item.material || '', today);
      const pkg = isCustomerPkg ? 'done' : _stageValueStatus(item.packaging || '', today);
      const rank = { done: 4, scheduled: 3, estimated: 2, info: 1, pending: 0 };
      status = rank[mat] <= rank[pkg] ? mat : pkg;
    } else {
      status = _stageValueStatus(s.value || '', today);
    }
    if (status === 'done') completedCount++;
    return { ...s, status };
  });
  return { stages: mapped, completedCount };
}
const _STATUS_MAP = {
  'delivered':      { key: 'delivered',      label: 'ส่งแล้ว',           cls: 'status-delivered',      icon: null },
  'delivered-late': { key: 'delivered-late', label: 'ส่งแล้ว (ล่าช้า)', cls: 'status-delivered-late', icon: null },
  'producing':      { key: 'producing',       label: 'กำลังผลิต',          cls: 'status-producing',      icon: null },
  'scheduled':      { key: 'scheduled',       label: 'มีกำหนดผลิต',        cls: 'status-scheduled',      icon: null },
  'waiting':        { key: 'waiting',         label: 'รอวัตถุดิบ/ผลิต',    cls: 'status-waiting',        icon: null },
  'overdue':        { key: 'overdue',         label: 'เลยกำหนด',           cls: 'status-overdue',        icon: null },
  'pending':        { key: 'pending',         label: 'รอดำเนินการ',        cls: 'status-pending',        icon: null },
};
function getStatus(item) {
  if (item.statusOverride && _STATUS_MAP[item.statusOverride]) return _STATUS_MAP[item.statusOverride];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const { completedCount } = getStageProgress(item);
  if (item.actualDate || completedCount === 5) {
    const delivDate = item.actualDate ? parseThaiDate(item.actualDate) : null;
    const due = item.dueDate ? new Date(item.dueDate) : null;
    if (delivDate && due && delivDate > due) return _STATUS_MAP['delivered-late'];
    return _STATUS_MAP['delivered'];
  }
  if (item.delivery && item.delivery.includes('ประมาณ')) {
    if (item.production && item.production.trim()) return _STATUS_MAP['producing'];
    const due = item.dueDate ? new Date(item.dueDate) : null;
    if (due && due < today) return _STATUS_MAP['overdue'];
    return _STATUS_MAP['waiting'];
  }
  if (item.production && item.production.trim()) {
    const prodDate = parseThaiDate(item.production);
    if (prodDate && prodDate > today) return _STATUS_MAP['scheduled'];
    return _STATUS_MAP['producing'];
  }
  const due = item.dueDate ? new Date(item.dueDate) : null;
  if (due && due < today) return _STATUS_MAP['overdue'];
  return _STATUS_MAP['pending'];
}
function buildProductionItem(po, productionTracking, products) {
  const pt = (productionTracking || []).find(p => p.poId === po.id) || {};
  const prod = (products || []).find(p => p.sku === po.productSku);
  return {
    id: po.id, poId: po.id, poSahamit: po.poNumber, poCJ: po.quoteRef || '—',
    productSku: po.productSku, product: po.productName, productName: po.productName,
    size: prod?.volume || '—', qty: po.quantity,
    delivery: pt.deliveryDate || '', actualDate: pt.actualDeliveredDate || '',
    packaging: pt.packagingDate || '', qc1: pt.qc1Date || '',
    production: pt.productionDate || '', qc2: pt.qc2Date || '',
    statusOverride: pt.statusOverride || 'auto', note: pt.productionNote || '',
    dueDate: po.deliveryDate,
  };
}
function buildProductionItemFromProject(pt, project, products) {
  const prod = (products || []).find(p => p.sku === pt.productSku);
  return {
    id: pt.id, poId: pt.id, poSahamit: project.code, poCJ: '—',
    productSku: pt.productSku, product: prod?.name || pt.productSku, productName: prod?.name || pt.productSku,
    size: prod?.volume || '—', qty: pt.quantity || 0,
    delivery: pt.deliveryDate || '', actualDate: pt.actualDeliveredDate || '',
    packaging: pt.packagingDate || '', qc1: pt.qc1Date || '',
    production: pt.productionDate || '', qc2: pt.qc2Date || '',
    statusOverride: pt.statusOverride || 'auto', note: pt.productionNote || '',
    dueDate: pt.deliveryDate,
  };
}
// --- end production helpers ---
import { summarizeProject } from '../services/aiService';
import GlobalUpdatesFeed from './GlobalUpdatesFeed';


// สีของแต่ละ stage ตามสถานะ (อ่านจากฝ่ายผลิต) — ใช้โทนเดียวกับ Production Tracker
const STAGE_LABELS = { packaging: 'สั่งสาร+PM', qc1: 'QC1', production: 'ผลิต', qc2: 'QC2', delivery: 'ส่งมอบ' };
const stageStyle = (status) => {
  switch (status) {
    case 'done': return { border: 'var(--green)', bg: 'color-mix(in srgb, var(--green) 12%, transparent)', text: 'var(--green)' };
    case 'scheduled': return { border: 'var(--blue)', bg: 'color-mix(in srgb, var(--blue) 10%, transparent)', text: 'var(--blue)' };
    case 'estimated': return { border: 'var(--amber)', bg: 'color-mix(in srgb, var(--amber) 10%, transparent)', text: 'var(--amber)' };
    case 'info': return { border: 'var(--blue)', bg: 'color-mix(in srgb, var(--blue) 8%, transparent)', text: 'var(--blue)' };
    default: return { border: 'var(--border)', bg: 'var(--bg)', text: 'var(--text-3)' };
  }
};

export default function ProjectTimelineModal({ project, onClose, fullPage = false }) {
  const { updateTaskStatus, updateTaskDetails, addTimelineTask, removeTimelineTask, showConfirm, dropProject, linkPOToProject, projectUpdates, updateComments } = useProjects();
  const { isEditor } = useAuth();
  const { employees } = useEmployees();
  const { pos, productionTracking, products, createProductionOrders } = useTracking();

  // ===== ยืนยันเข้าผลิต (สร้างใบสั่งผลิตจากโปรเจกต์) =====
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [prodItems, setProdItems] = useState([{ productSku: '', quantity: '' }]);
  const [quotationUrl, setQuotationUrl] = useState('');
  const [creatingProd, setCreatingProd] = useState(false);

  // ใบสั่งผลิตที่มาจากโปรเจกต์นี้ (source = project)
  const myProductionOrders = useMemo(
    () => (productionTracking || []).filter(pt => pt.projectId === project.id),
    [productionTracking, project.id]
  );

  const productOptions = useMemo(
    () => (products || []).slice().sort((a, b) => (a.sku || '').localeCompare(b.sku || '')),
    [products]
  );

  const openProdModal = () => {
    setProdItems([{ productSku: '', quantity: '' }]);
    setQuotationUrl('');
    setProdModalOpen(true);
  };
  const addProdRow = () => setProdItems(rows => [...rows, { productSku: '', quantity: '' }]);
  const removeProdRow = (idx) => setProdItems(rows => rows.length > 1 ? rows.filter((_, i) => i !== idx) : rows);
  const setProdRow = (idx, field, val) => setProdItems(rows => rows.map((r, i) => i === idx ? { ...r, [field]: val } : r));

  const prodValid = prodItems.some(r => r.productSku && Number(r.quantity) > 0);

  const handleConfirmProduce = async () => {
    if (!prodValid || creatingProd) return;
    setCreatingProd(true);
    const ok = await createProductionOrders(project, prodItems, { quotationRef: project.code, quotationUrl });
    setCreatingProd(false);
    if (ok) setProdModalOpen(false);
  };

  // สถานะการผลิต (อ่านอย่างเดียว) — ฝ่ายผลิตเป็นเจ้าของข้อมูล
  // ลำดับความสำคัญ: ใบสั่งผลิตจากโปรเจกต์ (ส่วนใหญ่) → ถ้าไม่มี ใช้ PO ลูกค้าที่ผูกไว้
  const productionItems = useMemo(() => {
    let items = [];
    if (myProductionOrders.length > 0) {
      items = myProductionOrders.map(pt => buildProductionItemFromProject(pt, project, products));
    } else if (project.poNumber) {
      items = (pos || [])
        .filter(po => po.poNumber === project.poNumber)
        .map(po => buildProductionItem(po, productionTracking, products, pos));
    }
    return items.map(item => ({ ...item, _status: getStatus(item), _progress: getStageProgress(item) }));
  }, [myProductionOrders, project, pos, productionTracking, products]);

  const [viewMode, setViewMode] = useState('list'); // 'list' | 'gantt'
  const [nowMs] = useState(() => Date.now()); // เวลา ณ ตอน mount — fallback แบบ pure
  const [editingTaskId, setEditingTaskId] = useState(null);
  
  // AI Summary State
  const [aiSummaryOpen, setAiSummaryOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [aiError, setAiError] = useState('');

  // default: ย่อทุกเฟส (task หลัก) ไว้ก่อน — กดขยายเฉพาะเฟสที่ต้องการ
  const [collapsedPhases, setCollapsedPhases] = useState(() => new Set((project.tasks || []).map(t => t.phase).filter(Boolean)));

  const togglePhase = (key) => setCollapsedPhases(prev => {
    const s = new Set(prev);
    s.has(key) ? s.delete(key) : s.add(key);
    return s;
  });

  // Phase header colors (cycle by phase appearance order)
  const PHASE_COLORS = ['var(--accent)', 'var(--purple)', 'var(--blue)', 'var(--amber)', '#f97316', 'var(--green)', 'var(--accent)'];
  const phaseColorMap = useMemo(() => {
    const seen = [];
    project.tasks.forEach(t => {
      if (t.phase && !seen.includes(t.phase)) seen.push(t.phase);
    });
    const m = {};
    seen.forEach((p, i) => { m[p] = PHASE_COLORS[i % PHASE_COLORS.length]; });
    return m;
  }, [project.tasks]);

  const { numToId, idToNum } = useMemo(() => {
    const order = [];
    project.tasks.forEach(t => { const p = t.phase || '—'; if (!order.includes(p)) order.push(p); });
    const n2i = new Map();
    const i2n = new Map();
    order.forEach((phase, pIdx) => {
      const pTasks = project.tasks.filter(t => (t.phase || '—') === phase);
      pTasks.forEach((t, tIdx) => {
        const num = `${pIdx + 1}.${tIdx + 1}`;
        n2i.set(num, t.id);
        i2n.set(t.id, num);
      });
    });
    return { numToId: n2i, idToNum: i2n };
  }, [project.tasks]);

  // Temporary state for editing
  const [editForm, setEditForm] = useState({ name: '', role: '', durationDays: 1, assignee: '', startDate: '', predecessors: [] });

  const activeEmployees = employees.filter(e => e.status === 'Active');

  // Role badge colors
  const roleStyle = (role) => {
    switch (role) {
      case 'SA':  return { bg: 'color-mix(in srgb, var(--accent) 12%, transparent)',  border: 'color-mix(in srgb, var(--accent) 35%, transparent)',  color: 'var(--accent)'  };
      case 'RD':  return { bg: 'color-mix(in srgb, var(--purple) 12%, transparent)', border: 'color-mix(in srgb, var(--purple) 35%, transparent)', color: 'var(--purple)' };
      case 'PC':  return { bg: 'color-mix(in srgb, var(--blue) 12%, transparent)',   border: 'color-mix(in srgb, var(--blue) 35%, transparent)',   color: 'var(--blue)'   };
      case 'PD':  return { bg: 'color-mix(in srgb, var(--blue) 10%, transparent)',   border: 'color-mix(in srgb, var(--blue) 25%, transparent)',   color: 'var(--blue)'   };
      case 'QC':  return { bg: 'color-mix(in srgb, var(--green) 12%, transparent)',  border: 'color-mix(in srgb, var(--green) 35%, transparent)',  color: 'var(--green)'  };
      case 'LG':  return { bg: 'color-mix(in srgb, var(--amber) 12%, transparent)',  border: 'color-mix(in srgb, var(--amber) 35%, transparent)',  color: 'var(--amber)'  };
      case 'WH':  return { bg: 'color-mix(in srgb, var(--text-2) 10%, transparent)', border: 'color-mix(in srgb, var(--text-2) 25%, transparent)', color: 'var(--text-2)' };
      case 'ALL': return { bg: 'color-mix(in srgb, var(--red) 10%, transparent)',    border: 'color-mix(in srgb, var(--red) 25%, transparent)',    color: 'var(--red)'    };
      default:    return { bg: 'var(--bg)', border: 'var(--border)', color: 'var(--text-2)' };
    }
  };

  const handleToggleTask = (task) => {
    if (task.status === 'Completed') return; 
    const newStatus = task.status === 'In Progress' ? 'Completed' : 'In Progress';
    updateTaskStatus(project.id, task.id, newStatus);
  };

  const startEditing = (task) => {
    setEditingTaskId(task.id);
    setEditForm({ name: task.name, role: task.role, durationDays: task.durationDays, assignee: task.assignee || '', startDate: task.startDate || '', predecessors: task.predecessors || [], isMilestone: !!task.isMilestone });
  };

  const saveEditing = (taskId) => {
    const task = project.tasks.find(t => t.id === taskId);
    const updates = {
      name: editForm.name,
      role: editForm.role,
      assignee: editForm.assignee,
      durationDays: parseInt(editForm.durationDays, 10) || 1,
      isMilestone: editForm.isMilestone,
    };
    if (editForm.predecessors !== undefined) {
      updates.predecessors = editForm.predecessors;
      if (editForm.startDate && editForm.startDate !== (task?.startDate || '')) {
        updates.startDate = editForm.startDate;
      } else if (JSON.stringify(editForm.predecessors) !== JSON.stringify(task.predecessors || [])) {
        updates.startDate = task.startDate || ''; // Force cascade
      }
    } else {
      if (editForm.startDate && editForm.startDate !== (task?.startDate || '')) {
        updates.startDate = editForm.startDate;
      }
    }

    updateTaskDetails(project.id, taskId, updates);
    setEditingTaskId(null);
  };

  const formatDate = (isoString) => {
    if (!isoString) return '-';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '-';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  // Actual vs Planned variance (business-ish; ใช้วันปฏิทินเทียบ finish ตามแผน)
  const getVariance = (task) => {
    if (task.status !== 'Completed' || !task.actualFinishDate || !task.finishDate) return null;
    const plan = new Date(task.finishDate); plan.setHours(0, 0, 0, 0);
    const actual = new Date(task.actualFinishDate); actual.setHours(0, 0, 0, 0);
    const diff = Math.round((actual - plan) / (1000 * 60 * 60 * 24));
    if (diff > 0) return { color: 'var(--red)', label: `ช้ากว่าแผน ${diff} วัน` };
    if (diff < 0) return { color: 'var(--green)', label: `เร็วกว่าแผน ${Math.abs(diff)} วัน` };
    return { color: 'var(--green)', label: 'ตรงตามแผน' };
  };

  // Gantt Chart Calculations
  // Derive bounds from the earliest valid start and latest valid finish across ALL tasks,
  // so a missing/invalid date can't blow the timeline back to 1970 and out-of-order tasks
  // don't cut the chart short.
  const taskStartTimes = project.tasks.map(t => new Date(t.startDate).getTime()).filter(t => !isNaN(t));
  const taskFinishTimes = project.tasks.map(t => new Date(t.finishDate).getTime()).filter(t => !isNaN(t));
  const projectStartDate = taskStartTimes.length ? Math.min(...taskStartTimes) : nowMs;
  let projectEndDate = taskFinishTimes.length ? Math.max(...taskFinishTimes) : projectStartDate;

  // Add production phase to timeline
  let prodStartDateMs = null;
  let prodEndDateMs = null;
  if (productionItems.length > 0) {
    prodStartDateMs = projectEndDate;
    if (project.dueDate) {
      prodEndDateMs = new Date(project.dueDate).getTime();
    }
    if (!prodEndDateMs || isNaN(prodEndDateMs) || prodEndDateMs < prodStartDateMs) {
      prodEndDateMs = prodStartDateMs + (1000 * 60 * 60 * 24 * 14); // 14 days fallback
    }
    
    let maxProdEnd = prodEndDateMs;
    productionItems.forEach(it => {
      const itemEndMs = parseThaiDate(it.delivery)?.getTime() || parseThaiDate(it.qc2)?.getTime() || prodEndDateMs;
      if (itemEndMs > maxProdEnd) maxProdEnd = itemEndMs;
    });

    if (maxProdEnd > projectEndDate) {
      projectEndDate = maxProdEnd;
    }
  }

  const handleLinkPO = async () => {
    const poNumber = prompt('กรุณาระบุเลขที่ใบสั่งซื้อ (PO Number) ที่ต้องการผูกกับโปรเจกต์นี้:');
    if (!poNumber) return;
    
    // Validate PO exists
    const { data: pos, error } = await supabase.from('purchase_orders').select('id, po_number').eq('po_number', poNumber.trim());
    if (error || !pos || pos.length === 0) {
        alert('ไม่พบเลขที่ PO นี้ในระบบ โปรดตรวจสอบอีกครั้ง หรือสร้าง PO ให้เรียบร้อยก่อน');
        return;
    }
    const poId = pos[0].id;
    await linkPOToProject(project.id, poId, poNumber.trim());
  };

  const handleAISummarize = async () => {
    setAiSummaryOpen(true);
    if (aiResult) return; // If already summarized, just open
    
    setAiLoading(true);
    setAiError('');
    try {
      const result = await summarizeProject(project, projectUpdates || [], updateComments || []);
      setAiResult(result);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className={fullPage ? '' : 'overlay'} style={fullPage ? { width: '100%' } : { zIndex: 2000 }} onClick={fullPage ? undefined : onClose}>
      <div className={fullPage ? 'glass-panel' : 'glass-panel side-drawer'} style={fullPage ? {
        width: '100%', display: 'flex', flexDirection: 'column', borderRadius: '16px'
      } : {
        width: viewMode === 'gantt' ? '900px' : viewMode === 'document' ? '1150px' : '650px',
        maxWidth: '100vw', height: '100vh', maxHeight: '100vh',
        display: 'flex', flexDirection: 'column',
        borderRadius: '16px 0 0 16px', borderRight: 'none', borderTop: 'none', borderBottom: 'none',
        transition: 'width 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
      }} onClick={e => e.stopPropagation()}>
        
        {/* Header */}
        <div style={{ padding: '14px 32px', borderBottom: '1px solid var(--border)', background: 'var(--panel-2)' }}>
          {/* แถวบน: ชื่อโปรเจกต์ (ซ้าย) + ปุ่มสลับมุมมอง/ปุ่มกลับ (ขวา) */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 600 }}>
                <div style={{ background: project.type === 'NPD' ? 'var(--purple)' : 'var(--blue)', color: '#fff', padding: '7px', borderRadius: '9px', display: 'flex' }}>
                  <FileSpreadsheet size={18} />
                </div>
                <span>Timeline Project: {project.code}</span>
              </h2>
              <p style={{ margin: '5px 0 0 40px', fontSize: '12.5px', color: 'var(--text-2)' }}>
                {project.name} | ลูกค้า: {project.customer} | AE: {project.ae}
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ display: 'flex', background: 'var(--panel)', borderRadius: '8px', padding: '4px', border: '1px solid var(--border)', flexShrink: 0 }}>
                <button
                  onClick={handleAISummarize}
                  style={{
                    background: 'linear-gradient(135deg, var(--accent) 0%, var(--purple) 100%)',
                    color: '#fff', border: 'none', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
                    marginRight: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.1)'
                  }}>
                  <Sparkles size={14} /> AI สรุป
                </button>
                <div style={{ width: '1px', background: 'var(--border)', margin: '4px 8px 4px 0' }}></div>
                <button
                  onClick={() => setViewMode('list')}
                  style={{
                    background: viewMode === 'list' ? 'var(--accent)' : 'transparent',
                    color: viewMode === 'list' ? '#fff' : 'var(--text-2)',
                    border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px'
                  }}>
                  <ListTodo size={14} /> List
                </button>
                <button
                  onClick={() => setViewMode('document')}
                  style={{
                    background: viewMode === 'document' ? 'var(--accent)' : 'transparent',
                    color: viewMode === 'document' ? '#fff' : 'var(--text-2)',
                    border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px'
                  }}>
                  <FileText size={14} /> เอกสาร
                </button>
                <button
                  onClick={() => setViewMode('feed')}
                  style={{
                    background: viewMode === 'feed' ? 'var(--accent)' : 'transparent',
                    color: viewMode === 'feed' ? '#fff' : 'var(--text-2)',
                    border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px'
                  }}>
                  <History size={14} /> Feed
                </button>
              </div>
              <button type="button" className="btn btn-secondary" onClick={onClose} style={{ padding: fullPage ? '8px 14px' : '8px', display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <X size={18} /> {fullPage && 'กลับ'}
              </button>
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div style={{ padding: viewMode === 'document' ? '14px 20px' : '32px', overflowY: 'auto', flex: 1 }}>

          {/* title row — มุมเอกสารมีแถบสรุปของตัวเองแล้ว จึงซ่อนเพื่อประหยัดพื้นที่ */}
          {viewMode !== 'document' && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <div style={{ fontSize: '14px', fontWeight: 600 }}>
                {viewMode === 'gantt' ? 'แผนภูมิลำดับเวลา (Gantt Chart)' : 'ความคืบหน้า (Progress List)'}
              </div>
              <div style={{ fontSize: '13px', color: project.status === 'Completed' ? 'var(--green)' : 'var(--text-2)' }}>
                สถานะภาพรวม: <strong>{project.status}</strong>
              </div>
            </div>
          )}

          {/* ===== PRODUCTION STATUS (อ่านจากฝ่ายผลิต) ===== */}
          {productionItems.length > 0 && viewMode === 'gantt' && (
            <div className="glass-panel" style={{ padding: '16px 20px', marginBottom: '24px', background: 'var(--panel-2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 600 }}>
                  <Factory size={16} color="var(--blue)" /> สถานะการผลิต
                  <span style={{ fontSize: '11px', fontWeight: 400, color: 'var(--text-3)' }}>
                    (อ่านจากฝ่ายผลิต · {project.poNumber ? `PO ${project.poNumber}` : 'ใบสั่งผลิตจากโปรเจกต์'})
                  </span>
                </div>
                <a href={project.poNumber ? `/production/${encodeURIComponent(project.poNumber)}` : '/production'} target="_blank" rel="noreferrer" style={{ fontSize: '12px', color: 'var(--blue)', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}>
                  เปิดหน้าผลิต <ExternalLink size={12} />
                </a>
              </div>

              {(
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {productionItems.map(it => {
                    const StatusIcon = it._status.icon;
                    return (
                      <div key={it.id} style={{ border: '1px solid var(--border)', borderRadius: '10px', padding: '12px', background: 'var(--panel)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                          <div style={{ fontSize: '13px', fontWeight: 500 }}>
                            {it.product}
                            <span style={{ color: 'var(--text-3)', fontWeight: 400 }}> · {it.size} · {it.qty.toLocaleString()} ชิ้น</span>
                          </div>
                          <span className={`status-pill ${it._status.cls}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <StatusIcon size={12} /> {it._status.label}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {it._progress.stages.map(s => {
                            const c = stageStyle(s.status);
                            return (
                              <div key={s.key} title={`${s.label}: ${s.value || '—'}`} style={{ flex: '1 1 78px', minWidth: '70px', border: `1px solid ${c.border}`, borderStyle: s.status === 'estimated' ? 'dashed' : 'solid', background: c.bg, borderRadius: '8px', padding: '6px 8px', textAlign: 'center' }}>
                                <div style={{ fontSize: '10px', fontWeight: 700, color: c.text }}>{STAGE_LABELS[s.key]}</div>
                                <div style={{ fontSize: '10px', color: 'var(--text-3)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.value || '—'}</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  <div style={{ fontSize: '11px', color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={11} /> ข้อมูลนี้แก้ไขได้ที่หน้า Production เท่านั้น — โปรเจกต์แสดงผลอย่างเดียวเพื่อให้ตัวเลขตรงกันทุกฝ่าย
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===== FEED VIEW ===== */}
          {viewMode === 'feed' && (
            <div style={{ height: '100%', minHeight: '600px', display: 'flex', flexDirection: 'column' }}>
              <GlobalUpdatesFeed embeddedProjectId={project.id} />
            </div>
          )}

          {/* ===== LIST VIEW ===== */}
          {viewMode === 'list' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* ===== แถบสรุปความคืบหน้า ===== */}
              {(() => {
                const total = project.tasks.length;
                const done = project.tasks.filter(t => t.status === 'Completed').length;
                const inProg = project.tasks.filter(t => t.status === 'In Progress').length;
                const pct = total ? Math.round((done / total) * 100) : 0;
                const today = new Date(); today.setHours(0, 0, 0, 0);
                const overdue = project.tasks.filter(t => t.status !== 'Completed' && t.finishDate && new Date(t.finishDate) < today).length;
                const isDone = pct === 100;
                const accent = isDone ? 'var(--green)' : 'var(--accent)';

                const Chip = ({ icon: Icon, label, color }) => (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 600, color, background: `color-mix(in srgb, ${color} 10%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 25%, transparent)`, padding: '4px 10px', borderRadius: '20px' }}>
                    <Icon size={13} /> {label}
                  </span>
                );

                return (
                  <div className="glass-panel" style={{ padding: '20px 22px', background: 'var(--panel-2)', borderRadius: '14px', marginBottom: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', marginBottom: '14px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
                        <span style={{ fontSize: '36px', fontWeight: 700, lineHeight: 1, color: accent, letterSpacing: '-1px' }}>
                          {pct}<span style={{ fontSize: '18px', fontWeight: 600 }}>%</span>
                        </span>
                        <span style={{ fontSize: '13px', color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <TrendingUp size={15} color={accent} /> เสร็จแล้ว {done} จาก {total} ขั้นตอน
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {project.dueDate && overdue > 0 && project.tasks.length > 0 && new Date(project.tasks[project.tasks.length - 1].finishDate) > new Date(project.dueDate) && (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: 'var(--amber)', background: 'color-mix(in srgb, var(--amber) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--amber) 30%, transparent)', padding: '4px 10px', borderRadius: '20px' }}>
                            <AlertTriangle size={13} /> แผนงานใช้เวลาเกินกำหนดส่ง!
                          </div>
                        )}
                        <Chip icon={CheckCircle2} label={`เสร็จ ${done}`} color="var(--green)" />
                        {inProg > 0 && <Chip icon={Clock} label={`กำลังทำ ${inProg}`} color="var(--accent)" />}
                        {overdue > 0 && <Chip icon={AlertTriangle} label={`เลยกำหนด ${overdue}`} color="var(--red)" />}
                      </div>
                    </div>
                    <div style={{ height: '8px', background: 'var(--bg)', borderRadius: '6px', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${pct}%`, borderRadius: '6px', background: isDone ? 'var(--green)' : 'linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #fff))', transition: 'width 0.4s cubic-bezier(0.16, 1, 0.3, 1)' }} />
                    </div>
                  </div>
                );
              })()}

              {/* ===== Milestone Stepping Stones ===== */}
              {(() => {
                const milestones = project.tasks.filter(t => t.isMilestone);
                if (milestones.length === 0) return null;
                return (
                  <div className="glass-panel" style={{ padding: '16px 20px', background: 'var(--panel-2)', borderRadius: '14px', marginBottom: '8px', overflowX: 'auto' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 'max-content' }}>
                      {milestones.map((m, i) => {
                        const isDone = m.status === 'Completed';
                        const inProg = m.status === 'In Progress';
                        const color = isDone ? 'var(--green)' : (inProg ? 'var(--accent)' : 'var(--border-strong)');
                        const icon = isDone ? <CheckCircle2 size={14} color="#fff" /> : (inProg ? <Clock size={14} color="#fff" /> : <span style={{ fontSize: '10px', color: 'var(--text-3)' }}>{i+1}</span>);
                        
                        return (
                          <Fragment key={m.id}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: isDone || inProg ? 1 : 0.6 }}>
                              <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: isDone || inProg ? color : 'var(--bg)', border: `2px solid ${color}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                {icon}
                              </div>
                              <div style={{ fontSize: '12px', fontWeight: 600, color: isDone || inProg ? 'var(--text)' : 'var(--text-2)' }}>
                                {m.name}
                              </div>
                            </div>
                            {i < milestones.length - 1 && (
                              <div style={{ width: '30px', height: '2px', background: isDone ? 'var(--green)' : 'var(--border)' }} />
                            )}
                          </Fragment>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {project.tasks.map((task, idx) => {
                const isCompleted = task.status === 'Completed';
                const isInProgress = task.status === 'In Progress';
                const isEditing = editingTaskId === task.id;

                // Phase header: show when phase changes
                const prevPhase = project.tasks[idx - 1]?.phase ?? null;
                const isFirstOfPhase = task.phase && task.phase !== prevPhase;
                const isCollapsedPhase = task.phase && collapsedPhases.has(task.phase);

                // Non-first tasks in a collapsed phase → render nothing (no empty div)
                if (isCollapsedPhase && !isFirstOfPhase) return null;

                // Phase header stats (computed once at phase boundary)
                const phaseHeader = isFirstOfPhase ? (() => {
                  const phaseTasks = project.tasks.filter(t => t.phase === task.phase);
                  const done = phaseTasks.filter(t => t.status === 'Completed').length;
                  const total = phaseTasks.length;
                  const pct = total ? Math.round(done / total * 100) : 0;
                  const allDone = done === total;
                  const hasActive = phaseTasks.some(t => t.status === 'In Progress');
                  const color = allDone ? 'var(--green)' : hasActive ? 'var(--accent)' : 'var(--text-3)';
                  const accent = phaseColorMap[task.phase] || 'var(--accent)';
                  return { done, total, pct, allDone, hasActive, color, accent };
                })() : null;

                // Connector: show within same phase only (or last task → production)
                const nextSamePhase = project.tasks[idx + 1]?.phase === task.phase;
                const isLast = idx === project.tasks.length - 1;
                const showConnector = nextSamePhase || (isLast && productionItems.length > 0);

                return (
                  <div key={task.id} style={{ display: 'flex', flexDirection: 'column' }}>
                        {/* Phase header */}
                        {isFirstOfPhase && phaseHeader && (
                          <button
                            onClick={() => togglePhase(task.phase)}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '10px', width: '100%',
                              padding: '9px 14px', marginBottom: isCollapsedPhase ? '0' : '8px',
                              background: `color-mix(in srgb, ${phaseHeader.accent} 7%, var(--panel))`,
                              border: 'none', borderLeft: `3px solid ${phaseHeader.accent}`,
                              borderRadius: '10px', cursor: 'pointer', textAlign: 'left'
                            }}
                          >
                            {isCollapsedPhase
                              ? <ChevronRightIcon size={14} color={phaseHeader.accent} />
                              : <ChevronDown size={14} color={phaseHeader.accent} />
                            }
                            <span style={{ flex: 1, fontSize: '13px', fontWeight: 700, color: 'var(--text)' }}>{task.phase}</span>
                            <span style={{ fontSize: '12px', fontWeight: 600, color: phaseHeader.color }}>
                              {phaseHeader.done}/{phaseHeader.total}
                            </span>
                            {phaseHeader.allDone
                              ? <CheckCircle2 size={13} color="var(--green)" />
                              : (
                                <div style={{ width: '52px', height: '4px', background: 'var(--border)', borderRadius: '2px', overflow: 'hidden' }}>
                                  <div style={{ height: '100%', width: `${phaseHeader.pct}%`, background: phaseHeader.color, borderRadius: '2px', transition: 'width 0.3s' }} />
                                </div>
                              )
                            }
                          </button>
                        )}

                    {/* Task card — hidden when phase is collapsed */}
                    {!isCollapsedPhase && (
                    <div style={{ display: 'flex', flexDirection: 'column', paddingLeft: task.phase ? '12px' : '0' }}>
                    <div
                      style={{
                        display: 'flex', gap: '16px', padding: '16px 18px',
                        background: isCompleted ? 'color-mix(in srgb, var(--green) 5%, transparent)' : (isInProgress ? 'var(--panel-2)' : (task.isMilestone ? 'color-mix(in srgb, var(--amber) 8%, transparent)' : 'var(--panel)')),
                        border: `1px solid ${isCompleted ? 'color-mix(in srgb, var(--green) 30%, transparent)' : (isInProgress ? 'var(--accent)' : (task.isMilestone ? 'color-mix(in srgb, var(--amber) 30%, transparent)' : 'var(--border)'))}`,
                        borderRadius: '14px', transition: 'all 0.2s', position: 'relative',
                        boxShadow: isInProgress ? '0 6px 20px -8px color-mix(in srgb, var(--accent) 45%, transparent)' : 'none'
                      }}
                    >
                      {showConnector && (
                        <div style={{ position: 'absolute', left: '29px', top: '50px', bottom: '-20px', width: '2px', background: isCompleted ? 'var(--green)' : 'var(--border)', borderRadius: '2px', zIndex: 0 }} />
                      )}

                      <div style={{ zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                        <button
                          onClick={() => handleToggleTask(task)}
                          disabled={task.status === 'Pending' || isEditing}
                          style={{
                            width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            background: isCompleted ? 'var(--green)' : (isInProgress ? 'var(--accent)' : 'var(--bg)'),
                            border: `2px solid ${isCompleted ? 'var(--green)' : (isInProgress ? 'var(--accent)' : 'var(--border)')}`,
                            color: '#fff', cursor: task.status === 'Pending' || isEditing ? 'not-allowed' : 'pointer', padding: 0,
                            boxShadow: isInProgress ? '0 0 0 4px color-mix(in srgb, var(--accent) 18%, transparent)' : 'none',
                            transition: 'all 0.2s'
                          }}
                        >
                          {isCompleted ? <CheckCircle2 size={16} /> : (isInProgress ? <Clock size={15} /> : <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-3)' }}>{idx + 1}</span>)}
                        </button>
                      </div>

                      <div style={{ flex: 1 }}>
                        {isEditing ? (
                          // INLINE EDIT FORM
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', background: 'var(--panel)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                              <input
                                className="premium-input"
                                value={editForm.name}
                                onChange={e => setEditForm({...editForm, name: e.target.value})}
                                placeholder="ชื่อขั้นตอน"
                                style={{ flex: 1 }}
                              />
                              <select
                                className="premium-select"
                                value={editForm.role}
                                onChange={e => setEditForm({...editForm, role: e.target.value})}
                                style={{ width: '100px' }}
                              >
                                <option value="SA">SA</option>
                                <option value="RD">RD</option>
                                <option value="PC">PC</option>
                                <option value="PD">PD</option>
                                <option value="QC">QC</option>
                                <option value="LG">LG</option>
                                <option value="WH">WH</option>
                                <option value="ALL">ALL</option>
                              </select>
                            </div>
                            <select
                              className="premium-select"
                              value={editForm.assignee}
                              onChange={e => setEditForm({ ...editForm, assignee: e.target.value })}
                              style={{ width: '100%' }}
                            >
                              <option value="">— ไม่ระบุผู้รับผิดชอบ —</option>
                              {editForm.assignee && !activeEmployees.find(e => e.name === editForm.assignee) && (
                                <option value={editForm.assignee}>{editForm.assignee} (เดิม)</option>
                              )}
                              {activeEmployees.map(emp => (
                                <option key={emp.id} value={emp.name}>
                                  {emp.name}{emp.nickname ? ` (${emp.nickname})` : ''} - {emp.department}{emp.team ? ` / ${emp.team}` : ''}{emp.position ? ` (${emp.position})` : ''}
                                </option>
                              ))}
                            </select>
                            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <label style={{ fontSize: '12px', color: 'var(--text-2)', whiteSpace: 'nowrap' }}>วันที่เริ่ม:</label>
                                <input
                                  type="date"
                                  className="premium-input"
                                  value={editForm.startDate || ''}
                                  onChange={e => setEditForm({...editForm, startDate: e.target.value})}
                                  style={{ width: '140px' }}
                                  title="เปลี่ยนวันเริ่ม → เลื่อนขั้นถัดไปทั้งหมดตาม"
                                />
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <label style={{ fontSize: '12px', color: 'var(--text-2)', whiteSpace: 'nowrap' }}>จำนวนวัน:</label>
                                <input
                                  type="number"
                                  className="premium-input"
                                  value={editForm.durationDays}
                                  onChange={e => setEditForm({...editForm, durationDays: e.target.value})}
                                  style={{ width: '64px' }}
                                  title="เปลี่ยนระยะเวลา → เลื่อนขั้นถัดไปทั้งหมดตาม"
                                />
                              </div>
                              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-2)', cursor: 'pointer', marginLeft: '6px' }}>
                                <input
                                  type="checkbox"
                                  checked={editForm.isMilestone || false}
                                  onChange={e => setEditForm({...editForm, isMilestone: e.target.checked})}
                                  style={{ accentColor: 'var(--amber)', cursor: 'pointer' }}
                                />
                                ตั้งเป็น Milestone
                              </label>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <label style={{ fontSize: '12px', color: 'var(--text-2)', whiteSpace: 'nowrap' }}>รอขั้นตอนที่:</label>
                                <MultiSelectDropdown
                                  options={project.tasks.filter(t => t.id !== task.id).map(t => `${idToNum.get(t.id)}. ${t.name}`)}
                                  selected={editForm.predecessors.map(pId => {
                                    const p = project.tasks.find(t => t.id === pId);
                                    return p ? `${idToNum.get(p.id)}. ${p.name}` : '';
                                  }).filter(Boolean)}
                                  onChange={vals => {
                                    const ids = vals.map(v => {
                                      const numMatch = v.match(/^([\d.]+)\./);
                                      return numMatch ? numToId.get(numMatch[1]) : null;
                                    }).filter(Boolean);
                                    setEditForm({ ...editForm, predecessors: ids });
                                  }}
                                  placeholder="— ไม่ต้องรอ —"
                                />
                              </div>
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Calendar size={11} /> เปลี่ยนวันเริ่ม/จำนวนวัน/รอขั้นตอน → ขั้นถัดไปจะเลื่อนตามอัตโนมัติ
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                              <button className="btn btn-secondary" onClick={() => setEditingTaskId(null)} style={{ padding: '4px 12px', fontSize: '12px' }}>ยกเลิก</button>
                              <button className="btn btn-primary" onClick={() => saveEditing(task.id)} style={{ padding: '4px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Save size={14} /> บันทึก
                              </button>
                            </div>
                          </div>
                        ) : (
                          // DISPLAY MODE
                          <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                              <h4 style={{ margin: 0, fontSize: '15px', color: isCompleted ? 'var(--green)' : 'var(--text)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>{idx + 1}. {task.name}</span>
                                {task.isMilestone && <span style={{ fontSize: '10px', background: 'color-mix(in srgb, var(--amber) 12%, transparent)', color: 'var(--amber)', padding: '3px 8px', borderRadius: '20px', border: '1px solid color-mix(in srgb, var(--amber) 40%, transparent)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}><Flag size={10} /> Milestone</span>}
                              </h4>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {(() => { const rs = roleStyle(task.role); return (
                                  <span style={{ fontSize: '11px', fontWeight: 700, color: rs.color, background: rs.bg, padding: '3px 9px', borderRadius: '12px', border: `1px solid ${rs.border}` }}>
                                    {task.role}
                                  </span>
                                ); })()}
                                {/* เปลี่ยนสถานะขั้นตอนนี้ได้อิสระ (ไม่ต้องรอขั้นก่อนหน้า) */}
                                {isEditor && (
                                  <select
                                    className="premium-select"
                                    value={task.status}
                                    onChange={(e) => updateTaskStatus(project.id, task.id, e.target.value)}
                                    style={{ fontSize: '11px', padding: '4px 26px 4px 10px', height: 'auto', width: 'auto', minWidth: '120px' }}
                                    title="ตั้งสถานะขั้นตอนนี้โดยตรง (ขั้นที่ไม่ต้องรอกันใช้ได้เลย)"
                                  >
                                    <option value="Pending">⚪ รอดำเนินการ</option>
                                    <option value="In Progress">🔵 กำลังทำ</option>
                                    <option value="Completed">✅ เสร็จแล้ว</option>
                                  </select>
                                )}
                                {/* Editing Actions */}
                                <div style={{ display: 'flex', gap: '4px' }}>
                                  <button onClick={() => startEditing(task)} style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: '4px' }} title="แก้ไข">
                                    <Edit2 size={14} />
                                  </button>
                                  {isEditor && (
                                    <button onClick={async () => {
                                      const ok = await showConfirm('ยืนยันการลบขั้นตอน', `ต้องการลบขั้นตอน "${task.name}" ใช่หรือไม่?`);
                                      if (ok) removeTimelineTask(project.id, task.id);
                                    }} style={{ background: 'none', border: 'none', color: 'var(--red)', cursor: 'pointer', padding: '4px' }} title="ลบขั้นตอน">
                                      <Trash2 size={14} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                            
                            <div style={{ display: 'flex', gap: '16px', fontSize: '12px', color: 'var(--text-3)', marginTop: '8px', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Clock size={14} /> {task.durationDays} วันทำการ
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Calendar size={14} /> {formatDate(task.startDate)} - {formatDate(task.finishDate)}
                              </div>
                              {task.assignee && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <User size={14} /> {task.assignee}
                                </div>
                              )}
                            </div>
                            {(() => {
                              const v = getVariance(task);
                              return v ? (
                                <div style={{ fontSize: '11px', color: v.color, marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <CheckCircle2 size={12} /> เสร็จจริง {formatDate(task.actualFinishDate)} · {v.label}
                                </div>
                              ) : null;
                            })()}
                          </>
                        )}
                      </div>
                      
                      {isInProgress && !isEditing && (
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          <button 
                            className="btn btn-primary" 
                            onClick={() => updateTaskStatus(project.id, task.id, 'Completed')}
                            style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '8px', background: 'var(--green)', borderColor: 'var(--green)' }}
                          >
                            ✔ ทำเสร็จแล้ว
                          </button>
                        </div>
                      )}
                    </div>
                    
                    {/* Add Task Button (Between Tasks) */}
                    {!isEditing && (
                      <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0', zIndex: 2 }}>
                        <button
                          onClick={() => addTimelineTask(project.id, { name: '', role: 'SA', durationDays: 1 }, task.id)}
                          style={{
                            background: 'var(--panel)', border: '1px dashed var(--border)', color: 'var(--text-3)',
                            borderRadius: '50%', width: '20px', height: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            cursor: 'pointer', opacity: 0.5, transition: '0.2s', padding: 0
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)' }}
                          onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.5'; e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-3)' }}
                          title="แทรกขั้นตอนที่นี่"
                        >
                          <PlusCircle size={14} />
                        </button>
                      </div>
                    )}
                    </div>
                    )}
                  </div>
                );
              })}

              {/* รอยต่อไปยังช่วงผลิต — รวมทุกรายการไว้ในขั้นตอนเดียว */}
              {productionItems.length > 0 && (() => {
                 const isCompleted = productionItems.every(it => it._status.key === 'delivered');
                 const isStarted = productionItems.some(it => it._status.key !== 'waiting');
                 const isInProgress = isStarted && !isCompleted;
                 const tIdx = project.tasks.length;

                 return (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <div 
                      style={{ 
                        display: 'flex', gap: '16px', padding: '16px', 
                        background: isCompleted ? 'color-mix(in srgb, var(--green) 5%, transparent)' : (isInProgress ? 'var(--panel-2)' : 'transparent'),
                        border: `1px solid ${isCompleted ? 'color-mix(in srgb, var(--green) 30%, transparent)' : (isInProgress ? 'var(--accent)' : 'var(--border)')}`,
                        borderRadius: '12px', transition: 'all 0.2s', position: 'relative'
                      }}
                    >
                      <div style={{ zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                        <div 
                          style={{ 
                            width: '24px', height: '24px', borderRadius: '50%', 
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            background: isCompleted ? 'var(--green)' : (isInProgress ? 'var(--accent)' : 'var(--bg)'),
                            border: `2px solid ${isCompleted ? 'var(--green)' : (isInProgress ? 'var(--accent)' : 'var(--border)')}`,
                            color: '#fff'
                          }}
                        >
                          <Factory size={12} />
                        </div>
                      </div>

                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                          <h4 style={{ margin: 0, fontSize: '15px', color: isCompleted ? 'var(--green)' : 'var(--text)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span>{tIdx + 1}. ฝ่ายผลิต (Production)</span>
                          </h4>
                          <a href={project.poNumber ? `/production/${encodeURIComponent(project.poNumber)}` : '/production'} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--blue)', textDecoration: 'none', fontSize: '12px' }}>
                            เปิดหน้าผลิต <ExternalLink size={10} />
                          </a>
                        </div>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          {productionItems.map((it) => {
                            const StatusIcon = it._status.icon;
                            return (
                              <div key={it.id} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', padding: '12px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                                  <div>
                                    <div style={{ fontSize: '13px', fontWeight: 500 }}>{it.product}</div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-3)' }}>{it.size} · {it.qty.toLocaleString()} ชิ้น</div>
                                  </div>
                                  <span className={`status-pill ${it._status.cls}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <StatusIcon size={12} /> {it._status.label}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                  {it._progress.stages.map(s => {
                                    const c = stageStyle(s.status);
                                    return (
                                      <div key={s.key} title={`${s.label}: ${s.value || '—'}`} style={{ flex: '1 1 78px', minWidth: '70px', border: `1px solid ${c.border}`, borderStyle: s.status === 'estimated' ? 'dashed' : 'solid', background: c.bg, borderRadius: '6px', padding: '6px 8px', textAlign: 'center' }}>
                                        <div style={{ fontSize: '10px', fontWeight: 700, color: c.text }}>{STAGE_LABELS[s.key]}</div>
                                        <div style={{ fontSize: '10px', color: 'var(--text-3)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.value || '—'}</div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                 );
              })()}
            </div>
          )}

          {/* ===== DOCUMENT (ISO) VIEW ===== */}
          {viewMode === 'document' && (
            <ProjectDocumentView project={project} />
          )}


        </div>

        {/* Footer */}
        <div style={{ padding: '14px 32px', borderTop: '1px solid var(--border)', background: 'var(--panel-2)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {project.poNumber ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'var(--panel)', border: '1px solid var(--border)', padding: '6px 12px', borderRadius: '8px', fontSize: '12px' }}>
                <LinkIcon size={14} color="var(--blue)" />
                <strong style={{ color: 'var(--text)' }}>{project.poNumber}</strong>
                <a href={`/production/${encodeURIComponent(project.poNumber)}`} target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', color: 'var(--blue)', textDecoration: 'none' }} title="ไปหน้า Production Tracker">
                  <ExternalLink size={14} />
                </a>
              </div>
            ) : (
              <button type="button" className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', borderRadius: '8px', whiteSpace: 'nowrap' }} onClick={handleLinkPO}>
                <LinkIcon size={14} /> ผูก PO ใบสั่งซื้อ
              </button>
            )}

            {project.status !== 'Dropped' && (
              myProductionOrders.length > 0 ? (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'color-mix(in srgb, var(--green) 10%, transparent)', border: '1px solid var(--green)', padding: '6px 12px', borderRadius: '8px', fontSize: '12px', color: 'var(--green)', whiteSpace: 'nowrap' }}>
                  <Factory size={14} /> <strong>เข้าผลิตแล้ว</strong> <span style={{ color: 'var(--text-2)' }}>· {myProductionOrders.length} รายการ</span>
                </div>
              ) : (
                <button type="button" className="btn" onClick={openProdModal} style={{ padding: '6px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', borderRadius: '8px', background: 'var(--green)', borderColor: 'var(--green)', color: '#fff', fontWeight: 600, whiteSpace: 'nowrap' }} title="ส่งโปรเจกต์เข้าสายการผลิต">
                  <Factory size={14} /> ยืนยันเข้าผลิต
                </button>
              )
            )}
          </div>
          <div>
            {project.status !== 'Completed' && project.status !== 'Dropped' && (
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  const reason = prompt('กรุณาระบุเหตุผลที่ลูกค้ายกเลิกหรือไม่ไปต่อ (เช่น ราคาแพงไป, ลูกค้าเปลี่ยนใจ, คู่แข่งได้งาน):');
                  if (reason) {
                    const ok = await showConfirm('ยืนยันยกเลิกโปรเจกต์', `ต้องการยกเลิกโปรเจกต์นี้เนื่องจาก: "${reason}" ใช่หรือไม่?`);
                    if (ok) {
                      await dropProject(project.id, reason);
                      onClose();
                    }
                  }
                }}
                style={{
                  background: 'transparent', color: 'var(--red)', border: '1px solid color-mix(in srgb, var(--red) 30%, transparent)',
                  padding: '6px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', transition: 'all 0.2s', whiteSpace: 'nowrap'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--red)'; e.currentTarget.style.background = 'var(--red)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--red)'; e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--red) 30%, transparent)'; e.currentTarget.style.background = 'transparent'; }}
              >
                <X size={14} /> ยกเลิกโปรเจกต์ (Drop)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ===== MODAL: ยืนยันเข้าผลิต (สร้างใบสั่งผลิตหลาย SKU) ===== */}
      {prodModalOpen && (
        <div className="overlay" style={{ zIndex: 2100 }} onClick={(e) => { e.stopPropagation(); setProdModalOpen(false); }}>
          <div className="glass-panel" style={{ width: '560px', maxWidth: '95vw', maxHeight: '90vh', overflowY: 'auto', padding: 0 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', background: 'var(--panel-2)' }}>
              <h2 style={{ margin: 0, fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Factory size={18} color="var(--green)" /> ยืนยันเข้าผลิต — {project.code}
              </h2>
              <p style={{ margin: '6px 0 0', fontSize: '12px', color: 'var(--text-2)' }}>
                เลือกสินค้าและจำนวนที่จะส่งเข้าสายผลิต (เพิ่มได้หลายรายการ) — กำหนดส่งใช้ของโปรเจกต์: {formatDate(project.dueDate)}
              </p>
            </div>

            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {prodItems.map((row, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <select
                    className="premium-select"
                    value={row.productSku}
                    onChange={e => setProdRow(idx, 'productSku', e.target.value)}
                    style={{ flex: 1 }}
                  >
                    <option value="">— เลือกสินค้า (SKU) —</option>
                    {productOptions.map(p => (
                      <option key={p.sku} value={p.sku}>{p.sku} — {p.name}{p.volume ? ` (${p.volume})` : ''}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    className="premium-input"
                    placeholder="จำนวน"
                    value={row.quantity}
                    onChange={e => setProdRow(idx, 'quantity', e.target.value)}
                    style={{ width: '110px' }}
                  />
                  <button
                    type="button"
                    onClick={() => removeProdRow(idx)}
                    disabled={prodItems.length === 1}
                    title="ลบรายการ"
                    style={{ background: 'none', border: 'none', color: prodItems.length === 1 ? 'var(--border-strong)' : 'var(--red)', cursor: prodItems.length === 1 ? 'not-allowed' : 'pointer', padding: '4px' }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={addProdRow}
                style={{ alignSelf: 'flex-start', background: 'none', border: '1px dashed var(--border)', color: 'var(--text-2)', borderRadius: '8px', padding: '6px 12px', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <PlusCircle size={14} /> เพิ่มสินค้า
              </button>

              <div style={{ marginTop: '4px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: 'var(--text-2)', fontWeight: 600 }}>ลิงก์ใบเสนอราคา Jubili (ถ้ามี)</label>
                <input
                  type="text"
                  className="premium-input"
                  placeholder="วางลิงก์ใบเสนอราคาจาก Jubili — ใช้อ้างอิงเชิงพาณิชย์"
                  value={quotationUrl}
                  onChange={e => setQuotationUrl(e.target.value)}
                  style={{ width: '100%' }}
                />
                <div style={{ fontSize: '11px', color: 'var(--text-3)', marginTop: '4px' }}>
                  เลขอ้างอิง = รหัสโปรเจกต์ <strong>{project.code}</strong> (ตั้งให้อัตโนมัติ)
                </div>
              </div>
            </div>

            <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setProdModalOpen(false)}>ยกเลิก</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmProduce}
                disabled={!prodValid || creatingProd}
                style={{ background: 'var(--green)', borderColor: 'var(--green)', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Factory size={14} /> {creatingProd ? 'กำลังส่ง...' : 'ยืนยันเข้าผลิต'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* AI Summary Modal */}
        {aiSummaryOpen && (
          <div className="overlay" style={{ zIndex: 3000, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)' }} onClick={() => setAiSummaryOpen(false)}>
            <div className="glass-panel" style={{ width: '600px', maxWidth: '90vw', maxHeight: '85vh', overflowY: 'auto', padding: '0', animation: 'scaleUp 0.3s ease-out' }} onClick={e => e.stopPropagation()}>
              <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border)', background: 'var(--panel-2)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={20} className="text-gradient-gold" /> AI สรุปความคืบหน้าโปรเจกต์
                </h2>
                <button onClick={() => setAiSummaryOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer' }}><X size={20} /></button>
              </div>
              <div style={{ padding: '32px' }}>
                {aiLoading ? (
                  <div style={{ textAlign: 'center', padding: '40px 0' }}>
                    <div className="spinner" style={{ margin: '0 auto 16px', borderTopColor: 'var(--accent)', width: '30px', height: '30px', border: '3px solid var(--border)', borderRadius: '50%', borderTop: '3px solid var(--accent)', animation: 'spin 1s linear infinite' }}></div>
                    <div style={{ fontSize: '14px', color: 'var(--text-2)', fontWeight: 500 }}>กำลังให้ AI วิเคราะห์ข้อมูลและประวัติการทำงาน...</div>
                    <style dangerouslySetInnerHTML={{ __html: '@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }' }}></style>
                  </div>
                ) : aiError ? (
                  <div style={{ padding: '20px', background: 'var(--red-soft, rgba(239,68,68,0.1))', color: 'var(--red)', borderRadius: '8px', border: '1px solid var(--red)', fontSize: '14px' }}>
                    <strong>เกิดข้อผิดพลาด:</strong> {aiError}
                    <div style={{ marginTop: '12px' }}>
                      <button className="btn btn-primary" onClick={handleAISummarize} style={{ padding: '6px 12px', fontSize: '12px' }}>ลองใหม่อีกครั้ง</button>
                    </div>
                  </div>
                ) : (
                  <div className="ai-summary-content" style={{ fontSize: '14px', lineHeight: 1.7, color: 'var(--text-1)' }}>
                    {aiResult.split('\n').map((line, i) => {
                      if (line.startsWith('##') || line.startsWith('**') && line.endsWith('**')) {
                        return <h3 key={i} style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text)', marginTop: '20px', marginBottom: '10px' }}>{line.replaceAll('#', '').replaceAll('*', '')}</h3>;
                      }
                      if (line.startsWith('* ') || line.startsWith('- ')) {
                        return <div key={i} style={{ display: 'flex', gap: '8px', marginBottom: '6px' }}><span style={{ color: 'var(--accent)' }}>•</span> {line.substring(2)}</div>;
                      }
                      if (/^[0-9]+\./.test(line)) {
                        return <h4 key={i} style={{ fontSize: '15px', fontWeight: 600, color: 'var(--accent)', marginTop: '16px', marginBottom: '8px' }}>{line}</h4>;
                      }
                      return <p key={i} style={{ marginBottom: '8px' }}>{line}</p>;
                    })}
                  </div>
                )}
              </div>
              {!aiLoading && !aiError && (
                <div style={{ padding: '16px 32px', borderTop: '1px solid var(--border)', background: 'var(--panel-2)', fontSize: '12px', color: 'var(--text-3)', textAlign: 'right' }}>
                  สร้างโดย AI (Google Gemini) • ข้อมูลอาจมีความคลาดเคลื่อน โปรดตรวจสอบอีกครั้ง
                </div>
              )}
            </div>
          </div>
        )}

      </div>
  );
}
