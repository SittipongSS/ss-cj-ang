import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Upload,
  Download,
  History,
  AlertCircle,
  Calendar,
  X,
  ChevronDown,
  ArrowRightLeft,
  MessageSquare,
  CheckCircle,
  BarChart3,
  Trash2,
  Edit2,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  FileText,
  FileCheck,
  FileSpreadsheet
} from 'lucide-react';

import MultiSelectDropdown from './common/MultiSelectDropdown';
import { useTracking } from '../context/TrackingContext';
import { useAuth } from '../context/AuthContext';
import ProductPickerModal from './ProductPickerModal';
import ForecastAddForm from './forecasts/ForecastAddForm';
import ForecastGrid from './forecasts/ForecastGrid';
import { downloadForecastGridTemplate, parseForecastGridFile } from '../utils/xlsxHelpers';
import { getMonthRange, getNextMonth } from '../utils/dateHelpers';
import ConfirmDialog from './ui/ConfirmDialog';
import { useConfirmDialog } from '../hooks/useConfirmDialog';

export default function ForecastsManager({
  selectedSku: externalSelectedSku,
  setSelectedSku: externalSetSelectedSku,
  viewMode: externalViewMode,
  setViewMode: externalSetViewMode
} = {}) {
  const { forecasts, products, addForecast, importForecasts, isForecastLocked, editForecast, deleteForecast, getReconciliationStatus, getFcBatches, diffFcBatches, showToast, updateForecastBatchDate, resetAllVersionsToV1 } = useTracking();
  const { isAdmin, isEditor } = useAuth();
  const { showConfirm, confirmDialogProps } = useConfirmDialog();

  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('latestUpdate');
  const [sortDir, setSortDir] = useState('desc');
  const [filterCategories, setFilterCategories] = useState([]);
  const [filterVolumes, setFilterVolumes] = useState([]);
  const [localViewMode, setLocalViewMode] = useState('list');
  const [localSelectedSku, setLocalSelectedSku] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [detailTab, setDetailTab] = useState('grid');
  const [mainTab, setMainTab] = useState('skus'); // 'skus' | 'grid' | 'history'

  const viewMode = externalViewMode !== undefined ? externalViewMode : localViewMode;
  const setViewMode = externalSetViewMode !== undefined ? externalSetViewMode : setLocalViewMode;
  const selectedSku = externalSelectedSku !== undefined ? externalSelectedSku : localSelectedSku;
  const setSelectedSku = externalSetSelectedSku !== undefined ? externalSetSelectedSku : setLocalSelectedSku;

  const { sku } = useParams();
  useEffect(() => {
    if (sku) {
      setLocalSelectedSku(sku);
      setLocalViewMode('detail');
    } else {
      setLocalSelectedSku(null);
      setLocalViewMode(prev => (prev === 'edit') ? prev : 'list');
    }
  }, [sku]);

  const getTodayDateString = () => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  };

  const [showAddForm, setShowAddForm] = useState(false);
  const [newFcEntries, setNewFcEntries] = useState([{ productSku: products[0]?.sku || '', month: getNextMonth(), quantity: '' }]);
  const [newFcDate, setNewFcDate] = useState(getTodayDateString());

  const [editingFc, setEditingFc] = useState(null);
  const [editFcQty, setEditFcQty] = useState('');
  const [editFcMonth, setEditFcMonth] = useState('');
  const [editFcEffectiveMonth, setEditFcEffectiveMonth] = useState('');
  const [editFcDate, setEditFcDate] = useState('');

  const [activeImport, setActiveImport] = useState(null); // null | 'bulk' | 'template' | 'grid-excel'
  const showTemplateGrid = mainTab === 'grid';
  const showGridExcel = activeImport === 'grid-excel';

  // Grid Excel upload state
  const gridExcelFileRef = useRef(null);
  const [gridExcelRows, setGridExcelRows] = useState(null);
  const [gridExcelError, setGridExcelError] = useState('');
  const [gridExcelFileName, setGridExcelFileName] = useState('');
  const [gridExcelDate, setGridExcelDate] = useState(getTodayDateString);
  const [gridExcelSubTab, setGridExcelSubTab] = useState('download'); // 'download' | 'upload'
  const [templateDate, setTemplateDate] = useState(getTodayDateString());
  const [templateData, setTemplateData] = useState({});

  // Product picker (for row form)
  const [pickerOpenForRow, setPickerOpenForRow] = useState(null); // index or null
  const [pickerOpenForBatch, setPickerOpenForBatch] = useState(false);

  // Template grid search
  const [templateSearch, setTemplateSearch] = useState('');

  const months = getMonthRange(8);

  const formatMonth = (ym) => {
    const dt = new Date(ym + '-02');
    return `${dt.toLocaleDateString('th-TH', { month: 'long' })} ${dt.getFullYear()}`;
  };

  const formatMonthShort = (ym) =>
    new Date(ym + '-02').toLocaleDateString('th-TH', { month: 'short' });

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

  const formatPrice = (val) =>
    typeof val === 'number'
      ? val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : val;

  // Aggregate stats per product
  const productStats = useMemo(() => {
    const map = {};
    products.forEach((p) => {
      const prodFcs = forecasts.filter((f) => f.productSku === p.sku);
      const totalQty = prodFcs.reduce((sum, f) => sum + f.quantity, 0);
      const activeMonths = new Set(prodFcs.map((f) => f.effectiveMonth)).size;
      const latestVersion = Math.max(...prodFcs.map((f) => f.version), 0);
      const latestUpdate = prodFcs.length > 0 ? prodFcs.reduce((latest, f) => f.updatedAt > latest ? f.updatedAt : latest, '') : '';
      map[p.sku] = {
        ...p,
        fcCount: prodFcs.length,
        totalQty,
        totalValue: totalQty * p.price,
        activeMonths,
        latestVersion,
        latestUpdate
      };
    });
    return map;
  }, [products, forecasts]);

  const uniqueCategories = useMemo(() => [...new Set(products.map(p => p.category).filter(Boolean))].sort(), [products]);
  const uniqueVolumes = useMemo(() => [...new Set(products.map(p => p.volume).filter(Boolean))].sort(), [products]);

  const fcByDate = useMemo(() => {
    const dateMap = {};
    forecasts.forEach(fc => {
      if (!fc.history) return;
      const prod = products.find(p => p.sku === fc.productSku);
      fc.history.forEach(h => {
        const dateKey = h.updatedAt ? h.updatedAt.split('T')[0] : null;
        if (!dateKey) return;
        if (!dateMap[dateKey]) dateMap[dateKey] = {};
        const sku = fc.productSku;
        if (!dateMap[dateKey][sku]) {
          dateMap[dateKey][sku] = { sku, name: prod?.name || fc.productName || sku, category: prod?.category || '', volume: prod?.volume || '', price: prod?.price || 0, entries: [] };
        }
        const effMonth = h.effectiveMonth || fc.effectiveMonth || fc.month;
        const source = h.source || (h.shiftNote ? 'shift' : h.note ? 'edit' : 'import');
        const existIdx = dateMap[dateKey][sku].entries.findIndex(e => e.effectiveMonth === effMonth);
        if (existIdx >= 0) {
          if (h.version > dateMap[dateKey][sku].entries[existIdx].version) {
            dateMap[dateKey][sku].entries[existIdx] = { fc, version: h.version, quantity: h.quantity, effectiveMonth: effMonth, source };
          }
        } else {
          dateMap[dateKey][sku].entries.push({ fc, version: h.version, quantity: h.quantity, effectiveMonth: effMonth, source });
        }
      });
    });
    return Object.entries(dateMap)
      .map(([date, skuMap]) => {
        const skus = Object.values(skuMap);
        const importCount = skus.reduce((s, sk) => s + sk.entries.filter(e => e.source === 'import').length, 0);
        const editCount = skus.reduce((s, sk) => s + sk.entries.filter(e => e.source === 'edit').length, 0);
        const shiftCount = skus.reduce((s, sk) => s + sk.entries.filter(e => e.source === 'shift').length, 0);
        return {
          date,
          skus,
          skuCount: skus.length,
          totalQty: skus.reduce((sum, s) => sum + s.entries.reduce((s2, e) => s2 + e.quantity, 0), 0),
          totalValue: skus.reduce((sum, s) => sum + s.entries.reduce((s2, e) => s2 + e.quantity * s.price, 0), 0),
          importCount,
          editCount,
          shiftCount,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [forecasts, products]);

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
      const matchSearch = p.sku.toLowerCase().includes(term) || p.name.toLowerCase().includes(term) || (p.category && p.category.toLowerCase().includes(term));
      const matchCat = filterCategories.length === 0 || filterCategories.includes(p.category);
      const matchVol = filterVolumes.length === 0 || filterVolumes.includes(p.volume);
      return matchSearch && matchCat && matchVol;
    });
    if (sortField) {
      list = [...list].sort((a, b) => {
        let va, vb;
        if (sortField === 'sku') { va = a.sku; vb = b.sku; }
        else if (sortField === 'brand') { va = a.brand || ''; vb = b.brand || ''; }
        else if (sortField === 'name') { va = a.name; vb = b.name; }
        else if (sortField === 'category') { va = a.category || ''; vb = b.category || ''; }
        else if (sortField === 'totalQty') { va = productStats[a.sku]?.totalQty ?? 0; vb = productStats[b.sku]?.totalQty ?? 0; }
        else if (sortField === 'totalValue') { va = productStats[a.sku]?.totalValue ?? 0; vb = productStats[b.sku]?.totalValue ?? 0; }
        else if (sortField === 'latestVersion') { va = productStats[a.sku]?.latestVersion ?? 0; vb = productStats[b.sku]?.latestVersion ?? 0; }
        else if (sortField === 'latestUpdate') { va = productStats[a.sku]?.latestUpdate ?? ''; vb = productStats[b.sku]?.latestUpdate ?? ''; }
        if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
        return sortDir === 'asc' ? va - vb : vb - va;
      });
    }
    return list;
  }, [products, searchTerm, filterCategories, filterVolumes, sortField, sortDir, productStats]);

  // --- Form handlers ---
  const addFcRow = () => {
    setNewFcEntries(prev => [...prev, { productSku: products[0]?.sku || '', month: getNextMonth(), quantity: '' }]);
  };

  const removeFcRow = (index) => {
    if (newFcEntries.length > 1) setNewFcEntries(prev => prev.filter((_, i) => i !== index));
  };

  const handleFcEntryChange = (index, field, value) => {
    setNewFcEntries(prev => { const next = [...prev]; next[index] = { ...next[index], [field]: value }; return next; });
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const validEntries = newFcEntries.filter(entry => {
      const trimmed = String(entry.quantity ?? '').trim();
      if (trimmed === '') return false;
      const n = parseInt(trimmed);
      // Accept 0 explicitly; reject negative or NaN
      return !isNaN(n) && n >= 0;
    });
    if (validEntries.length === 0) return;

    // Check for entries targeting months that are already match (FC === PO)
    const matchEntries = validEntries.filter(entry =>
      getReconciliationStatus(entry.productSku, entry.month).status === 'match'
    );
    if (matchEntries.length > 0) {
      const monthList = [...new Set(matchEntries.map(e => e.month))].join(', ');
      const confirmed = await showConfirm(
        'FC ในเดือนที่ครบแล้ว',
        `เดือน ${monthList} มียอด FC ตรงกับ PO พอดีแล้ว (ครบแล้ว)\n\nการเพิ่ม FC จะทำให้สถานะเปลี่ยนเป็น "PO ขาด" ต้องการดำเนินการต่อหรือไม่?`
      );
      if (!confirmed) return;
    }

    validEntries.forEach(entry => {
      addForecast({ productSku: entry.productSku, month: entry.month, quantity: entry.quantity, updateDate: newFcDate });
    });

    setShowAddForm(false);
    setNewFcEntries([{ productSku: products[0]?.sku || '', month: getNextMonth(), quantity: '' }]);
    setNewFcDate(getTodayDateString());
  };

  const handleStartEdit = (fc) => {
    setEditingFc(fc);
    setEditFcQty(fc.quantity.toString());
    setEditFcMonth(fc.month);
    setEditFcEffectiveMonth(fc.effectiveMonth || fc.month);
    setEditFcDate(fc.updatedAt ? fc.updatedAt.split('T')[0] : getTodayDateString());
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editFcQty || isNaN(parseInt(editFcQty)) || !editingFc) return;

    const isOldLocked = isForecastLocked(forecasts, editingFc.productSku, editingFc.effectiveMonth);
    const isNewLocked = isForecastLocked(forecasts, editingFc.productSku, editFcEffectiveMonth);
    if (isOldLocked || isNewLocked) {
      const confirmed = await showConfirm(
        'แก้ไข Forecast ในเดือนที่ Locked',
        'ยอด Forecast และ PO ของเดือนนี้ตรงกันแล้ว (Locked Cell) แน่ใจหรือไม่ว่าต้องการแก้ไขข้อมูล Forecast นี้?'
      );
      if (!confirmed) return;
    }

    editForecast(editingFc.id, { quantity: editFcQty, month: editFcMonth, effectiveMonth: editFcEffectiveMonth, updateDate: editFcDate });
    setEditingFc(null);
  };

  const handleDeleteForecast = async (fc) => {
    const isLocked = isForecastLocked(forecasts, fc.productSku, fc.effectiveMonth);
    const title = isLocked ? 'ลบ Forecast ในเดือนที่ Locked' : 'ยืนยันการลบ Forecast';
    const message = isLocked
      ? `ยอด Forecast และ PO ของเดือนนี้ตรงกันแล้ว (Locked Cell) แน่ใจหรือไม่ว่าต้องการลบ Forecast ของ ${fc.productSku} ประจำเดือน ${fc.month}?`
      : `ต้องการลบ Forecast ของ ${fc.productSku} ประจำเดือน ${fc.month} หรือไม่?`;
    const confirmed = await showConfirm(title, message);
    if (!confirmed) return;
    deleteForecast(fc.id);
  };

  const openTemplateGrid = () => {
    const initial = {};
    products.forEach(p => {
      initial[p.sku] = {};
      months.forEach(m => {
        const matchingFcs = forecasts.filter(f => f.productSku === p.sku && f.effectiveMonth === m);
        const totalQty = matchingFcs.reduce((sum, f) => sum + f.quantity, 0);
        initial[p.sku][m] = totalQty > 0 ? totalQty.toString() : '';
      });
    });
    setTemplateData(initial);
    setTemplateDate(getTodayDateString());
    setActiveImport('template');
  };

  const closeGridExcel = () => {
    setActiveImport(null);
    setGridExcelRows(null);
    setGridExcelError('');
    setGridExcelFileName('');
    setGridExcelDate(getTodayDateString());
    setGridExcelSubTab('download');
    if (gridExcelFileRef.current) gridExcelFileRef.current.value = '';
  };

  const handleGridExcelUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGridExcelError('');
    setGridExcelRows(null);
    setGridExcelFileName(file.name);
    try {
      const rows = await parseForecastGridFile(file);
      if (rows.length === 0) { setGridExcelError('ไม่พบข้อมูลในไฟล์ (ช่องเดือนทั้งหมดว่างเปล่า)'); return; }
      setGridExcelRows(rows);
    } catch (err) {
      setGridExcelError(err.message || 'อ่านไฟล์ไม่สำเร็จ');
    }
  };

  const handleGridExcelSubmit = async () => {
    if (!gridExcelRows || gridExcelRows.length === 0) return;
    const hasLocked = gridExcelRows.some(r => isForecastLocked(forecasts, r.productSku, r.month));
    if (hasLocked) {
      const confirmed = await showConfirm(
        'พบ Forecast ในเดือนที่ Locked',
        'พบข้อมูลรอบเดือนที่ Locked แล้ว ต้องการดำเนินการต่อหรือไม่?'
      );
      if (!confirmed) return;
    }
    const success = await importForecasts(gridExcelRows, gridExcelDate || getTodayDateString(), 'upsert');
    if (success) closeGridExcel();
  };

  const handleTemplateChange = (sku, month, value) => {
    setTemplateData(prev => ({
      ...prev,
      [sku]: { ...prev[sku], [month]: value }
    }));
  };

  const getLastUpdateForCell = (sku, month) => {
    const fc = forecasts.find(f => f.productSku === sku && f.effectiveMonth === month);
    return fc?.updatedAt || null;
  };


  // Picker callbacks
  const handlePickerRowConfirm = (skus) => {
    if (skus.length > 0 && pickerOpenForRow !== null) {
      handleFcEntryChange(pickerOpenForRow, 'productSku', skus[0]);
    }
    setPickerOpenForRow(null);
  };

  const handlePickerBatchConfirm = (skus) => {
    if (skus.length === 0) return;
    setNewFcEntries(prev => {
      const existing = prev.filter(e => e.quantity);
      const newRows = skus.map(sku => ({ productSku: sku, month: getNextMonth(), quantity: '' }));
      return existing.length > 0 ? [...existing, ...newRows] : newRows;
    });
    setShowAddForm(true);
  };

  const handleTemplateSubmit = async () => {
    const entries = [];
    Object.entries(templateData).forEach(([sku, monthMap]) => {
      Object.entries(monthMap).forEach(([month, qty]) => {
        const matchingFcs = forecasts.filter(f => f.productSku === sku && f.effectiveMonth === month);
        const existingTotal = matchingFcs.reduce((sum, f) => sum + f.quantity, 0);
        const trimmed = String(qty ?? '').trim();
        // Empty input = no change
        if (trimmed === '') return;
        const numQty = parseInt(trimmed);
        if (isNaN(numQty) || numQty < 0) return;
        // Don't create new 0-record if nothing existed before
        if (matchingFcs.length === 0 && numQty === 0) return;
        // No change
        if (matchingFcs.length > 0 && existingTotal === numQty) return;
        entries.push({ productSku: sku, month, quantity: numQty });
      });
    });

    if (entries.length === 0) {
      showToast('ไม่มีข้อมูลที่เปลี่ยนแปลง', 'info');
      return;
    }

    const hasLocked = entries.some(entry => isForecastLocked(forecasts, entry.productSku, entry.month));
    if (hasLocked) {
      const confirmed = await showConfirm(
        'พบ Forecast ในเดือนที่ Locked',
        'พบข้อมูลรอบเดือนที่มียอด Forecast ตรงกับ PO แล้ว (Locked) ต้องการยืนยันการบันทึก Forecast หรือไม่?'
      );
      if (!confirmed) return;
    }

    entries.forEach(entry => {
      addForecast({ productSku: entry.productSku, month: entry.month, quantity: entry.quantity, updateDate: templateDate });
    });

    setActiveImport(null);
  };

  // Build timeline for detail view
  const buildForecastTimeline = (sku) => {
    const entries = [];
    forecasts.filter((f) => f.productSku === sku).forEach((fc) => {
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
    entries.sort((a, b) => new Date(b.date) - new Date(a.date));
    return entries;
  };

  return (
    <div>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><BarChart3 size={22} /></span> ตัวคาดการณ์ความต้องการ (Forecasts)</h1>
          <p>Forecasts received from Sahamitr</p>
        </div>
        {viewMode === 'list' && isEditor && (
          <div className="header-content" style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button className={`btn btn-secondary${activeImport === 'grid-excel' ? ' btn-active' : ''}`} style={{ borderRadius: '12px', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--green)', borderColor: 'var(--green)' }} onClick={() => setActiveImport('grid-excel')}>
              <Upload size={16} />
              <span>นำเข้า Forecast (Excel)</span>
            </button>
            <button className="btn btn-primary" style={{ borderRadius: '12px', padding: '10px 16px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setShowAddForm(!showAddForm)}>
              <Plus size={16} />
              <span>อัปเดต / เพิ่ม Forecast</span>
            </button>
          </div>
        )}
      </div>

      {viewMode === 'list' && !selectedDate && (
        <div style={{ display: 'flex', gap: 0, borderBottom: '2px solid var(--border)', marginBottom: '20px' }}>
          {[
            { id: 'skus', label: 'รายการสินค้า (Overview)', icon: <BarChart3 size={14} /> },
            { id: 'grid', label: 'ตารางจัดการ (Matrix Grid)', icon: <FileSpreadsheet size={14} /> },
            { id: 'history', label: 'ประวัติการอัปเดต (History)', icon: <History size={14} /> },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              className="btn"
              onClick={() => {
                setMainTab(tab.id);
                if (tab.id === 'grid' && Object.keys(templateData).length === 0) {
                  openTemplateGrid();
                } else if (tab.id !== 'grid') {
                  setActiveImport(null);
                }
              }}
              style={{
                padding: '12px 24px',
                fontSize: '13px',
                fontWeight: 600,
                color: mainTab === tab.id ? 'var(--amber)' : 'var(--text-3)',
                background: 'transparent',
                border: 'none',
                borderBottom: mainTab === tab.id ? '2px solid var(--amber)' : '2px solid transparent',
                marginBottom: '-2px',
                borderRadius: 0,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Grid Excel Panel */}
      {showGridExcel && viewMode === 'list' && (
        <div className="glass-panel glow-emerald" style={{ padding: '24px', marginBottom: '24px' }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileSpreadsheet size={18} style={{ color: 'var(--green)' }} />
                นำเข้า Forecast (Excel)
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--text-2)', margin: '6px 0 0' }}>
                Template ตาราง <strong>SKU × เดือน</strong> — ดาวน์โหลด กรอก แล้วอัปโหลดกลับเข้าระบบ
              </p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={closeGridExcel} style={{ padding: '6px 10px', flexShrink: 0 }}>
              <X size={14} />
            </button>
          </div>

          {/* Sub-tab bar */}
          <div style={{ display: 'flex', gap: 0, borderBottom: '2px solid var(--border)', marginBottom: '20px' }}>
            {[
              { id: 'download', label: '① ดาวน์โหลด Template', icon: <Download size={13} /> },
              { id: 'upload',   label: '② อัปโหลดไฟล์',        icon: <Upload size={13} /> }
            ].map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setGridExcelSubTab(t.id)}
                style={{
                  padding: '9px 18px',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: gridExcelSubTab === t.id ? 'var(--accent)' : 'var(--text-3)',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: gridExcelSubTab === t.id ? '2px solid var(--accent)' : '2px solid transparent',
                  marginBottom: '-2px',
                  borderRadius: 0,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap'
                }}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab: Download */}
          {gridExcelSubTab === 'download' && (
            <div style={{ padding: '24px', border: '1px dashed var(--border)', borderRadius: 'var(--radius)', textAlign: 'center' }}>
              <FileSpreadsheet size={36} style={{ color: 'var(--green)', marginBottom: '10px' }} />
              <h4 style={{ margin: '0 0 6px', fontSize: '14px' }}>ดาวน์โหลด Template Excel (.xlsx)</h4>
              <p style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '16px', lineHeight: 1.6 }}>
                <strong>{products.length} รายการสินค้า × {months.length} เดือน</strong><br/>
                พร้อม Forecast ปัจจุบันในระบบ — กรอกตัวเลขแล้วอัปโหลดกลับในแท็บ ②
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => downloadForecastGridTemplate({ products, forecasts, months, fileName: 'forecast_grid_template.xlsx' })}
              >
                <Download size={14} />
                <span>forecast_grid_template.xlsx</span>
              </button>
            </div>
          )}

          {/* Tab: Upload */}
          {gridExcelSubTab === 'upload' && (
            <>
              {/* Update date */}
              <div className="form-group" style={{ marginBottom: '18px', maxWidth: '260px' }}>
                <label style={{ fontSize: '12px', color: 'var(--text-2)', marginBottom: '4px', display: 'block' }}>
                  วันที่อัปเดต Forecast <span style={{ color: 'var(--red)' }}>*</span>
                </label>
                <input
                  type="date"
                  className="premium-input"
                  value={gridExcelDate}
                  onChange={(e) => setGridExcelDate(e.target.value)}
                />
              </div>

              {/* Upload box */}
              <div style={{ padding: '24px', border: '1px dashed var(--border)', borderRadius: 'var(--radius)', textAlign: 'center', marginBottom: '16px' }}>
                <Upload size={32} style={{ color: 'var(--accent)', marginBottom: '8px' }} />
                <h4 style={{ margin: '0 0 6px', fontSize: '13px' }}>เลือกไฟล์ที่กรอกแล้ว</h4>
                <p style={{ fontSize: '11.5px', color: 'var(--text-2)', marginBottom: '12px' }}>
                  forecast_grid_template.xlsx ที่กรอกตัวเลขเรียบร้อยแล้ว
                </p>
                <input
                  ref={gridExcelFileRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleGridExcelUpload}
                  style={{ display: 'none' }}
                />
                <button type="button" className="btn btn-secondary" style={{ fontSize: '12px' }} onClick={() => gridExcelFileRef.current?.click()}>
                  <FileSpreadsheet size={13} />
                  <span>เลือกไฟล์...</span>
                </button>
                {gridExcelFileName && !gridExcelError && (
                  <div style={{ marginTop: '10px', fontSize: '11.5px', color: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                    <CheckCircle size={11} />
                    {gridExcelFileName} — <strong>{gridExcelRows?.length || 0} รายการ</strong>
                  </div>
                )}
                {gridExcelError && (
                  <div style={{ marginTop: '10px', fontSize: '11.5px', color: 'var(--red)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                    <AlertCircle size={11} />
                    {gridExcelError}
                  </div>
                )}
              </div>

              {/* Preview table */}
              {gridExcelRows && gridExcelRows.length > 0 && (
                <>
                  <div className="premium-table-wrapper" style={{ maxHeight: '280px', overflowY: 'auto', marginBottom: '14px' }}>
                    <table className="premium-table">
                      <thead style={{ position: 'sticky', top: 0, background: 'var(--panel-2)' }}>
                        <tr>
                          <th style={{ width: '36px', textAlign: 'center' }}>#</th>
                          <th>SKU</th>
                          <th>เดือน</th>
                          <th style={{ textAlign: 'right' }}>Forecast (ชิ้น)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {gridExcelRows.map((r, i) => (
                          <tr key={i}>
                            <td style={{ textAlign: 'center', fontSize: '11px', color: 'var(--text-3)' }}>{i + 1}</td>
                            <td><span style={{ fontFamily: 'monospace', fontSize: '12px', fontWeight: 600 }}>{r.productSku}</span></td>
                            <td><span style={{ fontSize: '12px' }}>{formatMonth(r.month)}</span></td>
                            <td align="right"><strong>{r.quantity.toLocaleString()}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-2)' }}>
                      พร้อมนำเข้า <strong>{gridExcelRows.length}</strong> รายการ Forecast (Upsert)
                    </span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button type="button" className="btn btn-primary" onClick={handleGridExcelSubmit}>
                        <CheckCircle size={14} />
                        <span>นำเข้าข้อมูล</span>
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={closeGridExcel}>ยกเลิก</button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* Template Grid */}
      {showTemplateGrid && viewMode === 'list' && (() => {
        const templateTerm = templateSearch.toLowerCase();
        const gridProducts = products.filter(p => {
          const matchTerm = !templateTerm || p.sku.toLowerCase().includes(templateTerm) || p.name.toLowerCase().includes(templateTerm) || (p.category && p.category.toLowerCase().includes(templateTerm)) || (p.volume && p.volume.toLowerCase().includes(templateTerm));
          const matchCat = filterCategories.length === 0 || filterCategories.includes(p.category);
          const matchVol = filterVolumes.length === 0 || filterVolumes.includes(p.volume);
          return matchTerm && matchCat && matchVol;
        });

        const countChanges = () => {
          let count = 0;
          Object.entries(templateData).forEach(([sku, monthMap]) => {
            Object.entries(monthMap).forEach(([month, qty]) => {
              const matchingFcs = forecasts.filter(f => f.productSku === sku && f.effectiveMonth === month);
              const existingTotal = matchingFcs.reduce((sum, f) => sum + f.quantity, 0);
              const trimmed = String(qty ?? '').trim();
              if (trimmed === '') return;
              const numQty = parseInt(trimmed);
              if (isNaN(numQty) || numQty < 0) return;
              if (matchingFcs.length === 0 && numQty === 0) return;
              if (matchingFcs.length > 0 && existingTotal === numQty) return;
              count++;
            });
          });
          return count;
        };
        const changeCount = countChanges();

        return (
          <ForecastGrid
            templateDate={templateDate}
            setTemplateDate={setTemplateDate}
            templateSearch={templateSearch}
            setTemplateSearch={setTemplateSearch}
            filterCategories={filterCategories}
            setFilterCategories={setFilterCategories}
            filterVolumes={filterVolumes}
            setFilterVolumes={setFilterVolumes}
            uniqueCategories={uniqueCategories}
            uniqueVolumes={uniqueVolumes}
            gridProducts={gridProducts}
            templateData={templateData}
            months={months}
            formatMonthShort={formatMonthShort}
            forecasts={forecasts}
            getLastUpdateForCell={getLastUpdateForCell}
            isForecastLocked={isForecastLocked}
            handleTemplateChange={handleTemplateChange}
            formatDateTime={formatDateTime}
            setActiveImport={setActiveImport}
            handleTemplateSubmit={handleTemplateSubmit}
            changeCount={changeCount}
          />
        );
      })()}

      {/* Manual Input Form */}
      {showAddForm && viewMode === 'list' && (
        <ForecastAddForm
          newFcEntries={newFcEntries}
          newFcDate={newFcDate}
          setNewFcDate={setNewFcDate}
          addFcRow={addFcRow}
          removeFcRow={removeFcRow}
          handleFcEntryChange={handleFcEntryChange}
          handleAddSubmit={handleAddSubmit}
          setPickerOpenForRow={setPickerOpenForRow}
          setPickerOpenForBatch={setPickerOpenForBatch}
          onClose={() => { setShowAddForm(false); setNewFcEntries([{ productSku: products[0]?.sku || '', month: getNextMonth(), quantity: '' }]); }}
        />
      )}

      {/* Search bar (list view only) */}
      {viewMode === 'list' && !selectedDate && (
        <div style={{ padding: '0 4px', marginBottom: '20px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <div className="search-glass" style={{ margin: 0, flexGrow: 1, maxWidth: '250px' }}>
            <Search size={18} color="var(--text-3)" />
            <input type="text" placeholder="ค้นหาชื่อสินค้า, SKU..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>
          {mainTab === 'skus' && (
            <>
              <MultiSelectDropdown options={uniqueCategories} selected={filterCategories} onChange={setFilterCategories} placeholder="ทุกหมวดหมู่" />
              <MultiSelectDropdown options={uniqueVolumes} selected={filterVolumes} onChange={setFilterVolumes} placeholder="ทุกปริมาตร" />
            </>
          )}
          {(filterCategories.length > 0 || filterVolumes.length > 0 || searchTerm || sortField !== 'latestUpdate') && (
            <button type="button" className="btn-clear-filter"
              onClick={() => { setFilterCategories([]); setFilterVolumes([]); setSearchTerm(''); setSortField('latestUpdate'); setSortDir('desc'); }}>
              <X size={12} /> ล้างตัวกรอง
            </button>
          )}
          <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--text-2)' }}>
            {mainTab === 'skus' ? `${filteredProducts.length} รายการ` : `${fcByDate.length} รอบอัปเดต`}
          </span>
        </div>
      )}

      <div className="glass-panel" style={{ padding: '20px' }}>
        {viewMode === 'list' && !selectedDate && mainTab === 'skus' && (
          /* ======================== SKUS OVERVIEW ======================== */
          <div>
            <div style={{ marginBottom: '14px', fontSize: '13.5px', color: 'var(--text-2)' }}>
              ภาพรวมสินค้า <strong>{filteredProducts.length}</strong> รายการ
            </div>
            <div className="premium-table-wrapper" style={{ overflowX: 'auto' }}>
              <table className="premium-table">
                <thead>
                  <tr>
                    <th onClick={() => handleSort('sku')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>SKU{sortIcon('sku')}</th>
                    <th onClick={() => handleSort('brand')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>แบรนด์{sortIcon('brand')}</th>
                    <th onClick={() => handleSort('name')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>ชื่อสินค้า{sortIcon('name')}</th>
                    <th onClick={() => handleSort('category')} style={{ cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>หมวด{sortIcon('category')}</th>
                    <th onClick={() => handleSort('totalQty')} style={{ textAlign: 'right', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>จำนวน FC สะสม{sortIcon('totalQty')}</th>
                    <th onClick={() => handleSort('latestUpdate')} style={{ textAlign: 'center', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}>อัปเดตล่าสุด{sortIcon('latestUpdate')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map(p => {
                    const stat = productStats[p.sku];
                    return (
                      <tr key={p.sku} className="clickable-row" onClick={() => { setSelectedSku(p.sku); setViewMode('detail'); }}>
                        <td><span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{p.sku}</span></td>
                        <td><span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{p.brand || '-'}</span></td>
                        <td>{p.name}</td>
                        <td>{p.category || '-'}</td>
                        <td align="right"><strong>{stat.totalQty.toLocaleString()}</strong></td>
                        <td align="center">
                          <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>
                            {stat.latestUpdate ? formatDateTime(stat.latestUpdate) : '-'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredProducts.length === 0 && (
                    <tr>
                      <td colSpan="6" align="center" style={{ padding: '2rem', color: 'var(--text-3)' }}>
                        ไม่พบสินค้าที่ตรงกับเงื่อนไข
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {viewMode === 'list' && !selectedDate && mainTab === 'history' && (
          /* ======================== DATE LIST VIEW ======================== */
          (() => {
            const term = searchTerm.toLowerCase();
            const filteredDates = fcByDate.filter(group => {
              if (!term) return true;
              if (group.date.includes(term)) return true;
              return group.skus.some(s => s.sku.toLowerCase().includes(term) || s.name.toLowerCase().includes(term));
            });
            return filteredDates.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 14px', color: 'var(--text-2)' }}>
                <AlertCircle size={32} style={{ color: 'var(--amber)', marginBottom: '0.5rem' }} />
                <p>ไม่พบรายการอัปเดต Forecast</p>
              </div>
            ) : (
              <div>
                <div style={{ marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '13.5px', color: 'var(--text-2)' }}>
                    ประวัติการอัปเดต Forecast ทั้งหมด <strong>{filteredDates.length}</strong> รอบ
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => resetAllVersionsToV1()}
                      style={{ fontSize: '11.5px', padding: '6px 12px', color: 'var(--amber)', borderColor: 'var(--amber)', display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
                      title="ล้างประวัติ Version ทั้งหมด แล้วตั้งยอดปัจจุบันเป็นฐานเริ่มต้น V1 (Peak)"
                    >
                      <History size={13} />
                      <span>เคลียร์เป็นฐาน V1 (Peak)</span>
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {filteredDates.map((group) => {
                    const dateObj = new Date(group.date + 'T00:00:00');
                    const dateLabel = dateObj.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
                    const isToday = group.date === new Date().toISOString().split('T')[0];
                    return (
                      <div
                        key={group.date}
                        className="clickable-row"
                        style={{
                          display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 20px',
                          border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                          cursor: 'pointer', background: 'var(--panel)',
                          transition: 'border-color 0.15s, box-shadow 0.15s',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--amber)'; e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.boxShadow = 'none'; }}
                        onClick={(e) => {
                          if (e.target.closest('.bulk-edit-btn')) return;
                          setSelectedDate(group.date);
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '52px' }}>
                          <span style={{ fontSize: '22px', fontWeight: 700, lineHeight: 1, color: isToday ? 'var(--amber)' : 'var(--text)' }}>{dateObj.getDate()}</span>
                          <span style={{ fontSize: '11px', color: 'var(--text-3)', textTransform: 'uppercase' }}>{dateObj.toLocaleDateString('th-TH', { month: 'short' })}</span>
                        </div>
                        <div style={{ width: '1px', height: '36px', background: 'var(--border)' }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '13.5px', fontWeight: 600, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span>{dateLabel}</span>
                            {isToday && <span className="status-pill warning" style={{ fontSize: '9px', padding: '1px 6px' }}>วันนี้</span>}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-3)', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <span>{group.skuCount} SKU</span>
                            <span>FC รวม {group.totalQty.toLocaleString()} ชิ้น</span>
                            <span style={{ color: 'var(--amber)' }}>฿{formatPrice(group.totalValue)}</span>
                          </div>
                          <div style={{ marginTop: '6px', display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
                            {group.importCount > 0 && <span className="status-pill success" style={{ fontSize: '9px', padding: '1px 6px' }}>นำเข้า {group.importCount}</span>}
                            {group.editCount > 0 && <span className="status-pill warning" style={{ fontSize: '9px', padding: '1px 6px' }}>แก้ไข {group.editCount}</span>}
                            {group.shiftCount > 0 && <span className="status-pill info" style={{ fontSize: '9px', padding: '1px 6px' }}>เลื่อน {group.shiftCount}</span>}
                            <span style={{ width: '1px', height: '12px', background: 'var(--border)', margin: '0 2px' }} />
                            {group.skus.slice(0, 4).map(s => (
                              <span key={s.sku} style={{ fontSize: '10px', background: 'var(--panel-2)', borderRadius: '4px', padding: '2px 6px', color: 'var(--text-2)', fontFamily: 'monospace' }}>{s.sku}</span>
                            ))}
                            {group.skus.length > 4 && <span style={{ fontSize: '10px', color: 'var(--text-3)' }}>+{group.skus.length - 4} อื่นๆ</span>}
                          </div>
                        </div>
                        {isAdmin && (
                          <button
                            className="btn btn-secondary bulk-edit-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              const newDate = window.prompt(`เปลี่ยนวันที่ของรอบอัปเดต (${group.date})\nกรุณาระบุวันที่ใหม่ (YYYY-MM-DD):`, group.date);
                              if (newDate && newDate !== group.date) {
                                if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
                                  showToast('รูปแบบวันที่ไม่ถูกต้อง กรุณาใช้ YYYY-MM-DD', 'error');
                                  return;
                                }
                                updateForecastBatchDate(group.date, newDate);
                              }
                            }}
                            style={{ fontSize: '11px', padding: '6px 10px', flexShrink: 0 }}
                          >
                            <Calendar size={12} />
                            <span>แก้วันที่</span>
                          </button>
                        )}
                        <ChevronDown size={16} style={{ color: 'var(--text-3)', transform: 'rotate(-90deg)', flexShrink: 0 }} />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()
        )}

        {viewMode === 'list' && selectedDate && (
          /* ======================== DATE DETAIL → SKU LIST ======================== */
          (() => {
            const group = fcByDate.find(g => g.date === selectedDate);
            if (!group) return <p>ไม่พบข้อมูลวันที่เลือก</p>;
            const dateObj = new Date(selectedDate + 'T00:00:00');
            const dateLabel = dateObj.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
            
            // Extract and sort all unique months updated in this date group
            const groupMonths = [...new Set(group.skus.flatMap(s => s.entries.map(e => e.effectiveMonth)))].sort();

            return (
              <div>
                <button type="button" className="btn btn-secondary" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => setSelectedDate(null)}>
                  <span>&larr; ย้อนกลับไปรายการวันที่</span>
                </button>
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>FC อัปเดตวันที่</div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '4px 0 0' }}>{dateLabel}</h3>
                  <div style={{ fontSize: '12.5px', color: 'var(--text-2)', marginTop: '6px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span><strong>{group.skuCount}</strong> SKU</span>
                    <span>FC รวม <strong>{group.totalQty.toLocaleString()}</strong> ชิ้น</span>
                    <span style={{ color: 'var(--amber)', fontWeight: 600 }}>฿{formatPrice(group.totalValue)}</span>
                    <span style={{ width: '1px', height: '14px', background: 'var(--border)' }} />
                    {group.importCount > 0 && <span className="status-pill success" style={{ fontSize: '9px', padding: '1px 6px' }}>นำเข้า {group.importCount}</span>}
                    {group.editCount > 0 && <span className="status-pill warning" style={{ fontSize: '9px', padding: '1px 6px' }}>แก้ไข {group.editCount}</span>}
                    {group.shiftCount > 0 && <span className="status-pill info" style={{ fontSize: '9px', padding: '1px 6px' }}>เลื่อน {group.shiftCount}</span>}
                  </div>
                </div>
                <div className="premium-table-wrapper" style={{ overflowX: 'auto' }}>
                  <table className="premium-table" style={{ minWidth: '800px', width: '100%' }}>
                    <thead>
                      <tr>
                        <th>รหัสสินค้า</th>
                        <th>แบรนด์</th>
                        <th>ชื่อสินค้า</th>
                        <th>หมวด</th>
                        {groupMonths.map(m => (
                          <th key={m} style={{ textAlign: 'center', minWidth: '100px' }}>
                            {formatMonthShort(m)}
                          </th>
                        ))}
                        <th style={{ textAlign: 'right', minWidth: '110px' }}>จำนวนรวม (ชิ้น)</th>
                        <th style={{ textAlign: 'right', minWidth: '110px' }}>มูลค่ารวม</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.skus.map(s => {
                        const totalQty = s.entries.reduce((sum, e) => sum + e.quantity, 0);
                        return (
                          <tr key={s.sku} className="clickable-row" onClick={() => { setSelectedSku(s.sku); setViewMode('detail'); }}>
                            <td>
                              <span style={{ fontFamily: 'monospace', fontWeight: 'bold', fontSize: '13px' }}>{s.sku}</span>
                            </td>
                            <td><span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{products.find(p => p.sku === s.sku)?.brand || '-'}</span></td>
                            <td><strong>{s.name}</strong></td>
                            <td><span style={{ fontSize: '12px', color: 'var(--text-2)' }}>{s.category}</span></td>
                            {groupMonths.map(m => {
                              const entry = s.entries.find(e => e.effectiveMonth === m);
                              if (!entry) {
                                return (
                                  <td key={m} align="center" style={{ opacity: 0.15 }}>-</td>
                                );
                              }
                              return (
                                <td key={m} align="center">
                                  <div style={{ fontWeight: 600, fontSize: '13px' }}>
                                    {entry.quantity.toLocaleString()}
                                  </div>
                                  <div style={{ display: 'flex', gap: '3px', justifyContent: 'center', marginTop: '2px' }}>
                                    <span className={`status-pill ${entry.source === 'import' ? 'success' : entry.source === 'edit' ? 'warning' : 'info'}`} style={{ fontSize: '8px', padding: '0 4px', height: '14px', lineHeight: '14px', border: 'none' }}>
                                      {entry.source === 'import' ? 'นำเข้า' : entry.source === 'edit' ? 'แก้ไข' : 'เลื่อน'}
                                    </span>
                                    <span style={{ fontSize: '8px', color: 'var(--blue)', background: 'var(--blue-soft)', borderRadius: '4px', padding: '0 4px', height: '14px', lineHeight: '14px' }}>
                                      V{entry.version}
                                    </span>
                                  </div>
                                </td>
                              );
                            })}
                            <td align="right">
                              <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{totalQty.toLocaleString()}</span>
                            </td>
                            <td align="right">
                              <span style={{ color: 'var(--amber)', fontWeight: 'bold', fontVariantNumeric: 'tabular-nums' }}>
                                {formatPrice(totalQty * s.price)}
                              </span>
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

        {viewMode !== 'list' && (
          /* ======================== DETAIL VIEW ======================== */
          (() => {
            const prod = products.find((p) => p.sku === selectedSku);
            const stat = productStats[selectedSku];
            if (!prod) return <p>ไม่พบสินค้า</p>;

            const prodForecasts = forecasts.filter((f) => f.productSku === selectedSku)
              .slice().sort((a, b) => (a.effectiveMonth || a.month).localeCompare(b.effectiveMonth || b.month));
            const timeline = buildForecastTimeline(selectedSku);

            return (
              <div>
                <button type="button" className="btn btn-secondary" style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={() => { setViewMode('list'); }}>
                  <span>&larr; {selectedDate ? 'ย้อนกลับไปรายการ SKU' : 'ย้อนกลับไปรายการวันที่'}</span>
                </button>

                {/* Header Grid: Product Info Card on left, KPI Cards 2x2 on right */}
                <div className="forecast-detail-top-grid" style={{ marginBottom: '20px' }}>
                  {/* Left: Product Card with integrated product details */}
                  <div className="fc-product-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
                        <span className="status-pill warning" style={{ fontSize: '10px' }}>Forecast Detail</span>
                        <span className="fc-card-sku">SKU: {prod.sku}</span>
                      </div>
                      <h3 className="fc-card-title" style={{ fontSize: '18px', marginBottom: '16px', fontWeight: 700 }}>{prod.name}</h3>
                      
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px', borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '6px' }}>
                          <span style={{ color: 'var(--text-3)' }}>หมวดหมู่</span>
                          <span style={{ fontWeight: 600 }}>{prod.category || '-'}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '6px' }}>
                          <span style={{ color: 'var(--text-3)' }}>ขนาดบรรจุ</span>
                          <span style={{ fontWeight: 600 }}>{prod.volume}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '6px' }}>
                          <span style={{ color: 'var(--text-3)' }}>ราคาต่อหน่วย</span>
                          <span style={{ fontWeight: 600, color: 'var(--amber)' }}>{formatPrice(prod.price)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '6px' }}>
                          <span style={{ color: 'var(--text-3)' }}>จำนวน Forecast ทั้งหมด</span>
                          <span style={{ fontWeight: 600 }}>{stat.fcCount} รายการ</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'var(--text-3)' }}>อัปเดตล่าสุด</span>
                          <span style={{ fontSize: '11px', fontWeight: 600 }}>{stat.latestUpdate ? formatDateTime(stat.latestUpdate) : '-'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: KPI Cards in 2x2 grid */}
                  <div className="forecast-detail-kpi-grid-2x2">
                    <div className="fc-product-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>FC สะสมรวม</div>
                      <div className="fc-card-stat-value qty" style={{ fontSize: '20px' }}>{stat.totalQty.toLocaleString()}<small className="unit-text">ชิ้น</small></div>
                    </div>
                    <div className="fc-product-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>มูลค่า FC รวม</div>
                      <div className="fc-card-stat-value value" style={{ fontSize: '20px' }}>{formatPrice(stat.totalValue)}</div>
                    </div>
                    <div className="fc-product-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>เวอร์ชันล่าสุด</div>
                      <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--blue, #60a5fa)' }}>V{stat.latestVersion}</div>
                    </div>
                    <div className="fc-product-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <div style={{ fontSize: '10px', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>เดือนที่มีข้อมูล</div>
                      <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--violet)' }}>{stat.activeMonths}<small className="unit-text">เดือน</small></div>
                    </div>
                  </div>
                </div>

                {/* Tab Bar */}
                <div style={{ display: 'flex', gap: 0, borderBottom: '2px solid var(--border)', marginBottom: '20px' }}>
                  {[
                    { id: 'grid', label: 'Forecast รายเดือน', icon: <Calendar size={13} /> },
                    { id: 'timeline', label: 'ประวัติการอัปเดต', icon: <History size={13} /> },
                    { id: 'summary', label: 'สรุปภาพรวม', icon: <BarChart3 size={13} /> },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      className="btn"
                      onClick={() => setDetailTab(tab.id)}
                      style={{
                        padding: '10px 20px',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: detailTab === tab.id ? 'var(--amber)' : 'var(--text-3)',
                        background: 'transparent',
                        border: 'none',
                        borderBottom: detailTab === tab.id ? '2px solid var(--amber)' : '2px solid transparent',
                        marginBottom: '-2px',
                        borderRadius: 0,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        height: 'auto',
                        minWidth: 'auto',
                      }}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>

                {/* Tab Content: Month Grid (Table Row) + Forecast Items List */}
                {detailTab === 'grid' && (
                  <div>
                    {/* Compact Table Row Grid */}
                    <div className="scroll-x-container" style={{ marginBottom: '20px' }}>
                      <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden', minWidth: '720px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)' }}>
                          {months.map(m => {
                            const monthLabel = new Date(m + '-02').toLocaleDateString('th-TH', { month: 'short' });
                            return <div key={m} style={{ padding: '6px 8px', textAlign: 'center', background: 'var(--panel-2)', fontSize: '10px', fontWeight: 600, color: 'var(--text-3)', borderBottom: '1px solid var(--border)' }}>{monthLabel}</div>;
                          })}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)' }}>
                          {months.map(m => {
                            const cellNatives = prodForecasts.filter(fc => fc.month === m && fc.effectiveMonth === m);
                            const cellShiftedIns = prodForecasts.filter(fc => fc.effectiveMonth === m && fc.month !== m);
                            const cellQty = cellNatives.reduce((s, f) => s + f.quantity, 0) + cellShiftedIns.reduce((s, f) => s + f.quantity, 0);
                            const ver = cellNatives[0]?.version || cellShiftedIns[0]?.version || null;
                            const isLocked = isForecastLocked(forecasts, prod.sku, m);
                            return (
                              <div key={m} style={{ padding: '10px 8px', textAlign: 'center', background: 'var(--panel)', borderRight: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                                <div style={{ fontSize: '16px', fontWeight: 700 }}>{cellQty > 0 ? cellQty.toLocaleString() : <span style={{ opacity: 0.2 }}>-</span>}</div>
                                {ver && <div style={{ fontSize: '9px', color: 'var(--blue, #60a5fa)', marginTop: '2px' }}>V{ver}</div>}
                                {isLocked && <CheckCircle size={9} style={{ color: 'var(--green)', marginTop: '2px' }} />}
                              </div>
                            );
                          })}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)' }}>
                          {months.map((m) => {
                            const cellRes = getReconciliationStatus(prod.sku, m);
                            const hasFcOrPo = cellRes.fcQty > 0 || cellRes.poQty > 0;
                            
                            let coveragePct = 0;
                            if (cellRes.fcQty > 0) {
                              coveragePct = Math.min((cellRes.poQty / cellRes.fcQty) * 100, 100);
                            } else if (cellRes.poQty > 0) {
                              coveragePct = 100;
                            }
                            
                            let statusColor = 'var(--text-3)';
                            let barColor = 'var(--border-strong)';
                            let statusLabel = '-';
                            
                            switch (cellRes.status) {
                              case 'match':
                                statusColor = 'var(--green)';
                                barColor = 'var(--green)';
                                statusLabel = 'ครบ';
                                break;
                              case 'covered':
                                statusColor = 'var(--green)';
                                barColor = 'var(--green)';
                                statusLabel = 'ชดเชย';
                                break;
                              case 'over':
                                statusColor = 'var(--teal)';
                                barColor = 'var(--teal)';
                                statusLabel = 'PO เกิน';
                                break;
                              case 'discrepancy':
                                statusColor = 'var(--amber)';
                                barColor = 'var(--amber)';
                                statusLabel = `ขาด (${Math.round(coveragePct)}%)`;
                                break;
                              case 'pending':
                                statusColor = 'var(--red)';
                                barColor = 'var(--red)';
                                statusLabel = 'รอ PO';
                                break;
                              case 'shifted':
                                statusColor = 'var(--shift-color)';
                                barColor = 'var(--shift-color)';
                                statusLabel = 'เลื่อน';
                                break;
                              case 'unforecasted':
                                statusColor = 'var(--violet)';
                                barColor = 'var(--violet)';
                                statusLabel = 'นอกแผน';
                                break;
                              default:
                                statusLabel = '-';
                            }
                            
                            return (
                              <div key={m} style={{ padding: '6px 4px', background: 'var(--panel)', borderRight: '1px solid var(--border)', borderBottom: '1px solid var(--border)', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center', justifyContent: 'center' }}>
                                <span style={{ fontSize: '9px', fontWeight: '700', color: statusColor, whiteSpace: 'nowrap' }}>
                                  {statusLabel}
                                </span>
                                {hasFcOrPo && cellRes.status !== 'none' && (
                                  <div style={{ height: '3px', width: '80%', background: 'var(--border)', borderRadius: '2px', overflow: 'hidden' }} title={`PO Coverage: ${coveragePct.toFixed(0)}%`}>
                                    <div style={{ height: '100%', width: `${coveragePct}%`, backgroundColor: barColor, borderRadius: '2px' }} />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Forecast Items List */}
                    <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <FileCheck size={14} style={{ color: 'var(--accent)' }} />
                      <span>รายการ Forecast ทั้งหมด</span>
                      <span className="status-pill info" style={{ fontSize: '10px', marginLeft: '6px' }}>{prodForecasts.length} รายการ</span>
                    </div>
                    <div className="premium-table-wrapper">
                      <table className="premium-table" style={{ width: '100%' }}>
                        <thead>
                          <tr>
                            <th>รอบเดือน (Original)</th>
                            <th style={{ textAlign: 'right' }}>จำนวน (ชิ้น)</th>
                            <th style={{ textAlign: 'right' }}>มูลค่า (บาท)</th>
                            <th style={{ textAlign: 'center' }}>เวอร์ชัน</th>
                            <th>อัปเดตล่าสุด</th>
                            <th style={{ textAlign: 'center' }}>สถานะ</th>
                            <th style={{ textAlign: 'center', width: '100px' }}>การกระทำ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {prodForecasts.map(fc => {
                            const isLocked = isForecastLocked(forecasts, fc.productSku, fc.effectiveMonth);
                            return (
                              <tr key={fc.id}>
                                <td>{formatMonthShort(fc.month)}</td>
                                <td style={{ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{fc.quantity.toLocaleString()}</td>
                                <td style={{ textAlign: 'right', color: 'var(--amber)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(fc.quantity * prod.price)}</td>
                                <td style={{ textAlign: 'center' }}><span className="fc-version-tag">V{fc.version}</span></td>
                                <td style={{ fontSize: '11px', color: 'var(--text-3)' }}>{fc.updatedAt ? formatDateTime(fc.updatedAt) : '-'}</td>
                                <td style={{ textAlign: 'center' }}>
                                  {isLocked
                                    ? <span className="status-pill success" style={{ fontSize: '10px', padding: '2px 8px' }}><CheckCircle size={9} /> Locked</span>
                                    : <span className="status-pill warning" style={{ fontSize: '10px', padding: '2px 8px' }}>Open</span>
                                  }
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                                    {isEditor && (
                                      <button className="action-btn edit" title="แก้ไข" onClick={() => handleStartEdit(fc)}>
                                        <Edit2 size={16} />
                                      </button>
                                    )}
                                    {isAdmin && (
                                      <button className="action-btn delete" title="ลบ" onClick={() => handleDeleteForecast(fc)}>
                                        <Trash2 size={16} />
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
                )}

                {/* Tab Content: Timeline */}
                {detailTab === 'timeline' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {/* Batch Impact Analysis */}
                    {(() => {
                      const batches = getFcBatches(selectedSku);
                      if (batches.length <= 1) return null;

                      return (
                        <div style={{ border: '1px solid var(--amber)', borderRadius: 'var(--radius)', padding: '20px', background: 'var(--panel)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                            <TrendingUp size={16} style={{ color: 'var(--amber)' }} />
                            <span style={{ fontSize: '14px', fontWeight: 600 }}>วิเคราะห์การเปลี่ยนแปลง FC</span>
                            <span className="status-pill warning" style={{ marginLeft: 'auto', fontSize: '10px' }}>{batches.length} Batch</span>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            {batches.slice(1).reverse().map((batch, batchIdx) => {
                              const prevBatch = batches[batches.indexOf(batch) - 1];
                              const diff = diffFcBatches(prevBatch.snapshot, batch.snapshot, selectedSku);
                              const hasChanges = diff.lockedBreaks.length > 0 || diff.shifts.length > 0 || diff.increases.length > 0 || diff.decreases.length > 0 || diff.added.length > 0 || diff.removed.length > 0;
                              if (!hasChanges) return null;

                              const formatDateLabel = (dateStr) => {
                                const dt = new Date(dateStr.includes('T') ? dateStr : dateStr + 'T12:00:00Z');
                                if (isNaN(dt.getTime())) return dateStr;
                                const dd = String(dt.getDate()).padStart(2, '0');
                                const mm = String(dt.getMonth() + 1).padStart(2, '0');
                                const yyyy = dt.getFullYear();
                                const hasTime = dateStr.includes('T') && !dateStr.endsWith('T12:00:00Z') && !dateStr.endsWith('T12:00:00.000Z');
                                if (hasTime) {
                                  const hr = String(dt.getHours()).padStart(2, '0');
                                  const min = String(dt.getMinutes()).padStart(2, '0');
                                  return `${dd}/${mm}/${yyyy} ${hr}:${min} น.`;
                                }
                                return `${dd}/${mm}/${yyyy}`;
                              };
                              const prevDateLabel = formatDateLabel(prevBatch.date);
                              const newDateLabel = formatDateLabel(batch.date);

                              return (
                                <div key={batchIdx} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '14px', background: 'var(--panel-2)' }}>
                                  <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <ArrowRightLeft size={12} style={{ color: 'var(--amber)' }} />
                                    <span>{prevDateLabel}</span>
                                    <span style={{ color: 'var(--text-3)' }}>→</span>
                                    <span>{newDateLabel}</span>
                                    <span style={{ color: 'var(--text-3)', fontSize: '10px', marginLeft: '6px' }}>({batch.updatedMonths.length} เดือนอัปเดต)</span>
                                  </div>

                                  {/* Batch Total Summary — compare against running peak, exclude locked months */}
                                  {(() => {
                                    const filterSnap = (snap) => {
                                      const filtered = {};
                                      Object.entries(snap).forEach(([m, q]) => {
                                        if (!isForecastLocked(forecasts, selectedSku, m)) filtered[m] = q;
                                      });
                                      return filtered;
                                    };

                                    const batchIndex = batches.indexOf(batch);
                                    const priorBatches = batches.slice(0, batchIndex);

                                    // Find running peak total among prior batches (filtered)
                                    let peakTotal = 0;
                                    let peakBatch = priorBatches[0];
                                    priorBatches.forEach(pb => {
                                      const t = Object.values(filterSnap(pb.snapshot)).reduce((s, q) => s + q, 0);
                                      if (t >= peakTotal) {
                                        peakTotal = t;
                                        peakBatch = pb;
                                      }
                                    });

                                    const filteredNew = filterSnap(batch.snapshot);
                                    const newTotal = Object.values(filteredNew).reduce((s, q) => s + q, 0);
                                    const oldTotal = peakTotal;
                                    const totalDiff = newTotal - oldTotal;
                                    const isDecrease = totalDiff < 0;
                                    const isPeakSameAsPrev = peakBatch === prevBatch;

                                    // Build breakdown for decrease
                                    const lostItems = [];
                                    const gainItems = [];
                                    if (isDecrease) {
                                      diff.decreases.forEach(d => lostItems.push({ label: `↓ ลด: ${formatMonthShort(d.month)} ${d.oldQty.toLocaleString()}→${d.newQty.toLocaleString()}`, change: d.diff }));
                                      diff.removed.forEach(r => lostItems.push({ label: `✕ หายไป: ${formatMonthShort(r.month)}`, change: -r.qty }));
                                      diff.increases.forEach(inc => gainItems.push({ label: `↑ ชดเชย: ${formatMonthShort(inc.month)} +${inc.diff.toLocaleString()}`, change: inc.diff }));
                                      diff.added.forEach(a => gainItems.push({ label: `✦ เดือนใหม่: ${formatMonthShort(a.month)} +${a.qty.toLocaleString()}`, change: a.qty }));
                                    }

                                    return (
                                      <div style={{ marginBottom: '10px' }}>
                                        <div style={{
                                          padding: '10px 12px',
                                          borderRadius: isDecrease ? '6px 6px 0 0' : '6px',
                                          background: isDecrease ? 'var(--red-soft)' : 'var(--green-soft)',
                                          border: `1px solid ${isDecrease ? 'var(--red)' : 'var(--green)'}`,
                                          borderBottom: isDecrease ? 'none' : undefined,
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center',
                                          fontSize: '11.5px'
                                        }}>
                                          <div>
                                            <span style={{ color: 'var(--text-2)' }}>
                                              ยอดรวม FC {isPeakSameAsPrev ? '' : '(เทียบ peak)'}:{' '}
                                            </span>
                                            <span style={{ fontWeight: 600 }}>{oldTotal.toLocaleString()}</span>
                                            <span style={{ color: 'var(--text-3)', margin: '0 4px' }}>→</span>
                                            <span style={{ fontWeight: 700 }}>{newTotal.toLocaleString()}</span>
                                            <small className="unit-text"> ชิ้น</small>
                                            <span style={{ fontSize: '9.5px', color: 'var(--text-3)', marginLeft: '6px' }}>
                                              (ไม่รวมเดือน Locked)
                                            </span>
                                          </div>
                                          <span style={{
                                            fontWeight: 700,
                                            color: isDecrease ? 'var(--red)' : 'var(--green)',
                                            fontSize: '12px'
                                          }}>
                                            {isDecrease ? '' : '+'}{totalDiff.toLocaleString()} {isDecrease ? <AlertTriangle size={11} /> : <CheckCircle size={11} />}
                                          </span>
                                        </div>
                                        {isDecrease && (lostItems.length > 0 || gainItems.length > 0) && (
                                          <div style={{
                                            padding: '8px 12px',
                                            borderRadius: '0 0 6px 6px',
                                            border: '1px solid var(--red)',
                                            borderTop: '1px dashed color-mix(in oklab, var(--red) 40%, transparent)',
                                            background: 'color-mix(in oklab, var(--red) 3%, var(--panel))',
                                            fontSize: '10.5px',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '3px'
                                          }}>
                                            <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--red)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}><TrendingDown size={10} /> สาเหตุยอดลด:</div>
                                            {lostItems.map((item, i) => (
                                              <div key={`lost-${i}`} style={{ color: 'var(--red)', paddingLeft: '8px' }}>
                                                {item.label} ({item.change.toLocaleString()})
                                              </div>
                                            ))}
                                            {gainItems.length > 0 && (
                                              <>
                                                <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--green)', marginTop: '2px' }}>ชดเชยบางส่วน:</div>
                                                {gainItems.map((item, i) => (
                                                  <div key={`gain-${i}`} style={{ color: 'var(--green)', paddingLeft: '8px' }}>
                                                    {item.label}
                                                  </div>
                                                ))}
                                              </>
                                            )}
                                            <div style={{ marginTop: '4px', fontWeight: 700, color: 'var(--red)', borderTop: '1px solid color-mix(in oklab, var(--red) 20%, transparent)', paddingTop: '4px' }}>
                                              สุทธิ: {totalDiff.toLocaleString()} ชิ้น
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })()}

                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11.5px' }}>
                                    {diff.lockedBreaks.map((item, i) => (
                                      <div key={`lb-${i}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 10px', background: 'var(--red-soft)', border: '1px solid var(--red)', borderRadius: '6px', color: 'var(--red)', fontWeight: 600 }}>
                                        <span>⚠</span>
                                        <span>Locked Cell แตก: {formatMonthShort(item.month)} — FC {item.oldQty.toLocaleString()}→{item.newQty.toLocaleString()} ({item.diff > 0 ? '+' : ''}{item.diff.toLocaleString()})</span>
                                      </div>
                                    ))}

                                    {diff.shifts.map((item, i) => (
                                      <div key={`sh-${i}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 10px', background: 'color-mix(in oklab, var(--blue) 8%, transparent)', border: '1px solid var(--blue)', borderRadius: '6px', color: 'var(--blue)' }}>
                                        <span>⇀</span>
                                        <span>เลื่อน: {formatMonthShort(item.fromMonth)} ({item.fromQty.toLocaleString()}) → {formatMonthShort(item.toMonth)} ({item.toQty.toLocaleString()})
                                          {item.diff !== 0 && <span style={{ fontWeight: 600 }}> ({item.diff > 0 ? '+' : ''}{item.diff.toLocaleString()})</span>}
                                        </span>
                                      </div>
                                    ))}

                                    {diff.increases.map((item, i) => (
                                      <div key={`inc-${i}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 10px', background: 'var(--red-soft)', borderRadius: '6px', color: 'var(--red)' }}>
                                        <span>↑</span>
                                        <span>เพิ่ม: {formatMonthShort(item.month)} — {item.oldQty.toLocaleString()}→{item.newQty.toLocaleString()} (+{item.diff.toLocaleString()})</span>
                                      </div>
                                    ))}

                                    {diff.decreases.map((item, i) => (
                                      <div key={`dec-${i}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 10px', background: 'var(--green-soft)', borderRadius: '6px', color: 'var(--green)' }}>
                                        <span>↓</span>
                                        <span>ลด: {formatMonthShort(item.month)} — {item.oldQty.toLocaleString()}→{item.newQty.toLocaleString()} ({item.diff.toLocaleString()})</span>
                                      </div>
                                    ))}

                                    {diff.added.map((item, i) => (
                                      <div key={`add-${i}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 10px', background: 'color-mix(in oklab, var(--violet) 8%, transparent)', borderRadius: '6px', color: 'var(--violet)' }}>
                                        <span>✦</span>
                                        <span>เพิ่มเดือนใหม่: {formatMonthShort(item.month)} ({item.qty.toLocaleString()})</span>
                                      </div>
                                    ))}

                                    {diff.removed.map((item, i) => (
                                      <div key={`rem-${i}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 10px', background: 'var(--panel)', borderRadius: '6px', color: 'var(--text-3)', textDecoration: 'line-through' }}>
                                        <X size={10} />
                                        <span>ยกเลิก: {formatMonthShort(item.month)} ({item.qty.toLocaleString()})</span>
                                      </div>
                                    ))}

                                    {diff.skipped.length > 0 && (
                                      <div style={{ fontSize: '10px', color: 'var(--text-3)', marginTop: '4px' }}>
                                        <CheckCircle size={10} style={{ verticalAlign: 'middle', marginRight: '3px' }} />ข้าม (Locked ไม่เปลี่ยน): {diff.skipped.map(s => formatMonthShort(s.month)).join(', ')}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Original Timeline */}
                    <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '20px', background: 'var(--panel)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                        <History size={16} style={{ color: 'var(--accent)' }} />
                        <span style={{ fontSize: '14px', fontWeight: 600 }}>Version Timeline</span>
                        <span className="status-pill info" style={{ marginLeft: 'auto', fontSize: '10px' }}>{timeline.length} กิจกรรม</span>
                      </div>

                      {timeline.length === 0 ? (
                        <p style={{ fontSize: '12px', color: 'var(--text-2)', fontStyle: 'italic', textAlign: 'center', padding: '20px' }}>ยังไม่มีประวัติสำหรับสินค้านี้</p>
                      ) : (
                        <div className="history-timeline" style={{ paddingLeft: '16px' }}>
                          {timeline.map((entry, idx) => {
                            let dotColor = 'var(--accent)';
                            let badge = null;
                            let title = '';
                            let body = null;

                            if (entry.type === 'fc-create') {
                              dotColor = 'var(--green)';
                              badge = <span className="status-pill success" style={{ padding: '0.2rem 0.5rem', fontSize: '10px' }}><TrendingUp size={10} /> สร้าง FC</span>;
                              title = `สร้าง Forecast ใหม่สำหรับ ${formatMonth(entry.month)}`;
                              body = (
                                <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>
                                  จำนวน <strong style={{ color: 'var(--text)' }}>{entry.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small></strong>
                                  {' • '}มูลค่า <strong style={{ color: 'var(--amber)' }}>{formatPrice(entry.quantity * (products.find(p => p.sku === selectedSku)?.price || 0))}</strong>
                                  {' • '}เวอร์ชัน V{entry.version}
                                </div>
                              );
                            } else if (entry.type === 'fc-update') {
                              dotColor = 'var(--amber)';
                              badge = <span className="status-pill warning" style={{ padding: '0.2rem 0.5rem', fontSize: '10px' }}><TrendingUp size={10} /> อัปเดต FC</span>;
                              title = `อัปเดต Forecast สำหรับ ${formatMonth(entry.month)} → V${entry.version}`;
                              body = (
                                <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>
                                  ยอดใหม่ <strong style={{ color: 'var(--text)' }}>{entry.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small></strong>
                                  {' • '}มูลค่า <strong style={{ color: 'var(--amber)' }}>{formatPrice(entry.quantity * (products.find(p => p.sku === selectedSku)?.price || 0))}</strong>
                                  {entry.note && <div style={{ fontSize: '11px', fontStyle: 'italic', marginTop: '4px', padding: '4px 8px', background: 'var(--panel-2)', borderRadius: '4px', display: 'flex', alignItems: 'flex-start', gap: '4px' }}><FileText size={10} style={{ flexShrink: 0, marginTop: '1px' }} />{entry.note}</div>}
                                </div>
                              );
                            } else if (entry.type === 'fc-shift') {
                              dotColor = 'var(--blue, #3b82f6)';
                              badge = <span className="status-pill info" style={{ padding: '0.2rem 0.5rem', fontSize: '10px' }}><Calendar size={10} /> เลื่อนเดือน</span>;
                              title = `เลื่อน Forecast จาก ${formatMonth(entry.month)} → ${formatMonth(entry.effectiveMonth)}`;
                              body = (
                                <div style={{ fontSize: '12px', color: 'var(--text-2)' }}>
                                  จำนวน <strong style={{ color: 'var(--text)' }}>{entry.quantity.toLocaleString()}<small className="unit-text">ชิ้น</small></strong>
                                  {entry.shiftNote && <div style={{ fontSize: '11px', fontStyle: 'italic', marginTop: '4px', padding: '6px 10px', background: 'var(--panel-2)', borderRadius: '4px', borderLeft: '3px solid var(--blue, #3b82f6)', display: 'flex', alignItems: 'flex-start', gap: '4px' }}><MessageSquare size={10} style={{ flexShrink: 0, marginTop: '1px' }} />{entry.shiftNote}</div>}
                                </div>
                              );
                            }

                            // Reconciliation impact for this entry
                            const cellRes = getReconciliationStatus(selectedSku, entry.effectiveMonth || entry.month);
                            let impactLabel = null;
                            if (cellRes && cellRes.status !== 'none') {
                              const statusLabels = {
                                match: '✓ ครบ',
                                over: '◉ PO เกิน',
                                unforecasted: 'นอก FC',
                                discrepancy: '◐ PO ไม่ครบ',
                                pending: '◌ รอ PO',
                                shifted: '⇀ เลื่อน',
                                covered: '✓ ชดเชย'
                              };
                              const statusColors = {
                                match: 'var(--green)',
                                over: 'var(--teal)',
                                unforecasted: 'var(--violet)',
                                discrepancy: 'var(--amber)',
                                pending: 'var(--red)',
                                shifted: 'var(--shift-color)',
                                covered: 'var(--green)'
                              };
                              impactLabel = (
                                <div style={{ marginTop: '6px', padding: '5px 10px', borderRadius: '5px', border: `1px solid ${statusColors[cellRes.status] || 'var(--border)'}`, background: 'var(--panel)', fontSize: '10.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ color: 'var(--text-3)' }}>ผลกระทบ:</span>
                                  <span style={{ fontWeight: 600, color: statusColors[cellRes.status] || 'var(--text-2)' }}>
                                    {statusLabels[cellRes.status] || cellRes.status}
                                  </span>
                                  <span style={{ color: 'var(--text-3)' }}>
                                    (FC:{cellRes.fcQty.toLocaleString()} / PO:{cellRes.poQty.toLocaleString()})
                                  </span>
                                </div>
                              );
                            }

                            return (
                              <div key={idx} className="history-item" style={{ paddingBottom: '22px', position: 'relative' }}>
                                <div className="history-dot" style={{ backgroundColor: dotColor, border: '2px solid var(--panel)', position: 'absolute', left: '-21px', top: '4px', width: '12px', height: '12px', borderRadius: '50%' }}></div>
                                <div style={{ flex: 1 }}>
                                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '5px', flexWrap: 'wrap' }}>
                                    {badge}
                                    <span style={{ fontSize: '11px', color: 'var(--text-3)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Calendar size={10} />{formatDateTime(entry.date)}</span>
                                    <span style={{ fontSize: '11px', color: 'var(--text-3)', marginLeft: 'auto' }}>รอบเดือน: {formatMonthShort(entry.month)}</span>
                                  </div>
                                  <div style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text)', marginBottom: '5px' }}>{title}</div>
                                  {body}
                                  {impactLabel}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Tab Content: Summary */}
                {detailTab === 'summary' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                    {/* ยอดรวม FC ตาม Version */}
                    {(() => {
                      const batches = getFcBatches(selectedSku);
                      if (batches.length === 0) return null;
                      const versionRows = batches.map((batch, idx) => {
                        const total = Object.values(batch.snapshot).reduce((s, q) => s + q, 0);
                        const prevTotal = idx > 0 ? Object.values(batches[idx - 1].snapshot).reduce((s, q) => s + q, 0) : null;
                        const diff = prevTotal !== null ? total - prevTotal : null;
                        const monthCount = Object.keys(batch.snapshot).filter(k => batch.snapshot[k] > 0).length;
                        return { batchIdx: idx + 1, date: batch.date, total, diff, monthCount, snapshot: batch.snapshot };
                      });
                      return (
                        <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '20px', background: 'var(--panel)' }}>
                          <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <TrendingUp size={14} style={{ color: 'var(--amber)' }} />
                            <span>ยอดรวม FC ตาม Version</span>
                            <span className="status-pill info" style={{ marginLeft: 'auto', fontSize: '10px' }}>{batches.length} Version</span>
                          </div>
                          <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '4px', alignItems: 'center' }}>
                            {versionRows.map((row, i) => (
                              <React.Fragment key={i}>
                                <div style={{
                                  minWidth: '80px',
                                  padding: '8px 10px',
                                  borderRadius: '6px',
                                  background: 'var(--panel-2)',
                                  border: '1px solid var(--border)',
                                  textAlign: 'center',
                                  flexShrink: 0
                                }}>
                                  <div style={{ marginBottom: '4px' }}><span className="fc-version-tag" style={{ fontSize: '10px' }}>V{row.batchIdx}</span></div>
                                  <div style={{ fontSize: '13px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{row.total.toLocaleString()}</div>
                                  <div style={{ fontSize: '9px', color: 'var(--text-3)', marginTop: '2px' }}>
                                    {row.monthCount} เดือน
                                  </div>
                                  <div style={{ marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                                    {row.diff === null ? (
                                      <span style={{ fontSize: '9px', color: 'var(--text-3)' }}>เริ่มต้น</span>
                                    ) : (
                                      <span style={{
                                        fontSize: '10px',
                                        fontWeight: 700,
                                        color: row.diff > 0 ? 'var(--green)' : row.diff < 0 ? 'var(--red)' : 'var(--text-3)'
                                      }}>
                                        {row.diff > 0 ? '+' : ''}{row.diff.toLocaleString()}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                {i < versionRows.length - 1 && (
                                  <span style={{ color: 'var(--text-3)', fontSize: '14px', flexShrink: 0 }}>→</span>
                                )}
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* สรุปยอด Forecast รายเดือน */}
                    <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '20px', background: 'var(--panel)' }}>
                      <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <BarChart3 size={14} style={{ color: 'var(--accent)' }} />
                        <span>สรุปยอด Forecast รายเดือน</span>
                      </div>
                      <div className="premium-table-wrapper">
                        <table className="premium-table" style={{ width: '100%' }}>
                          <thead>
                            <tr>
                              <th>เดือน</th>
                              <th style={{ textAlign: 'right' }}>จำนวน (ชิ้น)</th>
                              <th style={{ textAlign: 'right' }}>มูลค่า (บาท)</th>
                              <th style={{ textAlign: 'center' }}>เวอร์ชัน</th>
                            </tr>
                          </thead>
                          <tbody>
                            {months.map(m => {
                              const cellNatives = prodForecasts.filter(fc => fc.month === m && fc.effectiveMonth === m);
                              const cellShiftedIns = prodForecasts.filter(fc => fc.effectiveMonth === m && fc.month !== m);
                              const qty = cellNatives.reduce((s, f) => s + f.quantity, 0) + cellShiftedIns.reduce((s, f) => s + f.quantity, 0);
                              const ver = cellNatives[0]?.version || cellShiftedIns[0]?.version || null;
                              return (
                                <tr key={m}>
                                  <td>{formatMonthShort(m)}</td>
                                  <td style={{ textAlign: 'right', fontWeight: qty > 0 ? 600 : 400, fontVariantNumeric: 'tabular-nums' }}>{qty > 0 ? qty.toLocaleString() : '-'}</td>
                                  <td style={{ textAlign: 'right', color: qty > 0 ? 'var(--amber)' : 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>{qty > 0 ? formatPrice(qty * prod.price) : '-'}</td>
                                  <td style={{ textAlign: 'center' }}>{ver ? <span className="fc-version-tag">V{ver}</span> : '-'}</td>
                                </tr>
                              );
                            })}
                            <tr style={{ borderTop: '2px solid var(--border)', fontWeight: 700 }}>
                              <td>รวม</td>
                              <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{stat.totalQty.toLocaleString()}</td>
                              <td style={{ textAlign: 'right', color: 'var(--amber)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(stat.totalValue)}</td>
                              <td></td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        )}
      </div>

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
        onConfirm={(skus) => { handlePickerBatchConfirm(skus); setPickerOpenForBatch(false); }}
        multiSelect={true}
        title="เลือกหลายสินค้าทีเดียว"
        description="ติ๊กสินค้าที่ต้องการ ระบบจะสร้างแถวให้อัตโนมัติทุกตัว"
      />

      {/* Edit Forecast Overlay */}
      {editingFc && (
        <div className="overlay" style={{ zIndex: 1000 }} onClick={() => setEditingFc(null)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <div>
                <span className="status-pill info" style={{ marginBottom: '0.5rem' }}><span>แก้ไขข้อมูล Forecast</span></span>
                <h2 style={{ fontSize: '18px' }}>แก้ไขรายละเอียดสินค้า</h2>
              </div>
              <button className="drawer-close" onClick={() => setEditingFc(null)}>
                <X size={16} style={{ color: 'var(--text)' }} />
              </button>
            </div>

            <div className="drawer-section">
              <span className="drawer-section-title">สินค้าที่กำลังแก้ไข</span>
              <div className="glass-panel" style={{ padding: '14px', background: 'var(--panel-2)' }}>
                <h4 style={{ fontSize: '13px', marginBottom: '0.25rem' }}>{editingFc.productName}</h4>
                <p style={{ fontSize: '11px', color: 'var(--text-2)', fontFamily: 'monospace' }}>SKU: {editingFc.productSku}</p>
              </div>
            </div>

            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '0 24px' }}>
              <div className="form-group">
                <label>เป้าหมายรอบเดือนตามแผนดั้งเดิม (Original Month)</label>
                <select className="premium-input premium-select" value={editFcMonth} onChange={(e) => { setEditFcMonth(e.target.value); if (editingFc && editingFc.effectiveMonth === editingFc.month) setEditFcEffectiveMonth(e.target.value); }}>
                  {months.map(m => (<option key={m} value={m}>{formatMonth(m)}</option>))}
                </select>
              </div>
              <div className="form-group">
                <label>รอบเดือนที่มีผลผลิตจริง (Effective Month / เลื่อนแผน)</label>
                <select className="premium-input premium-select" value={editFcEffectiveMonth} onChange={(e) => setEditFcEffectiveMonth(e.target.value)}>
                  {months.map(m => (<option key={m} value={m}>{formatMonth(m)}{m !== editFcMonth ? ' (เลื่อนแผน)' : ''}</option>))}
                </select>
              </div>
              <div className="form-group">
                <label>จำนวนชิ้น (ชิ้น)</label>
                <input type="number" className="premium-input" required min="1" value={editFcQty} onChange={(e) => setEditFcQty(e.target.value)} />
              </div>
              <div className="form-group">
                <label>วันที่อัปเดตข้อมูล</label>
                <input type="date" className="premium-input" value={editFcDate} onChange={(e) => setEditFcDate(e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                <button type="submit" className="btn btn-primary" style={{ flexGrow: 1 }}>บันทึกการแก้ไข</button>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingFc(null)}>ยกเลิก</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {confirmDialogProps && <ConfirmDialog {...confirmDialogProps} />}
    </div>
  );
}
