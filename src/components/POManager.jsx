import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { 
  Plus, 
  Search, 
  Upload, 
  AlertCircle, 
  Sparkles,
  X,
  Edit2,
  Trash2,
  FileSpreadsheet
} from 'lucide-react';
import { useTracking } from '../context/TrackingContext';
import { useAuth } from '../context/AuthContext';
import BulkImporter from './BulkImporter';
import ProductPickerModal from './ProductPickerModal';
import POAddForm from './pos/POAddForm';
import MultiSelectDropdown from './common/MultiSelectDropdown';
import { getNextMonth, getDefaultDeliveryDate } from '../utils/dateHelpers';
import ConfirmDialog from './ui/ConfirmDialog';
import { useConfirmDialog } from '../hooks/useConfirmDialog';

export default function POManager({
  viewMode: externalViewMode,
  setViewMode: externalSetViewMode,
  selectedPoNumber: externalSelectedPoNumber,
  setSelectedPoNumber: externalSetSelectedPoNumber
} = {}) {
  const { pos, products, addPO, importPOs, getReconciliationStatus, editPO, deletePO, isForecastLocked, forecasts } = useTracking();
  const { isAdmin, isEditor } = useAuth();
  const { showConfirm, confirmDialogProps } = useConfirmDialog();
  
  const formatThaiDate = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
  };

  const formatPrice = (val) =>
    val !== undefined && val !== null
      ? val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : '-';

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [sortField, setSortField] = useState('poNumber');
  const [sortDir, setSortDir] = useState('desc');
  const [filterMonth, setFilterMonth] = useState('');
  const [filterCategories, setFilterCategories] = useState([]);
  const [filterVolumes, setFilterVolumes] = useState([]);
  
  // Navigation states (lifted to App when external props provided)
  const [localViewMode, setLocalViewMode] = useState('list');
  const [localSelectedPoNumber, setLocalSelectedPoNumber] = useState(null);
  const viewMode = externalViewMode !== undefined ? externalViewMode : localViewMode;
  const setViewMode = externalSetViewMode !== undefined ? externalSetViewMode : setLocalViewMode;
  const selectedPoNumber = externalSelectedPoNumber !== undefined ? externalSelectedPoNumber : localSelectedPoNumber;
  const setSelectedPoNumber = externalSetSelectedPoNumber !== undefined ? externalSetSelectedPoNumber : setLocalSelectedPoNumber;

  const { poNumber } = useParams();
  useEffect(() => {
    if (poNumber) {
      setLocalSelectedPoNumber(poNumber);
      setLocalViewMode('detail');
    } else {
      setLocalSelectedPoNumber(null);
      setLocalViewMode(prev => (prev === 'edit') ? prev : 'list');
    }
  }, [poNumber]);

  // Scroll to top when switching between PO list and PO detail views
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [viewMode]);
  
  // For new PO form (Multi-row support)
  const [showAddForm, setShowAddForm] = useState(false);
  const [newPoNumber, setNewPoNumber] = useState('');
  const [newPoEntries, setNewPoEntries] = useState([{ productSku: products[0]?.sku || '', quantity: '', deliveryDate: getDefaultDeliveryDate(), destination: 'บางปะกง' }]);
  const [newPoDate, setNewPoDate] = useState(new Date().toISOString().split('T')[0]);
  const [newPoReceivedDate, setNewPoReceivedDate] = useState(new Date().toISOString().split('T')[0]);
  const [newPoQuoteRef, setNewPoQuoteRef] = useState('');

  // Product picker state
  const [pickerOpenForRow, setPickerOpenForRow] = useState(null);
  const [pickerOpenForBatch, setPickerOpenForBatch] = useState(false);
  const [pickerOpenForEdit, setPickerOpenForEdit] = useState(false);

  // For editing PO (individual item)
  const [editingPo, setEditingPo] = useState(null);
  const [editPoNumber, setEditPoNumber] = useState('');
  const [editPoSku, setEditPoSku] = useState('');
  const [editPoQty, setEditPoQty] = useState('');
  const [editPoDate, setEditPoDate] = useState('');
  const [editPoReceivedDate, setEditPoReceivedDate] = useState('');
  const [editPoDeliveryDate, setEditPoDeliveryDate] = useState('');
  const [editPoQuoteRef, setEditPoQuoteRef] = useState('');

  // For editing entire PO
  const [isEditingEntirePo, setIsEditingEntirePo] = useState(false);
  const [editEntirePoNumber, setEditEntirePoNumber] = useState('');
  const [editEntirePoDate, setEditEntirePoDate] = useState('');
  const [editEntirePoReceivedDate, setEditEntirePoReceivedDate] = useState('');
  const [editEntirePoQuoteRef, setEditEntirePoQuoteRef] = useState('');
  const [editEntirePoEntries, setEditEntirePoEntries] = useState([]);
  const [deletedPoIds, setDeletedPoIds] = useState([]);

  // For Bulk Importer
  const [showImporter, setShowImporter] = useState(false);

  // For Splitting PO
  const [splittingPoItem, setSplittingPoItem] = useState(null);
  const [splitRound1Qty, setSplitRound1Qty] = useState('');
  const [splitNewPoNumber, setSplitNewPoNumber] = useState('');
  const [splitNewDeliveryDate, setSplitNewDeliveryDate] = useState('');

  // Add custom helper to match status filters
  const getPOStatus = (po) => {
    // Determine the status of this PO based on its product & delivery month
    const res = getReconciliationStatus(po.productSku, po.deliveryMonth);
    return res.status;
  };

  // Filtering
  const uniqueCategories = [...new Set(products.map(p => p.category).filter(Boolean))].sort();
  const uniqueVolumes = [...new Set(products.map(p => p.volume).filter(Boolean))].sort();

  const handleSort = (field) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('asc'); }
  };
  const sortIcon = (field) => sortField === field
    ? <span style={{ marginLeft: '3px', fontSize: '10px', color: 'var(--accent)' }}>{sortDir === 'asc' ? '↑' : '↓'}</span>
    : <span style={{ marginLeft: '3px', fontSize: '10px', opacity: 0.25 }}>↕</span>;

  const filteredPOs = pos.filter((po) => {
    const prodInfo = products.find(p => p.sku === po.productSku) || {};
    const matchesSearch = po.poNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          po.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          po.productSku.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesMonth = !filterMonth || po.deliveryMonth === filterMonth;
    const matchCat = filterCategories.length === 0 || filterCategories.includes(prodInfo.category);
    const matchVol = filterVolumes.length === 0 || filterVolumes.includes(prodInfo.volume);
    
    if (selectedStatus === 'All') return matchesSearch && matchesMonth && matchCat && matchVol;
    const status = getPOStatus(po);
    return matchesSearch && matchesMonth && matchCat && matchVol && status === selectedStatus;
  });

  const addPoRow = () => {
    setNewPoEntries(prev => [...prev, { productSku: products[0]?.sku || '', quantity: '', deliveryDate: getDefaultDeliveryDate(), destination: prev[prev.length - 1]?.destination || 'บางปะกง' }]);
  };

  const removePoRow = (index) => {
    if (newPoEntries.length > 1) {
      setNewPoEntries(prev => prev.filter((_, i) => i !== index));
    }
  };

  const handlePoEntryChange = (index, field, value) => {
    setNewPoEntries(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newPoNumber.trim()) return;
    const validEntries = newPoEntries.filter(entry => entry.quantity && !isNaN(parseInt(entry.quantity)));
    if (validEntries.length === 0) return;

    const hasLocked = validEntries.some(entry => isForecastLocked(forecasts, entry.productSku, entry.deliveryDate.substring(0, 7)));
    if (hasLocked) {
      const confirmed = await showConfirm(
        'พบ PO ในเดือนที่ Locked',
        'พบข้อมูลรอบเดือนที่มียอด Forecast ตรงกับ PO แล้ว (Locked) ต้องการยืนยันการบันทึก PO นี้หรือไม่?'
      );
      if (!confirmed) return;
    }

    validEntries.forEach(entry => {
      addPO({
        poNumber: newPoNumber.trim(),
        productSku: entry.productSku,
        quantity: entry.quantity,
        orderDate: newPoDate,
        receivedDate: newPoReceivedDate,
        deliveryDate: entry.deliveryDate,
        quoteRef: newPoQuoteRef,
        destination: entry.destination || 'บางปะกง'
      });
    });

    setShowAddForm(false);
    setNewPoNumber('');
    setNewPoEntries([{ productSku: products[0]?.sku || '', quantity: '', deliveryDate: getDefaultDeliveryDate(), destination: 'บางปะกง' }]);
    setNewPoDate(new Date().toISOString().split('T')[0]);
    setNewPoReceivedDate(new Date().toISOString().split('T')[0]);
    setNewPoQuoteRef('');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editPoNumber || !editPoQty || isNaN(parseInt(editPoQty)) || !editingPo) return;

    const isOldLocked = isForecastLocked(forecasts, editingPo.productSku, editingPo.deliveryMonth);
    const isNewLocked = isForecastLocked(forecasts, editPoSku, editPoDeliveryDate.substring(0, 7));
    if (isOldLocked || isNewLocked) {
      const confirmed = await showConfirm(
        'แก้ไข PO ในเดือนที่ Locked',
        'ยอด Forecast และ PO ของเดือนนี้ตรงกันแล้ว (Locked Cell) แน่ใจหรือไม่ว่าต้องการแก้ไขข้อมูล PO นี้?'
      );
      if (!confirmed) return;
    }

    editPO(editingPo.id, {
      poNumber: editPoNumber,
      productSku: editPoSku,
      quantity: editPoQty,
      orderDate: editPoDate,
      receivedDate: editPoReceivedDate,
      deliveryDate: editPoDeliveryDate,
      quoteRef: editPoQuoteRef
    });
    setEditingPo(null);
  };

  const handleDeleteEntirePo = async (poItems) => {
    if (!poItems || poItems.length === 0) return;
    
    const hasLocked = poItems.some(item => isForecastLocked(forecasts, item.productSku, item.deliveryMonth));
    const title = hasLocked ? 'ลบ PO ทั้งใบในเดือนที่ Locked' : 'ยืนยันการลบ PO ทั้งใบ';
    const message = hasLocked
      ? `พบรายการสั่งซื้อบางรายการอยู่ในเดือนที่มียอดตรงกับ Forecast แล้ว (Locked Cell) แน่ใจหรือไม่ว่าต้องการลบ PO เลขที่ ${selectedPoNumber} ทั้งใบ?`
      : `ต้องการลบ PO เลขที่ ${selectedPoNumber} ทั้งใบ (รวมทั้งหมด ${poItems.length} รายการสินค้า) หรือไม่?`;
      
    const confirmed = await showConfirm(title, message);
    if (!confirmed) return;

    try {
      for (const item of poItems) {
        await deletePO(item.id);
      }
      setViewMode('list');
      setSelectedPoNumber(null);
    } catch (err) {
      console.error('Error deleting entire PO:', err);
      alert('เกิดข้อผิดพลาดในการลบ PO ทั้งใบ: ' + err.message);
    }
  };

  const handleStartSplit = (po) => {
    setSplittingPoItem(po);
    // ตั้งค่าเริ่มต้นจำนวนส่งจริงรอบแรกครึ่งหนึ่ง หรือค่าใดๆ ให้กรอกเองได้ง่าย
    setSplitRound1Qty(Math.floor(po.quantity / 2).toString());
    setSplitNewPoNumber(`${po.poNumber}-BAL`);
    const nextMonth = getNextMonth(po.deliveryMonth);
    setSplitNewDeliveryDate(`${nextMonth}-15`);
  };

  const handleConfirmSplit = async (e) => {
    e.preventDefault();
    if (!splittingPoItem) return;
    
    const round1Qty = parseInt(splitRound1Qty);
    const originalQty = splittingPoItem.quantity;
    const balanceQty = originalQty - round1Qty;
    
    if (isNaN(round1Qty) || round1Qty <= 0) {
      alert('จำนวนส่งจริงในรอบนี้ต้องมากกว่า 0');
      return;
    }
    
    if (round1Qty >= originalQty) {
      alert('จำนวนส่งจริงในรอบนี้ต้องน้อยกว่าจำนวนสั่งซื้อปัจจุบันเพื่อบันทึกการแบ่งส่ง');
      return;
    }
    
    if (!splitNewPoNumber.trim()) {
      alert('กรุณากรอกเลขที่ PO ใหม่');
      return;
    }
    
    if (!splitNewDeliveryDate) {
      alert('กรุณาเลือกวันกำหนดรับของใหม่');
      return;
    }

    const confirmed = await showConfirm(
      'ยืนยันการแบ่งส่ง PO',
      `ระบบจะปรับลดจำนวนสินค้าใน PO ใบเดิม (${splittingPoItem.poNumber}) เหลือ ${round1Qty.toLocaleString()} ชิ้น และสร้าง PO ใหม่ (${splitNewPoNumber}) จำนวน ${balanceQty.toLocaleString()} ชิ้น กำหนดส่งมอบวันที่ ${formatThaiDate(splitNewDeliveryDate + 'T12:00:00')}`
    );
    if (!confirmed) return;

    try {
      // 1. Edit original PO item
      await editPO(splittingPoItem.id, {
        poNumber: splittingPoItem.poNumber,
        productSku: splittingPoItem.productSku,
        quantity: round1Qty,
        orderDate: splittingPoItem.orderDate,
        receivedDate: splittingPoItem.receivedDate,
        deliveryDate: splittingPoItem.deliveryDate || `${splittingPoItem.deliveryMonth}-15`,
        quoteRef: splittingPoItem.quoteRef,
        splitFromPoNumber: splittingPoItem.splitFromPoNumber || '',
        originalQuantity: splittingPoItem.originalQuantity || originalQty
      });

      // 2. Create new PO item
      await addPO({
        poNumber: splitNewPoNumber.trim(),
        productSku: splittingPoItem.productSku,
        quantity: balanceQty,
        orderDate: splittingPoItem.orderDate,
        receivedDate: splittingPoItem.receivedDate,
        deliveryDate: splitNewDeliveryDate,
        quoteRef: splittingPoItem.quoteRef,
        splitFromPoNumber: splittingPoItem.poNumber,
        originalQuantity: balanceQty
      });

      setSplittingPoItem(null);
    } catch (err) {
      console.error('Error during split PO:', err);
    }
  };

  const handleStartEditEntirePo = (poItems) => {
    setIsEditingEntirePo(true);
    setEditEntirePoNumber(selectedPoNumber);
    setEditEntirePoDate(poItems[0]?.orderDate || '');
    setEditEntirePoReceivedDate(poItems[0]?.receivedDate || poItems[0]?.orderDate || '');
    setEditEntirePoQuoteRef(poItems[0]?.quoteRef || '');
    setEditEntirePoEntries(poItems.map(item => ({
      id: item.id,
      productSku: item.productSku,
      quantity: item.quantity,
      deliveryDate: item.deliveryDate
    })));
    setDeletedPoIds([]);
  };

  const handleSaveEntirePo = async (e) => {
    e.preventDefault();
    if (!editEntirePoNumber) return;
    const validEntries = editEntirePoEntries.filter(entry => entry.quantity && !isNaN(parseInt(entry.quantity)));
    if (validEntries.length === 0 && deletedPoIds.length === 0) return;

    const hasLocked = validEntries.some(entry => isForecastLocked(forecasts, entry.productSku, entry.deliveryDate.substring(0, 7)));
    if (hasLocked) {
      const confirmed = await showConfirm(
        'พบรายการแก้ไขในเดือนที่ Locked',
        'พบข้อมูลรอบเดือนที่มียอด Forecast ตรงกับ PO แล้ว (Locked) ต้องการยืนยันการบันทึกแก้ไข PO นี้หรือไม่?'
      );
      if (!confirmed) return;
    }

    // 1. Delete removed items
    for (const id of deletedPoIds) {
      await deletePO(id);
    }

    // 2. Add or Edit items
    for (const entry of validEntries) {
      if (entry.id) {
        await editPO(entry.id, {
          poNumber: editEntirePoNumber,
          productSku: entry.productSku,
          quantity: entry.quantity,
          orderDate: editEntirePoDate,
          receivedDate: editEntirePoReceivedDate,
          deliveryDate: entry.deliveryDate,
          quoteRef: editEntirePoQuoteRef
        });
      } else {
        await addPO({
          poNumber: editEntirePoNumber,
          productSku: entry.productSku,
          quantity: entry.quantity,
          orderDate: editEntirePoDate,
          receivedDate: editEntirePoReceivedDate,
          deliveryDate: entry.deliveryDate,
          quoteRef: editEntirePoQuoteRef
        });
      }
    }

    setSelectedPoNumber(editEntirePoNumber);
    setIsEditingEntirePo(false);
  };

  // PO importer config
  const poImportColumns = [
    { key: 'poNumber', label: 'PO Number', required: true, width: '14%' },
    { key: 'quoteRef', label: 'Quote Ref', required: false, width: '14%' },
    { key: 'productSku', label: 'SKU', required: true, options: products.map(p => p.sku), width: '18%' },
    { key: 'quantity', label: 'Quantity', type: 'number', required: true, width: '10%' },
    { key: 'orderDate', label: 'Order Date', type: 'date', required: true, width: '17%' },
    { key: 'deliveryDate', label: 'Delivery Date', type: 'date', required: true, width: '17%' }
  ];

  const poCurrentRows = pos.map(p => ({
    poNumber: p.poNumber,
    quoteRef: p.quoteRef || '',
    productSku: p.productSku,
    quantity: p.quantity,
    orderDate: p.orderDate,
    deliveryDate: p.deliveryDate
  }));

  const poDemoRows = [
    { poNumber: 'PO-2607-015', quoteRef: 'QT-2607-001', productSku: products[0]?.sku || 'S&S-JAS-100', quantity: 1200, orderDate: '2026-07-02', deliveryDate: '2026-07-15' },
    { poNumber: 'PO-2608-005', quoteRef: 'QT-2608-002', productSku: products[1]?.sku || 'S&S-LAV-250', quantity: 3000, orderDate: '2026-08-01', deliveryDate: '2026-08-15' }
  ];

  const handleEditEntirePoEntryChange = (index, field, value) => {
    setEditEntirePoEntries(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const addEditEntirePoRow = () => {
    setEditEntirePoEntries(prev => [...prev, { productSku: products[0]?.sku || '', quantity: '', deliveryDate: getDefaultDeliveryDate() }]);
  };

  const removeEditEntirePoRow = (index) => {
    setEditEntirePoEntries(prev => {
      const entry = prev[index];
      if (entry.id) {
        setDeletedPoIds(d => [...d, entry.id]);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handlePickerRowConfirm = (skus) => {
    if (skus.length > 0 && pickerOpenForRow !== null) {
      if (isEditingEntirePo) {
        handleEditEntirePoEntryChange(pickerOpenForRow, 'productSku', skus[0]);
      } else {
        handlePoEntryChange(pickerOpenForRow, 'productSku', skus[0]);
      }
    }
    setPickerOpenForRow(null);
  };

  const handlePickerBatchConfirm = (skus) => {
    if (skus.length === 0) return;
    if (isEditingEntirePo) {
      setEditEntirePoEntries(prev => {
        const existing = prev.filter(e => e.quantity);
        const newRows = skus.map(sku => ({ productSku: sku, quantity: '', deliveryDate: getDefaultDeliveryDate() }));
        return existing.length > 0 ? [...existing, ...newRows] : newRows;
      });
    } else {
      setNewPoEntries(prev => {
        const existing = prev.filter(e => e.poNumber || e.quantity);
        const newRows = skus.map(sku => ({ poNumber: '', productSku: sku, quantity: '', deliveryDate: getDefaultDeliveryDate() }));
        return existing.length > 0 ? [...existing, ...newRows] : newRows;
      });
      setShowAddForm(true);
    }
    setPickerOpenForBatch(false);
  };

  const handlePickerEditConfirm = (skus) => {
    if (skus.length > 0) setEditPoSku(skus[0]);
    setPickerOpenForEdit(false);
  };

  const handlePOImport = (rows, _extras, mode) => {
    const success = importPOs(rows, mode);
    if (success) setShowImporter(false);
  };

  const statusLabelText = {
    match: 'ตรงตาม Forecast',
    over: 'PO เกินแผน',
    discrepancy: 'PO ขาด',
    pending: 'รอ PO',
    covered: 'ครอบคลุมแล้ว',
    shifted: 'เลื่อนเดือน',
    unforecasted: 'นอกแผน',
    missing: 'ตรงกัน',
    none: '-'
  };

  return (
    <div>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><FileSpreadsheet size={22} /></span> ใบสั่งซื้อสินค้าจริง (Purchase Orders)</h1>
          <p>Purchase Orders received from Sahamitr</p>
        </div>
        <div className="header-content" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          {isEditor && (
            <>
              <button className="btn btn-secondary" style={{ borderRadius: '12px', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--green)', borderColor: 'var(--green)' }} onClick={() => setShowImporter(true)}>
                <Upload size={16} />
                <span>นำเข้าข้อมูลเป็นชุด</span>
              </button>
              <button className="btn btn-primary" style={{ borderRadius: '12px', padding: '10px 16px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setShowAddForm(!showAddForm)}>
                <Plus size={16} />
                <span>บันทึกใบสั่งซื้อ PO ใหม่</span>
              </button>
            </>
          )}
        </div>
      </div>

      <BulkImporter
        open={showImporter}
        onClose={() => setShowImporter(false)}
        title="นำเข้า / อัปเดตข้อมูล PO เป็นชุด"
        description="กรอกข้อมูลในตาราง หรือดาวน์โหลด Template Excel (.xlsx) ที่มีข้อมูลล่าสุดในระบบไปแก้ไข แล้วอัปโหลดกลับเข้ามา"
        sheetName="POs"
        fileName="po_template.xlsx"
        columns={poImportColumns}
        currentRows={poCurrentRows}
        demoRows={poDemoRows}
        instructions={[
          'กรอกข้อมูลในชีต "POs"',
          'รูปแบบวันที่: YYYY-MM-DD (เช่น 2026-06-15)',
          'SKU ต้องตรงกับรายการสินค้าในระบบ',
          'ระบบนำเข้าแบบ Upsert: ถ้า PO Number + SKU ซ้ำจะอัปเดตทับ ไม่ลบของเก่า'
        ]}
        onImport={handlePOImport}
        glowClass="glow-emerald"
      />


      {/* Manual Input Form */}
      {showAddForm && (
        <POAddForm
          newPoNumber={newPoNumber}
          setNewPoNumber={setNewPoNumber}
          newPoDate={newPoDate}
          setNewPoDate={setNewPoDate}
          newPoReceivedDate={newPoReceivedDate}
          setNewPoReceivedDate={setNewPoReceivedDate}
          newPoQuoteRef={newPoQuoteRef}
          setNewPoQuoteRef={setNewPoQuoteRef}
          newPoEntries={newPoEntries}
          setNewPoEntries={setNewPoEntries}
          handlePoEntryChange={handlePoEntryChange}
          addPoRow={addPoRow}
          removePoRow={removePoRow}
          handleAddSubmit={handleAddSubmit}
          setPickerOpenForRow={setPickerOpenForRow}
          setPickerOpenForBatch={setPickerOpenForBatch}
          setShowAddForm={setShowAddForm}
        />
      )}
      {/* Filters & Search Row (Only visible in list view) */}
      {viewMode === 'list' && (
        <div style={{ padding: '0 4px', marginBottom: '20px', display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Left Side: Search & Secondary Filters */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', flexGrow: 1 }}>
            <div className="search-glass" style={{ margin: 0, width: '100%', maxWidth: '300px' }}>
              <Search size={18} color="var(--text-3)" />
              <input
                type="text"
                placeholder="ค้นหาเลขที่ PO, สินค้า, SKU..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <MultiSelectDropdown options={uniqueCategories} selected={filterCategories} onChange={setFilterCategories} placeholder="ทุกหมวดหมู่" />
            <MultiSelectDropdown options={uniqueVolumes} selected={filterVolumes} onChange={setFilterVolumes} placeholder="ทุกปริมาตร" />
          </div>
          
          {/* Right Side: Actions */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            {(sortField !== 'poNumber' || filterCategories.length > 0 || filterVolumes.length > 0 || searchTerm) && (
              <button type="button" className="btn-clear-filter"
                onClick={() => { setFilterMonth(''); setSelectedStatus('All'); setFilterCategories([]); setFilterVolumes([]); setSearchTerm(''); setSortField('poNumber'); setSortDir('desc'); }}>
                <X size={12} /> ล้างตัวกรอง
              </button>
            )}
            <span style={{ marginLeft: '8px', fontSize: '12px', color: 'var(--text-2)' }}>
              {filteredPOs.length} รายการ
            </span>
          </div>
        </div>
      )}

      {/* PO table list */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        {viewMode === 'list' ? (
          (() => {
            // Group POs by PO number
            const posByPoNumber = {};
            filteredPOs.forEach((po) => {
              if (!posByPoNumber[po.poNumber]) {
                posByPoNumber[po.poNumber] = {
                  poNumber: po.poNumber,
                  orderDate: po.orderDate,
                  items: [],
                  totalQty: 0,
                  totalValue: 0,
                  deliveryDates: [],
                  categories: new Set(),
                  isBalancePo: false,
                  isParentPo: false
                };
              }
              const prod = products.find(p => p.sku === po.productSku);
              if (prod?.category) posByPoNumber[po.poNumber].categories.add(prod.category);
              posByPoNumber[po.poNumber].items.push(po);
              posByPoNumber[po.poNumber].totalQty += po.quantity;
              posByPoNumber[po.poNumber].totalValue += po.quantity * po.pricePerUnit;
              if (po.deliveryDate && !posByPoNumber[po.poNumber].deliveryDates.includes(po.deliveryDate)) {
                posByPoNumber[po.poNumber].deliveryDates.push(po.deliveryDate);
              }
              if (po.splitFromPoNumber) {
                posByPoNumber[po.poNumber].isBalancePo = true;
              }
            });

            // Mark parent POs
            const parentPoNumbersSet = new Set(pos.map(p => p.splitFromPoNumber).filter(Boolean));
            Object.keys(posByPoNumber).forEach(poNum => {
              if (parentPoNumbersSet.has(poNum)) {
                posByPoNumber[poNum].isParentPo = true;
              }
            });

            const sortedPoGroups = Object.values(posByPoNumber).sort((a, b) => {
              let va, vb;
              if (sortField === 'orderDate') { va = a.orderDate; vb = b.orderDate; }
              else if (sortField === 'totalQty') { va = a.totalQty; vb = b.totalQty; }
              else if (sortField === 'totalValue') { va = a.totalValue; vb = b.totalValue; }
              else if (sortField === 'itemCount') { va = a.items.length; vb = b.items.length; }
              else { va = a.poNumber; vb = b.poNumber; } // default: poNumber
              if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
              return sortDir === 'asc' ? va - vb : vb - va;
            });
            const getDeliveryDateRange = (dates) => {
              if (!dates || dates.length === 0) return '-';
              if (dates.length === 1) {
                return formatThaiDate(dates[0] + 'T12:00:00');
              }
              const sorted = [...dates].sort((a, b) => new Date(a) - new Date(b));
              const start = formatThaiDate(sorted[0] + 'T12:00:00');
              const end = formatThaiDate(sorted[sorted.length - 1] + 'T12:00:00');
              return `${start} - ${end}`;
            };

            if (sortedPoGroups.length === 0) {
              return (
                <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-2)' }}>
                  <AlertCircle size={32} style={{ color: 'var(--amber)', marginBottom: '0.5rem' }} />
                  <p>ไม่พบรายการ PO ในระบบค้นหา</p>
                </div>
              );
            }

            return (
              <div className="premium-glass-table table-responsive">
                <table className="premium-table">
                  <thead>
                    <tr>
                      <th onClick={() => handleSort('poNumber')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>เลขที่ใบ PO{sortIcon('poNumber')}</th>
                      <th>หมวดสินค้า</th>
                      <th onClick={() => handleSort('orderDate')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>วันที่ออกใบ PO{sortIcon('orderDate')}</th>
                      <th style={{ textAlign: 'center', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => handleSort('itemCount')}>จำนวนรายการสินค้า{sortIcon('itemCount')}</th>
                      <th>ช่วงวันกำหนดรับของ (Delivery Range)</th>
                      <th style={{ textAlign: 'right', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }} onClick={() => handleSort('totalValue')}>มูลค่ารวมทั้งหมด{sortIcon('totalValue')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedPoGroups.map((group) => {
                      const displayDate = formatThaiDate(group.orderDate + 'T12:00:00');
                      
                      return (
                        <tr 
                          key={group.poNumber}
                          onClick={() => {
                            setSelectedPoNumber(group.poNumber);
                            setViewMode('detail');
                          }}
                          className="clickable-row premium-row"
                        >
                          <td>
                            <span style={{ fontWeight: 'bold', color: 'var(--green)', fontFamily: 'monospace', fontSize: '13px' }}>
                              {group.poNumber}
                            </span>
                            {group.isBalancePo && <div style={{ fontSize: '9px', color: 'var(--green)', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.2)', padding: '1px 5px', borderRadius: '4px', marginTop: '3px', width: 'fit-content' }}>ยอดค้างส่ง (Balance)</div>}
                            {group.isParentPo && <div style={{ fontSize: '9px', color: 'var(--amber)', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.2)', padding: '1px 5px', borderRadius: '4px', marginTop: '3px', width: 'fit-content' }}>แบ่งส่งแล้ว (Split)</div>}
                          </td>
                           <td><span style={{ fontSize: '12.5px', color: 'var(--text-2)' }}>{group.categories.size > 0 ? Array.from(group.categories).join(', ') : '-'}</span></td>
                           <td><span style={{ fontSize: '12.5px' }}>{displayDate}</span></td>
                          <td align="center">
                            <span className="status-pill success" style={{ fontWeight: '600' }}>
                              {group.items.length} รายการ
                            </span>
                          </td>
                          <td><strong>{getDeliveryDateRange(group.deliveryDates)}</strong></td>
                          <td align="right"><span style={{ color: 'var(--amber)', fontWeight: 'bold' }}>{formatPrice(group.totalValue)}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()
        ) : (
          (() => {
            const poItems = pos.filter(po => po.poNumber === selectedPoNumber);
            const totalPoQty = poItems.reduce((sum, item) => sum + item.quantity, 0);
            const totalPoValue = poItems.reduce((sum, item) => sum + (item.quantity * item.pricePerUnit), 0);
            const poDate = poItems[0]?.orderDate;
            const displayPoDate = poDate 
              ? formatThaiDate(poDate + 'T12:00:00')
              : '-';

            const childPos = pos.filter(p => p.splitFromPoNumber === selectedPoNumber);
            const childPoNumbers = Array.from(new Set(childPos.map(p => p.poNumber)));
            const parentPoNumbers = Array.from(new Set(poItems.map(p => p.splitFromPoNumber).filter(Boolean)));

            if (isEditingEntirePo) {
              return (
                <div>
                  <button 
                    type="button" 
                    className="btn btn-secondary" 
                    style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '6px' }}
                    onClick={() => setIsEditingEntirePo(false)}
                  >
                    <span>&larr; ยกเลิกการแก้ไข</span>
                  </button>

                  <div className="glass-panel glow-gold" style={{ padding: '2rem', marginBottom: '2rem' }}>
                    <h3>✍️ แก้ไขรายการ Purchase Order (PO) ทั้งใบ</h3>
                    <p style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '1.5rem' }}>
                      ท่านกำลังแก้ไขข้อมูลของใบสั่งซื้อเลขที่ {selectedPoNumber}
                    </p>

                    <form onSubmit={handleSaveEntirePo}>
                      <div style={{ display: 'flex', gap: '14px', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                        <div className="form-group" style={{ flex: '1 1 200px' }}>
                          <label>เลขที่ใบสั่งซื้อ PO (PO Number)</label>
                          <input
                            type="text"
                            className="premium-input"
                            required
                            value={editEntirePoNumber}
                            onChange={(e) => setEditEntirePoNumber(e.target.value)}
                          />
                        </div>
                        <div className="form-group" style={{ flex: '1 1 200px' }}>
                          <label>วันที่ออกเอกสารสั่งซื้อ</label>
                          <input
                            type="date"
                            className="premium-input"
                            required
                            value={editEntirePoDate}
                            onChange={(e) => setEditEntirePoDate(e.target.value)}
                          />
                        </div>
                        <div className="form-group" style={{ flex: '1 1 200px' }}>
                          <label>วันที่ได้รับ PO จริง</label>
                          <input
                            type="date"
                            className="premium-input"
                            required
                            value={editEntirePoReceivedDate}
                            onChange={(e) => setEditEntirePoReceivedDate(e.target.value)}
                          />
                        </div>
                        <div className="form-group" style={{ flex: '1 1 200px' }}>
                          <label>เลขที่ใบเสนอราคา (Quote Reference)</label>
                          <input
                            type="text"
                            className="premium-input"
                            placeholder="เช่น QT-2606-001"
                            value={editEntirePoQuoteRef}
                            onChange={(e) => setEditEntirePoQuoteRef(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="premium-table-wrapper" style={{ marginBottom: '1.5rem' }}>
                        <table className="premium-table form-table" style={{ width: '100%' }}>
                          <thead>
                            <tr>
                              <th style={{ width: '50%' }}>รายการสินค้า</th>
                              <th style={{ width: '20%', textAlign: 'right' }}>จำนวนสั่งซื้อ (ชิ้น)</th>
                              <th style={{ width: '25%' }}>วันกำหนดรับของ (Delivery Date)</th>
                              <th style={{ width: '5%', textAlign: 'center' }}></th>
                            </tr>
                          </thead>
                          <tbody>
                            {editEntirePoEntries.map((entry, index) => {
                              const selProd = products.find(p => p.sku === entry.productSku);
                              return (
                                <tr key={index}>
                                  <td data-label="รายการสินค้า">
                                    <button
                                      type="button"
                                      className="btn"
                                      onClick={() => setPickerOpenForRow(index)}
                                      style={{
                                        width: '100%',
                                        padding: '0.45rem 10px',
                                        background: 'var(--panel-2)',
                                        border: '1px solid var(--border)',
                                        borderRadius: '6px',
                                        justifyContent: 'space-between',
                                        textAlign: 'left',
                                        color: selProd ? 'var(--text)' : 'var(--text-3)',
                                        fontSize: '12.5px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px'
                                      }}
                                    >
                                      {selProd ? (
                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                                          <span style={{ fontFamily: 'monospace', fontSize: '10.5px', color: 'var(--text-3)', marginRight: '6px' }}>{selProd.sku}</span>
                                          <strong>{selProd.name}</strong>
                                        </span>
                                      ) : (
                                        <span>เลือกสินค้า...</span>
                                      )}
                                      <Search size={12} style={{ color: 'var(--text-3)', flexShrink: 0 }} />
                                    </button>
                                  </td>
                                  <td data-label="จำนวนสั่งซื้อ (ชิ้น)">
                                    <input 
                                      type="number" 
                                      className="premium-input" 
                                      style={{ textAlign: 'right', width: '100%' }}
                                      placeholder="เช่น 1000" 
                                      required
                                      value={entry.quantity}
                                      onChange={(e) => handleEditEntirePoEntryChange(index, 'quantity', e.target.value)}
                                    />
                                  </td>
                                  <td data-label="วันกำหนดรับของ (Delivery Date)">
                                    <input 
                                      type="date"
                                      className="premium-input"
                                      style={{ width: '100%' }}
                                      required
                                      value={entry.deliveryDate}
                                      onChange={(e) => handleEditEntirePoEntryChange(index, 'deliveryDate', e.target.value)}
                                    />
                                  </td>
                                  <td data-label="การจัดการ" align="center">
                                    <button
                                      type="button"
                                      className="btn"
                                      style={{ padding: '6px', minWidth: 'auto', height: 'auto', background: 'rgba(244, 63, 94, 0.15)', color: 'var(--red)', border: 'none', borderRadius: '4px', cursor: 'pointer', width: '100%', justifyContent: 'center' }}
                                      disabled={editEntirePoEntries.length === 1}
                                      onClick={() => removeEditEntirePoRow(index)}
                                    >
                                      <X size={14} />
                                      <span className="mobile-only-inline" style={{ marginLeft: '6px', fontSize: '12px' }}>ลบรายการนี้</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button type="button" className="btn btn-secondary" onClick={addEditEntirePoRow}>
                            <Plus size={14} />
                            <span>เพิ่มรายการ</span>
                          </button>
                          <button type="button" className="btn btn-secondary" onClick={() => setPickerOpenForBatch(true)} style={{ borderColor: 'var(--green)', color: 'var(--green)' }}>
                            <Search size={14} />
                            <span>เพิ่มหลายสินค้าทีเดียว</span>
                          </button>
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button type="submit" className="btn btn-primary" style={{ background: 'var(--amber)', borderColor: 'var(--amber)' }}>
                            บันทึกการแก้ไขทั้งหมด ({editEntirePoEntries.length} รายการ)
                          </button>
                          <button type="button" className="btn btn-secondary" onClick={() => setIsEditingEntirePo(false)}>ยกเลิก</button>
                        </div>
                      </div>
                    </form>
                  </div>
                </div>
              );
            }

            return (
              <div>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '6px' }}
                  onClick={() => setViewMode('list')}
                >
                  <span>&larr; ย้อนกลับไปหน้าใบ PO</span>
                </button>

                {parentPoNumbers.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                    {parentPoNumbers.map(parentNo => (
                      <div key={parentNo} className="glass-panel" style={{ padding: '10px 16px', borderLeft: '3px solid var(--green)', background: 'rgba(16, 185, 129, 0.05)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
                        <span className="pulse-dot" style={{ backgroundColor: 'var(--green)' }}></span>
                        <span style={{ color: 'var(--text-2)' }}>ใบสั่งซื้อนี้เป็นยอดคงค้างแบ่งส่งมาจาก PO:</span>
                        <button
                          type="button"
                          className="btn"
                          style={{
                            padding: '2px 8px',
                            fontSize: '11.5px',
                            fontFamily: 'monospace',
                            height: 'auto',
                            minWidth: 'auto',
                            background: 'var(--panel-2)',
                            border: '1px solid var(--border)',
                            color: 'var(--green)',
                            borderRadius: '4px',
                            cursor: 'pointer'
                          }}
                          onClick={() => setSelectedPoNumber(parentNo)}
                        >
                          {parentNo}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {childPoNumbers.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                    {childPoNumbers.map(childNo => (
                      <div key={childNo} className="glass-panel" style={{ padding: '10px 16px', borderLeft: '3px solid var(--amber)', background: 'rgba(245, 158, 11, 0.05)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
                        <span className="pulse-dot" style={{ backgroundColor: 'var(--amber)' }}></span>
                        <span style={{ color: 'var(--text-2)' }}>ใบสั่งซื้อนี้มียอดค้างส่งที่แยกออกไป:</span>
                        <button
                          type="button"
                          className="btn"
                          style={{
                            padding: '2px 8px',
                            fontSize: '11.5px',
                            fontFamily: 'monospace',
                            height: 'auto',
                            minWidth: 'auto',
                            background: 'var(--panel-2)',
                            border: '1px solid var(--border)',
                            color: 'var(--amber)',
                            borderRadius: '4px',
                            cursor: 'pointer'
                          }}
                          onClick={() => setSelectedPoNumber(childNo)}
                        >
                          {childNo}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="glass-panel" style={{ padding: '20px', marginBottom: '24px', background: 'var(--panel-2)' }}>
                  <span className="status-pill success" style={{ marginBottom: '8px' }}>PO Detail</span>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h2 style={{ fontSize: '18px', margin: '4px 0' }}>ใบสั่งซื้อเลขที่: <span style={{ fontFamily: 'monospace', color: 'var(--green)' }}>{selectedPoNumber}</span></h2>
                      <p style={{ fontSize: '12.5px', color: 'var(--text-2)', margin: '0' }}>วันที่ออกเอกสาร: {displayPoDate}</p>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {isEditor && (
                        <button
                          type="button"
                          className="btn"
                          style={{
                            width: '36px',
                            height: '36px',
                            padding: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'rgba(245, 158, 11, 0.12)',
                            border: '1px solid rgba(245, 158, 11, 0.3)',
                            color: 'var(--amber)',
                            borderRadius: '8px',
                            cursor: 'pointer'
                          }}
                          title="แก้ไขข้อมูลทั้งใบ PO"
                          onClick={() => handleStartEditEntirePo(poItems)}
                        >
                          <Edit2 size={16} />
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          className="btn"
                          style={{
                            width: '36px',
                            height: '36px',
                            padding: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'rgba(244, 63, 94, 0.12)',
                            border: '1px solid rgba(244, 63, 94, 0.3)',
                            color: 'var(--red)',
                            borderRadius: '8px',
                            cursor: 'pointer'
                          }}
                          title="ลบใบสั่งซื้อ PO ทั้งใบ"
                          onClick={() => handleDeleteEntirePo(poItems)}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                  {(() => {
                    const refs = Array.from(new Set(poItems.map(p => p.quoteRef).filter(Boolean)));
                    if (refs.length === 0) return null;
                    return (
                      <p style={{ fontSize: '12px', color: 'var(--text-2)', margin: '4px 0 0 0' }}>
                        อ้างอิงใบเสนอราคา: <span style={{ fontFamily: 'monospace', color: 'var(--amber)', fontWeight: 600 }}>{refs.join(', ')}</span>
                      </p>
                    );
                  })()}
                  
                  <div style={{ display: 'flex', gap: '16px 32px', marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '16px', flexWrap: 'wrap' }}>
                    <div>
                      <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>จำนวนสินค้าในใบ</span>
                      <h3 style={{ fontSize: '18px', color: 'var(--text)', margin: '4px 0' }}>{poItems.length} รายการ</h3>
                    </div>
                    <div>
                      <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>ยอดชิ้นรวมสั่งซื้อ</span>
                      <h3 style={{ fontSize: '18px', color: 'var(--green)', margin: '4px 0' }}>{totalPoQty.toLocaleString()}<small className="unit-text">ชิ้น</small></h3>
                    </div>
                    <div>
                      <span style={{ fontSize: '11px', color: 'var(--text-2)' }}>มูลค่ารวมทั้งหมด</span>
                      <h3 style={{ fontSize: '18px', color: 'var(--amber)', margin: '4px 0' }}>{formatPrice(totalPoValue)}</h3>
                    </div>
                  </div>
                </div>

                <div className="premium-table-wrapper">
                  <table className="premium-table">
                    <thead>
                      <tr>
                        <th>รหัสสินค้า</th>
                        <th>แบรนด์</th>
                        <th>รายละเอียดสินค้า</th>
                        <th>หมวดสินค้า</th>
                        <th>ปริมาตร</th>
                        <th style={{ textAlign: 'right' }}>จำนวนสินค้า</th>
                        <th style={{ textAlign: 'right' }}>ราคาต่อหน่วย</th>
                        <th style={{ textAlign: 'right' }}>ราคารวม</th>
                        <th style={{ width: '160px' }}>สถานะการจับคู่</th>
                        <th>วันกำหนดรับของ</th>
                        <th style={{ textAlign: 'center', width: '150px' }}>การจัดการ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {poItems.map((po) => {
                        const status = getPOStatus(po);
                        const prod = products.find(p => p.sku === po.productSku);
                        const displayDeliveryDate = po.deliveryDate
                          ? formatThaiDate(po.deliveryDate + 'T12:00:00')
                          : '-';

                        return (
                          <tr key={po.id}>
                            <td><span style={{ fontFamily: 'monospace', fontSize: '11.5px' }}>{po.productSku}</span></td>
                            <td><span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{prod?.brand || '-'}</span></td>
                            <td><strong>{po.productName}</strong></td>
                            <td><span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{prod?.category || '-'}</span></td>
                            <td><span style={{ fontSize: '12px' }}>{prod?.volume || '-'}</span></td>
                            <td align="right">
                              <div>
                                <strong>{po.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small></strong>
                                {po.originalQuantity && po.originalQuantity !== po.quantity && (
                                  <div style={{ fontSize: '10.5px', color: 'var(--text-3)', marginTop: '2px' }}>
                                    จากยอดเดิม {po.originalQuantity.toLocaleString()} ชิ้น
                                  </div>
                                )}
                              </div>
                            </td>
                            <td align="right"><span style={{ fontSize: '12.5px' }}>{formatPrice(po.pricePerUnit)}</span></td>
                            <td align="right"><span style={{ color: 'var(--amber)', fontWeight: 'bold' }}>{formatPrice(po.quantity * po.pricePerUnit)}</span></td>
                            <td>
                              <span className={`status-pill ${
                                status === 'match' ? 'success' : 
                                status === 'over' ? 'info' :
                                status === 'covered' ? 'success' :
                                status === 'discrepancy' ? 'warning' : 
                                status === 'pending' ? 'danger' :
                                status === 'shifted' ? 'info' : 
                                status === 'unforecasted' ? 'info' : 'warning'
                              }`}>
                                <span className="pulse-dot"></span>
                                <span>{statusLabelText[status]}</span>
                              </span>
                            </td>
                            <td><strong>{displayDeliveryDate}</strong></td>
                            <td align="center">
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                                {isEditor && (
                                  <button 
                                    type="button" 
                                    className="btn btn-secondary" 
                                    style={{ 
                                      padding: '3px 8px', 
                                      height: '24px', 
                                      fontSize: '11px', 
                                      display: 'inline-flex', 
                                      alignItems: 'center', 
                                      justifyContent: 'center',
                                      gap: '4px',
                                      color: 'var(--green)',
                                      borderColor: 'var(--green)',
                                      background: 'transparent'
                                    }} 
                                    title="บันทึกการแบ่งส่งสินค้า" 
                                    onClick={() => handleStartSplit(po)}
                                  >
                                    <Sparkles size={11} />
                                    <span>แบ่งส่ง</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()
        )}
      </div>

      {/* Edit PO Modal */}
      {editingPo && (
        <div className="overlay" onClick={() => setEditingPo(null)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <div>
                <span className="status-pill info" style={{ marginBottom: '0.5rem' }}>
                  <span>แก้ไขข้อมูล Purchase Order</span>
                </span>
                <h2 style={{ fontSize: '18px' }}>แก้ไขรายละเอียด PO</h2>
              </div>
              <button className="drawer-close" onClick={() => setEditingPo(null)}>
                <X size={16} style={{ color: 'var(--text)' }} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '0 24px' }}>
              <div className="form-group">
                <label>เลขที่ใบสั่งซื้อ PO (PO Number)</label>
                <input 
                  type="text" 
                  className="premium-input" 
                  required
                  value={editPoNumber} 
                  onChange={(e) => setEditPoNumber(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>รายการสินค้า</label>
                {(() => {
                  const selProd = products.find(p => p.sku === editPoSku);
                  return (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setPickerOpenForEdit(true)}
                      style={{
                        width: '100%',
                        padding: '0.55rem 12px',
                        background: 'var(--panel-2)',
                        border: '1px solid var(--border)',
                        borderRadius: '6px',
                        justifyContent: 'space-between',
                        textAlign: 'left',
                        color: selProd ? 'var(--text)' : 'var(--text-3)',
                        fontSize: '13px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      {selProd ? (
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <span style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--text-3)', marginRight: '6px' }}>{selProd.sku}</span>
                          <strong>{selProd.name}</strong>
                        </span>
                      ) : (
                        <span>🔍 เลือกสินค้า...</span>
                      )}
                      <Search size={13} style={{ color: 'var(--text-3)', flexShrink: 0 }} />
                    </button>
                  );
                })()}
              </div>

              <div className="form-group">
                <label>เลขที่ใบเสนอราคา (Quote Reference) <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: '11px' }}>— optional</span></label>
                <input
                  type="text"
                  className="premium-input"
                  placeholder="เช่น QT-2606-001"
                  value={editPoQuoteRef}
                  onChange={(e) => setEditPoQuoteRef(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>จำนวนสั่งจริงตาม PO (ชิ้น)</label>
                <input 
                  type="number" 
                  className="premium-input" 
                  required
                  min="1"
                  value={editPoQty} 
                  onChange={(e) => setEditPoQty(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>วันที่ออกเอกสารสั่งซื้อ</label>
                <input
                  type="date"
                  className="premium-input"
                  required
                  value={editPoDate}
                  onChange={(e) => setEditPoDate(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>วันที่ได้รับ PO จริง <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>— ใช้คำนวณ Lead Time ผลิต</span></label>
                <input
                  type="date"
                  className="premium-input"
                  required
                  value={editPoReceivedDate}
                  onChange={(e) => setEditPoReceivedDate(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>วันที่กำหนดรับของใน PO (Delivery Date)</label>
                <input 
                  type="date" 
                  className="premium-input" 
                  required
                  value={editPoDeliveryDate} 
                  onChange={(e) => setEditPoDeliveryDate(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                <button type="submit" className="btn btn-primary" style={{ flexGrow: 1 }}>บันทึกการแก้ไข</button>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingPo(null)}>ยกเลิก</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Split PO Modal */}
      {splittingPoItem && (
        <div className="overlay" onClick={() => setSplittingPoItem(null)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <div>
                <span className="status-pill success" style={{ marginBottom: '0.5rem' }}>
                  <span>บันทึกการแบ่งส่งสินค้า (Split PO)</span>
                </span>
                <h2 style={{ fontSize: '18px' }}>บันทึกแยกยอดใบสั่งซื้อ</h2>
              </div>
              <button className="drawer-close" onClick={() => setSplittingPoItem(null)}>
                <X size={16} style={{ color: 'var(--text)' }} />
              </button>
            </div>

            <form onSubmit={handleConfirmSplit} style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '0 24px' }}>
              <div style={{ background: 'var(--panel-3)', padding: '12px', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '12.5px' }}>
                <div style={{ marginBottom: '4px' }}><strong>สินค้า:</strong> <span style={{ color: 'var(--amber)' }}>{splittingPoItem.productSku}</span> — {splittingPoItem.productName}</div>
                <div><strong>จำนวนสั่งซื้อเดิม:</strong> {splittingPoItem.quantity.toLocaleString()} ชิ้น</div>
              </div>

              <div className="form-group">
                <label>จำนวนส่งจริงรอบแรก (ชิ้น)</label>
                <input 
                  type="number" 
                  className="premium-input" 
                  required
                  min="1"
                  max={splittingPoItem.quantity - 1}
                  value={splitRound1Qty} 
                  onChange={(e) => setSplitRound1Qty(e.target.value)}
                />
                <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>ระบุจำนวนสินค้าที่จะส่งจริงในรอบนี้ (ระบบจะปรับลดจำนวนใน PO ปัจจุบันลง)</span>
              </div>

              <div className="form-group">
                <label>จำนวนคงค้างที่จะแยกไปใบใหม่ (ชิ้น)</label>
                <input 
                  type="text" 
                  className="premium-input" 
                  disabled
                  style={{ background: 'var(--panel-3)', color: 'var(--text-3)' }}
                  value={(splittingPoItem.quantity - (parseInt(splitRound1Qty) || 0)).toLocaleString()} 
                />
              </div>

              <div className="form-group">
                <label>เลขที่ใบ PO ใหม่สำหรับยอดคงค้าง</label>
                <input 
                  type="text" 
                  className="premium-input" 
                  required
                  value={splitNewPoNumber} 
                  onChange={(e) => setSplitNewPoNumber(e.target.value)}
                />
                <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>ชื่อรหัสใบสั่งซื้อเพื่อใช้อ้างอิง (เช่น เติมท้ายด้วย -BAL)</span>
              </div>

              <div className="form-group">
                <label>วันกำหนดรับของสำหรับยอดคงค้าง (Delivery Date)</label>
                <input 
                  type="date" 
                  className="premium-input" 
                  required
                  value={splitNewDeliveryDate} 
                  onChange={(e) => setSplitNewDeliveryDate(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                <button type="submit" className="btn btn-primary" style={{ flexGrow: 1, background: 'var(--green)', borderColor: 'var(--green)' }}>ยืนยันการแบ่งส่ง</button>
                <button type="button" className="btn btn-secondary" onClick={() => setSplittingPoItem(null)}>ยกเลิก</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Picker Modals */}
      <ProductPickerModal
        open={pickerOpenForRow !== null}
        onClose={() => setPickerOpenForRow(null)}
        onConfirm={handlePickerRowConfirm}
        title="เลือกสินค้าสำหรับแถวนี้"
        description="คลิกที่สินค้าเพื่อเลือก (เลือกได้ครั้งละ 1 รายการ)"
      />
      <ProductPickerModal
        open={pickerOpenForBatch}
        onClose={() => setPickerOpenForBatch(false)}
        onConfirm={handlePickerBatchConfirm}
        multiSelect={true}
        title="เลือกหลายสินค้าทีเดียว"
        description="ติ๊กสินค้าที่ต้องการ ระบบจะสร้างแถวให้อัตโนมัติทุกตัว"
      />
      <ProductPickerModal
        open={pickerOpenForEdit}
        onClose={() => setPickerOpenForEdit(false)}
        onConfirm={handlePickerEditConfirm}
        title="เปลี่ยนสินค้าสำหรับ PO"
        description="คลิกที่สินค้าเพื่อเปลี่ยน"
      />
      {confirmDialogProps && <ConfirmDialog {...confirmDialogProps} />}
    </div>
  );
}
