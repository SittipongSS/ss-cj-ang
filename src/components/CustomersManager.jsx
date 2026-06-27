import { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Search, Plus, X, Building2, Phone, Mail, Trash2, Edit2, ArrowLeft, ChevronRight, Package, FolderKanban, MapPin, CreditCard, Hash } from 'lucide-react';
import { useTracking } from '../context/TrackingContext';
import { useProjects } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import { useConfirmDialog } from '../hooks/useConfirmDialog';

export default function CustomersManager() {
  const { customers, products, pos, addCustomer, editCustomer, deleteCustomer } = useTracking();
  const { projects } = useProjects();
  const { isAdmin } = useAuth();
  const { showConfirm } = useConfirmDialog();
  const { customerCode } = useParams();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('list'); // 'list', 'add', 'edit'
  
  const initialForm = { id: '', customerCode: '', name: '', brand: '', contactPerson: '', phone: '', email: '', address: '', creditTerms: '', jubiliId: '' };
  const [form, setForm] = useState(initialForm);

  const formValid = form.customerCode.trim() && form.name.trim();

  const filteredCustomers = useMemo(() => {
    if (!searchTerm) return customers;
    const term = searchTerm.toLowerCase();
    return customers.filter(c => 
      c.customerCode?.toLowerCase().includes(term) ||
      c.name?.toLowerCase().includes(term) ||
      c.brand?.toLowerCase().includes(term) ||
      c.contactPerson?.toLowerCase().includes(term)
    );
  }, [customers, searchTerm]);

  const handleStartAdd = () => {
    setForm(initialForm);
    setViewMode('add');
  };

  const handleStartEdit = (customer) => {
    setForm({
      id: customer.id,
      customerCode: customer.customerCode || '',
      name: customer.name || '',
      brand: customer.brand || '',
      contactPerson: customer.contactPerson || '',
      phone: customer.phone || '',
      email: customer.email || '',
      address: customer.address || '',
      creditTerms: customer.creditTerms || '',
      jubiliId: customer.jubiliId || ''
    });
    setViewMode('edit');
  };

  const handleSubmit = async () => {
    if (!formValid) return;
    let ok = false;
    if (viewMode === 'add') {
      ok = await addCustomer(form);
    } else if (viewMode === 'edit') {
      ok = await editCustomer(form);
    }
    if (ok) {
      setViewMode('list');
      setForm(initialForm);
    }
  };

  const handleDelete = async (id, name) => {
    const confirmed = await showConfirm(
      'ยืนยันการลบลูกค้า',
      `แน่ใจหรือไม่ว่าต้องการลบลูกค้ารายนี้ (${name})?`
    );
    if (!confirmed) return;
    await deleteCustomer(id);
  };

  const handleStartEditFromDetail = (customer) => {
    handleStartEdit(customer);
    navigate('/customers');
  };

  // ===== Detail view (URL: /customers/:customerCode) =====
  const detailCustomer = customerCode
    ? customers.find(c => c.customerCode === customerCode)
    : null;

  const relatedProducts = useMemo(() => {
    if (!detailCustomer) return [];
    return products.filter(p => p.customerId === detailCustomer.id);
  }, [products, detailCustomer]);

  const relatedProjects = useMemo(() => {
    if (!detailCustomer) return [];
    const name = (detailCustomer.name || '').toLowerCase();
    const brand = (detailCustomer.brand || '').toLowerCase();
    return projects.filter(p => {
      const c = (p.customer || '').toLowerCase();
      if (!c) return false;
      return c === name || (brand && c.includes(brand)) || c.includes(name);
    });
  }, [projects, detailCustomer]);

  const relatedPOs = useMemo(() => {
    if (!detailCustomer) return [];
    const skus = new Set(relatedProducts.map(p => p.sku));
    return pos.filter(po => skus.has(po.productSku));
  }, [pos, relatedProducts, detailCustomer]);

  if (customerCode && viewMode === 'list') {
    if (!detailCustomer) {
      return (
        <div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '6px' }}
            onClick={() => navigate('/customers')}
          >
            <ArrowLeft size={14} />
            <span>กลับไปรายการลูกค้า</span>
          </button>
          <div className="glass-panel" style={{ textAlign: 'center', padding: '3rem 14px', color: 'var(--text-2)' }}>
            <Building2 size={32} style={{ color: 'var(--border-strong)', marginBottom: '0.5rem', opacity: 0.5 }} />
            <p>ไม่พบลูกค้ารหัส <strong>{customerCode}</strong></p>
          </div>
        </div>
      );
    }

    const d = detailCustomer;
    const infoRow = (icon, label, value) => (
      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
        <span style={{ color: 'var(--text-3)', marginTop: '2px' }}>{icon}</span>
        <div>
          <div style={{ fontSize: '11px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
          <div style={{ fontSize: '14px', color: 'var(--text-1)' }}>{value || '-'}</div>
        </div>
      </div>
    );

    return (
      <div>
        {/* Breadcrumb + back */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', fontSize: '13px', color: 'var(--text-2)', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => navigate('/customers')}>
            <ArrowLeft size={14} />
            <span>ลูกค้า</span>
          </button>
          <ChevronRight size={14} />
          <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: 'var(--text-1)' }}>{d.customerCode}</span>
        </div>

        {/* Header card */}
        <div className="glass-panel" style={{ padding: '24px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
              <span className="premium-header-icon" style={{ width: '52px', height: '52px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Building2 size={26} />
              </span>
              <div>
                <h1 style={{ fontSize: '22px', margin: 0 }}>{d.name}</h1>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'monospace', fontSize: '13px', color: 'var(--text-2)' }}>{d.customerCode}</span>
                  {d.brand && <span className="status-pill info">{d.brand}</span>}
                </div>
              </div>
            </div>
            {isAdmin && (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => handleStartEditFromDetail(d)}>
                  <Edit2 size={14} /> <span>แก้ไข</span>
                </button>
                <button className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--danger, #dc2626)' }} onClick={() => handleDelete(d.id, d.name)}>
                  <Trash2 size={14} /> <span>ลบ</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Info grid */}
        <div className="glass-panel" style={{ padding: '24px', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '15px', margin: '0 0 18px' }}>ข้อมูลติดต่อ</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px' }}>
            {infoRow(<Building2 size={16} />, 'ผู้ติดต่อ', d.contactPerson)}
            {infoRow(<Phone size={16} />, 'เบอร์โทร', d.phone)}
            {infoRow(<Mail size={16} />, 'อีเมล', d.email)}
            {infoRow(<CreditCard size={16} />, 'เครดิตเทอม', d.creditTerms)}
            {infoRow(<Hash size={16} />, 'Jubili ID', d.jubiliId)}
            {infoRow(<MapPin size={16} />, 'ที่อยู่', d.address)}
          </div>
        </div>

        {/* Related products */}
        <div className="glass-panel" style={{ padding: '24px', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '15px', margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Package size={16} /> สินค้าของลูกค้า ({relatedProducts.length})
          </h2>
          {relatedProducts.length === 0 ? (
            <p style={{ fontSize: '13px', color: 'var(--text-3)', margin: 0 }}>ยังไม่มีสินค้าผูกกับลูกค้ารายนี้</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {relatedProducts.map(p => (
                <div
                  key={p.id || p.sku}
                  onClick={() => navigate(`/products/${p.sku}`)}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: '10px', background: 'var(--panel-2)', cursor: 'pointer' }}
                >
                  <div>
                    <span style={{ fontFamily: 'monospace', fontWeight: 'bold', fontSize: '13px' }}>{p.sku}</span>
                    <span style={{ marginLeft: '10px', fontSize: '13px', color: 'var(--text-2)' }}>{p.name}</span>
                  </div>
                  <ChevronRight size={16} color="var(--text-3)" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Related projects */}
        <div className="glass-panel" style={{ padding: '24px', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '15px', margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FolderKanban size={16} /> โปรเจกต์ที่เกี่ยวข้อง ({relatedProjects.length})
          </h2>
          {relatedProjects.length === 0 ? (
            <p style={{ fontSize: '13px', color: 'var(--text-3)', margin: 0 }}>ไม่พบโปรเจกต์ที่ผูกกับลูกค้ารายนี้</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {relatedProjects.map(p => (
                <div
                  key={p.id}
                  onClick={() => navigate(`/projects/${p.id}`)}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: '10px', background: 'var(--panel-2)', cursor: 'pointer' }}
                >
                  <div>
                    <span style={{ fontFamily: 'monospace', fontWeight: 'bold', fontSize: '13px' }}>{p.code}</span>
                    <span style={{ marginLeft: '10px', fontSize: '13px', color: 'var(--text-2)' }}>{p.name}</span>
                  </div>
                  <ChevronRight size={16} color="var(--text-3)" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Related POs summary */}
        {relatedPOs.length > 0 && (
          <div className="glass-panel" style={{ padding: '24px' }}>
            <h2 style={{ fontSize: '15px', margin: '0 0 6px' }}>PO ที่เกี่ยวข้อง</h2>
            <p style={{ fontSize: '13px', color: 'var(--text-2)', margin: 0 }}>
              พบ {new Set(relatedPOs.map(po => po.poNumber)).size} ใบ PO ({relatedPOs.length} รายการ) จากสินค้าของลูกค้ารายนี้
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><Building2 size={22} /></span> ข้อมูลลูกค้า (Customers)</h1>
          <p>Customer Relationship Management</p>
        </div>
        {viewMode === 'list' && (
          <div className="header-content" style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="search-glass">
              <Search size={18} color="var(--text-3)" />
              <input
                type="text"
                placeholder="ค้นหารหัสลูกค้า, ชื่อบริษัท, แบรนด์..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            {isAdmin && (
              <button
                type="button"
                className="btn btn-primary"
                style={{ borderRadius: '12px', padding: '10px 20px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}
                onClick={handleStartAdd}
              >
                <Plus size={18} />
                <span>เพิ่มลูกค้าใหม่</span>
              </button>
            )}
          </div>
        )}
      </div>

      {viewMode === 'list' && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-2)' }}>พบ {filteredCustomers.length} รายการ</span>
        </div>
      )}

      {viewMode !== 'list' ? (
        <div className="glass-panel" style={{ padding: '24px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setViewMode('list')}
          >
            <X size={14} />
            <span>ยกเลิก</span>
          </button>

          <div className="glass-panel" style={{ padding: '24px', background: 'var(--panel-2)' }}>
            <span className={`status-pill ${viewMode === 'add' ? 'success' : 'warning'}`} style={{ marginBottom: '8px' }}>
              {viewMode === 'add' ? 'เพิ่มข้อมูลลูกค้าใหม่' : 'แก้ไขข้อมูลลูกค้า'}
            </span>
            <h2 style={{ fontSize: '18px', margin: '4px 0 20px' }}>กรอกข้อมูลลูกค้า</h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>รหัสลูกค้า (Customer Code) *</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="เช่น CUST-001"
                  value={form.customerCode}
                  onChange={(e) => setForm({ ...form, customerCode: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ชื่อบริษัท / ชื่อลูกค้า *</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="เช่น บจก. สหมิตร"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>แบรนด์</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="เช่น MISTINE, CATHY DOLL"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ชื่อผู้ติดต่อ (Contact Person)</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="เช่น คุณสมชาย"
                  value={form.contactPerson}
                  onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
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
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ที่อยู่</label>
                <textarea
                  className="premium-input"
                  style={{ width: '100%', minHeight: '80px', resize: 'vertical' }}
                  placeholder="ที่อยู่สำหรับออกใบกำกับภาษี / จัดส่ง"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>เครดิตเทอม</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="เช่น 30 Days, Cash"
                  value={form.creditTerms}
                  onChange={(e) => setForm({ ...form, creditTerms: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>Jubili ID (อ้างอิงระบบภายนอก)</label>
                <input
                  type="text"
                  className="premium-input"
                  style={{ width: '100%' }}
                  placeholder="เช่น JB-10293"
                  value={form.jubiliId}
                  onChange={(e) => setForm({ ...form, jubiliId: e.target.value })}
                />
              </div>
            </div>

            <div style={{ marginTop: '24px', display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', background: viewMode === 'add' ? 'var(--navy)' : 'var(--amber)', borderColor: viewMode === 'add' ? 'var(--navy)' : 'var(--amber)' }}
                disabled={!formValid}
                onClick={handleSubmit}
              >
                {viewMode === 'add' ? <Plus size={14} /> : <Edit2 size={14} />}
                <span>{viewMode === 'add' ? 'บันทึกลูกค้าใหม่' : 'บันทึกการแก้ไข'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div>
          {filteredCustomers.length === 0 ? (
            <div className="glass-panel" style={{ textAlign: 'center', padding: '3rem 14px', color: 'var(--text-2)' }}>
              <Building2 size={32} style={{ color: 'var(--border-strong)', marginBottom: '0.5rem', opacity: 0.5 }} />
              <p>ไม่พบข้อมูลลูกค้า</p>
            </div>
          ) : (
            <div className="premium-glass-table table-responsive">
              <table className="premium-table">
                <thead>
                  <tr>
                    <th>รหัสลูกค้า</th>
                    <th>ชื่อบริษัท / ลูกค้า</th>
                    <th>แบรนด์</th>
                    <th>ผู้ติดต่อ</th>
                    <th>ข้อมูลการติดต่อ</th>
                    <th>เครดิตเทอม</th>
                    {isAdmin && <th style={{ textAlign: 'right' }}>จัดการ</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredCustomers.map(c => (
                    <tr
                      key={c.id}
                      className="premium-row"
                      style={{ cursor: 'pointer' }}
                      onClick={() => navigate(`/customers/${c.customerCode}`)}
                    >
                      <td><span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{c.customerCode}</span></td>
                      <td><strong>{c.name}</strong></td>
                      <td><span className="status-pill info">{c.brand || '-'}</span></td>
                      <td>{c.contactPerson || '-'}</td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
                          {c.phone && <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Phone size={12}/> {c.phone}</div>}
                          {c.email && <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Mail size={12}/> {c.email}</div>}
                        </div>
                      </td>
                      <td>{c.creditTerms || '-'}</td>
                      {isAdmin && (
                        <td align="right" onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                            <button className="action-btn edit" onClick={() => handleStartEdit(c)} title="แก้ไข">
                              <Edit2 size={16} />
                            </button>
                            <button className="action-btn delete" onClick={() => handleDelete(c.id, c.name)} title="ลบ">
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
