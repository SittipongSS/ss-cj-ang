import { useState, useMemo, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  Search,
  AlertCircle,
  Package,
  History,
  TrendingUp,
  FileCheck,
  Calendar,
  Plus,
  X,
  Upload,
  ChevronDown,
  Edit2,
  Trash2
} from 'lucide-react';

function MultiSelectDropdown({ options, selected, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);
  const toggle = (val) => onChange(selected.includes(val) ? selected.filter(v => v !== val) : [...selected, val]);
  const label = selected.length === 0 ? placeholder : selected.length === 1 ? selected[0] : `${selected.length} รายการ`;
  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button type="button" onClick={() => setOpen(o => !o)} className="premium-input"
        style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', width: '130px', justifyContent: 'space-between', background: selected.length > 0 ? 'color-mix(in oklab, var(--blue) 10%, var(--panel))' : undefined }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12.5px', color: selected.length > 0 ? 'var(--blue)' : 'var(--text-2)' }}>{label}</span>
        <ChevronDown size={12} style={{ flexShrink: 0, opacity: 0.5, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
      </button>
      {open && (
        <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 200, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.18)', minWidth: '160px', padding: '6px' }}>
          {options.map(opt => (
            <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', borderRadius: '6px', cursor: 'pointer', fontSize: '12.5px', background: selected.includes(opt) ? 'var(--blue-soft)' : 'none' }}>
              <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)} style={{ cursor: 'pointer', accentColor: 'var(--blue)' }} />
              <span style={{ color: selected.includes(opt) ? 'var(--blue)' : 'var(--text)' }}>{opt}</span>
            </label>
          ))}
          {selected.length > 0 && (
            <button type="button" className="btn-clear-filter" onClick={() => { onChange([]); setOpen(false); }}
              style={{ width: '100%', marginTop: '4px', justifyContent: 'center', borderTop: '1px solid var(--border)', borderRadius: '0 0 6px 6px' }}>
              <X size={12} /> ล้างตัวกรอง
            </button>
          )}
        </div>
      )}
    </div>
  );
}
import { useTracking } from '../context/TrackingContext';
import { useAuth } from '../context/AuthContext';
import BulkImporter from './BulkImporter';
import ConfirmDialog from './ui/ConfirmDialog';
import BomEditorModal from './BomEditorModal';
import { useConfirmDialog } from '../hooks/useConfirmDialog';

export default function ProductsManager({
  selectedSku: externalSelectedSku,
  setSelectedSku: externalSetSelectedSku,
  viewMode: externalViewMode,
  setViewMode: externalSetViewMode
} = {}) {
  const { products, forecasts, pos, productTypes, addProduct, editProduct, deleteProduct, importProducts, customers, components, productBom } = useTracking();
  const { isAdmin } = useAuth();
  const { showConfirm, confirmDialogProps } = useConfirmDialog();
  const [showImporter, setShowImporter] = useState(false);

  const productImportColumns = [
    { key: 'sku', label: 'SKU', required: true, width: '13%' },
    { key: 'name', label: 'Product Name', required: true, width: '24%' },
    { key: 'brand', label: 'Brand', required: false, width: '12%' },
    { key: 'category', label: 'Category', required: true, width: '13%' },
    { key: 'volume', label: 'Volume', required: true, width: '12%' },
    { key: 'unitsPerBox', label: 'ชิ้น/ลัง', type: 'number', required: false, width: '12%' },
    { key: 'price', label: 'Price', type: 'number', required: true, width: '14%' }
  ];

  const productCurrentRows = () => products.map(p => ({
    sku: p.sku,
    name: p.name,
    brand: p.brand || '',
    category: p.category,
    volume: p.volume,
    unitsPerBox: p.unitsPerBox || '',
    price: p.price
  }));

  const productDemoRows = [
    { sku: 'CNL-VAN-150', name: 'Vanilla Candle 150g', brand: 'Scent & Sense', category: 'อื่นๆ', volume: '150 g', unitsPerBox: 12, price: 280 },
    { sku: 'BDY-ROSE-200', name: 'Rose Body Mist 200ml', brand: 'Scent & Sense', category: 'BODY PERFUME', volume: '200 ml', unitsPerBox: 24, price: 350 }
  ];

  const handleProductImport = (rows, _extras, mode) => {
    const success = importProducts(rows, mode);
    if (success) setShowImporter(false);
  };

  const formatPrice = (val) =>
    val !== undefined && val !== null
      ? val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : '-';

  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('');
  const [sortDir, setSortDir] = useState('asc');
  const [filterCategories, setFilterCategories] = useState([]);
  const [filterBrands, setFilterBrands] = useState([]);
  const [localViewMode, setLocalViewMode] = useState('list'); // 'list', 'detail', or 'add'
  const [localSelectedSku, setLocalSelectedSku] = useState(null);
  const [activeTab, setActiveTab] = useState('general'); // 'general', 'bom', 'history'
  const [isBomEditorOpen, setIsBomEditorOpen] = useState(false);

  const viewMode = externalViewMode !== undefined ? externalViewMode : localViewMode;
  const setViewMode = externalSetViewMode !== undefined ? externalSetViewMode : setLocalViewMode;
  const selectedSku = externalSelectedSku !== undefined ? externalSelectedSku : localSelectedSku;
  const setSelectedSku = externalSetSelectedSku !== undefined ? externalSetSelectedSku : setLocalSelectedSku;

  const { sku } = useParams();
  useEffect(() => {
    if (sku) {
      setLocalSelectedSku(sku);
      setLocalViewMode('detail');
      setActiveTab('general');
    } else {
      setLocalSelectedSku(null);
      // Only reset to list if it's not in 'add' or 'edit' mode to avoid interrupting user forms
      setLocalViewMode(prev => (prev === 'add' || prev === 'edit') ? prev : 'list');
    }
  }, [sku]);

  const [form, setForm] = useState({ sku: '', name: '', brand: '', category: '', volume: '', price: '', formulaName: '', customerId: '' });
  const formValid = form.sku.trim() && form.name.trim() && form.category.trim() && form.volume.trim() && parseFloat(form.price) > 0;

  // SKU format: FG-AAA-BB-CCC-DDDD (AAA = รหัสลูกค้า, BB-CCC = หมวดสินค้า)
  const parseSku = (sku) => {
    const parts = sku.trim().split('-');
    if (parts.length < 5) return null;
    return { customerCode: parts[1], mainCategoryCode: parts[2], typeCode: parts[3] };
  };

  const detectCategoryFromSku = (sku) => {
    const parsed = parseSku(sku);
    if (!parsed) return '';
    const match = productTypes.find(
      pt => pt.main_category_code === parsed.mainCategoryCode && pt.type_code === parsed.typeCode
    );
    return match ? match.name : '';
  };

  // ดึงลูกค้าจาก SKU: AAA (parts[1]) → customer code "AR-AAA"
  const detectCustomerFromSku = (sku) => {
    const parsed = parseSku(sku);
    if (!parsed || !parsed.customerCode) return null;
    const code = `AR-${parsed.customerCode}`;
    return customers.find(c => c.customerCode === code) || null;
  };

  const handleSkuChange = (sku) => {
    const detected = detectCategoryFromSku(sku);
    const customer = detectCustomerFromSku(sku);
    setForm(prev => ({
      ...prev,
      sku,
      category: detected || prev.category,
      customerId: customer ? customer.id : prev.customerId,
      brand: customer && customer.brand ? customer.brand : prev.brand,
    }));
  };

  const nameCount = productTypes.reduce((acc, pt) => { acc[pt.name] = (acc[pt.name] || 0) + 1; return acc; }, {});
  const CATEGORY_OPTIONS = productTypes.map(pt => ({
    id: pt.id,
    value: pt.name,
    label: nameCount[pt.name] > 1 ? `${pt.main_category_name} • ${pt.name}` : pt.name,
  }));

  const handleAddSubmit = () => {
    if (!formValid) return;
    const ok = addProduct(form);
    if (ok) {
      setForm({ sku: '', name: '', brand: '', category: '', volume: '', price: '', formulaName: '', customerId: '' });
      setViewMode('list');
    }
  };

  const [editForm, setEditForm] = useState({ sku: '', name: '', brand: '', category: '', volume: '', price: '', formulaName: '', customerId: '' });
  const editFormValid = editForm.name.trim() && editForm.category.trim() && editForm.volume.trim() && parseFloat(editForm.price) > 0;

  const handleStartEdit = (prod) => {
    setEditForm({
      sku: prod.sku,
      name: prod.name,
      brand: prod.brand || '',
      category: prod.category || '',
      volume: prod.volume || '',
      price: prod.price.toString(),
      formulaName: prod.formulaName || '',
      customerId: prod.customerId || ''
    });
    setViewMode('edit');
  };

  const handleEditSubmit = () => {
    if (!editFormValid) return;
    const ok = editProduct(editForm.sku, editForm);
    if (ok) {
      setViewMode('detail');
    }
  };

  const handleDelete = async (sku) => {
    const confirmed = await showConfirm(
      'ยืนยันการลบสินค้า',
      `แน่ใจหรือไม่ว่าต้องการลบสินค้า ${sku}? ข้อมูล Forecast และ PO ทั้งหมดของสินค้านี้จะถูกลบไปด้วย`
    );
    if (!confirmed) return;
    deleteProduct(sku);
    setSelectedSku(null);
    setViewMode('list');
  };

  // Aggregate stats per product
  const productStats = useMemo(() => {
    const map = {};
    products.forEach((p) => {
      const productFcs = forecasts.filter((f) => f.productSku === p.sku);
      const productPos = pos.filter((po) => po.productSku === p.sku);
      const totalFcQty = productFcs.reduce((sum, f) => sum + f.quantity, 0);
      const totalPoQty = productPos.reduce((sum, po) => sum + po.quantity, 0);
      const totalPoValue = productPos.reduce((sum, po) => sum + po.quantity * po.pricePerUnit, 0);

      map[p.sku] = {
        ...p,
        fcCount: productFcs.length,
        poCount: productPos.length,
        totalFcQty,
        totalPoQty,
        totalPoValue,
        totalFcValue: totalFcQty * p.price
      };
    });
    return map;
  }, [products, forecasts, pos]);

  const uniqueCategories = useMemo(() => [...new Set(products.map(p => p.category).filter(Boolean))].sort(), [products]);
  const uniqueBrands = useMemo(() => [...new Set(products.map(p => p.brand).filter(Boolean))].sort(), [products]);

  const handleSort = (field) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('asc'); }
  };
  const sortIcon = (field) => sortField === field
    ? <span style={{ marginLeft: '3px', fontSize: '10px', color: 'var(--accent)' }}>{sortDir === 'asc' ? '↑' : '↓'}</span>
    : <span style={{ marginLeft: '3px', fontSize: '10px', opacity: 0.25 }}>↕</span>;

  const filteredProducts = useMemo(() => {
    let list = products.filter((p) => {
      const term = searchTerm.toLowerCase();
      const matchSearch = p.sku.toLowerCase().includes(term) || p.name.toLowerCase().includes(term) ||
        (p.brand && p.brand.toLowerCase().includes(term)) || (p.category && p.category.toLowerCase().includes(term));
      const matchCat = filterCategories.length === 0 || filterCategories.includes(p.category);
      const matchBrand = filterBrands.length === 0 || filterBrands.includes(p.brand);
      return matchSearch && matchCat && matchBrand;
    });
    if (sortField) {
      list = [...list].sort((a, b) => {
        let va, vb;
        if (sortField === 'sku') { va = a.sku; vb = b.sku; }
        else if (sortField === 'name') { va = a.name; vb = b.name; }
        else if (sortField === 'category') { va = a.category || ''; vb = b.category || ''; }
        else if (sortField === 'price') { va = a.price; vb = b.price; }
        else if (sortField === 'totalPoValue') { va = productStats[a.sku]?.totalPoValue ?? 0; vb = productStats[b.sku]?.totalPoValue ?? 0; }
        else if (sortField === 'fcCount') { va = productStats[a.sku]?.fcCount ?? 0; vb = productStats[b.sku]?.fcCount ?? 0; }
        else if (sortField === 'poCount') { va = productStats[a.sku]?.poCount ?? 0; vb = productStats[b.sku]?.poCount ?? 0; }
        if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
        return sortDir === 'asc' ? va - vb : vb - va;
      });
    }
    return list;
  }, [products, searchTerm, filterCategories, filterBrands, sortField, sortDir, productStats]);

  // Build activity timeline for a SKU (Forecast history + PO entries)
  const buildActivityLog = (sku) => {
    const entries = [];

    // Forecast history entries
    forecasts
      .filter((f) => f.productSku === sku)
      .forEach((fc) => {
        if (fc.history && fc.history.length > 0) {
          fc.history.forEach((hist) => {
            const isShift = hist.effectiveMonth && hist.effectiveMonth !== fc.month;
            entries.push({
              type: isShift ? 'fc-shift' : (hist.version === 1 ? 'fc-create' : 'fc-update'),
              date: hist.updatedAt,
              version: hist.version,
              month: fc.month,
              quantity: hist.quantity,
              effectiveMonth: hist.effectiveMonth,
              shiftNote: hist.shiftNote,
              note: hist.note,
              fcId: fc.id
            });
          });
        }
      });

    // PO entries (using orderDate as event date)
    pos
      .filter((po) => po.productSku === sku)
      .forEach((po) => {
        entries.push({
          type: 'po',
          date: po.orderDate + 'T08:00:00Z',
          poNumber: po.poNumber,
          quantity: po.quantity,
          pricePerUnit: po.pricePerUnit,
          totalValue: po.quantity * po.pricePerUnit,
          deliveryDate: po.deliveryDate,
          deliveryMonth: po.deliveryMonth,
          poId: po.id
        });
      });

    entries.sort((a, b) => new Date(b.date) - new Date(a.date));
    return entries;
  };

  const formatMonth = (ym) => {
    const dt = new Date(ym + '-02');
    return `${dt.toLocaleDateString('th-TH', { month: 'long' })} ${dt.getFullYear()}`;
  };

  const formatDateTime = (iso) => {
    if (!iso) return '-';
    const date = new Date(iso);
    if (isNaN(date.getTime())) return iso;
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    const hr = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${d}/${m}/${y} ${hr}:${min} น.`;
  };

  const formatDate = (iso) => {
    if (!iso) return '-';
    const date = new Date(iso);
    if (isNaN(date.getTime())) return iso;
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
  };

  return (
    <div>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><Package size={22} /></span> ข้อมูลสินค้า (Products)</h1>
          <p>Master Product Catalog</p>
        </div>
        {viewMode === 'list' && (
          <div className="header-content" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="search-glass">
              <Search size={18} color="var(--text-3)" />
              <input
                type="text"
                placeholder="ค้นหารหัสสินค้า ชื่อ แบรนด์ หรือหมวด..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            {isAdmin && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ borderRadius: '12px', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--green)', borderColor: 'var(--green)' }}
                  onClick={() => setShowImporter(true)}
                >
                  <Upload size={16} />
                  <span>นำเข้าข้อมูลเป็นชุด</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ borderRadius: '12px', padding: '10px 16px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}
                  onClick={() => setViewMode('add')}
                >
                  <Plus size={18} />
                  <span>เพิ่มสินค้าใหม่</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {viewMode === 'list' && (
        <BulkImporter
          open={showImporter}
          onClose={() => setShowImporter(false)}
          title="นำเข้า / อัปเดตข้อมูลสินค้าเป็นชุด"
          description="กรอกข้อมูลในตาราง หรือดาวน์โหลด Template Excel (.xlsx) ที่มีข้อมูลสินค้าล่าสุดในระบบไปแก้ไข แล้วอัปโหลดกลับเข้ามา"
          sheetName="Products"
          fileName="products_template.xlsx"
          columns={productImportColumns}
          currentRows={productCurrentRows()}
          demoRows={productDemoRows}
          instructions={[
            'กรอกข้อมูลในชีต "Products"',
            'SKU ใช้เป็นคีย์หลัก ถ้าซ้ำจะอัปเดตทับ (Upsert) ไม่ลบของเก่า',
            'หมวดสินค้าแนะนำ: BODY PERFUME, PERFUME LOTION, อื่นๆ'
          ]}
          onImport={handleProductImport}
          glowClass="glow-emerald"
        />
      )}

      {viewMode === 'list' && (
        <div style={{ padding: '0 4px', marginBottom: '20px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <MultiSelectDropdown options={uniqueCategories} selected={filterCategories} onChange={setFilterCategories} placeholder="หมวดสินค้า" />
          <MultiSelectDropdown options={uniqueBrands} selected={filterBrands} onChange={setFilterBrands} placeholder="แบรนด์" />
          {(filterCategories.length > 0 || filterBrands.length > 0 || sortField) && (
            <button type="button" className="btn-clear-filter"
              onClick={() => { setFilterCategories([]); setFilterBrands([]); setSortField(''); setSortDir('asc'); }}>
              <X size={12} /> ล้างตัวกรอง
            </button>
          )}
          <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--text-2)' }}>
            {filteredProducts.length} รายการ
          </span>
        </div>
      )}

      <div className="glass-panel" style={{ padding: '20px' }}>
        {viewMode === 'edit' ? (
          <div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => setViewMode('detail')}
            >
              <X size={14} />
              <span>ยกเลิกการแก้ไข</span>
            </button>

            <div className="glass-panel" style={{ padding: '20px', marginBottom: '20px', background: 'var(--panel-2)' }}>
              <span className="status-pill warning" style={{ marginBottom: '8px' }}>แก้ไขข้อมูลสินค้า</span>
              <h2 style={{ fontSize: '18px', margin: '4px 0 16px' }}>แก้ไขข้อมูล {editForm.sku}</h2>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-3)', display: 'block', marginBottom: '4px' }}>รหัสสินค้า (SKU) - แก้ไขไม่ได้</label>
                  <input
                    type="text"
                    className="premium-input"
                    style={{ width: '100%', opacity: 0.6, cursor: 'not-allowed' }}
                    value={editForm.sku}
                    disabled
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>รายละเอียดสินค้า *</label>
                  <input
                    type="text"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น Vanilla Scented Candle 150g"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>แบรนด์</label>
                  <input
                    type="text"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น Scent & Sense"
                    value={editForm.brand}
                    onChange={(e) => setEditForm({ ...editForm, brand: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>หมวดสินค้า *</label>
                  <select
                    className="premium-input"
                    style={{ width: '100%' }}
                    value={editForm.category}
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                  >
                    <option value="">— เลือกหมวดสินค้า —</option>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.value}>{opt.label}</option>
                    ))}
                    {editForm.category && !CATEGORY_OPTIONS.some(o => o.value === editForm.category) && (
                      <option value={editForm.category}>{editForm.category}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ปริมาตร *</label>
                  <input
                    type="text"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น 150 g หรือ 200 ml"
                    value={editForm.volume}
                    onChange={(e) => setEditForm({ ...editForm, volume: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ชิ้น/ลัง (Units per Box)</label>
                  <input
                    type="number"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น 144, 60, 24"
                    min="1"
                    value={editForm.unitsPerBox || ''}
                    onChange={(e) => setEditForm({ ...editForm, unitsPerBox: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ราคาต่อหน่วย (บาท) *</label>
                  <input
                    type="number"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="0"
                    min="0"
                    value={editForm.price}
                    onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ชื่อสูตร (RD Formula)</label>
                  <input
                    type="text"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น B-2051"
                    value={editForm.formulaName}
                    onChange={(e) => setEditForm({ ...editForm, formulaName: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ลูกค้า (ผูกกับ Customer)</label>
                  <select
                    className="premium-input"
                    style={{ width: '100%' }}
                    value={editForm.customerId || ''}
                    onChange={(e) => setEditForm({ ...editForm, customerId: e.target.value })}
                  >
                    <option value="">— ไม่ระบุ —</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.customerCode ? `${c.customerCode} - ` : ''}{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--amber)', borderColor: 'var(--amber)' }}
                  disabled={!editFormValid}
                  onClick={handleEditSubmit}
                >
                  <span>บันทึกการแก้ไข</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setViewMode('detail')}
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          </div>
        ) : viewMode === 'add' ? (
          <div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => setViewMode('list')}
            >
              <X size={14} />
              <span>ยกเลิก</span>
            </button>

            <div className="glass-panel" style={{ padding: '20px', marginBottom: '20px', background: 'var(--panel-2)' }}>
              <span className="status-pill success" style={{ marginBottom: '8px' }}>เพิ่มสินค้าใหม่</span>
              <h2 style={{ fontSize: '18px', margin: '4px 0 16px' }}>กรอกข้อมูลสินค้า</h2>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>
                    รหัสสินค้า (SKU) *
                    {productTypes.length > 0 && (
                      <span style={{ fontSize: '10px', color: 'var(--text-3)', fontWeight: 400, marginLeft: '6px' }}>
                        (หมวดสินค้า ลูกค้า และแบรนด์ จะถูกเติมอัตโนมัติจาก SKU)
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น FG-109-01-002-1075"
                    value={form.sku}
                    onChange={(e) => handleSkuChange(e.target.value.toUpperCase())}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>รายละเอียดสินค้า *</label>
                  <input
                    type="text"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น Vanilla Scented Candle 150g"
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
                    placeholder="เช่น Scent & Sense"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>หมวดสินค้า *</label>
                  <select
                    className="premium-input"
                    style={{ width: '100%' }}
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    <option value="">— เลือกหมวดสินค้า —</option>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.value}>{opt.label}</option>
                    ))}
                    {/* Show current value even if not in list (e.g. legacy data) */}
                    {form.category && !CATEGORY_OPTIONS.some(o => o.value === form.category) && (
                      <option value={form.category}>{form.category}</option>
                    )}
                  </select>
                  {productTypes.length === 0 && (
                    <p style={{ fontSize: '10px', color: 'var(--text-3)', margin: '4px 0 0' }}>
                      ⚠️ ยังไม่มีข้อมูลประเภทสินค้าใน database — กรุณาสร้าง table <code>product_types</code> ก่อน
                    </p>
                  )}
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ปริมาตร *</label>
                  <input
                    type="text"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น 150 g หรือ 200 ml"
                    value={form.volume}
                    onChange={(e) => setForm({ ...form, volume: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ชิ้น/ลัง (Units per Box)</label>
                  <input
                    type="number"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น 144, 60, 24"
                    min="1"
                    value={form.unitsPerBox || ''}
                    onChange={(e) => setForm({ ...form, unitsPerBox: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ราคาต่อหน่วย (บาท) *</label>
                  <input
                    type="number"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="0"
                    min="0"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ชื่อสูตร (RD Formula)</label>
                  <input
                    type="text"
                    className="premium-input"
                    style={{ width: '100%' }}
                    placeholder="เช่น B-2051"
                    value={form.formulaName}
                    onChange={(e) => setForm({ ...form, formulaName: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--text-2)', display: 'block', marginBottom: '4px' }}>ลูกค้า (ผูกกับ Customer)</label>
                  <select
                    className="premium-input"
                    style={{ width: '100%' }}
                    value={form.customerId || ''}
                    onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                  >
                    <option value="">— ไม่ระบุ —</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.customerCode ? `${c.customerCode} - ` : ''}{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  disabled={!formValid}
                  onClick={handleAddSubmit}
                >
                  <Plus size={14} />
                  <span>บันทึกสินค้าใหม่</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => { setForm({ sku: '', name: '', brand: '', category: '', volume: '', price: '' }); setViewMode('list'); }}
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          </div>
        ) : viewMode === 'list' ? (
          filteredProducts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 14px', color: 'var(--text-2)' }}>
              <AlertCircle size={32} style={{ color: 'var(--amber)', marginBottom: '0.5rem' }} />
              <p>ไม่พบสินค้าตามเงื่อนไขการค้นหา</p>
            </div>
          ) : (
            /* ======================== TABLE VIEW ======================== */
            <div>
              <div style={{ marginBottom: '14px', fontSize: '13.5px', color: 'var(--text-2)' }}>
                พบทั้งหมด <strong>{filteredProducts.length}</strong> รายการสินค้า
              </div>
              <div className="premium-glass-table table-responsive">
                <table className="premium-table">
                  <thead>
                    <tr>
                      <th onClick={() => handleSort('sku')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>รหัสสินค้า{sortIcon('sku')}</th>
                      <th onClick={() => handleSort('name')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>รายละเอียดสินค้า{sortIcon('name')}</th>
                      <th onClick={() => handleSort('customerId')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>ลูกค้า{sortIcon('customerId')}</th>
                      <th onClick={() => handleSort('formulaName')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>ชื่อสูตร{sortIcon('formulaName')}</th>
                      <th>แบรนด์</th>
                      <th onClick={() => handleSort('category')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>หมวดสินค้า{sortIcon('category')}</th>
                      <th>ปริมาตร</th>
                      <th style={{ textAlign: 'center' }}>ชิ้น/ลัง</th>
                      <th style={{ textAlign: 'right', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => handleSort('price')}>ราคาต่อหน่วย{sortIcon('price')}</th>
                      <th style={{ textAlign: 'center', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => handleSort('fcCount')}>Forecast{sortIcon('fcCount')}</th>
                      <th style={{ textAlign: 'center', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => handleSort('poCount')}>PO{sortIcon('poCount')}</th>
                      <th style={{ textAlign: 'right', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => handleSort('totalPoValue')}>มูลค่า PO รวม{sortIcon('totalPoValue')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProducts.map((p) => {
                      const stat = productStats[p.sku];
                      return (
                        <tr key={p.sku} onClick={() => { setSelectedSku(p.sku); setViewMode('detail'); }} className="clickable-row premium-row">
                          <td>
                            <span style={{ fontFamily: 'monospace', fontWeight: 'bold', fontSize: '13px' }}>{p.sku}</span>
                          </td>
                          <td><strong>{p.name}</strong></td>
                          <td><span style={{ fontSize: '12px', color: 'var(--accent)' }}>{p.customerId ? (customers.find(c => c.id === p.customerId)?.name || '-') : '-'}</span></td>
                          <td><span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{p.formulaName || '-'}</span></td>
                          <td><span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{p.brand || '-'}</span></td>
                          <td><span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{p.category}</span></td>
                          <td><span style={{ fontSize: '12px' }}>{p.volume}</span></td>
                          <td align="center"><span style={{ fontSize: '12.5px' }}>{p.unitsPerBox || '-'}</span></td>
                          <td align="right"><span style={{ fontSize: '12.5px' }}>{formatPrice(p.price)}</span></td>
                          <td align="center">
                            <span className="status-pill info" style={{ fontWeight: '600' }}>{stat.fcCount} รายการ</span>
                          </td>
                          <td align="center">
                            <span className="status-pill success" style={{ fontWeight: '600' }}>{stat.poCount} รายการ</span>
                          </td>
                          <td align="right">
                            <span style={{ color: 'var(--amber)', fontWeight: 'bold' }}>{formatPrice(stat.totalPoValue)}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : (
          (() => {
            const prod = products.find((p) => p.sku === selectedSku);
            const stat = productStats[selectedSku];
            const activity = buildActivityLog(selectedSku);

            if (!prod) {
              return <p>ไม่พบสินค้า</p>;
            }

            return (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                    onClick={() => setViewMode('list')}
                  >
                    <span>&larr; ย้อนกลับไปรายการสินค้า</span>
                  </button>
                  {isAdmin && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="action-btn edit"
                        title="แก้ไขข้อมูลสินค้า"
                        onClick={() => handleStartEdit(prod)}
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        type="button"
                        className="action-btn delete"
                        title="ลบสินค้า"
                        onClick={() => handleDelete(prod.sku)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Tabs Menu */}
                <div style={{ display: 'flex', gap: '16px', marginBottom: '20px', borderBottom: '1px solid var(--border)', paddingBottom: '0' }}>
                  {['general', 'bom', 'history'].map(tab => (
                    <button
                      key={tab}
                      type="button"
                      style={{
                        background: 'none', border: 'none', padding: '10px 16px', fontSize: '13px', fontWeight: 'bold', cursor: 'pointer',
                        color: activeTab === tab ? 'var(--accent)' : 'var(--text-2)',
                        borderBottom: activeTab === tab ? '2px solid var(--accent)' : '2px solid transparent',
                        transition: 'color 0.2s, border-color 0.2s'
                      }}
                      onClick={() => setActiveTab(tab)}
                    >
                      {tab === 'general' ? 'ข้อมูลทั่วไป (General)' : tab === 'bom' ? 'สูตรและส่วนประกอบ (BOM)' : 'ประวัติกิจกรรม (History)'}
                    </button>
                  ))}
                </div>

                {/* Tab: General Info */}
                {activeTab === 'general' && (
                  <div className="glass-panel" style={{ padding: '20px', marginBottom: '24px', background: 'var(--panel-2)' }}>
                    <span className="status-pill warning" style={{ marginBottom: '8px' }}>Product Master</span>
                    <h2 style={{ fontSize: '18px', margin: '4px 0' }}>{prod.name}</h2>
                    <p style={{ fontSize: '12px', color: 'var(--text-2)', fontFamily: 'monospace', margin: '0' }}>SKU: {prod.sku}</p>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '16px', marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
                      <div>
                        <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>ลูกค้า (Customer)</span>
                        <h4 style={{ fontSize: '13px', color: 'var(--text)', margin: '4px 0' }}>
                          {prod.customerId ? (customers.find(c => c.id === prod.customerId)?.name || '-') : '-'}
                        </h4>
                      </div>
                      <div>
                        <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>แบรนด์</span>
                        <h4 style={{ fontSize: '13px', color: 'var(--text)', margin: '4px 0' }}>{prod.brand || '-'}</h4>
                      </div>
                      <div>
                        <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>หมวดสินค้า</span>
                        <h4 style={{ fontSize: '13px', color: 'var(--text)', margin: '4px 0' }}>{prod.category}</h4>
                      </div>
                      <div>
                        <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>ปริมาตร</span>
                        <h4 style={{ fontSize: '13px', color: 'var(--text)', margin: '4px 0' }}>{prod.volume}</h4>
                      </div>
                      <div>
                        <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>ราคาต่อหน่วย</span>
                        <h4 style={{ fontSize: '14px', color: 'var(--accent)', margin: '4px 0' }}>{formatPrice(prod.price)}</h4>
                      </div>
                      <div>
                        <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>ยอด Forecast รวม</span>
                        <h4 style={{ fontSize: '14px', color: 'var(--text)', margin: '4px 0' }}>{stat.totalFcQty.toLocaleString()}<small className="unit-text">ชิ้น</small></h4>
                      </div>
                      <div>
                        <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>ยอด PO รวม</span>
                        <h4 style={{ fontSize: '14px', color: 'var(--green)', margin: '4px 0' }}>{stat.totalPoQty.toLocaleString()}<small className="unit-text">ชิ้น</small></h4>
                      </div>
                      <div>
                        <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>มูลค่า PO รวม</span>
                        <h4 style={{ fontSize: '14px', color: 'var(--amber)', margin: '4px 0' }}>{formatPrice(stat.totalPoValue)}</h4>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab: Formula & BOM */}
                {activeTab === 'bom' && (
                  <div className="glass-panel" style={{ padding: '20px', marginBottom: '24px', background: 'var(--panel-2)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                      <h3 style={{ fontSize: '15px' }}>สูตรการผลิต (RD Formula)</h3>
                      {isAdmin && (
                        <button type="button" className="btn btn-secondary" style={{ fontSize: '11px', padding: '4px 8px' }} onClick={() => handleStartEdit(prod)}>
                          แก้ไขสูตร
                        </button>
                      )}
                    </div>
                    <div style={{ marginBottom: '24px', padding: '16px', background: 'color-mix(in oklab, var(--accent) 5%, transparent)', borderRadius: '8px', border: '1px dashed var(--accent)' }}>
                      <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>รหัสสูตร (Formula Name):</span>
                      <h4 style={{ fontSize: '18px', color: 'var(--accent)', margin: '4px 0' }}>{prod.formulaName || <span style={{ opacity: 0.5, fontStyle: 'italic' }}>ยังไม่ได้ระบุชื่อสูตร</span>}</h4>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                      <h3 style={{ fontSize: '15px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Package size={16} /> ส่วนประกอบ (Bill of Materials)
                      </h3>
                      {isAdmin && (
                        <button type="button" className="btn btn-secondary" style={{ fontSize: '11px', padding: '4px 8px' }} onClick={() => setIsBomEditorOpen(true)}>
                          <Plus size={12} style={{ display: 'inline' }} /> จัดการ BOM
                        </button>
                      )}
                    </div>
                    
                    <div style={{ border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
                      <table className="premium-table" style={{ margin: 0 }}>
                        <thead>
                          <tr>
                            <th style={{ width: '15%' }}>รหัส PM</th>
                            <th style={{ width: '40%' }}>ชื่อ PM</th>
                            <th style={{ width: '15%' }}>หมวดหมู่</th>
                            <th style={{ width: '15%', textAlign: 'right' }}>จำนวนที่ใช้/ชิ้น</th>
                            <th style={{ width: '15%' }}>หน่วย</th>
                          </tr>
                        </thead>
                        <tbody>
                          {productBom.filter(b => b.productSku === prod.sku).length === 0 ? (
                            <tr>
                              <td colSpan="5" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-3)' }}>
                                <Package size={24} style={{ opacity: 0.3, marginBottom: '8px' }} /><br />
                                ยังไม่มีข้อมูลส่วนประกอบในระบบ
                              </td>
                            </tr>
                          ) : (
                            productBom.filter(b => b.productSku === prod.sku).map(bom => {
                              const comp = components.find(c => c.id === bom.componentId);
                              if (!comp) return null;
                              return (
                                <tr key={bom.id}>
                                  <td style={{ fontFamily: 'monospace', color: 'var(--text-2)' }}>{comp.code}</td>
                                  <td style={{ fontWeight: '500' }}>{comp.name}</td>
                                  <td><span className="status-pill">{comp.category || 'ทั่วไป'}</span></td>
                                  <td style={{ textAlign: 'right', fontWeight: 'bold', color: 'var(--accent)' }}>{bom.quantity}</td>
                                  <td><span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{comp.unit}</span></td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Tab: Activity History */}
                {activeTab === 'history' && (
                  <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '16px', background: 'var(--panel)' }}>
                    <h3 style={{ fontSize: '14.5px', marginBottom: '14px', borderBottom: '1px solid var(--border)', paddingBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <History size={15} style={{ color: 'var(--accent)' }} />
                      <span>ประวัติกิจกรรมของสินค้า (Activity Log)</span>
                      <span className="status-pill info" style={{ marginLeft: 'auto', fontSize: '10px' }}>{activity.length} กิจกรรม</span>
                    </h3>

                    {activity.length === 0 ? (
                      <p style={{ fontSize: '12px', color: 'var(--text-2)', fontStyle: 'italic', textAlign: 'center', padding: '20px' }}>
                        ยังไม่มีประวัติกิจกรรมสำหรับสินค้านี้
                      </p>
                    ) : (
                      <div className="history-timeline" style={{ paddingLeft: '14px', marginTop: '16px' }}>
                        {activity.map((entry, idx) => {
                          let dotColor = 'var(--accent)';
                          let badge = null;
                          let title = '';
                          let body = null;

                          if (entry.type === 'po') {
                            dotColor = 'var(--green)';
                            badge = <span className="status-pill success" style={{ padding: '0.2rem 0.5rem', fontSize: '10px' }}><FileCheck size={10} /> PO</span>;
                            title = `รับใบสั่งซื้อ ${entry.poNumber}`;
                            body = (
                              <div style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>
                                จำนวน <strong style={{ color: 'var(--text)' }}>{entry.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small></strong>
                                {' • '}ราคา <strong style={{ color: 'var(--amber)' }}>{formatPrice(entry.totalValue)}</strong>
                                {' • '}กำหนดส่ง <strong>{formatDate(entry.deliveryDate)}</strong>
                                {' • '}รอบเดือน {formatMonth(entry.deliveryMonth)}
                              </div>
                            );
                          } else if (entry.type === 'fc-create') {
                            dotColor = 'var(--accent)';
                            badge = <span className="status-pill success" style={{ padding: '0.2rem 0.5rem', fontSize: '10px' }}><TrendingUp size={10} /> สร้าง FC</span>;
                            title = `สร้าง Forecast ใหม่สำหรับ ${formatMonth(entry.month)}`;
                            body = (
                              <div style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>
                                จำนวน <strong style={{ color: 'var(--text)' }}>{entry.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small></strong>
                                {' • '}เวอร์ชัน V{entry.version}
                              </div>
                            );
                          } else if (entry.type === 'fc-update') {
                            dotColor = 'var(--amber)';
                            badge = <span className="status-pill warning" style={{ padding: '0.2rem 0.5rem', fontSize: '10px' }}><TrendingUp size={10} /> อัปเดต FC</span>;
                            title = `อัปเดต Forecast สำหรับ ${formatMonth(entry.month)} → V${entry.version}`;
                            body = (
                              <div style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>
                                ยอดใหม่ <strong style={{ color: 'var(--text)' }}>{entry.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small></strong>
                                {entry.note && <div style={{ fontSize: '10.5px', fontStyle: 'italic', marginTop: '2px' }}>หมายเหตุ: {entry.note}</div>}
                              </div>
                            );
                          } else if (entry.type === 'fc-shift') {
                            dotColor = 'var(--blue, #3b82f6)';
                            badge = <span className="status-pill info" style={{ padding: '0.2rem 0.5rem', fontSize: '10px' }}><Calendar size={10} /> เลื่อนเดือน</span>;
                            title = `เลื่อน Forecast จาก ${formatMonth(entry.month)} → ${formatMonth(entry.effectiveMonth)}`;
                            body = (
                              <div style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>
                                จำนวน <strong style={{ color: 'var(--text)' }}>{entry.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small></strong>
                                {entry.shiftNote && <div style={{ fontSize: '10.5px', fontStyle: 'italic', marginTop: '2px' }}>เหตุผล: {entry.shiftNote}</div>}
                              </div>
                            );
                          }

                          return (
                            <div key={idx} className="history-item" style={{ paddingBottom: '20px', position: 'relative' }}>
                              <div
                                className="history-dot"
                                style={{
                                  backgroundColor: dotColor,
                                  border: '2px solid var(--panel)',
                                  position: 'absolute',
                                  left: '-19px',
                                  top: '4px',
                                  width: '10px',
                                  height: '10px',
                                  borderRadius: '50%'
                                }}
                              ></div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                                <div style={{ flex: 1, minWidth: '240px' }}>
                                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}>
                                    {badge}
                                    <span style={{ fontSize: '11px', color: 'var(--text-2)', display: 'flex', alignItems: 'center', gap: '4px' }}><Calendar size={10} /> {formatDateTime(entry.date)}</span>
                                  </div>
                                  <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text)', marginBottom: '4px' }}>{title}</div>
                                  {body}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()
        )}
      </div>
      {viewMode === 'detail' && selectedSku && (
        <BomEditorModal
          isOpen={isBomEditorOpen}
          onClose={() => setIsBomEditorOpen(false)}
          productSku={selectedSku}
          productName={products.find(p => p.sku === selectedSku)?.name}
        />
      )}
      {confirmDialogProps && <ConfirmDialog {...confirmDialogProps} />}
    </div>
  );
}
