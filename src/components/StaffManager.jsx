import { useState, useMemo } from 'react';
import { Search, Plus, X, Users, Mail, Phone, Trash2, Edit2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useEmployees } from '../hooks/useEmployees';
import { useConfirmDialog } from '../hooks/useConfirmDialog';

export default function StaffManager() {
  const { isAdmin } = useAuth();
  const { employees, loading, addEmployee, updateEmployee, deleteEmployee } = useEmployees();
  const { showConfirm } = useConfirmDialog();

  const [searchTerm, setSearchTerm] = useState('');
  const [modalMode, setModalMode] = useState(null); // null = ปิด, 'add', 'edit'

  const initialForm = { id: '', employee_code: '', name: '', nickname: '', email: '', phone: '', department: 'SA', team: '', position: '', status: 'Active' };
  const [form, setForm] = useState(initialForm);

  const formValid = form.name.trim() !== '' && form.department.trim() !== '';

  const filteredEmployees = useMemo(() => {
    if (!searchTerm) return employees;
    const term = searchTerm.toLowerCase();
    return employees.filter(e => 
      (e.employee_code || '').toLowerCase().includes(term) ||
      (e.name || '').toLowerCase().includes(term) ||
      (e.nickname || '').toLowerCase().includes(term) ||
      (e.department || '').toLowerCase().includes(term) ||
      (e.team || '').toLowerCase().includes(term) ||
      (e.position || '').toLowerCase().includes(term)
    );
  }, [employees, searchTerm]);

  const handleStartAdd = () => {
    setForm(initialForm);
    setModalMode('add');
  };

  const handleStartEdit = (emp) => {
    setForm({
      id: emp.id,
      employee_code: emp.employee_code || '',
      name: emp.name || '',
      nickname: emp.nickname || '',
      email: emp.email || '',
      phone: emp.phone || '',
      department: emp.department || 'SA',
      team: emp.team || '',
      position: emp.position || '',
      status: emp.status || 'Active'
    });
    setModalMode('edit');
  };

  const closeModal = () => {
    setModalMode(null);
    setForm(initialForm);
  };

  const handleSubmit = async () => {
    if (!formValid) return;
    
    let res;
    const payload = { ...form };
    delete payload.id;
    if (!payload.employee_code) payload.employee_code = null;
    if (!payload.email) payload.email = null;
    if (!payload.phone) payload.phone = null;
    if (!payload.nickname) payload.nickname = null;
    if (!payload.team) payload.team = null;
    if (!payload.position) payload.position = null;

    if (modalMode === 'add') {
      res = await addEmployee(payload);
    } else if (modalMode === 'edit') {
      res = await updateEmployee(form.id, payload);
    }

    if (res && res.success) {
      closeModal();
    } else {
      alert(res?.error || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    }
  };

  const handleDelete = async (id, name) => {
    const confirmed = await showConfirm(
      'ยืนยันการลบพนักงาน',
      `แน่ใจหรือไม่ว่าต้องการลบพนักงานคนนี้ (${name})? ข้อมูลที่เกี่ยวข้องอาจได้รับผลกระทบ`
    );
    if (!confirmed) return;
    
    const res = await deleteEmployee(id);
    if (!res.success) {
      alert(res.error || 'เกิดข้อผิดพลาดในการลบข้อมูล');
    }
  };

  if (!isAdmin) {
    return (
      <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', marginTop: '20px' }}>
        <ShieldAlert size={48} color="var(--danger)" style={{ marginBottom: '16px' }} />
        <h2>Access Denied</h2>
        <p style={{ color: 'var(--text-2)' }}>เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถเข้าถึงหน้านี้ได้</p>
      </div>
    );
  }

  return (
    <div>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><Users size={22} /></span> ข้อมูลพนักงาน (Staff & Roles)</h1>
          <p>จัดการรายชื่อทีมงาน และกำหนดผู้รับผิดชอบโปรเจกต์</p>
        </div>
        <div className="header-content" style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="search-glass">
            <Search size={18} color="var(--text-3)" />
            <input
              type="text"
              placeholder="ค้นหาชื่อ, รหัส, แผนก..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ borderRadius: '12px', padding: '10px 20px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}
            onClick={handleStartAdd}
          >
            <Plus size={18} />
            <span>เพิ่มพนักงาน</span>
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
        <span style={{ fontSize: '12px', color: 'var(--text-2)' }}>พบ {filteredEmployees.length} รายการ</span>
      </div>

      {/* รายชื่อพนักงาน (แสดงตลอด) */}
      <div>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-2)' }}>กำลังโหลดข้อมูลพนักงาน...</div>
        ) : filteredEmployees.length === 0 ? (
          <div className="glass-panel" style={{ textAlign: 'center', padding: '3rem 14px', color: 'var(--text-2)' }}>
            <Users size={32} style={{ color: 'var(--border-strong)', marginBottom: '0.5rem', opacity: 0.5 }} />
            <p>ไม่พบข้อมูลพนักงาน</p>
          </div>
        ) : (
          <div className="premium-glass-table table-responsive">
            <table className="premium-table">
              <thead>
                <tr>
                  <th>รหัส</th>
                  <th>ชื่อ-นามสกุล</th>
                  <th>แผนก / ทีม / ตำแหน่ง</th>
                  <th>ข้อมูลติดต่อ</th>
                  <th>สถานะ</th>
                  <th style={{ textAlign: 'right' }}>จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map(emp => (
                  <tr key={emp.id} className="premium-row">
                    <td><span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{emp.employee_code || '-'}</span></td>
                    <td>
                      <strong>{emp.name}</strong>
                      {emp.nickname && <div style={{ fontSize: '12px', color: 'var(--text-2)', marginTop: '2px' }}>({emp.nickname})</div>}
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span className="status-pill info">{emp.department}</span>
                          {emp.team && <span style={{ fontSize: '11px', background: 'var(--panel-2)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--border)', color: 'var(--text-2)' }}>{emp.team}</span>}
                        </div>
                        {emp.position && <span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{emp.position}</span>}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
                        {emp.phone && <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Phone size={12}/> {emp.phone}</div>}
                        {emp.email && <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Mail size={12}/> {emp.email}</div>}
                        {!emp.phone && !emp.email && '-'}
                      </div>
                    </td>
                    <td>
                      <span className={`status-pill ${emp.status === 'Active' ? 'success' : 'danger'}`}>
                        {emp.status === 'Active' ? 'ทำงานอยู่' : 'ลาออก/พักงาน'}
                      </span>
                    </td>
                    <td align="right">
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                        <button className="action-btn edit" onClick={() => handleStartEdit(emp)} title="แก้ไข">
                          <Edit2 size={16} />
                        </button>
                        <button className="action-btn delete" onClick={() => handleDelete(emp.id, emp.name)} title="ลบ">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal เพิ่ม/แก้ไขพนักงาน */}
      {modalMode && (
        <div className="overlay" style={{ zIndex: 1000 }} onClick={closeModal}>
          <div className="glass-panel" style={{ width: '760px', maxWidth: '95vw', maxHeight: '90vh', overflowY: 'auto', padding: '24px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
              <span className={`status-pill ${modalMode === 'add' ? 'success' : 'warning'}`}>
                {modalMode === 'add' ? 'เพิ่มข้อมูลพนักงานใหม่' : 'แก้ไขข้อมูลพนักงาน'}
              </span>
              <button type="button" className="action-btn" onClick={closeModal} title="ปิด"><X size={16} /></button>
            </div>
            <h2 style={{ fontSize: '18px', margin: '4px 0 20px' }}>กรอกรายละเอียดพนักงาน</h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>รหัสพนักงาน</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="เช่น EMP-001"
                  value={form.employee_code}
                  onChange={(e) => setForm({ ...form, employee_code: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ชื่อ-นามสกุล (จริง) *</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="ชื่อจริง-นามสกุล"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ชื่อเล่น</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="ชื่อเล่น"
                  value={form.nickname}
                  onChange={(e) => setForm({ ...form, nickname: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>แผนก/ฝ่าย (Department) *</label>
                <select
                  className="premium-input"
                  style={{ width: '100%' }}
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                >
                  <option value="SA">SA (Sales/Account)</option>
                  <option value="RD">RD (Research & Development)</option>
                  <option value="PC">PC (Procurement)</option>
                  <option value="PD">PD (Production)</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ทีม (Team)</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="เช่น Team A, Team B"
                  value={form.team}
                  onChange={(e) => setForm({ ...form, team: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ตำแหน่ง (Position)</label>
                <select
                  className="premium-select"
                  style={{ width: '100%' }}
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: e.target.value })}
                >
                  <option value="" disabled>-- เลือกตำแหน่ง --</option>
                  <option value="AE Supervisor">AE Supervisor</option>
                  <option value="Account Executive">Account Executive</option>
                  <option value="Account Coordinate">Account Coordinate</option>
                  <option value="Procurement">Procurement</option>
                  <option value="Project Co.">Project Co.</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>อีเมล</label>
                <input
                  type="email"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="email@company.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>เบอร์โทร</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="08X-XXX-XXXX"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>สถานะ *</label>
                <select
                  className="premium-input"
                  style={{ width: '100%' }}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="Active">ทำงานอยู่ (Active)</option>
                  <option value="Inactive">ลาออก/พักงาน (Inactive)</option>
                </select>
              </div>
            </div>

            <div style={{ marginTop: '28px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={closeModal}>ยกเลิก</button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', background: modalMode === 'add' ? 'var(--navy)' : 'var(--amber)', borderColor: modalMode === 'add' ? 'var(--navy)' : 'var(--amber)' }}
                disabled={!formValid}
                onClick={handleSubmit}
              >
                {modalMode === 'add' ? <Plus size={14} /> : <Edit2 size={14} />}
                <span>{modalMode === 'add' ? 'บันทึกพนักงานใหม่' : 'บันทึกการแก้ไข'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
