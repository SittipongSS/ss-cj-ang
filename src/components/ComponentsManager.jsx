import { useState, useMemo } from 'react';
import { useTracking } from '../context/TrackingContext';
import { useAuth } from '../context/AuthContext';
import { Search, Plus, Edit2, Trash2, Box, ArrowUpDown, Clock, X, Boxes } from 'lucide-react';
import ConfirmDialog from './ui/ConfirmDialog';
import StockAdjustmentModal from './StockAdjustmentModal';
import InventoryHistoryModal from './InventoryHistoryModal';
import { useConfirmDialog } from '../hooks/useConfirmDialog';

export default function ComponentsManager() {
  const { components, addComponent, editComponent, deleteComponent, productBom, products } = useTracking();
  const { isEditor, isAdmin } = useAuth();
  const { showConfirm, confirmDialogProps } = useConfirmDialog();

  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('code');
  const [sortOrder, setSortOrder] = useState('asc');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [selectedStockComponent, setSelectedStockComponent] = useState(null);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [selectedHistoryComponent, setSelectedHistoryComponent] = useState(null);
  
  // New state for PM usage detail modal
  const [isUsageModalOpen, setIsUsageModalOpen] = useState(false);
  const [selectedPmUsage, setSelectedPmUsage] = useState(null);

  // PM detail modal (กดที่แถวเพื่อดูรายละเอียดเต็ม)
  const [detailComponent, setDetailComponent] = useState(null);

  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    category: '',
    unit: '',
    cost_price: 0
  });

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const filteredData = useMemo(() => {
    return components
      .filter(c => 
        (c.code?.toLowerCase().includes(searchTerm.toLowerCase()) || '') ||
        (c.name?.toLowerCase().includes(searchTerm.toLowerCase()) || '') ||
        (c.category?.toLowerCase().includes(searchTerm.toLowerCase()) || '')
      )
      .sort((a, b) => {
        let valA = a[sortField] || '';
        let valB = b[sortField] || '';
        if (typeof valA === 'string') valA = valA.toLowerCase();
        if (typeof valB === 'string') valB = valB.toLowerCase();
        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      });
  }, [components, searchTerm, sortField, sortOrder]);

  const openModal = (item = null) => {
    if (item) {
      setEditingItem(item);
      setFormData({
        code: item.code || '',
        name: item.name || '',
        category: item.category || '',
        unit: item.unit || '',
        cost_price: item.cost_price || 0
      });
    } else {
      setEditingItem(null);
      setFormData({
        code: '',
        name: '',
        category: '',
        unit: 'kg',
        cost_price: 0
      });
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setTimeout(() => setEditingItem(null), 200); // Wait for animation
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.code || !formData.name) return;
    
    let success;
    if (editingItem) {
      success = await editComponent({ ...editingItem, ...formData });
    } else {
      success = await addComponent(formData);
    }

    if (success) {
      closeModal();
    }
  };

  const handleDelete = async (id, name) => {
    if (await showConfirm(
      'ยืนยันการลบ PM',
      `คุณต้องการลบ "${name}" ใช่หรือไม่?\n(คำเตือน: หาก PM นี้ถูกใช้ใน BOM อาจทำให้สูตรผลิตมีปัญหา)`
    )) {
      await deleteComponent(id);
    }
  };

  return (
    <div className="components-manager">
      <style>{`
        /* Header / search / table / row / badge styles are global (index.css).
           Only the modal styles unique to this page remain here. */
        @keyframes modalEnter { from { opacity: 0; transform: scale(0.95) translateY(20px); } to { opacity: 1; transform: scale(1) translateY(0); } }

        .premium-modal-backdrop {
          position: fixed; top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(0,0,0,0.4);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          z-index: 1000;
          display: flex; justify-content: center; align-items: center;
          animation: fadeIn 0.3s ease-out;
        }

        .premium-modal {
          background: var(--panel);
          width: 100%; max-width: 540px;
          border-radius: 20px;
          box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25);
          border: 1px solid var(--border);
          animation: modalEnter 0.4s cubic-bezier(0.16, 1, 0.3, 1);
          overflow: hidden;
        }
      `}</style>
      
      {confirmDialogProps && <ConfirmDialog {...confirmDialogProps} />}
      <StockAdjustmentModal isOpen={isStockModalOpen} onClose={() => setIsStockModalOpen(false)} component={selectedStockComponent} />
      
      <div className="premium-header">
        <div className="header-content">
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: 0, fontSize: '24px', fontWeight: 700, color: 'var(--text)' }}>
            <div style={{ background: 'var(--accent)', color: '#fff', padding: '10px', borderRadius: '12px', display: 'flex' }}>
              <Box size={22} />
            </div>
            คลัง PM (Packaging Material)
          </h1>
          <p style={{ margin: '8px 0 0 54px', color: 'var(--text-2)', fontSize: '14px' }}>
            จัดการรายการ PM (บรรจุภัณฑ์) ที่ใช้ในการผลิตแบบเรียลไทม์
          </p>
        </div>
        
        <div className="header-content" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div className="search-glass">
            <Search size={18} color="var(--text-3)" />
            <input 
              type="text" 
              placeholder="ค้นหารหัส, ชื่อ หรือหมวดหมู่..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          {isEditor && (
            <button 
              className="btn btn-primary" 
              onClick={() => openModal()}
              style={{ borderRadius: '12px', padding: '10px 20px', fontWeight: 600, display: 'flex', gap: '8px', boxShadow: '0 4px 12px color-mix(in srgb, var(--accent) 30%, transparent)' }}
            >
              <Plus size={18} /> เพิ่ม PM
            </button>
          )}
        </div>
      </div>

      <div className="premium-glass-table table-responsive">
        <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--panel-2)', borderBottom: '2px solid var(--border)' }}>
              <th onClick={() => handleSort('code')} style={{ cursor: 'pointer', padding: '16px 20px', color: 'var(--text-2)' }}>
                รหัส <ArrowUpDown size={12} style={{ opacity: sortField === 'code' ? 1 : 0.3 }} />
              </th>
              <th onClick={() => handleSort('name')} style={{ cursor: 'pointer', padding: '16px 20px', color: 'var(--text-2)' }}>
                ชื่อ PM <ArrowUpDown size={12} style={{ opacity: sortField === 'name' ? 1 : 0.3 }} />
              </th>
              <th onClick={() => handleSort('category')} style={{ cursor: 'pointer', padding: '16px 20px', color: 'var(--text-2)' }}>
                หมวดหมู่ <ArrowUpDown size={12} style={{ opacity: sortField === 'category' ? 1 : 0.3 }} />
              </th>
              <th style={{ padding: '16px 20px', color: 'var(--text-2)' }}>
                ใช้สำหรับ SKU
              </th>
              <th onClick={() => handleSort('currentStock')} style={{ cursor: 'pointer', padding: '16px 20px', color: 'var(--text-2)', textAlign: 'right' }}>
                สต๊อกคงเหลือ <ArrowUpDown size={12} style={{ opacity: sortField === 'currentStock' ? 1 : 0.3 }} />
              </th>
              <th onClick={() => handleSort('unit')} style={{ cursor: 'pointer', padding: '16px 20px', color: 'var(--text-2)' }}>
                หน่วย <ArrowUpDown size={12} style={{ opacity: sortField === 'unit' ? 1 : 0.3 }} />
              </th>
              <th onClick={() => handleSort('cost_price')} style={{ cursor: 'pointer', padding: '16px 20px', color: 'var(--text-2)', textAlign: 'right' }}>
                ต้นทุน <ArrowUpDown size={12} style={{ opacity: sortField === 'cost_price' ? 1 : 0.3 }} />
              </th>
              {isEditor && <th style={{ padding: '16px 20px', textAlign: 'right', color: 'var(--text-2)' }}>จัดการ</th>}
            </tr>
          </thead>
          <tbody>
            {filteredData.length > 0 ? (
              filteredData.map(c => (
                <tr key={c.id} className="premium-row" onClick={() => setDetailComponent(c)} style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }}>
                  <td style={{ padding: '16px 20px', fontWeight: 600, color: 'var(--text)' }}>{c.code}</td>
                  <td style={{ padding: '16px 20px', color: 'var(--text)' }}>{c.name}</td>
                  <td style={{ padding: '16px 20px' }}>
                    {c.category ? <span className="premium-badge">{c.category}</span> : <span style={{ color: 'var(--text-3)' }}>-</span>}
                  </td>
                  <td style={{ padding: '16px 20px', fontSize: '11px', color: 'var(--text-2)' }}>
                    {(() => {
                      const relatedBoms = (productBom || []).filter(b => b.componentId === c.id);
                      if (relatedBoms.length === 0) return <span style={{ color: 'var(--text-3)' }}>-</span>;
                      const uniqueSkus = [...new Set(relatedBoms.map(b => b.productSku))];
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setSelectedPmUsage({ pm: c, skus: uniqueSkus });
                            setIsUsageModalOpen(true);
                          }}
                          style={{
                            background: 'var(--panel-2)',
                            border: '1px solid var(--border)',
                            borderRadius: '8px',
                            padding: '6px 10px',
                            fontSize: '12px',
                            fontWeight: 600,
                            color: 'var(--accent)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.2s',
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.background = 'var(--accent)';
                            e.currentTarget.style.color = '#fff';
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.background = 'var(--panel-2)';
                            e.currentTarget.style.color = 'var(--accent)';
                          }}
                        >
                          <Search size={14} />
                          ดู {uniqueSkus.length} รายการ
                        </button>
                      );
                    })()}
                  </td>
                  <td style={{ padding: '16px 20px', textAlign: 'right', fontWeight: 600, color: (c.currentStock || 0) <= 0 ? 'var(--red)' : 'var(--green)' }}>
                    {Number(c.currentStock || 0).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                  <td style={{ padding: '16px 20px', color: 'var(--text-2)' }}>{c.unit || '-'}</td>
                  <td style={{ padding: '16px 20px', textAlign: 'right', fontWeight: 500, color: 'var(--text)' }}>
                    ฿ {Number(c.cost_price || 0).toLocaleString(undefined, {minimumFractionDigits: 2})}
                  </td>
                  {isEditor && (
                    <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedHistoryComponent(c); setIsHistoryModalOpen(true); }}
                          title="ประวัติการใช้ PM"
                          style={{ background: 'color-mix(in srgb, var(--violet) 10%, transparent)', border: 'none', color: 'var(--violet)', width: '32px', height: '32px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s, color 0.2s, transform 0.2s' }}
                          onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.1)'}
                          onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                        >
                          <Clock size={16} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedStockComponent(c); setIsStockModalOpen(true); }}
                          title="ปรับปรุงสต๊อก"
                          style={{ background: 'color-mix(in srgb, var(--amber) 10%, transparent)', border: 'none', color: 'var(--amber)', width: '32px', height: '32px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s, color 0.2s, transform 0.2s' }}
                          onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.1)'}
                          onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                        >
                          <ArrowUpDown size={16} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); openModal(c); }}
                          style={{ background: 'color-mix(in srgb, var(--blue) 10%, transparent)', border: 'none', color: 'var(--blue)', width: '32px', height: '32px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s, color 0.2s, transform 0.2s' }}
                          onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.1)'}
                          onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                        >
                          <Edit2 size={16} />
                        </button>
                        {isAdmin && (
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDelete(c.id, c.name); }}
                            style={{ background: 'color-mix(in srgb, var(--red) 10%, transparent)', border: 'none', color: 'var(--red)', width: '32px', height: '32px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s, color 0.2s, transform 0.2s' }}
                            onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.1)'}
                            onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={isEditor ? 7 : 6} style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-3)' }}>
                  <Box size={48} style={{ opacity: 0.2, margin: '0 auto 16px' }} />
                  <p style={{ fontSize: '16px' }}>ไม่พบข้อมูล PM</p>
                  <p style={{ fontSize: '13px', marginTop: '4px' }}>ลองค้นหาด้วยคำอื่น หรือเพิ่ม PM ใหม่</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="premium-modal-backdrop" onClick={closeModal}>
          <div className="premium-modal" onClick={e => e.stopPropagation()}>
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel-2)' }}>
              <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Box size={24} color="var(--accent)" />
                {editingItem ? 'แก้ไข PM' : 'เพิ่ม PM ใหม่'}
              </h2>
              <button onClick={closeModal} style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: '4px', borderRadius: '50%', display: 'flex' }} onMouseEnter={e => e.currentTarget.style.background = 'var(--border)'} onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            
            <form onSubmit={handleSave} style={{ padding: '32px' }}>
              <div style={{ display: 'grid', gap: '20px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, color: 'var(--text-2)' }}>รหัส PM (Code) <span style={{ color: 'var(--red)' }}>*</span></label>
                  <input 
                    type="text" 
                    style={{ width: '100%', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', fontSize: '14px', outline: 'none', transition: 'border 0.2s' }}
                    onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                    value={formData.code}
                    onChange={e => setFormData({...formData, code: e.target.value})}
                    required
                    placeholder="เช่น PM-001"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, color: 'var(--text-2)' }}>ชื่อ PM (Name) <span style={{ color: 'var(--red)' }}>*</span></label>
                  <input 
                    type="text" 
                    style={{ width: '100%', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', fontSize: '14px', outline: 'none', transition: 'border 0.2s' }}
                    onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                    value={formData.name}
                    onChange={e => setFormData({...formData, name: e.target.value})}
                    required
                    placeholder="เช่น น้ำหอมกลิ่นมะลิ"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, color: 'var(--text-2)' }}>หมวดหมู่ (Category)</label>
                  <input 
                    type="text" 
                    style={{ width: '100%', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', fontSize: '14px', outline: 'none', transition: 'border 0.2s' }}
                    onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                    value={formData.category}
                    onChange={e => setFormData({...formData, category: e.target.value})}
                    placeholder="เช่น เคมี, บรรจุภัณฑ์"
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, color: 'var(--text-2)' }}>หน่วยนับ (Unit)</label>
                    <input 
                      type="text" 
                      style={{ width: '100%', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', fontSize: '14px', outline: 'none', transition: 'border 0.2s' }}
                      onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                      onBlur={e => e.target.style.borderColor = 'var(--border)'}
                      value={formData.unit}
                      onChange={e => setFormData({...formData, unit: e.target.value})}
                      placeholder="เช่น kg, pcs, g"
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, color: 'var(--text-2)' }}>ต้นทุนโดยประมาณ (Cost)</label>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }}>฿</span>
                      <input 
                        type="number" 
                        style={{ width: '100%', padding: '12px 16px 12px 36px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', fontSize: '14px', outline: 'none', transition: 'border 0.2s' }}
                        onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                        onBlur={e => e.target.style.borderColor = 'var(--border)'}
                        value={formData.cost_price}
                        onChange={e => setFormData({...formData, cost_price: e.target.value})}
                        min="0"
                        step="0.01"
                      />
                    </div>
                  </div>
                </div>
              </div>
              
              <div style={{ marginTop: '32px', display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                <button 
                  type="button" 
                  onClick={closeModal}
                  style={{ padding: '12px 24px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--panel-2)', color: 'var(--text)', fontWeight: 600, cursor: 'pointer' }}
                >
                  ยกเลิก
                </button>
                <button 
                  type="submit"
                  style={{ padding: '12px 32px', borderRadius: '12px', border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 600, cursor: 'pointer', boxShadow: '0 4px 12px color-mix(in srgb, var(--accent) 30%, transparent)' }}
                >
                  บันทึกข้อมูล
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isUsageModalOpen && selectedPmUsage && (
        <div className="premium-modal-backdrop" onClick={() => setIsUsageModalOpen(false)}>
          <div className="premium-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px' }}>
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel-2)' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text)' }}>
                  <Box size={24} color="var(--accent)" />
                  รายการ SKU ที่ใช้ PM: <span style={{ fontFamily: 'monospace', color: 'var(--accent)' }}>{selectedPmUsage.pm.code}</span>
                </h2>
                <p style={{ margin: '6px 0 0 34px', fontSize: '13px', color: 'var(--text-2)' }}>
                  {selectedPmUsage.pm.name}
                </p>
              </div>
              <button 
                onClick={() => setIsUsageModalOpen(false)} 
                style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', transition: 'background 0.2s' }} 
                onMouseEnter={e => e.currentTarget.style.background = 'var(--border)'} 
                onMouseLeave={e => e.currentTarget.style.background = 'none'}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            
            <div style={{ padding: '24px 32px', maxHeight: '50vh', overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border)' }}>
                    <th style={{ padding: '12px 8px', textAlign: 'left', color: 'var(--text-2)' }}>รหัส SKU</th>
                    <th style={{ padding: '12px 8px', textAlign: 'left', color: 'var(--text-2)' }}>ชื่อสินค้า (Product)</th>
                    <th style={{ padding: '12px 8px', textAlign: 'right', color: 'var(--text-2)' }}>ปริมาณใช้ / หน่วย</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedPmUsage.skus.map(sku => {
                    const prod = (products || []).find(p => p.sku === sku);
                    const bomRecords = (productBom || []).filter(b => b.componentId === selectedPmUsage.pm.id && b.productSku === sku);
                    const totalQty = bomRecords.reduce((sum, b) => sum + Number(b.quantity || 0), 0);
                    
                    return (
                      <tr key={sku} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '14px 8px', fontWeight: 600, color: 'var(--text)' }}>
                          <span style={{ background: 'var(--bg)', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--border)' }}>
                            {sku}
                          </span>
                        </td>
                        <td style={{ padding: '14px 8px', color: 'var(--text)' }}>
                          {prod ? prod.name : <span style={{ color: 'var(--text-3)', fontStyle: 'italic' }}>ไม่พบข้อมูลสินค้า</span>}
                        </td>
                        <td style={{ padding: '14px 8px', textAlign: 'right', fontWeight: 500, color: 'var(--accent)' }}>
                          {totalQty.toLocaleString()} {selectedPmUsage.pm.unit || ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            
            <div style={{ padding: '20px 32px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', background: 'var(--panel-2)' }}>
              <button 
                onClick={() => setIsUsageModalOpen(false)} 
                style={{ padding: '10px 24px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--border)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--bg)'}
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== PM Detail Modal (กดที่แถวคลัง PM) ===== */}
      {detailComponent && (() => {
        const c = detailComponent;
        const relatedBoms = (productBom || []).filter(b => b.componentId === c.id);
        const skuList = [...new Set(relatedBoms.map(b => b.productSku))].map(sku => {
          const prod = (products || []).find(p => p.sku === sku);
          const qty = relatedBoms
            .filter(b => b.productSku === sku)
            .reduce((sum, b) => sum + Number(b.quantity || 0), 0);
          return { sku, name: prod?.name, qty };
        }).sort((a, b) => a.sku.localeCompare(b.sku));
        const stock = Number(c.currentStock || 0);
        const cost = Number(c.cost_price || 0);
        return (
          <div className="premium-modal-backdrop" onClick={() => setDetailComponent(null)}>
            <div className="premium-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '720px' }}>
              {/* Header */}
              <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', background: 'var(--panel-2)' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text)' }}>
                    <Box size={22} color="var(--accent)" />
                    <span style={{ fontFamily: 'monospace', color: 'var(--accent)' }}>{c.code}</span>
                  </h2>
                  <p style={{ margin: '6px 0 0 32px', fontSize: '14px', color: 'var(--text)', fontWeight: 600 }}>{c.name}</p>
                  {c.category && <span className="premium-badge" style={{ marginLeft: '32px', marginTop: '6px', display: 'inline-block' }}>{c.category}</span>}
                </div>
                <button
                  onClick={() => setDetailComponent(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', transition: 'background 0.2s' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--border)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                >
                  <X size={20} />
                </button>
              </div>

              <div style={{ padding: '24px 32px', maxHeight: '64vh', overflowY: 'auto' }}>
                {/* Info cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
                  <div style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px 16px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '4px' }}>สต๊อกคงเหลือ</div>
                    <div style={{ fontSize: '20px', fontWeight: 700, color: stock <= 0 ? 'var(--red)' : 'var(--green)' }}>
                      {stock.toLocaleString(undefined, { minimumFractionDigits: 2 })} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-3)' }}>{c.unit}</span>
                    </div>
                  </div>
                  <div style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px 16px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '4px' }}>ต้นทุน / หน่วย</div>
                    <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text)' }}>฿ {cost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                  </div>
                  <div style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px 16px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '4px' }}>มูลค่าสต๊อก</div>
                    <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text)' }}>฿ {(stock * cost).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                  </div>
                </div>

                {/* SKU usage */}
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Boxes size={16} color="var(--accent)" /> SKU ที่ใช้ PM นี้ ({skuList.length})
                </div>
                {skuList.length === 0 ? (
                  <div style={{ color: 'var(--text-3)', fontSize: '13px', padding: '12px 0' }}>ยังไม่มี SKU ใดใช้ PM นี้ใน BOM</div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--border)' }}>
                        <th style={{ padding: '10px 8px', textAlign: 'left', color: 'var(--text-2)' }}>รหัส SKU</th>
                        <th style={{ padding: '10px 8px', textAlign: 'left', color: 'var(--text-2)' }}>ชื่อสินค้า</th>
                        <th style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--text-2)' }}>ใช้ / ชิ้น</th>
                      </tr>
                    </thead>
                    <tbody>
                      {skuList.map(u => (
                        <tr key={u.sku} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '12px 8px', fontWeight: 600, color: 'var(--text)' }}>
                            <span style={{ background: 'var(--bg)', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--border)', fontFamily: 'monospace', fontSize: '12px' }}>{u.sku}</span>
                          </td>
                          <td style={{ padding: '12px 8px', color: 'var(--text)' }}>
                            {u.name || <span style={{ color: 'var(--text-3)', fontStyle: 'italic' }}>ไม่พบข้อมูลสินค้า</span>}
                          </td>
                          <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 600, color: 'var(--accent)' }}>{u.qty.toLocaleString()} {c.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Footer actions */}
              <div style={{ padding: '18px 32px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: 'var(--panel-2)', flexWrap: 'wrap' }}>
                <button
                  onClick={() => { setSelectedHistoryComponent(c); setIsHistoryModalOpen(true); setDetailComponent(null); }}
                  style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--border)', background: 'color-mix(in srgb, var(--violet) 10%, transparent)', color: 'var(--violet)', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Clock size={16} /> ประวัติการใช้
                </button>
                {isEditor && (
                  <>
                    <button
                      onClick={() => { setSelectedStockComponent(c); setIsStockModalOpen(true); setDetailComponent(null); }}
                      style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--border)', background: 'color-mix(in srgb, var(--amber) 10%, transparent)', color: 'var(--amber)', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <ArrowUpDown size={16} /> ปรับสต๊อก
                    </button>
                    <button
                      onClick={() => { openModal(c); setDetailComponent(null); }}
                      style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid var(--border)', background: 'color-mix(in srgb, var(--blue) 10%, transparent)', color: 'var(--blue)', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Edit2 size={16} /> แก้ไข
                    </button>
                  </>
                )}
                <button
                  onClick={() => setDetailComponent(null)}
                  style={{ padding: '10px 24px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 600, cursor: 'pointer' }}
                >
                  ปิด
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {isHistoryModalOpen && selectedHistoryComponent && (
        <InventoryHistoryModal
          component={selectedHistoryComponent} 
          onClose={() => { setIsHistoryModalOpen(false); setSelectedHistoryComponent(null); }} 
        />
      )}
    </div>
  );
}
