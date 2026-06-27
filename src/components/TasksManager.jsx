import { useState, useMemo, Fragment } from 'react';
import { useProjects } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import { Search, CheckCircle2, Clock, LayoutGrid, List, AlertTriangle, User, ListTodo, Plus, Trash2, Pen, X } from 'lucide-react';

export default function TasksManager() {
  const { projects, personalTasks, updateTaskStatus, addPersonalTask, updatePersonalTaskStatus, updatePersonalTaskDetails, removePersonalTask, loading, showConfirm } = useProjects();
  const { user, currentEmployee } = useAuth();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editTask, setEditTask] = useState(null);
  const [newTask, setNewTask] = useState({ name: '', finishDate: '', projectId: '', role: 'Other' });

  const [scope, setScope] = useState('mine'); // 'mine' | 'all'
  const [roleFilter, setRoleFilter] = useState('All');
  const [aeFilter, setAeFilter] = useState('All');
  const [viewMode, setViewMode] = useState('table'); // 'board' | 'table'
  const [searchTerm, setSearchTerm] = useState('');

  const myIdentifiers = useMemo(() => {
    const ids = [];
    if (currentEmployee?.name) ids.push(currentEmployee.name.toLowerCase());
    if (currentEmployee?.nickname) ids.push(currentEmployee.nickname.toLowerCase());
    
    // Fallback to auth metadata if employee record is not linked yet
    if (user?.user_metadata?.name) ids.push(user.user_metadata.name.toLowerCase());
    if (user?.email) {
      ids.push(user.email.toLowerCase());
      ids.push(user.email.split('@')[0].toLowerCase());
    }
    return ids.filter(Boolean);
  }, [user, currentEmployee]);

  const isMine = (assignee) => {
    if (!assignee) return false;
    const a = assignee.toLowerCase();
    return myIdentifiers.some(id => a.includes(id) || id.includes(a));
  };

  const allTasks = useMemo(() => {
    const pTasks = projects.flatMap(p =>
      (p.tasks || []).map(t => ({
        ...t,
        projectId: p.id,
        projectCode: p.code,
        projectName: p.name,
        customer: p.customer,
        aeOwner: p.ae,
        projectStatus: p.status,
        isPersonal: false
      }))
    );

    const myPTasks = (personalTasks || []).map(pt => {
      const p = pt.projectId ? projects.find(proj => proj.id === pt.projectId) : null;
      return {
        ...pt,
        projectCode: p ? p.code : 'PERSONAL',
        projectName: p ? p.name : 'Personal Task',
        aeOwner: p ? p.ae : pt.assignee,
        isPersonal: true
      };
    });

    return [...pTasks, ...myPTasks];
  }, [projects, personalTasks]);

  const uniqueAEs = useMemo(() => Array.from(new Set(allTasks.map(t => t.aeOwner).filter(Boolean))), [allTasks]);

  const filteredTasks = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return allTasks.filter(t => {
      const matchScope = scope === 'all' || isMine(t.assignee);
      const matchRole = roleFilter === 'All' || t.role === roleFilter;
      const matchAe = aeFilter === 'All' || t.aeOwner === aeFilter;
      const matchSearch = (t.name.toLowerCase().includes(q) ||
                           t.projectName.toLowerCase().includes(q) ||
                           t.projectCode.toLowerCase().includes(q));
      return matchScope && matchRole && matchAe && matchSearch;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allTasks, scope, roleFilter, aeFilter, searchTerm, myIdentifiers]);

  // Pending = ยังไม่เริ่ม (ไม่คิด overdue), In Progress = คิดวันเทียบ finish, Completed = เสร็จ
  const getUrgencyInfo = (task) => {
    if (task.status === 'Completed') return { color: 'var(--green)', label: 'เสร็จแล้ว', icon: <CheckCircle2 size={12} /> };
    if (task.status === 'Pending') return { color: 'var(--text-3)', label: 'ยังไม่เริ่ม', icon: <Clock size={12} /> };

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const finish = new Date(task.finishDate); finish.setHours(0, 0, 0, 0);
    const diffDays = Math.floor((finish - today) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return { color: 'var(--red)', label: `เลยกำหนด ${Math.abs(diffDays)} วัน`, icon: <AlertTriangle size={12} /> };
    if (diffDays <= 3) return { color: 'var(--amber)', label: `เหลือ ${diffDays} วัน`, icon: <Clock size={12} /> };
    return { color: 'var(--text-2)', label: `เหลือ ${diffDays} วัน`, icon: <Clock size={12} /> };
  };

  const groupedTasks = {
    'Pending': filteredTasks.filter(t => t.status === 'Pending'),
    'In Progress': filteredTasks.filter(t => t.status === 'In Progress'),
    'Completed': filteredTasks.filter(t => t.status === 'Completed')
  };

  // จัดกลุ่มงานตามโปรเจกต์ (รักษาลำดับการพบโปรเจกต์ครั้งแรก) สำหรับมุมมอง Table
  const tasksByProject = useMemo(() => {
    const groups = new Map();
    filteredTasks.forEach(t => {
      if (!groups.has(t.projectId)) {
        groups.set(t.projectId, { projectId: t.projectId, projectCode: t.projectCode, projectName: t.projectName, tasks: [] });
      }
      groups.get(t.projectId).tasks.push(t);
    });
    return Array.from(groups.values());
  }, [filteredTasks]);

  const formatDate = (isoString) => {
    if (!isoString) return '-';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '-';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  const colTitle = (status) => status === 'Pending' ? 'รอคิว (Pending)' : status === 'In Progress' ? 'กำลังทำ (In Progress)' : 'เสร็จแล้ว (Completed)';

  const SegBtn = ({ active, onClick, children }) => (
    <button onClick={onClick} className="btn" style={{ background: active ? 'var(--panel)' : 'transparent', color: active ? 'var(--text)' : 'var(--text-2)', border: active ? '1px solid var(--border)' : '1px solid transparent', boxShadow: 'none' }}>{children}</button>
  );

  const handleCompleteTask = (task) => {
    if (task.isPersonal) {
      updatePersonalTaskStatus(task.id, 'Completed');
    } else {
      updateTaskStatus(task.projectId, task.id, 'Completed');
    }
  };

  return (
    <div>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><ListTodo size={22} /></span> My Tasks</h1>
          <p>ศูนย์รวมงาน — ดูงานที่ต้องทำข้ามโปรเจกต์ทั้งหมดได้ในที่เดียว</p>
        </div>
        <div className="header-content" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ display: 'flex', background: 'var(--bg)', borderRadius: 'var(--radius)', padding: '4px', border: '1px solid var(--border)', gap: '4px' }}>
            <SegBtn active={scope === 'mine'} onClick={() => setScope('mine')}>งานของฉัน</SegBtn>
            <SegBtn active={scope === 'all'} onClick={() => setScope('all')}>ทั้งหมด</SegBtn>
          </div>
          <button className="btn premium-btn" onClick={() => setShowAddModal(true)} style={{ gap: '6px' }}>
            <Plus size={16} /> เพิ่มงานส่วนตัว
          </button>
        </div>
      </div>

      <div className="glass-panel" style={{ padding: '16px', marginBottom: '24px', display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="search-glass" style={{ width: '240px' }}>
            <Search size={18} color="var(--text-3)" />
            <input type="text" placeholder="ค้นหางาน หรือ Q#..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
          </div>
          <select className="premium-select" value={roleFilter} onChange={e => setRoleFilter(e.target.value)} style={{ width: '140px' }}>
            <option value="All">ทุกแผนก (All)</option>
            <option value="SA">SA</option>
            <option value="RD">RD</option>
            <option value="PC">PC</option>
            <option value="PD">PD</option>
          </select>
          <select className="premium-select" value={aeFilter} onChange={e => setAeFilter(e.target.value)} style={{ width: '160px' }}>
            <option value="All">ผู้ดูแลทั้งหมด</option>
            {uniqueAEs.map(ae => <option key={ae} value={ae}>{ae}</option>)}
          </select>
        </div>

        <div style={{ display: 'flex', background: 'var(--bg)', borderRadius: 'var(--radius)', padding: '4px', border: '1px solid var(--border)', gap: '4px' }}>
          <SegBtn active={viewMode === 'board'} onClick={() => setViewMode('board')}><LayoutGrid size={14} /> Board</SegBtn>
          <SegBtn active={viewMode === 'table'} onClick={() => setViewMode('table')}><List size={14} /> Table</SegBtn>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-3)' }}>กำลังโหลดข้อมูล...</div>
      ) : viewMode === 'board' ? (
        <div style={{ display: 'flex', gap: '24px', overflowX: 'auto', paddingBottom: '16px' }}>
          {['Pending', 'In Progress', 'Completed'].map(status => (
            <div key={status} style={{ flex: '0 0 320px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: 'var(--panel-2)', borderRadius: '12px', borderTop: `3px solid ${status === 'Completed' ? 'var(--green)' : status === 'In Progress' ? 'var(--accent)' : 'var(--border)'}` }}>
                <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>{colTitle(status)}</h3>
                <span style={{ fontSize: '12px', background: 'var(--bg)', padding: '2px 8px', borderRadius: '12px' }}>{groupedTasks[status].length}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {groupedTasks[status].length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', background: 'var(--panel)', borderRadius: '12px', border: '1px dashed var(--border)', color: 'var(--text-3)', fontSize: '13px' }}>
                    {scope === 'mine' ? 'ไม่มีงานของคุณในสถานะนี้' : 'ไม่มีงานในสถานะนี้'}
                  </div>
                ) : groupedTasks[status].map(task => {
                  const urgency = getUrgencyInfo(task);
                  return (
                    <div key={`${task.projectId}-${task.id}`} className="glass-panel hover-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span style={{ fontSize: '10px', background: 'var(--panel-2)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--border)' }}>{task.projectCode}</span>
                          <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>AE: {task.aeOwner}</span>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          {task.isPersonal ? (
                            <span style={{ fontSize: '11px', background: 'var(--accent)', color: '#fff', padding: '2px 8px', borderRadius: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>👤 ส่วนตัว</span>
                          ) : (
                            <span style={{ fontSize: '11px', background: 'var(--panel-2)', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>{task.role}</span>
                          )}
                          {task.isPersonal && (
                             <>
                               <button className="icon-btn" style={{ padding: '4px', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '4px' }} onClick={() => setEditTask(task)} title="แก้ไข"><Pen size={12} /></button>
                               <button className="icon-btn" style={{ padding: '4px', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--red)' }} onClick={async () => {
                                  if (await showConfirm('ยืนยันการลบ', 'คุณแน่ใจหรือไม่ว่าต้องการลบงานส่วนตัวนี้?')) {
                                    removePersonalTask(task.id);
                                  }
                               }} title="ลบ"><Trash2 size={12} /></button>
                             </>
                          )}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{task.projectName}</div>
                        <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--text)' }}>{task.name}</h4>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-3)' }}>
                          <User size={12} /> {task.assignee || 'ยังไม่มอบหมาย'}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: urgency.color, fontWeight: 500 }}>
                          {urgency.icon} {urgency.label}
                        </div>
                      </div>

                      <div style={{ fontSize: '11px', color: 'var(--text-3)' }}>Due: {formatDate(task.finishDate)}</div>

                      {task.status === 'In Progress' && (
                        <button className="btn" onClick={() => handleCompleteTask(task)} style={{ width: '100%', justifyContent: 'center', background: 'var(--green)', borderColor: 'var(--green)', color: '#fff', fontWeight: 600 }}>
                          ✔ ทำเสร็จแล้ว
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="premium-glass-table table-responsive">
          <table className="premium-table">
            <thead>
              <tr>
                <th>สถานะ</th>
                <th>ชื่องาน (Task)</th>
                <th>แผนก</th>
                <th>ผู้รับผิดชอบ</th>
                <th>โปรเจกต์</th>
                <th>กำหนดเสร็จ</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredTasks.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-3)' }}>{scope === 'mine' ? 'ไม่มีงานของคุณ' : 'ไม่มีงาน'}</td></tr>
              ) : tasksByProject.map(group => (
                <Fragment key={group.projectId}>
                  <tr>
                    <td colSpan={7} style={{ background: 'var(--panel-2)', borderTop: '2px solid var(--border)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '13px' }}>
                        <span style={{ fontSize: '11px', background: 'var(--bg)', padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--border)' }}>{group.projectCode}</span>
                        <span>{group.projectName}</span>
                        <span style={{ fontSize: '11px', color: 'var(--text-3)', fontWeight: 500 }}>({group.tasks.length} งาน)</span>
                      </div>
                    </td>
                  </tr>
                  {group.tasks.map(task => {
                    const urgency = getUrgencyInfo(task);
                    return (
                      <tr key={`${task.projectId}-${task.id}`} className="premium-row">
                        <td>
                          <span className={`status-pill ${task.status === 'Completed' ? 'success' : ''}`}>
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: task.status === 'Completed' ? 'var(--green)' : task.status === 'In Progress' ? 'var(--accent)' : 'var(--text-3)' }}></span>
                            {task.status}
                          </span>
                        </td>
                        <td style={{ fontWeight: 500 }}>{task.name}</td>
                        <td>
                          {task.isPersonal ? (
                            <span style={{ fontSize: '11px', background: 'var(--accent)', color: '#fff', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>👤 ส่วนตัว</span>
                          ) : (
                            <span style={{ fontSize: '11px', background: 'var(--panel-2)', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>{task.role}</span>
                          )}
                        </td>
                        <td style={{ fontSize: '13px' }}>{task.assignee || <span style={{ color: 'var(--text-3)' }}>—</span>}</td>
                        <td>
                          <div style={{ fontSize: '11px', color: 'var(--text-3)' }}>{task.projectCode}</div>
                          <div style={{ fontSize: '13px' }}>{task.projectName}</div>
                        </td>
                        <td>
                          <div style={{ fontSize: '13px' }}>{formatDate(task.finishDate)}</div>
                          <div style={{ fontSize: '11px', color: urgency.color, display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>{urgency.icon} {urgency.label}</div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                            {task.status === 'In Progress' ? (
                              <button className="btn" onClick={() => handleCompleteTask(task)} style={{ background: 'var(--green)', borderColor: 'var(--green)', color: '#fff', height: '28px', fontSize: '11px' }}>✔ เสร็จแล้ว</button>
                            ) : (<span style={{ color: 'var(--text-3)', fontSize: '12px', paddingRight: '8px' }}>-</span>)}
                            
                            {task.isPersonal && (
                               <>
                                 <button className="btn" style={{ height: '28px', padding: '0 8px', background: 'var(--panel)', border: '1px solid var(--border)' }} onClick={() => setEditTask(task)} title="แก้ไข"><Pen size={12} /></button>
                                 <button className="btn" style={{ height: '28px', padding: '0 8px', background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--red)' }} onClick={async () => {
                                     if (await showConfirm('ยืนยันการลบ', 'ลบงานส่วนตัวนี้?')) removePersonalTask(task.id);
                                 }} title="ลบ"><Trash2 size={12} /></button>
                               </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {showAddModal && (
        <div className="overlay" style={{ zIndex: 2000 }} onClick={() => setShowAddModal(false)}>
          <div className="glass-panel glow-gold" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: '580px', padding: 0, borderRadius: 'var(--radius)', overflow: 'hidden' }}>
            
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', background: 'var(--panel)' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <Plus size={18} style={{ color: 'var(--accent)' }} />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>เพิ่มงานใหม่ (Personal Task)</h3>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--text-2)', margin: 0 }}>สร้างงานส่วนตัวของคุณที่ไม่อยู่ในโปรเจกต์หลัก</p>
              </div>
              <button className="btn btn-secondary" onClick={() => setShowAddModal(false)} style={{ flexShrink: 0, padding: '6px 10px' }}>
                <X size={14} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '24px', background: 'var(--bg)' }}>
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label>ชื่องาน <span style={{ color: 'var(--red)', fontWeight: 700 }}>*</span></label>
                <input type="text" className="premium-input" style={{ width: '100%' }} placeholder="เช่น สรุปรายงานรายเดือน, เตรียมเอกสารประชุม" value={newTask.name} onChange={e => setNewTask({ ...newTask, name: e.target.value })} autoFocus />
              </div>
              
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                <div className="form-group" style={{ flex: '1 1 200px', marginBottom: '16px' }}>
                  <label>กำหนดเสร็จ <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: '11px' }}>— optional</span></label>
                  <input type="date" className="premium-input" style={{ width: '100%' }} value={newTask.finishDate} onChange={e => setNewTask({ ...newTask, finishDate: e.target.value })} />
                </div>
                <div className="form-group" style={{ flex: '1 1 200px', marginBottom: '16px' }}>
                  <label>อ้างอิงโปรเจกต์ <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: '11px' }}>— optional</span></label>
                  <select className="premium-select" style={{ width: '100%' }} value={newTask.projectId} onChange={e => setNewTask({ ...newTask, projectId: e.target.value })}>
                    <option value="">- ไม่ระบุโปรเจกต์ -</option>
                    {projects.map(p => <option key={p.id} value={p.id}>[{p.code}] {p.name}</option>)}
                  </select>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: 'var(--panel-2)' }}>
              <button className="btn btn-secondary" onClick={() => setShowAddModal(false)}>ยกเลิก</button>
              <button className="btn premium-btn" disabled={!newTask.name} onClick={async () => {
                const assignee = currentEmployee?.name || user?.user_metadata?.name || user?.email || 'Me';
                await addPersonalTask({ ...newTask, assignee, status: 'In Progress' });
                setShowAddModal(false);
                setNewTask({ name: '', finishDate: '', projectId: '', role: 'Other' });
              }}>
                <Plus size={14} /> บันทึกงานใหม่
              </button>
            </div>
          </div>
        </div>
      )}

      {editTask && (
        <div className="overlay" style={{ zIndex: 2000 }} onClick={() => setEditTask(null)}>
          <div className="glass-panel glow-emerald" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: '580px', padding: 0, borderRadius: 'var(--radius)', overflow: 'hidden' }}>
            
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', background: 'var(--panel)' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <Pen size={18} style={{ color: 'var(--green)' }} />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>แก้ไขงานส่วนตัว</h3>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--text-2)', margin: 0 }}>ปรับปรุงรายละเอียดของงานส่วนตัวนี้</p>
              </div>
              <button className="btn btn-secondary" onClick={() => setEditTask(null)} style={{ flexShrink: 0, padding: '6px 10px' }}>
                <X size={14} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '24px', background: 'var(--bg)' }}>
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label>ชื่องาน <span style={{ color: 'var(--red)', fontWeight: 700 }}>*</span></label>
                <input type="text" className="premium-input" style={{ width: '100%' }} value={editTask.name} onChange={e => setEditTask({ ...editTask, name: e.target.value })} autoFocus />
              </div>
              
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                <div className="form-group" style={{ flex: '1 1 200px', marginBottom: '16px' }}>
                  <label>กำหนดเสร็จ <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: '11px' }}>— optional</span></label>
                  <input type="date" className="premium-input" style={{ width: '100%' }} value={editTask.finishDate || ''} onChange={e => setEditTask({ ...editTask, finishDate: e.target.value })} />
                </div>
                <div className="form-group" style={{ flex: '1 1 200px', marginBottom: '16px' }}>
                  <label>อ้างอิงโปรเจกต์ <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: '11px' }}>— optional</span></label>
                  <select className="premium-select" style={{ width: '100%' }} value={editTask.projectId || ''} onChange={e => setEditTask({ ...editTask, projectId: e.target.value })}>
                    <option value="">- ไม่ระบุโปรเจกต์ -</option>
                    {projects.map(p => <option key={p.id} value={p.id}>[{p.code}] {p.name}</option>)}
                  </select>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: 'var(--panel-2)' }}>
              <button className="btn btn-secondary" onClick={() => setEditTask(null)}>ยกเลิก</button>
              <button className="btn premium-btn" disabled={!editTask.name} onClick={async () => {
                await updatePersonalTaskDetails(editTask.id, {
                  name: editTask.name,
                  finishDate: editTask.finishDate,
                  projectId: editTask.projectId
                });
                setEditTask(null);
              }}>
                บันทึกการแก้ไข
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
