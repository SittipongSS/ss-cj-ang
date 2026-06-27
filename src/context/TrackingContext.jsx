import { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { logAction } from '../services/auditService';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useProducts } from '../hooks/api/useProducts';
import { useForecasts } from '../hooks/api/useForecasts';
import { usePOs } from '../hooks/api/usePOs';
import { setHolidays as setActiveHolidays, THAI_HOLIDAYS } from '../utils/dateHelpers';

const TrackingContext = createContext();

// ===== DB ↔ JS Mapping Helpers =====

const mapProductToDB = (p) => ({
  sku: p.sku,
  name: p.name,
  brand: p.brand || '',
  category: p.category,
  volume: p.volume,
  price: p.price,
  units_per_box: p.unitsPerBox ? Number(p.unitsPerBox) : null,
  formula_name: p.formulaName || '',
  customer_id: p.customerId || null
});

const mapCustomerFromDB = (row) => ({
  id: row.id,
  customerCode: row.customer_code,
  name: row.name,
  contactPerson: row.contact_person || '',
  phone: row.phone || '',
  email: row.email || '',
  address: row.address || '',
  creditTerms: row.credit_terms || '',
  brand: row.brand || '',
  jubiliId: row.jubili_id || '',
});

const mapCustomerToDB = (c) => {
  const obj = {
    customer_code: c.customerCode,
    name: c.name,
    contact_person: c.contactPerson || '',
    phone: c.phone || '',
    email: c.email || '',
    address: c.address || '',
    credit_terms: c.creditTerms || '',
    brand: c.brand || '',
    jubili_id: c.jubiliId || '',
  };
  if (c.id) obj.id = c.id;
  return obj;
};

const mapComponentFromDB = (row) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  category: row.category,
  unit: row.unit,
  costPrice: row.cost_price,
  isActive: row.is_active,
  currentStock: Number(row.current_stock || 0)
});

const mapComponentToDB = (c) => ({
  code: c.code,
  name: c.name,
  category: c.category || '',
  unit: c.unit || '',
  cost_price: Number(c.costPrice ?? c.cost_price ?? 0)
});

const mapProductBomFromDB = (row) => ({
  id: row.id,
  productSku: row.product_sku,
  componentId: row.component_id,
  quantity: Number(row.quantity || 1)
});

const mapProductBomToDB = (b) => {
  const obj = {
    product_sku: b.productSku,
    component_id: b.componentId,
    quantity: Number(b.quantity || 1)
  };
  if (b.id) obj.id = b.id;
  return obj;
};

const mapForecastToDB = (f) => ({
  id: f.id,
  product_sku: f.productSku,
  product_name: f.productName,
  month: f.month,
  quantity: f.quantity,
  version: f.version,
  updated_at: f.updatedAt,
  history: f.history,
  original_month: f.originalMonth,
  effective_month: f.effectiveMonth,
  shift_note: f.shiftNote
});

const mapPOToDB = (p) => ({
  id: p.id,
  po_number: p.poNumber,
  product_sku: p.productSku,
  product_name: p.productName,
  quantity: p.quantity,
  price_per_unit: p.pricePerUnit,
  order_date: p.orderDate,
  received_date: p.receivedDate || p.orderDate,
  delivery_date: p.deliveryDate,
  delivery_month: p.deliveryMonth,
  quote_ref: p.quoteRef || '',
  split_from_po_number: p.splitFromPoNumber || '',
  original_quantity: p.originalQuantity !== null && p.originalQuantity !== undefined ? Number(p.originalQuantity) : Number(p.quantity),
  destination: p.destination || 'บางปะกง'
});

const mapProductionTrackingFromDB = (row) => ({
  id: row.id,
  poId: row.po_id,
  projectId: row.project_id || null,
  productSku: row.product_sku || null,
  quantity: row.quantity !== null && row.quantity !== undefined ? Number(row.quantity) : null,
  source: row.source || 'po',
  quotationRef: row.quotation_ref || '',
  quotationUrl: row.quotation_url || '',
  materialDate: row.material_date,
  packagingDate: row.packaging_date,
  packagingSource: row.packaging_source || 'us',
  qc1Date: row.qc1_date,
  productionDate: row.production_date,
  qc2Date: row.qc2_date,
  deliveryDate: row.delivery_date,
  actualDeliveredDate: row.actual_delivered_date,
  productionNote: row.production_note,
  statusOverride: row.status_override,
  updatedAt: row.updated_at
});

export const TrackingProvider = ({ children }) => {
  // React Query Hooks for core data
  const { data: productsData } = useProducts();
  const { data: forecastsData } = useForecasts();
  const { data: posData } = usePOs();

  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [components, setComponents] = useState([]);
  const [productBom, setProductBom] = useState([]);
  const [forecasts, setForecasts] = useState([]);
  const [pos, setPos] = useState([]);
  const [productionTracking, setProductionTracking] = useState([]);
  const [productTypes, setProductTypes] = useState([]);
  const [holidays, setHolidays] = useState([]); // [{ date, name }] เรียงตามวันที่
  const [toasts, setToasts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [fcPredictions, setFcPredictions] = useState(() => {
    const saved = localStorage.getItem('ss_fc_predictions_v4');
    return saved ? JSON.parse(saved) : {};
  });

  const [poCoverage, setPoCoverage] = useState(() => {
    const saved = localStorage.getItem('ss_po_coverage_v4');
    return saved ? JSON.parse(saved) : {};
  });

  // confirm dialog state (Promise-based — แทน window.confirm)
  const [confirmDialog, setConfirmDialog] = useState(null); // { title, message, resolve }

  // Sync React Query data to local state for backward compatibility
  useEffect(() => {
    if (productsData) setProducts(productsData);
  }, [productsData]);

  useEffect(() => {
    if (forecastsData) setForecasts(forecastsData);
  }, [forecastsData]);

  useEffect(() => {
    if (posData) setPos(posData);
  }, [posData]);

  useEffect(() => {
    const loadSecondaryData = async () => {
      setLoading(true);
      const [ptRes, prodTrackingRes, custRes, compRes, bomRes, holidayRes] = await Promise.all([
        supabase.from('product_types').select('*').order('main_category_code').order('type_code'),
        supabase.from('production_tracking').select('*'),
        supabase.from('customers').select('*'),
        supabase.from('components').select('*'),
        supabase.from('product_bom').select('*'),
        supabase.from('holidays').select('*').order('holiday_date')
      ]);

      if (ptRes.data) setProductTypes(ptRes.data);
      if (prodTrackingRes.data) setProductionTracking(prodTrackingRes.data.map(mapProductionTrackingFromDB));
      if (custRes.data) setCustomers(custRes.data.map(mapCustomerFromDB));
      if (compRes.data) setComponents(compRes.data.map(mapComponentFromDB));
      if (bomRes.data) setProductBom(bomRes.data.map(mapProductBomFromDB));

      // วันหยุด: ถ้าโหลดได้และมีข้อมูล → ใช้ขับเคลื่อนการคำนวณวันทำการทั้งระบบ
      // ถ้าโหลดไม่ได้/ตารางว่าง → fallback ไปใช้ THAI_HOLIDAYS (hardcode) ในโค้ด
      if (holidayRes.data && holidayRes.data.length > 0) {
        const list = holidayRes.data.map((h) => ({ date: h.holiday_date, name: h.name || '' }));
        setHolidays(list);
        setActiveHolidays(list.map((h) => h.date));
      } else {
        setHolidays([...THAI_HOLIDAYS].sort().map((d) => ({ date: d, name: '' })));
        setActiveHolidays([...THAI_HOLIDAYS]);
        if (holidayRes.error) console.warn('holidays table not found — ใช้วันหยุด hardcode ชั่วคราว');
      }

      if (prodTrackingRes.error) console.error('Error loading production tracking:', prodTrackingRes.error);
      if (ptRes.error) console.warn('product_types table not found');
      if (custRes.error) console.warn('customers table not found');
      if (compRes.error) console.warn('components table not found');
      if (bomRes.error) console.warn('product_bom table not found');

      setLoading(false);
    };
    loadSecondaryData();
  }, []);

  // Keep derived data in localStorage
  useEffect(() => {
    localStorage.setItem('ss_po_coverage_v4', JSON.stringify(poCoverage));
  }, [poCoverage]);

  useEffect(() => {
    localStorage.setItem('ss_fc_predictions_v4', JSON.stringify(fcPredictions));
  }, [fcPredictions]);

  // Alert Manager
  const showToast = (message, type = 'success') => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  // Promise-based confirm dialog (แทน window.confirm ที่ block UI)
  const showConfirm = (title, message) => {
    return new Promise((resolve) => {
      setConfirmDialog({ title, message, resolve });
    });
  };

  // ===== Helper: save forecasts array to Supabase (full replace for a set of IDs) =====
  const syncForecasts = async (newForecasts, changedIds) => {
    if (!changedIds || changedIds.length === 0) return;
    const toUpsert = newForecasts.filter(f => changedIds.includes(f.id)).map(mapForecastToDB);
    if (toUpsert.length > 0) {
      const { error } = await supabase.from('forecasts').upsert(toUpsert);
      if (error) console.error('Error syncing forecasts:', error);
    }
  };

  const deleteForecastFromDB = async (id) => {
    const { error } = await supabase.from('forecasts').delete().eq('id', id);
    if (error) console.error('Error deleting forecast:', error);
  };

  // ===== Coverage =====

  const confirmCoverage = (sku, sourceMonth, targetMonth, confirmedQty, updateDateStr) => {
    setForecasts((prev) => {
      let remainingToCover = confirmedQty;
      const next = [...prev];
      const changedIds = [];
      const finalDate = updateDateStr ? combineDateWithCurrentTime(updateDateStr) : new Date().toISOString();

      const availableFcs = next.filter(
        (f) => f.productSku === sku && f.effectiveMonth === targetMonth && f.quantity > 0
      );

      if (availableFcs.length === 0) return prev;

      for (const targetFc of availableFcs) {
        if (remainingToCover <= 0) break;
        
        const targetIndex = next.findIndex(f => f.id === targetFc.id);
        
        if (remainingToCover >= targetFc.quantity) {
          const taken = targetFc.quantity;
          remainingToCover -= taken;
          
          const nextVersion = targetFc.version + 1;
          const updatedHistory = [
            ...targetFc.history,
            {
              version: nextVersion,
              quantity: targetFc.quantity,
              updatedAt: finalDate,
              effectiveMonth: sourceMonth,
              shiftNote: `ดึงยอดไปชดเชยตาม PO ส่วนเกินของเดือน ${sourceMonth}`
            }
          ];
          next[targetIndex] = {
            ...targetFc,
            version: nextVersion,
            effectiveMonth: sourceMonth,
            shiftNote: `ดึงยอดไปชดเชยตาม PO ส่วนเกินของเดือน ${sourceMonth}`,
            updatedAt: finalDate,
            history: updatedHistory
          };
          changedIds.push(targetFc.id);
        } else {
          const taken = remainingToCover;
          remainingToCover = 0;
          
          const remainingQty = targetFc.quantity - taken;
          const origNextVersion = targetFc.version + 1;
          const origUpdatedHistory = [
            ...targetFc.history,
            {
              version: origNextVersion,
              quantity: remainingQty,
              updatedAt: finalDate,
              effectiveMonth: targetFc.effectiveMonth,
              note: `ลดจำนวนลง ${taken.toLocaleString()} ชิ้น เนื่องจากถูกดึงยอดไปชดเชยเดือน ${sourceMonth}`
            }
          ];
          next[targetIndex] = {
            ...targetFc,
            quantity: remainingQty,
            version: origNextVersion,
            updatedAt: finalDate,
            history: origUpdatedHistory
          };
          changedIds.push(targetFc.id);
  
          const newFcItem = {
            id: `fc-pull-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            productSku: sku,
            productName: targetFc.productName,
            month: targetFc.month,
            quantity: taken,
            version: 1,
            updatedAt: finalDate,
            history: [{
              version: 1,
              quantity: taken,
              updatedAt: finalDate,
              effectiveMonth: sourceMonth,
              shiftNote: `ดึงยอดมาชดเชยตาม PO ส่วนเกินของเดือน ${sourceMonth}`
            }],
            originalMonth: targetFc.originalMonth,
            effectiveMonth: sourceMonth,
            shiftNote: `ดึงยอดมาชดเชยตาม PO ส่วนเกินของเดือน ${sourceMonth}`
          };
          next.push(newFcItem);
          changedIds.push(newFcItem.id);
        }
      }

      setTimeout(() => {
        showToast(`ยืนยันการดึงยอด: โยกยอด Forecast เดือน ${new Date(targetMonth + '-02').toLocaleDateString('th-TH', { month: 'long' })} ไปชดเชยเดือน ${new Date(sourceMonth + '-02').toLocaleDateString('th-TH', { month: 'long' })} จำนวน ${confirmedQty.toLocaleString()} ชิ้น สำเร็จ!`, 'success');
        syncForecasts(next, changedIds);
      }, 100);

      return next;
    });
  };

  const removeCoverage = (sku, sourceMonth, targetMonth) => {
    setForecasts((prev) => {
      const pulledIndex = prev.findIndex(
        (f) => f.productSku === sku && f.originalMonth === targetMonth && f.effectiveMonth === sourceMonth
      );
      if (pulledIndex === -1) return prev;

      const pulledFc = prev[pulledIndex];
      const finalDate = new Date().toISOString();
      const next = [...prev];
      const changedIds = [];
      let deletedId = null;

      const originalIndex = next.findIndex(
        (f) => f.productSku === sku && f.originalMonth === targetMonth && f.effectiveMonth === targetMonth
      );

      if (originalIndex > -1) {
        const origFc = next[originalIndex];
        const newQty = origFc.quantity + pulledFc.quantity;
        const nextVersion = origFc.version + 1;
        const updatedHistory = [
          ...origFc.history,
          {
            version: nextVersion,
            quantity: newQty,
            updatedAt: finalDate,
            note: `ยกเลิกการดึงยอดชดเชยของเดือน ${sourceMonth} (ดึงกลับมาเพิ่มจำนวน ${pulledFc.quantity.toLocaleString()} ชิ้น)`
          }
        ];
        next[originalIndex] = {
          ...origFc,
          quantity: newQty,
          version: nextVersion,
          updatedAt: finalDate,
          history: updatedHistory
        };
        changedIds.push(origFc.id);
        deletedId = pulledFc.id;
        next.splice(pulledIndex, 1);
      } else {
        const nextVersion = pulledFc.version + 1;
        const updatedHistory = [
          ...pulledFc.history,
          {
            version: nextVersion,
            quantity: pulledFc.quantity,
            updatedAt: finalDate,
            effectiveMonth: targetMonth,
            shiftNote: `ยกเลิกการดึงยอดชดเชย (ย้ายกลับคืนเดือนเดิม)`
          }
        ];
        next[pulledIndex] = {
          ...pulledFc,
          version: nextVersion,
          effectiveMonth: targetMonth,
          shiftNote: '',
          updatedAt: finalDate,
          history: updatedHistory
        };
        changedIds.push(pulledFc.id);
      }

      setTimeout(() => {
        showToast(`ยกเลิกการดึงยอดชดเชยเรียบร้อยแล้ว`, 'info');
        if (deletedId) deleteForecastFromDB(deletedId);
        syncForecasts(next, changedIds);
      }, 100);

      return next;
    });
  };

  const getCoverageForSource = (sku, sourceMonth) => {
    const results = [];
    forecasts.forEach(f => {
      if (f.productSku === sku && f.effectiveMonth === sourceMonth && f.originalMonth !== sourceMonth) {
        results.push({ targetMonth: f.originalMonth, confirmedQty: f.quantity });
      }
    });
    return results;
  };

  const getCoveredByInfo = (sku, targetMonth) => {
    const results = [];
    forecasts.forEach(f => {
      if (f.productSku === sku && f.originalMonth === targetMonth && f.effectiveMonth !== targetMonth) {
        results.push({ sourceMonth: f.effectiveMonth, confirmedQty: f.quantity });
      }
    });
    return results;
  };

  const getCoverageAnalysis = (sku, sourceMonth, excessQty) => {
    let remaining = excessQty;
    const result = [];
    const [year, m] = sourceMonth.split('-').map(Number);

    for (let i = -6; i <= 6; i++) {
      if (i === 0) continue;
      let nextM = m + i;
      let nextY = year;
      while (nextM > 12) { nextM -= 12; nextY += 1; }
      while (nextM < 1) { nextM += 12; nextY -= 1; }
      const candidateMonth = `${nextY}-${nextM.toString().padStart(2, '0')}`;

      const fcsEffective = forecasts.filter((f) => f.productSku === sku && f.effectiveMonth === candidateMonth);
      const fcQty = fcsEffective.reduce((sum, f) => sum + f.quantity, 0);

      const poQtyCandidate = pos.filter((p) => p.productSku === sku && p.deliveryMonth === candidateMonth)
                       .reduce((sum, p) => sum + p.quantity, 0);

      const coveredByInfo = getCoveredByInfo(sku, candidateMonth);
      const alreadyCoveredFromSource = coveredByInfo.find(c => c.sourceMonth === sourceMonth);

      // แสดง confirmed items เสมอ (แม้ remaining จะหมดแล้ว)
      if (alreadyCoveredFromSource) {
        result.push({
          month: candidateMonth,
          fcQty,
          poQty: poQtyCandidate,
          canCover: alreadyCoveredFromSource.confirmedQty,
          isConfirmed: true,
          confirmedQty: alreadyCoveredFromSource.confirmedQty,
        });
        continue;
      }

      // ถ้า remaining หมดแล้ว ไม่ต้องหา candidate ใหม่
      if (remaining <= 0) continue;

      // เดือน candidate ต้องมี FC มากกว่า PO (มี deficit ที่ต้องการ coverage)
      const deficit = fcQty - poQtyCandidate;
      if (deficit <= 0) continue;

      const canCover = Math.min(remaining, deficit);
      if (canCover <= 0) continue;

      result.push({
        month: candidateMonth,
        fcQty,
        poQty: poQtyCandidate,
        canCover,
        isConfirmed: false,
        confirmedQty: 0,
      });

      remaining -= canCover;
    }
    return result;
  };

  // ===== Customers CRUD =====
  const addCustomer = async (newCustomer) => {
    const { data, error } = await supabase.from('customers').insert(mapCustomerToDB(newCustomer)).select();
    if (error) { 
      console.error('Supabase insert error:', error);
      showToast(`Error: ${error.message}`, 'error'); 
      return false; 
    }
    if (data && data[0]) setCustomers(prev => [...prev, mapCustomerFromDB(data[0])]);
    showToast('เพิ่มลูกค้าสำเร็จ', 'success');
    return true;
  };

  const editCustomer = async (updated) => {
    const { error } = await supabase.from('customers').update(mapCustomerToDB(updated)).eq('id', updated.id);
    if (error) { showToast('Error updating customer', 'error'); return false; }
    setCustomers(prev => prev.map(c => c.id === updated.id ? updated : c));
    showToast('แก้ไขข้อมูลลูกค้าสำเร็จ', 'success');
    return true;
  };

  const deleteCustomer = async (id) => {
    const { error } = await supabase.from('customers').delete().eq('id', id);
    if (error) { showToast('Error deleting customer', 'error'); return false; }
    setCustomers(prev => prev.filter(c => c.id !== id));
    showToast('ลบลูกค้าสำเร็จ', 'success');
    return true;
  };

  // ===== Components CRUD =====
  const addComponent = async (newComponent) => {
    const { data, error } = await supabase.from('components').insert(mapComponentToDB(newComponent)).select();
    if (error) { showToast('Error adding component', 'error'); return false; }
    if (data && data[0]) setComponents(prev => [...prev, mapComponentFromDB(data[0])]);
    showToast('เพิ่ม PM สำเร็จ', 'success');
    return true;
  };

  const editComponent = async (updated) => {
    const { error } = await supabase.from('components').update(mapComponentToDB(updated)).eq('id', updated.id);
    if (error) { showToast('Error updating component', 'error'); return false; }
    setComponents(prev => prev.map(c => c.id === updated.id ? updated : c));
    showToast('แก้ไขข้อมูล PM สำเร็จ', 'success');
    return true;
  };

  const deleteComponent = async (id) => {
    const { error } = await supabase.from('components').delete().eq('id', id);
    if (error) { showToast('Error deleting component', 'error'); return false; }
    setComponents(prev => prev.filter(c => c.id !== id));
    showToast('ลบ PM สำเร็จ', 'success');
    return true;
  };

    // ===== Inventory Movements & Stock =====
    const getInventoryMovements = async (componentId) => {
      const { data, error } = await supabase
        .from('inventory_movements')
        .select('*')
        .eq('component_id', componentId)
        .order('movement_date', { ascending: false });
      
      if (error) {
        console.error('Error fetching inventory movements:', error);
        return [];
      }
      return data;
    };

    const addInventoryMovement = async (componentId, movementType, quantity, referenceId = null, notes = null) => {
      const { error } = await supabase.rpc('record_inventory_movement', {
        p_component_id: componentId,
        p_movement_type: movementType,
        p_quantity: quantity,
        p_reference_id: referenceId,
        p_notes: notes
      });
      if (error) {
        console.error(error);
        showToast('Error recording movement: ' + error.message, 'error');
        return false;
      }
      
      setComponents(prev => prev.map(c => {
        if (c.id === componentId) {
          return {
            ...c,
            currentStock: movementType === 'in' ? c.currentStock + Number(quantity) : c.currentStock - Number(quantity)
          };
        }
        return c;
      }));
      showToast('อัปเดตสต๊อก PM สำเร็จ', 'success');
      return true;
    };

    // referenceId = po_id หรือ project_id, refLabel = ข้อความอ้างอิงในโน้ต (เช่น "PO xxx" / "โปรเจกต์ xxx")
    const processAutoDeduction = async (referenceId, productSku, producedQty, refLabel = '') => {
      const bom = productBom.filter(b => b.productSku === productSku);
      if (!bom || bom.length === 0) {
        showToast('ไม่พบข้อมูล BOM สำหรับสินค้านี้', 'error');
        return false;
      }

      const refId = referenceId ? String(referenceId) : null;
      const noteSrc = refLabel || (refId ? `อ้างอิง ${refId}` : 'ไม่ระบุที่มา');

      let hasError = false;
      for (const item of bom) {
        const totalUsed = Number(item.quantity) * Number(producedQty);
        const { error } = await supabase.rpc('record_inventory_movement', {
          p_component_id: item.componentId,
          p_movement_type: 'auto_deduct',
          p_quantity: totalUsed,
          p_reference_id: refId,
          p_notes: `ตัดสต๊อกอัตโนมัติจาก ${noteSrc} จำนวน ${producedQty} ชิ้น`
        });
        if (error) {
          console.error(error);
          hasError = true;
        } else {
          setComponents(prev => prev.map(c => c.id === item.componentId ? { ...c, currentStock: c.currentStock - totalUsed } : c));
        }
      }

      if (hasError) {
        showToast('เกิดข้อผิดพลาดในการตัดสต๊อกบางรายการ', 'error');
        return false;
      }
      showToast('ตัดสต๊อกตาม BOM เรียบร้อยแล้ว', 'success');
      return true;
    };

  // ===== Holidays CRUD =====
  // ทุกครั้งที่แก้ → อัปเดต state + sync ชุดวันหยุดที่ใช้คำนวณวันทำการ (setActiveHolidays)
  const syncActiveHolidays = (list) => setActiveHolidays(list.map((h) => h.date));

  const addHoliday = async (date, name = '') => {
    if (!date) { showToast('กรุณาระบุวันที่', 'error'); return false; }
    if (holidays.some((h) => h.date === date)) {
      showToast('วันที่นี้เป็นวันหยุดอยู่แล้ว', 'error');
      return false;
    }
    const { error } = await supabase.from('holidays').insert({ holiday_date: date, name: name || '' });
    if (error) { showToast(`เกิดข้อผิดพลาด: ${error.message}`, 'error'); return false; }
    const next = [...holidays, { date, name: name || '' }].sort((a, b) => a.date.localeCompare(b.date));
    setHolidays(next);
    syncActiveHolidays(next);
    showToast('เพิ่มวันหยุดสำเร็จ', 'success');
    logAction({ action: 'CREATE', tableName: 'holidays', recordId: date, description: `เพิ่มวันหยุด ${date} (${name || '-'})` });
    return true;
  };

  const editHoliday = async (date, name) => {
    const { error } = await supabase.from('holidays').update({ name: name || '' }).eq('holiday_date', date);
    if (error) { showToast(`เกิดข้อผิดพลาด: ${error.message}`, 'error'); return false; }
    setHolidays((prev) => prev.map((h) => (h.date === date ? { ...h, name: name || '' } : h)));
    showToast('แก้ไขวันหยุดสำเร็จ', 'success');
    return true;
  };

  const deleteHoliday = async (date) => {
    const { error } = await supabase.from('holidays').delete().eq('holiday_date', date);
    if (error) { showToast(`เกิดข้อผิดพลาด: ${error.message}`, 'error'); return false; }
    const next = holidays.filter((h) => h.date !== date);
    setHolidays(next);
    syncActiveHolidays(next);
    showToast('ลบวันหยุดสำเร็จ', 'info');
    logAction({ action: 'DELETE', tableName: 'holidays', recordId: date, description: `ลบวันหยุด ${date}` });
    return true;
  };

  // ===== Product BOM CRUD =====
  const saveProductBom = async (productSku, bomList) => {
    const { error: delErr } = await supabase.from('product_bom').delete().eq('product_sku', productSku);
    if (delErr) { showToast('Error updating BOM', 'error'); return false; }
    
    if (bomList && bomList.length > 0) {
      const inserts = bomList.map(b => mapProductBomToDB({ ...b, productSku }));
      const { error: insErr, data } = await supabase.from('product_bom').insert(inserts).select();
        if (insErr) { console.error(insErr); showToast('Error: ' + insErr.message, 'error'); return false; }
      
      setProductBom(prev => {
        const others = prev.filter(b => b.productSku !== productSku);
        return [...others, ...data.map(mapProductBomFromDB)];
      });
    } else {
      setProductBom(prev => prev.filter(b => b.productSku !== productSku));
    }
    showToast('อัปเดต BOM สำเร็จ', 'success');
    return true;
  };

  // ===== Products CRUD =====

  const addProduct = async (newProduct) => {
    const exists = products.find((p) => p.sku === newProduct.sku);
    if (exists) {
      showToast(`รหัสสินค้า ${newProduct.sku} มีอยู่ในระบบแล้ว`, 'error');
      return false;
    }
    const created = {
      sku: newProduct.sku.trim(),
      name: newProduct.name.trim(),
      brand: (newProduct.brand || '').trim(),
      category: newProduct.category.trim(),
      volume: newProduct.volume.trim(),
      price: parseFloat(newProduct.price),
      unitsPerBox: newProduct.unitsPerBox ? parseInt(newProduct.unitsPerBox, 10) : null,
      formulaName: (newProduct.formulaName || '').trim(),
      customerId: newProduct.customerId || null
    };

    const { error } = await supabase.from('products').insert(mapProductToDB(created));
    if (error) {
      console.error('Insert error:', error);
      showToast(`เกิดข้อผิดพลาดในการเพิ่มสินค้า: ${error.message}`, 'error');
      return false;
    }

    setProducts((prev) => [...prev, created].sort((a, b) => a.sku.localeCompare(b.sku)));
    showToast(`เพิ่มสินค้าใหม่ ${created.sku} — ${created.name} เรียบร้อยแล้ว`, 'success');
    logAction({
      action: 'CREATE',
      tableName: 'products',
      recordId: created.sku,
      description: `เพิ่มสินค้าใหม่ ${created.sku} — ${created.name}`,
      newData: created
    });
    return true;
  };

  const editProduct = async (sku, updatedFields) => {
    const updated = {
      ...products.find(p => p.sku === sku),
      ...updatedFields,
      price: parseFloat(updatedFields.price || 0),
      unitsPerBox: updatedFields.unitsPerBox ? parseInt(updatedFields.unitsPerBox, 10) : null
    };

    const { error } = await supabase.from('products').update(mapProductToDB(updated)).eq('sku', sku);
    if (error) {
      console.error('Update error:', error);
      showToast(`เกิดข้อผิดพลาดในการแก้ไขสินค้า: ${error.message}`, 'error');
      return false;
    }

    setProducts((prev) => prev.map((p) => (p.sku === sku ? updated : p)));
    showToast(`แก้ไขข้อมูลสินค้า ${updated.name} สำเร็จ`, 'success');
    logAction({
      action: 'UPDATE',
      tableName: 'products',
      recordId: sku,
      description: `แก้ไขข้อมูลสินค้า ${updated.name}`,
      newData: updated
    });
    return true;
  };


  const deleteProduct = async (sku) => {
    // ลบ forecasts และ POs ใน DB พร้อมกัน (cascade) ก่อนลบ product
    const [prodRes, fcRes, poRes] = await Promise.all([
      supabase.from('products').delete().eq('sku', sku),
      supabase.from('forecasts').delete().eq('product_sku', sku),
      supabase.from('purchase_orders').delete().eq('product_sku', sku)
    ]);

    if (prodRes.error) {
      showToast(`เกิดข้อผิดพลาด: ${prodRes.error.message}`, 'error');
      return false;
    }
    if (fcRes.error) console.warn('ลบ Forecast ที่เกี่ยวข้องไม่สำเร็จ:', fcRes.error);
    if (poRes.error) console.warn('ลบ PO ที่เกี่ยวข้องไม่สำเร็จ:', poRes.error);

    const oldProd = products.find(p => p.sku === sku);
    setProducts((prev) => prev.filter((p) => p.sku !== sku));
    setForecasts((prev) => prev.filter((f) => f.productSku !== sku));
    setPos((prev) => prev.filter((po) => po.productSku !== sku));
    showToast(`ลบสินค้า ${sku} และข้อมูลแผนงาน/PO ที่เกี่ยวข้องเรียบร้อยแล้ว`, 'warning');
    logAction({
      action: 'DELETE',
      tableName: 'products',
      recordId: sku,
      description: `ลบสินค้า ${sku} และข้อมูลแผนงาน/PO ที่เกี่ยวข้องเรียบร้อยแล้ว`,
      oldData: oldProd
    });
    return true;
  };

  // Helper to combine user-selected date with current real-time clock (UTC)
  const combineDateWithCurrentTime = (dateString) => {
    if (!dateString) return new Date().toISOString();
    if (dateString.includes('T')) return dateString;
    const now = new Date();
    const hours = String(now.getUTCHours()).padStart(2, '0');
    const minutes = String(now.getUTCMinutes()).padStart(2, '0');
    const seconds = String(now.getUTCSeconds()).padStart(2, '0');
    const ms = String(now.getUTCMilliseconds()).padStart(3, '0');
    return `${dateString}T${hours}:${minutes}:${seconds}.${ms}Z`;
  };

  const isForecastLocked = (currentForecasts, sku, month) => {
    const fcsEffective = currentForecasts.filter((f) => f.productSku === sku && f.effectiveMonth === month);
    const effectiveFcQty = fcsEffective.reduce((sum, f) => sum + f.quantity, 0);
    const activePos = pos.filter((p) => p.productSku === sku && p.deliveryMonth === month);
    const poQty = activePos.reduce((sum, p) => sum + p.quantity, 0);
    return poQty > 0 && effectiveFcQty === poQty;
  };

  // ===== Forecasts CRUD =====

  const addForecast = (newFc) => {
    setForecasts((prev) => {
      const matchIndex = prev.findIndex(
        (f) => f.productSku === newFc.productSku && f.month === newFc.month
      );
      const finalDate = combineDateWithCurrentTime(newFc.updateDate);

      if (matchIndex > -1) {
        const existing = prev[matchIndex];
        const newQty = parseInt(newFc.quantity);
        
        if (existing.quantity === newQty) return prev; // No-op: skip if value is unchanged

        const newUpdateDateStr = newFc.updateDate ? newFc.updateDate.split('T')[0] : new Date().toISOString().split('T')[0];
        const latestHistory = existing.history[existing.history.length - 1];
        const latestDateStr = latestHistory && latestHistory.updatedAt ? latestHistory.updatedAt.split('T')[0] : '';
        
        let nextVersion, updatedHistory;
        
        if (latestDateStr === newUpdateDateStr && latestHistory.source === 'import') {
          // Same-day Consolidation
          nextVersion = existing.version;
          updatedHistory = [...existing.history];
          updatedHistory[updatedHistory.length - 1] = {
            ...latestHistory,
            quantity: newQty,
            updatedAt: finalDate
          };
        } else {
          // Normal Version Bump
          nextVersion = existing.version + 1;
          updatedHistory = [
            ...existing.history,
            { version: nextVersion, quantity: newQty, updatedAt: finalDate, effectiveMonth: existing.effectiveMonth, source: 'import' }
          ];
        }

        const updated = {
          ...existing,
          quantity: newQty,
          version: nextVersion,
          updatedAt: finalDate,
          history: updatedHistory
        };
        const next = [...prev];
        next[matchIndex] = updated;
        showToast(`อัปเดต Forecast ของ ${newFc.productSku} เป็นจำนวน ${newFc.quantity} ชิ้น เรียบร้อย! (V${updated.version})`, 'success');
        syncForecasts(next, [updated.id]);
        logAction({
          action: 'UPDATE',
          tableName: 'forecasts',
          recordId: newFc.productSku,
          description: `อัปเดต Forecast ของ ${newFc.productSku} ประจำเดือน ${newFc.month} เป็นจำนวน ${newFc.quantity} ชิ้น (V${updated.version})`,
          oldData: existing,
          newData: updated
        });
        return next;
      } else {
        const prod = products.find((p) => p.sku === newFc.productSku);
        const created = {
          id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          productSku: newFc.productSku,
          productName: prod ? prod.name : newFc.productSku,
          month: newFc.month,
          quantity: parseInt(newFc.quantity),
          version: 1,
          updatedAt: finalDate,
          history: [{ version: 1, quantity: parseInt(newFc.quantity), updatedAt: finalDate, effectiveMonth: newFc.month, source: 'import' }],
          originalMonth: newFc.month,
          effectiveMonth: newFc.month,
          shiftNote: ''
        };
        showToast(`เพิ่ม Forecast ใหม่สำหรับ ${created.productSku} ประจำเดือน ${newFc.month}`, 'success');
        const next = [...prev, created];
        syncForecasts(next, [created.id]);
        logAction({
          action: 'CREATE',
          tableName: 'forecasts',
          recordId: created.productSku,
          description: `สร้าง Forecast ใหม่สำหรับ ${created.productSku} ประจำเดือน ${newFc.month} จำนวน ${newFc.quantity} ชิ้น`,
          newData: created
        });
        return next;
      }
    });
    setTimeout(() => generateFcPredictions(newFc.productSku), 200);
  };

  const editForecast = (id, updatedFields) => {
    setForecasts((prev) => {
      const index = prev.findIndex((f) => f.id === id);
      if (index === -1) return prev;
      const target = prev[index];
      const finalQty = parseInt(updatedFields.quantity);
      
      if (target.quantity === finalQty) return prev; // No-op: skip if value is unchanged

      const newUpdateDateStr = updatedFields.updateDate ? updatedFields.updateDate.split('T')[0] : new Date().toISOString().split('T')[0];
      const latestHistory = target.history[target.history.length - 1];
      const latestDateStr = latestHistory && latestHistory.updatedAt ? latestHistory.updatedAt.split('T')[0] : '';

      let nextVersion, updatedHistory;
      const finalEffectiveMonth = updatedFields.effectiveMonth || target.effectiveMonth || updatedFields.month;

      if (latestDateStr === newUpdateDateStr && latestHistory.source === 'edit') {
        // Same-day Consolidation
        nextVersion = target.version;
        updatedHistory = [...target.history];
        updatedHistory[updatedHistory.length - 1] = {
          ...latestHistory,
          quantity: finalQty,
          effectiveMonth: finalEffectiveMonth,
          updatedAt: combineDateWithCurrentTime(updatedFields.updateDate)
        };
      } else {
        // Normal Version Bump
        nextVersion = target.version + 1;
        updatedHistory = [
          ...target.history,
          {
            version: nextVersion,
            quantity: finalQty,
            effectiveMonth: finalEffectiveMonth,
            updatedAt: combineDateWithCurrentTime(updatedFields.updateDate),
            source: 'edit'
          }
        ];
      }

      const next = [...prev];
      next[index] = {
        ...target,
        quantity: finalQty,
        version: nextVersion,
        month: updatedFields.month,
        effectiveMonth: finalEffectiveMonth,
        updatedAt: combineDateWithCurrentTime(updatedFields.updateDate),
        history: updatedHistory
      };

      setTimeout(() => {
        showToast(`แก้ไข Forecast ของ ${target.productSku} สำเร็จ`, 'success');
        syncForecasts(next, [id]);
        logAction({
          action: 'UPDATE',
          tableName: 'forecasts',
          recordId: target.productSku,
          description: `แก้ไข Forecast ของ ${target.productSku} ประจำเดือน ${target.month}`,
          oldData: target,
          newData: next[index]
        });
      }, 100);
      return next;
    });
  };

  const resetAllVersionsToV1 = async () => {
    if (!window.confirm("ยืนยันที่จะเคลียร์ประวัติ Version ของ Forecast ทั้งหมด และตั้งค่ายอดปัจจุบันเป็นฐานเริ่มต้น V1 (Peak) หรือไม่?\n\n(ประวัติ Version เดิมทั้งหมดจะถูกล้าง ไม่สามารถย้อนกลับได้)")) return;
    setForecasts(prev => {
      const resetDateStr = new Date().toISOString();
      const next = prev.map(fc => {
        let newHistory = [];
        if (fc.history && Array.isArray(fc.history) && fc.history.length > 0) {
          const latest = fc.history[fc.history.length - 1];
          newHistory = [{ ...latest, version: 1, updatedAt: resetDateStr, source: 'peak' }];
        } else {
          newHistory = [{
            version: 1,
            quantity: fc.quantity,
            updatedAt: resetDateStr,
            effectiveMonth: fc.effectiveMonth || fc.month,
            source: 'peak'
          }];
        }
        return {
          ...fc,
          version: 1,
          updatedAt: resetDateStr,
          history: newHistory
        };
      });

      const toUpsert = next.map(mapForecastToDB);
      supabase.from('forecasts').upsert(toUpsert).then(({error}) => {
         if (error) showToast("เกิดข้อผิดพลาดในการรีเซ็ต: " + error.message, 'error');
         else showToast("ตั้งค่ายอดปัจจุบันเป็นฐานเริ่มต้น V1 (Peak) สำเร็จ!", 'success');
      });
      return next;
    });
  };

  const deleteForecast = (id) => {
    setForecasts((prev) => {
      const target = prev.find((f) => f.id === id);
      if (!target) return prev;

      setTimeout(() => {
        showToast(`ลบ Forecast เรียบร้อยแล้ว`, 'info');
        deleteForecastFromDB(id);
        logAction({
          action: 'DELETE',
          tableName: 'forecasts',
          recordId: target.productSku,
          description: `ลบ Forecast ของ ${target.productSku} ประจำเดือน ${target.month}`,
          oldData: target
        });
      }, 100);
      return prev.filter((f) => f.id !== id);
    });
  };

  const updateForecastBatchDate = async (oldDateStr, newDateStr) => {
    setForecasts(prev => {
      const next = [...prev];
      const changedIds = [];
      let updatedCount = 0;

      const newDateWithTime = combineDateWithCurrentTime(newDateStr);

      for (let i = 0; i < next.length; i++) {
        const fc = next[i];
        if (!fc.history) continue;

        let fcChanged = false;
        const newHistory = fc.history.map(h => {
          if (h.updatedAt && h.updatedAt.split('T')[0] === oldDateStr) {
            fcChanged = true;
            return { ...h, updatedAt: newDateWithTime };
          }
          return h;
        });

        if (fcChanged) {
          const isLatestChanged = newHistory[newHistory.length - 1].updatedAt === newDateWithTime;
          const updatedFc = {
            ...fc,
            history: newHistory,
            updatedAt: isLatestChanged ? newDateWithTime : fc.updatedAt
          };
          next[i] = updatedFc;
          changedIds.push(fc.id);
          updatedCount++;
        }
      }

      if (updatedCount > 0) {
        setTimeout(() => {
          syncForecasts(next, changedIds);
          showToast(`เปลี่ยนวันที่ของรอบเป็น ${newDateStr} สำเร็จ (${updatedCount} รายการ)`, 'success');
        }, 100);
      } else {
         showToast('ไม่พบรายการที่ตรงกับวันที่เดิม', 'error');
      }
      return next;
    });
  };


  // ===== PO CRUD =====

  const addPO = async (newPo) => {
    const prod = products.find((p) => p.sku === newPo.productSku);
    const deliveryDate = newPo.deliveryDate || `${newPo.deliveryMonth || '2026-06'}-15`;
    const deliveryMonth = deliveryDate.substring(0, 7);

    const created = {
      // addPO เป็น event handler (ไม่ใช่ render path) — สร้าง id ชั่วคราวด้วย Date.now()/random ได้ปลอดภัย
      // eslint-disable-next-line react-hooks/purity
      id: `po-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      poNumber: newPo.poNumber,
      productSku: newPo.productSku,
      productName: prod ? prod.name : newPo.productSku,
      quantity: parseInt(newPo.quantity),
      pricePerUnit: prod ? prod.price : 200,
      orderDate: newPo.orderDate || new Date().toISOString().split('T')[0],
      receivedDate: newPo.receivedDate || newPo.orderDate || new Date().toISOString().split('T')[0],
      deliveryDate: deliveryDate,
      deliveryMonth: deliveryMonth,
      quoteRef: newPo.quoteRef || '',
      splitFromPoNumber: newPo.splitFromPoNumber || '',
      originalQuantity: newPo.originalQuantity !== undefined ? Number(newPo.originalQuantity) : Number(newPo.quantity),
      destination: newPo.destination || 'บางปะกง'
    };

    const { error } = await supabase.from('purchase_orders').insert(mapPOToDB(created));
    if (error) {
      showToast(`เกิดข้อผิดพลาด: ${error.message}`, 'error');
      return;
    }

    setPos((prev) => [...prev, created]);
    // refresh คาดการณ์การเลื่อน FC ของ SKU นี้ด้วย pos ชุดใหม่ (เดือนที่เพิ่งได้ PO จะถูกลบคาดการณ์ที่ค้าง)
    generateFcPredictions(created.productSku, [...pos, created]);
    showToast(`ได้รับ PO เลขที่ ${created.poNumber} สำหรับ ${created.productSku} เรียบร้อยแล้ว`, 'success');
    logAction({
      action: 'CREATE',
      tableName: 'purchase_orders',
      recordId: created.poNumber,
      description: `ได้รับ PO เลขที่ ${created.poNumber} สำหรับ ${created.productSku} จำนวน ${created.quantity} ชิ้น`,
      newData: created
    });
  };

  const editPO = async (id, updatedFields) => {
    const prod = products.find((p) => p.sku === updatedFields.productSku);
    const deliveryDate = updatedFields.deliveryDate;
    const deliveryMonth = deliveryDate.substring(0, 7);

    const dbData = {
      po_number: updatedFields.poNumber,
      product_sku: updatedFields.productSku,
      product_name: prod ? prod.name : updatedFields.productSku,
      quantity: parseInt(updatedFields.quantity),
      price_per_unit: prod ? prod.price : 200,
      order_date: updatedFields.orderDate,
      received_date: updatedFields.receivedDate || updatedFields.orderDate,
      delivery_date: deliveryDate,
      delivery_month: deliveryMonth,
      quote_ref: updatedFields.quoteRef || '',
      split_from_po_number: updatedFields.splitFromPoNumber || '',
      original_quantity: updatedFields.originalQuantity !== undefined ? Number(updatedFields.originalQuantity) : Number(updatedFields.quantity),
      destination: updatedFields.destination ?? (pos.find((p) => p.id === id)?.destination) ?? 'บางปะกง'
    };

    const { error } = await supabase.from('purchase_orders').update(dbData).eq('id', id);
    if (error) {
      showToast(`เกิดข้อผิดพลาด: ${error.message}`, 'error');
      return;
    }

    setPos((prev) => {
      const index = prev.findIndex((p) => p.id === id);
      if (index === -1) return prev;
      const target = prev[index];
      const next = [...prev];
      const updatedItem = {
        ...target,
        poNumber: updatedFields.poNumber,
        productSku: updatedFields.productSku,
        productName: prod ? prod.name : updatedFields.productSku,
        quantity: parseInt(updatedFields.quantity),
        pricePerUnit: prod ? prod.price : 200,
        orderDate: updatedFields.orderDate,
        receivedDate: updatedFields.receivedDate || updatedFields.orderDate,
        deliveryDate: deliveryDate,
        deliveryMonth: deliveryMonth,
        quoteRef: updatedFields.quoteRef || '',
        splitFromPoNumber: updatedFields.splitFromPoNumber || '',
        originalQuantity: updatedFields.originalQuantity !== undefined ? Number(updatedFields.originalQuantity) : (target.originalQuantity || Number(updatedFields.quantity)),
        destination: updatedFields.destination ?? target.destination ?? 'บางปะกง'
      };
      next[index] = updatedItem;
      logAction({
        action: 'UPDATE',
        tableName: 'purchase_orders',
        recordId: updatedFields.poNumber,
        description: `แก้ไข PO เลขที่ ${updatedFields.poNumber} สำหรับ ${updatedFields.productSku}`,
        oldData: target,
        newData: updatedItem
      });
      return next;
    });

    // refresh คาดการณ์การเลื่อน FC สำหรับ SKU เดิมและ SKU ใหม่ (เผื่อเดือนส่ง/จำนวน/SKU เปลี่ยน) ด้วย pos ชุดใหม่
    const prevPO = pos.find((p) => p.id === id);
    const newPos = pos.map((p) => p.id === id
      ? { ...p, productSku: updatedFields.productSku, quantity: parseInt(updatedFields.quantity), deliveryMonth }
      : p);
    [...new Set([updatedFields.productSku, prevPO?.productSku].filter(Boolean))]
      .forEach((s) => generateFcPredictions(s, newPos));

    showToast(`แก้ไข PO เลขที่ ${updatedFields.poNumber} เรียบร้อยแล้ว`, 'success');
  };

  const deletePO = async (id) => {
    const target = pos.find((p) => p.id === id);

    const { error } = await supabase.from('purchase_orders').delete().eq('id', id);
    if (error) {
      showToast(`เกิดข้อผิดพลาด: ${error.message}`, 'error');
      return;
    }

    setPos((prev) => prev.filter((p) => p.id !== id));
    if (target) {
      // PO หายไป → เดือนนั้นอาจกลับมาเข้าเงื่อนไขคาดการณ์เลื่อน FC อีกครั้ง จึง refresh ด้วย pos ที่ลบแล้ว
      generateFcPredictions(target.productSku, pos.filter((p) => p.id !== id));
      showToast(`ลบ PO เลขที่ ${target.poNumber} เรียบร้อยแล้ว`, 'info');
      logAction({
        action: 'DELETE',
        tableName: 'purchase_orders',
        recordId: target.poNumber,
        description: `ลบ PO เลขที่ ${target.poNumber} สำหรับ ${target.productSku}`,
        oldData: target
      });
    }
  };

  // ===== Forecast Shift =====

  const updateForecastShift = (fcId, updateFields) => {
    setForecasts((prev) => {
      const targetFc = prev.find(f => f.id === fcId);
      if (!targetFc) return prev;

      const shiftQty = parseInt(updateFields.shiftQty || targetFc.quantity);

      if (isNaN(shiftQty) || shiftQty <= 0 || shiftQty > targetFc.quantity) {
        setTimeout(() => {
          showToast(`จำนวนชิ้นที่ต้องการเลื่อนไม่ถูกต้อง (ต้องอยู่ระหว่าง 1 ถึง ${targetFc.quantity})`, 'error');
        }, 100);
        return prev;
      }

      const next = [...prev];
      const fcIndex = next.findIndex(f => f.id === fcId);
      const finalDate = combineDateWithCurrentTime(updateFields.updateDate);
      const changedIds = [];

      if (shiftQty === targetFc.quantity) {
        showToast(`บันทึกการเลื่อน Forecast ของ ${targetFc.productSku} จากเดือน ${targetFc.month} ไปเดือน ${updateFields.effectiveMonth} สำเร็จ`, 'info');
        const nextVersion = targetFc.version + 1;
        const updatedHistory = [
          ...targetFc.history,
          {
            version: nextVersion,
            quantity: targetFc.quantity,
            updatedAt: finalDate,
            effectiveMonth: updateFields.effectiveMonth,
            shiftNote: updateFields.shiftNote,
            source: 'shift'
          }
        ];
        next[fcIndex] = {
          ...targetFc,
          version: nextVersion,
          effectiveMonth: updateFields.effectiveMonth,
          shiftNote: updateFields.shiftNote,
          updatedAt: finalDate,
          history: updatedHistory
        };
        changedIds.push(targetFc.id);
      } else {
        const remainingQty = targetFc.quantity - shiftQty;
        showToast(`เลื่อนยอดบางส่วนจำนวน ${shiftQty.toLocaleString()} ชิ้น ไปเดือน ${updateFields.effectiveMonth} (ยอดเดิมเหลือในเดือนนี้ ${remainingQty.toLocaleString()} ชิ้น)`, 'info');

        const origNextVersion = targetFc.version + 1;
        const origUpdatedHistory = [
          ...targetFc.history,
          {
            version: origNextVersion,
            quantity: remainingQty,
            updatedAt: finalDate,
            effectiveMonth: targetFc.effectiveMonth,
            note: `ลดจำนวนลง ${shiftQty.toLocaleString()} ชิ้น เนื่องจากแบ่งเลื่อนยอดบางส่วน`,
            source: 'shift'
          }
        ];
        next[fcIndex] = {
          ...targetFc,
          quantity: remainingQty,
          version: origNextVersion,
          updatedAt: finalDate,
          history: origUpdatedHistory
        };
        changedIds.push(targetFc.id);

        const newFcItem = {
          id: `fc-split-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          productSku: targetFc.productSku,
          productName: targetFc.productName,
          month: targetFc.month,
          quantity: shiftQty,
          version: 1,
          updatedAt: finalDate,
          history: [{
            version: 1,
            quantity: shiftQty,
            updatedAt: finalDate,
            effectiveMonth: updateFields.effectiveMonth,
            shiftNote: updateFields.shiftNote,
            source: 'shift'
          }],
          originalMonth: targetFc.originalMonth,
          effectiveMonth: updateFields.effectiveMonth,
          shiftNote: updateFields.shiftNote
        };
        next.push(newFcItem);
        changedIds.push(newFcItem.id);
      }

      setTimeout(() => syncForecasts(next, changedIds), 100);
      return next;
    });
  };

  const updatePOReconciliation = () => {};

  // ===== Reset & Clear =====

  const resetToMock = () => {
    showToast('ฟังก์ชันรีเซ็ตข้อมูลตัวอย่างถูกปิดในโหมด Database', 'info');
  };

  const clearAllData = async (keepProducts = true) => {
    if (keepProducts) {
      await Promise.all([
        supabase.from('forecasts').delete().neq('id', ''),
        supabase.from('purchase_orders').delete().neq('id', '')
      ]);
      setForecasts([]);
      setPos([]);
      setPoCoverage({});
      setFcPredictions({});
      showToast('ล้างข้อมูล Forecast และ PO เรียบร้อยแล้ว (รหัสสินค้ายังคงอยู่)', 'info');
    } else {
      await Promise.all([
        supabase.from('forecasts').delete().neq('id', ''),
        supabase.from('purchase_orders').delete().neq('id', ''),
        supabase.from('products').delete().neq('sku', '')
      ]);
      setProducts([]);
      setForecasts([]);
      setPos([]);
      setPoCoverage({});
      setFcPredictions({});
      showToast('ล้างข้อมูลทั้งหมดในระบบเรียบร้อยแล้ว', 'info');
    }
  };

  // ===== CSV Imports =====

  const importForecastsCSV = async (csvText, updateDate) => {
    try {
      const lines = csvText.trim().split('\n');
      if (lines.length <= 1) throw new Error('ข้อมูลว่างเปล่าหรือมีเพียงหัวตาราง');

      const count = { added: 0, updated: 0 };
      const parsedForecasts = [];
      const finalDate = combineDateWithCurrentTime(updateDate);

      for (let i = 1; i < lines.length; i++) {
        const row = lines[i].split(',').map(s => s.trim());
        if (row.length < 3) continue;
        const [sku, month, qtyStr] = row;
        const qty = parseInt(qtyStr);
        if (!sku || !month || isNaN(qty)) continue;
        parsedForecasts.push({ sku, month, qty });
      }

      const hasLocked = parsedForecasts.some(item => isForecastLocked(forecasts, item.sku, item.month));
      if (hasLocked) {
        const confirmed = await showConfirm(
          'พบ Forecast ที่ Locked',
          'พบข้อมูล Forecast บางรายการในเดือนที่ยอดตรงกับ PO แล้ว (Locked) ต้องการยืนยันนำเข้าและบันทึกทับข้อมูลเดิมหรือไม่?'
        );
        if (!confirmed) return false;
      }

      setForecasts((prev) => {
        const next = [...prev];
        const changedIds = [];

        parsedForecasts.forEach((item) => {
          const matchIndex = next.findIndex(
            (f) => f.productSku === item.sku && f.month === item.month
          );
          const prod = products.find((p) => p.sku === item.sku);

          if (matchIndex > -1) {
            const existing = next[matchIndex];
            next[matchIndex] = {
              ...existing,
              quantity: item.qty,
              version: existing.version + 1,
              updatedAt: finalDate,
              history: [
                ...existing.history,
                { version: existing.version + 1, quantity: item.qty, updatedAt: finalDate, effectiveMonth: existing.effectiveMonth }
              ]
            };
            changedIds.push(existing.id);
            count.updated++;
          } else {
            const newId = `fc-import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            next.push({
              id: newId,
              productSku: item.sku,
              productName: prod ? prod.name : item.sku,
              month: item.month,
              quantity: item.qty,
              version: 1,
              updatedAt: finalDate,
              history: [{ version: 1, quantity: item.qty, updatedAt: finalDate, effectiveMonth: item.month }],
              originalMonth: item.month,
              effectiveMonth: item.month,
              shiftNote: ''
            });
            changedIds.push(newId);
            count.added++;
          }
        });

        setTimeout(() => syncForecasts(next, changedIds), 100);
        return next;
      });

      showToast(`นำเข้า Forecast สำเร็จ: เพิ่มใหม่ ${count.added} รายการ, อัปเดต ${count.updated} รายการ`, 'success');
      const updatedSkus = [...new Set(parsedForecasts.map(item => item.sku))];
      setTimeout(() => updatedSkus.forEach(sku => generateFcPredictions(sku)), 200);
      return true;
    } catch (err) {
      showToast(`เกิดข้อผิดพลาดในการนำเข้าข้อมูล: ${err.message}`, 'error');
      return false;
    }
  };

  // ===== Array-based bulk imports =====

  const importProducts = async (rows, mode = 'upsert') => {
    try {
      if (!rows || rows.length === 0) {
        showToast('ไม่มีข้อมูลสินค้าที่จะนำเข้า', 'error');
        return false;
      }

      const normalized = rows.map(r => ({
        sku: String(r.sku || '').trim(),
        name: String(r.name || '').trim(),
        brand: String(r.brand || '').trim(),
        category: String(r.category || '').trim(),
        volume: String(r.volume || '').trim(),
        price: parseFloat(r.price) || 0,
        unitsPerBox: r.unitsPerBox ? parseInt(r.unitsPerBox, 10) : null
      })).filter(r => r.sku && r.name);

      if (normalized.length === 0) {
        showToast('ข้อมูลสินค้าไม่ถูกต้อง', 'error');
        return false;
      }

      if (mode === 'replace') {
        await supabase.from('products').delete().neq('sku', '');
        const { error } = await supabase.from('products').insert(normalized.map(mapProductToDB));
        if (error) { showToast(`เกิดข้อผิดพลาด: ${error.message}`, 'error'); return false; }
        setProducts(normalized);
        showToast(`แทนที่ข้อมูลสินค้าทั้งหมดด้วย ${normalized.length} รายการ`, 'warning');
        logAction({
          action: 'IMPORT',
          tableName: 'products',
          recordId: 'ALL',
          description: `แทนที่ข้อมูลสินค้าทั้งหมดด้วยการนำเข้า ${normalized.length} รายการ (Replace Mode)`,
          newData: normalized
        });
        return true;
      }

      const { error } = await supabase.from('products').upsert(normalized.map(mapProductToDB));
      if (error) { showToast(`เกิดข้อผิดพลาด: ${error.message}`, 'error'); return false; }

      let added = 0, updated = 0;
      setProducts(prev => {
        const next = [...prev];
        normalized.forEach(item => {
          const idx = next.findIndex(p => p.sku === item.sku);
          if (idx > -1) { next[idx] = { ...next[idx], ...item }; updated++; }
          else { next.push(item); added++; }
        });
        return next;
      });
      showToast(`นำเข้าสินค้าสำเร็จ: เพิ่มใหม่ ${added} รายการ, อัปเดต ${updated} รายการ`, 'success');
      logAction({
        action: 'IMPORT',
        tableName: 'products',
        recordId: 'BATCH',
        description: `นำเข้าสินค้าสำเร็จ: เพิ่มใหม่ ${added} รายการ, อัปเดต ${updated} รายการ`,
        newData: normalized
      });
      return true;
    } catch (err) {
      showToast(`เกิดข้อผิดพลาด: ${err.message}`, 'error');
      return false;
    }
  };

  const importForecasts = async (rows, updateDate, mode = 'upsert') => {
    try {
      if (!rows || rows.length === 0) {
        showToast('ไม่มีข้อมูล Forecast ที่จะนำเข้า', 'error');
        return false;
      }
      const finalDate = combineDateWithCurrentTime(updateDate);

      const normalized = rows.map(r => ({
        productSku: String(r.productSku || '').trim(),
        month: String(r.month || '').trim(),
        quantity: parseInt(r.quantity)
      })).filter(r => r.productSku && r.month && !isNaN(r.quantity));

      if (normalized.length === 0) {
        showToast('ข้อมูล Forecast ไม่ถูกต้อง', 'error');
        return false;
      }

      if (mode === 'replace') {
        const created = normalized.map(item => {
          const prod = products.find(p => p.sku === item.productSku);
          return {
            id: `fc-import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            productSku: item.productSku,
            productName: prod ? prod.name : item.productSku,
            month: item.month,
            quantity: item.quantity,
            version: 1,
            updatedAt: finalDate,
            history: [{ version: 1, quantity: item.quantity, updatedAt: finalDate, effectiveMonth: item.month }],
            originalMonth: item.month,
            effectiveMonth: item.month,
            shiftNote: ''
          };
        });

        // รอ DB สำเร็จก่อน แล้วค่อยอัปเดต state
        const { error: delError } = await supabase.from('forecasts').delete().neq('id', '');
        if (delError) { showToast(`เกิดข้อผิดพลาด: ${delError.message}`, 'error'); return false; }
        const { error: insError } = await supabase.from('forecasts').insert(created.map(mapForecastToDB));
        if (insError) { showToast(`เกิดข้อผิดพลาด: ${insError.message}`, 'error'); return false; }

        setForecasts(created);
        showToast(`แทนที่ Forecast ทั้งหมดด้วย ${created.length} รายการ`, 'warning');
        logAction({
          action: 'IMPORT',
          tableName: 'forecasts',
          recordId: 'ALL',
          description: `แทนที่ Forecast ทั้งหมดด้วยการนำเข้า ${created.length} รายการ (Replace Mode)`,
          newData: created
        });
        return true;
      }

      const hasLocked = normalized.some(item => isForecastLocked(forecasts, item.productSku, item.month));
      if (hasLocked) {
        const confirmed = await showConfirm(
          'พบ Forecast ที่ Locked',
          'พบ Forecast บางรายการในเดือนที่ Locked แล้ว ต้องการนำเข้าทับข้อมูลเดิมหรือไม่?'
        );
        if (!confirmed) return false;
      }

      let added = 0, updated = 0;
      setForecasts(prev => {
        const next = [...prev];
        const changedIds = [];

        normalized.forEach(item => {
          const matchIndex = next.findIndex(f => f.productSku === item.productSku && f.month === item.month);
          const prod = products.find(p => p.sku === item.productSku);
          if (matchIndex > -1) {
            const existing = next[matchIndex];
            next[matchIndex] = {
              ...existing,
              quantity: item.quantity,
              version: existing.version + 1,
              updatedAt: finalDate,
              history: [...existing.history, { version: existing.version + 1, quantity: item.quantity, updatedAt: finalDate, effectiveMonth: existing.effectiveMonth }]
            };
            changedIds.push(existing.id);
            updated++;
          } else {
            const newId = `fc-import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            next.push({
              id: newId,
              productSku: item.productSku,
              productName: prod ? prod.name : item.productSku,
              month: item.month,
              quantity: item.quantity,
              version: 1,
              updatedAt: finalDate,
              history: [{ version: 1, quantity: item.quantity, updatedAt: finalDate, effectiveMonth: item.month }],
              originalMonth: item.month,
              effectiveMonth: item.month,
              shiftNote: ''
            });
            changedIds.push(newId);
            added++;
          }
        });

        setTimeout(() => syncForecasts(next, changedIds), 100);
        return next;
      });

      showToast(`นำเข้า Forecast สำเร็จ: เพิ่มใหม่ ${added} รายการ, อัปเดต ${updated} รายการ`, 'success');
      const updatedSkus = [...new Set(normalized.map(item => item.productSku))];
      setTimeout(() => updatedSkus.forEach(sku => generateFcPredictions(sku)), 200);
      return true;
    } catch (err) {
      showToast(`เกิดข้อผิดพลาด: ${err.message}`, 'error');
      return false;
    }
  };

  const importPOs = async (rows, mode = 'upsert') => {
    try {
      if (!rows || rows.length === 0) {
        showToast('ไม่มีข้อมูล PO ที่จะนำเข้า', 'error');
        return false;
      }

      const normalized = rows.map(r => {
        const prod = products.find(p => p.sku === String(r.productSku || '').trim());
        const deliveryDate = String(r.deliveryDate || '').trim();
        return {
          poNumber: String(r.poNumber || '').trim(),
          productSku: String(r.productSku || '').trim(),
          productName: prod ? prod.name : String(r.productSku || '').trim(),
          quantity: parseInt(r.quantity),
          pricePerUnit: prod ? prod.price : 200,
          orderDate: String(r.orderDate || '').trim(),
          deliveryDate,
          deliveryMonth: deliveryDate.substring(0, 7),
          quoteRef: String(r.quoteRef || '').trim()
        };
      }).filter(r => r.poNumber && r.productSku && !isNaN(r.quantity) && r.deliveryDate);

      if (normalized.length === 0) {
        showToast('ข้อมูล PO ไม่ถูกต้อง', 'error');
        return false;
      }

      if (mode === 'replace') {
        const created = normalized.map(p => ({ ...p, id: `po-import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` }));
        await supabase.from('purchase_orders').delete().neq('id', '');
        const { error } = await supabase.from('purchase_orders').insert(created.map(mapPOToDB));
        if (error) { showToast(`เกิดข้อผิดพลาด: ${error.message}`, 'error'); return false; }
        setPos(created);
        showToast(`แทนที่ PO ทั้งหมดด้วย ${created.length} รายการ`, 'warning');
        return true;
      }

      const hasLocked = normalized.some(item => isForecastLocked(forecasts, item.productSku, item.deliveryMonth));
      if (hasLocked) {
        const confirmed = await showConfirm(
          'พบ PO ในเดือนที่ Locked',
          'พบ PO บางรายการในเดือนที่ Locked แล้ว ต้องการนำเข้าหรือไม่?'
        );
        if (!confirmed) return false;
      }

      let added = 0, updated = 0;
      const newItems = [];
      const updateItems = []; // เก็บไว้ก่อนออกจาก setPos callback เพื่อแก้ stale state

      setPos(prev => {
        const next = [...prev];
        normalized.forEach(item => {
          const idx = next.findIndex(p => p.poNumber === item.poNumber && p.productSku === item.productSku);
          if (idx > -1) {
            const existing = next[idx];
            next[idx] = { ...existing, ...item };
            updateItems.push({ existing, item }); // capture ref ที่ถูกต้อง ไม่ใช่ stale `pos`
            updated++;
          } else {
            const withId = { ...item, id: `po-import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
            next.push(withId);
            newItems.push(withId);
            added++;
          }
        });
        return next;
      });

      // Sync to DB โดยใช้ข้อมูลที่ capture มาจาก callback (ไม่ใช่ stale `pos`)
      if (newItems.length > 0) {
        await supabase.from('purchase_orders').insert(newItems.map(mapPOToDB));
      }
      for (const { existing, item } of updateItems) {
        await supabase.from('purchase_orders').update(mapPOToDB({ ...existing, ...item })).eq('id', existing.id);
      }

      showToast(`นำเข้า PO สำเร็จ: เพิ่มใหม่ ${added} รายการ, อัปเดต ${updated} รายการ`, 'success');
      logAction({
        action: 'IMPORT',
        tableName: 'purchase_orders',
        recordId: 'BATCH',
        description: `นำเข้า PO สำเร็จ: เพิ่มใหม่ ${added} รายการ, อัปเดต ${updated} รายการ`,
        newData: normalized
      });
      return true;
    } catch (err) {
      showToast(`เกิดข้อผิดพลาด: ${err.message}`, 'error');
      return false;
    }
  };

  const importPOsCSV = async (csvText) => {
    try {
      const lines = csvText.trim().split('\n');
      if (lines.length <= 1) throw new Error('ข้อมูลว่างเปล่าหรือมีเพียงหัวตาราง');

      const parsedPOs = [];
      for (let i = 1; i < lines.length; i++) {
        const row = lines[i].split(',').map(s => s.trim());
        if (row.length < 5) continue;
        const [poNumber, sku, qtyStr, orderDate, dateOrMonth] = row;
        const qty = parseInt(qtyStr);
        if (!poNumber || !sku || isNaN(qty) || !dateOrMonth) continue;

        const deliveryDate = dateOrMonth.includes('-') && dateOrMonth.split('-').length === 3
          ? dateOrMonth
          : `${dateOrMonth}-15`;
        const deliveryMonth = deliveryDate.substring(0, 7);

        const prod = products.find((p) => p.sku === sku);
        parsedPOs.push({
          id: `po-import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          poNumber,
          productSku: sku,
          productName: prod ? prod.name : sku,
          quantity: qty,
          pricePerUnit: prod ? prod.price : 200,
          orderDate,
          deliveryDate,
          deliveryMonth
        });
      }

      const hasLocked = parsedPOs.some(item => isForecastLocked(forecasts, item.productSku, item.deliveryMonth));
      if (hasLocked) {
        const confirmed = await showConfirm(
          'พบ PO ในเดือนที่ Locked',
          'พบข้อมูล PO บางรายการในเดือนที่ยอดตรงกับ Forecast แล้ว (Locked) ต้องการยืนยันการนำเข้าข้อมูลหรือไม่?'
        );
        if (!confirmed) return false;
      }

      setPos((prev) => [...prev, ...parsedPOs]);

      // Sync to DB
      (async () => {
        const { error } = await supabase.from('purchase_orders').insert(parsedPOs.map(mapPOToDB));
        if (error) console.error('Error importing POs:', error);
      })();

      showToast(`นำเข้า PO ใหม่สำเร็จจำนวน ${parsedPOs.length} รายการ`, 'success');
      logAction({
        action: 'IMPORT',
        tableName: 'purchase_orders',
        recordId: 'BATCH_CSV',
        description: `นำเข้า PO ใหม่ผ่าน CSV สำเร็จจำนวน ${parsedPOs.length} รายการ`,
        newData: parsedPOs
      });
      return true;
    } catch (err) {
      showToast(`เกิดข้อผิดพลาดในการนำเข้า PO: ${err.message}`, 'error');
      return false;
    }
  };

  // ===== Production Tracking =====

  // ปิด task ผลิตในโปรเจกต์ตามวันที่ stage + เลื่อนโปรเจกต์เป็น Completed เมื่อครบทุก task
  // ปิดโปรเจกต์อัตโนมัติเมื่อ "ส่งมอบจริง" — ช่วงผลิตใช้ 5 stage ฝ่ายผลิตเป็นตัวจริง
  // (ไม่มี task ผลิตในโปรเจกต์ให้ปิดอีกแล้ว — ดูหมายเหตุใน ProjectContext NPD_TEMPLATE)
  const syncProjectProductionTasks = async (projectIds, trackingData) => {
    // ปิดต่อเมื่อมีวันส่งมอบจริง (actualDeliveredDate) เท่านั้น — delivery_date เป็นแค่กำหนดส่งที่วางไว้
    if (!trackingData.actualDeliveredDate) return;

    for (const pid of projectIds) {
      if (!pid) continue;

      // งานจากโปรเจกต์อาจมีหลายล็อต → ปิดโปรเจกต์เมื่อทุกล็อตส่งมอบจริงครบ
      // โปรเจกต์ที่ผูก PO ลูกค้า (ไม่มี row ผูก project_id) → ส่งมอบรอบนี้ถือว่าจบ
      const { data: orders } = await supabase
        .from('production_tracking')
        .select('actual_delivered_date')
        .eq('project_id', pid);

      const allDelivered = (orders && orders.length > 0)
        ? orders.every(o => o.actual_delivered_date)
        : true;

      if (allDelivered) {
        await supabase.from('projects').update({ status: 'Completed', updated_at: new Date().toISOString() }).eq('id', pid);
        console.log(`Project ${pid} marked Completed (all production delivered)`);
      }
    }
  };

  // target: object รายการผลิต (po-origin หรือ project-origin) หรือ string poId (legacy)
  const updateProductionTracking = async (target, trackingData) => {
    const item = (target && typeof target === 'object') ? target : { poId: target, source: 'po' };
    const isProject = item.source === 'project' || (!item.poId && item.projectId);

    const stageData = {
      material_date: trackingData.materialDate || null,
      packaging_date: trackingData.packagingDate || null,
      packaging_source: trackingData.packagingSource || 'us',
      qc1_date: trackingData.qc1Date || null,
      production_date: trackingData.productionDate || null,
      qc2_date: trackingData.qc2Date || null,
      delivery_date: trackingData.deliveryDate || null,
      actual_delivered_date: trackingData.actualDeliveredDate || null,
      production_note: trackingData.productionNote || '',
      status_override: trackingData.statusOverride || null,
      updated_at: new Date().toISOString()
    };

    let savedRow, error;
    if (isProject) {
      // งานจากโปรเจกต์ → update ตาม id ของ production_tracking row
      const res = await supabase.from('production_tracking').update(stageData).eq('id', item.trackingId || item.id).select().single();
      savedRow = res.data; error = res.error;
    } else {
      // งานจาก PO ลูกค้า → upsert ตาม po_id (เดิม)
      const res = await supabase.from('production_tracking').upsert({ po_id: item.poId, ...stageData }, { onConflict: 'po_id' }).select().single();
      savedRow = res.data; error = res.error;
    }

    if (error) {
      showToast(`เกิดข้อผิดพลาดในการบันทึกข้อมูลการผลิต: ${error.message}`, 'error');
      return false;
    }

    setProductionTracking(prev => {
      const mapped = mapProductionTrackingFromDB(savedRow);
      const idx = prev.findIndex(pt => pt.id === mapped.id);
      if (idx > -1) { const next = [...prev]; next[idx] = mapped; return next; }
      return [...prev, mapped];
    });

    // ===== ไหลสถานะกลับ → ปิด task ในโปรเจกต์ =====
    try {
      let projectIds = [];
      if (isProject) {
        projectIds = [item.projectId];
      } else {
        const { data: linkedProjects } = await supabase.from('projects').select('id').eq('po_id', item.poId);
        projectIds = (linkedProjects || []).map(p => p.id);
      }
      await syncProjectProductionTasks(projectIds, trackingData);
    } catch (syncErr) {
      console.error('Error auto-syncing project tasks:', syncErr);
    }

    return true;
  };

  // ===== สร้าง "ใบสั่งผลิต" จากโปรเจกต์ (ไม่ต้องมี PO ลูกค้า) =====
  // project: { id, code, dueDate, ... }
  // items:   [{ productSku, quantity }]
  // opts:    { quotationRef, quotationUrl }
  const createProductionOrders = async (project, items, opts = {}) => {
    const valid = (items || []).filter((it) => it.productSku && Number(it.quantity) > 0);
    if (valid.length === 0) {
      showToast('กรุณาเลือกสินค้าและระบุจำนวนอย่างน้อย 1 รายการ', 'error');
      return false;
    }

    const rows = valid.map((it) => ({
      po_id: null,
      project_id: project.id,
      product_sku: it.productSku,
      quantity: parseInt(it.quantity, 10),
      source: 'project',
      quotation_ref: opts.quotationRef || project.code || null,
      quotation_url: opts.quotationUrl || null,
      // วันส่งมอบเริ่มต้น = กำหนดส่งของโปรเจกต์ (ฝ่ายผลิตปรับ stage ต่อได้)
      delivery_date: project.dueDate || null,
      production_note: '',
      updated_at: new Date().toISOString()
    }));

    const { data, error } = await supabase.from('production_tracking').insert(rows).select();
    if (error) {
      showToast('ส่งเข้าสายผลิตไม่สำเร็จ: ' + error.message, 'error');
      return false;
    }

    setProductionTracking((prev) => [...prev, ...data.map(mapProductionTrackingFromDB)]);
    showToast(`ส่งโปรเจกต์ ${project.code} เข้าสายผลิตแล้ว (${rows.length} รายการ)`, 'success');
    logAction({
      action: 'CREATE',
      tableName: 'production_tracking',
      recordId: project.code,
      description: `ยืนยันเข้าผลิต: ${project.code} — ${rows.length} รายการ (${valid.map((v) => `${v.productSku}×${v.quantity}`).join(', ')})`,
      newData: { projectId: project.id, items: valid }
    });
    return true;
  };

  // ===== แบ่งล็อตส่ง (Split) สำหรับใบสั่งผลิตที่มาจากโปรเจกต์ =====
  // item: รายการผลิต project-origin, round1Qty: จำนวนส่งรอบนี้, newDeliveryDate: กำหนดส่งยอดคงค้าง
  const splitProductionOrder = async (item, round1Qty, newDeliveryDate) => {
    const trackingId = item.trackingId || item.id;
    const total = Number(item.qty);
    const r1 = parseInt(round1Qty, 10);
    const balance = total - r1;

    if (isNaN(r1) || r1 <= 0 || r1 >= total) {
      showToast('จำนวนส่งรอบนี้ต้องมากกว่า 0 และน้อยกว่ายอดทั้งหมด', 'error');
      return false;
    }

    // 1. ลดจำนวนของล็อตปัจจุบันลงเป็นยอดส่งรอบนี้
    const { error: upErr } = await supabase
      .from('production_tracking')
      .update({ quantity: r1, updated_at: new Date().toISOString() })
      .eq('id', trackingId);
    if (upErr) { showToast('แบ่งส่งไม่สำเร็จ: ' + upErr.message, 'error'); return false; }

    // 2. สร้างล็อตใหม่สำหรับยอดคงค้าง (ผูกโปรเจกต์เดิม)
    const newRow = {
      po_id: null,
      project_id: item.projectId,
      product_sku: item.productSku,
      quantity: balance,
      source: 'project',
      quotation_ref: item.poCJ && item.poCJ !== '—' ? item.poCJ : null,
      quotation_url: item.quotationUrl || null,
      delivery_date: newDeliveryDate || null,
      production_note: `ค้างส่งจากล็อตก่อนหน้า (${item.productSku})`,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await supabase.from('production_tracking').insert(newRow).select().single();
    if (error) { showToast('สร้างยอดคงค้างไม่สำเร็จ: ' + error.message, 'error'); return false; }

    // 3. อัปเดต state
    setProductionTracking((prev) => {
      const next = prev.map(pt => pt.id === trackingId ? { ...pt, quantity: r1 } : pt);
      return [...next, mapProductionTrackingFromDB(data)];
    });

    showToast(`แบ่งส่งสำเร็จ: รอบนี้ ${r1.toLocaleString()} ชิ้น · ยกไปล็อตใหม่ ${balance.toLocaleString()} ชิ้น`, 'success');
    logAction({
      action: 'UPDATE',
      tableName: 'production_tracking',
      recordId: item.projectCode || item.poSahamit,
      description: `แบ่งล็อตผลิต ${item.productSku}: ส่งรอบนี้ ${r1} ชิ้น, ยกไปล็อตใหม่ ${balance} ชิ้น (กำหนดส่ง ${newDeliveryDate || '-'})`
    });
    return true;
  };

  // ลบรายการผลิต (production_tracking row) — ใช้กับใบสั่งผลิตจากโปรเจกต์ (source='project')
  const deleteProductionTracking = async (id) => {
    const target = productionTracking.find((pt) => pt.id === id);
    const { error } = await supabase.from('production_tracking').delete().eq('id', id);
    if (error) { showToast('ลบรายการผลิตไม่สำเร็จ: ' + error.message, 'error'); return false; }
    setProductionTracking((prev) => prev.filter((pt) => pt.id !== id));
    showToast('ลบรายการผลิตเรียบร้อยแล้ว', 'info');
    logAction({
      action: 'DELETE',
      tableName: 'production_tracking',
      recordId: target?.productSku || id,
      description: `ลบรายการผลิต ${target?.productSku || ''} (จำนวน ${(target?.quantity ?? 0).toLocaleString()} ชิ้น)`,
      oldData: target
    });
    return true;
  };

  // ===== FC Version Prediction =====

  const getFcVersionChange = (sku, month) => {
    if (isForecastLocked(forecasts, sku, month)) return null;
    const fcs = forecasts.filter(f => f.productSku === sku && f.effectiveMonth === month);
    if (fcs.length === 0) return null;

    let totalDiff = 0;
    let latestVersion = 0;
    let hasVersionUpdate = false;

    fcs.forEach(fc => {
      latestVersion = Math.max(latestVersion, fc.version);
      if (fc.history && fc.history.length >= 2) {
        const curr = fc.history[fc.history.length - 1];
        const prev = fc.history[fc.history.length - 2];
        const isShift = curr.shiftNote || (curr.note && (curr.note.includes('ดึงยอด') || curr.note.includes('เลื่อน') || curr.note.includes('ชดเชย')));
        if (!isShift) {
          totalDiff += curr.quantity - prev.quantity;
          hasVersionUpdate = true;
        }
      }
    });

    if (!hasVersionUpdate) return null;
    const isLocked = isForecastLocked(forecasts, sku, month);
    return { diff: totalDiff, version: latestVersion, isLocked, isLockedBreak: isLocked && totalDiff !== 0 };
  };

  const getFcBatches = (sku) => {
    const skuFcs = forecasts.filter(f => f.productSku === sku);

    // Collect all events sorted by version (append order) — NOT by updatedAt timestamp
    // because updatedAt is user-controlled and may not be chronological.
    const allEvents = [];
    skuFcs.forEach(fc => {
      if (!fc.history) return;
      fc.history.forEach((h, idx) => {
        allEvents.push({ h, fc, globalVer: (h.version || (idx + 1)) });
      });
    });
    if (allEvents.length === 0) return [];

    // Sort events by version, then by updatedAt as tiebreaker
    allEvents.sort((a, b) => a.globalVer - b.globalVer || (a.h.updatedAt || '').localeCompare(b.h.updatedAt || ''));

    // Group events into batches by user-entered date (date portion only), preserving version order
    const batchOrder = [];
    const seen = new Set();
    allEvents.forEach(e => {
      const dateKey = e.h.updatedAt ? e.h.updatedAt.split('T')[0] : '';
      if (!seen.has(dateKey)) { seen.add(dateKey); batchOrder.push(dateKey); }
    });

    // Build snapshots: for each FC, track latest state by version (not timestamp)
    const fcState = {}; // fcId → { quantity, effectiveMonth, version }
    let cumulative = {};

    const batches = batchOrder.map((date) => {
      const prevSnapshot = { ...cumulative };

      // Apply all events at this date (compare date portion only)
      allEvents.filter(e => (e.h.updatedAt || '').split('T')[0] === date).forEach(e => {
        const prev = fcState[e.fc.id];
        if (!prev || e.globalVer > prev.version) {
          fcState[e.fc.id] = {
            quantity: e.h.quantity,
            effectiveMonth: e.h.effectiveMonth || e.fc.effectiveMonth || e.fc.month,
            version: e.globalVer
          };
        }
      });

      // Rebuild snapshot from all FC states
      const snapshot = {};
      Object.values(fcState).forEach(state => {
        const m = state.effectiveMonth;
        snapshot[m] = (snapshot[m] || 0) + state.quantity;
      });

      cumulative = { ...snapshot };

      const updatedMonths = allEvents
        .filter(e => (e.h.updatedAt || '').split('T')[0] === date)
        .map(e => e.h.effectiveMonth || e.fc.effectiveMonth || e.fc.month);

      const eventCount = allEvents.filter(e => (e.h.updatedAt || '').split('T')[0] === date).length;

      return { date, snapshot, prevSnapshot, updatedMonths: [...new Set(updatedMonths)], eventCount };
    });

    return batches;
  };

  const diffFcBatches = (oldSnapshot, newSnapshot, sku) => {
    const allMonths = [...new Set([...Object.keys(oldSnapshot), ...Object.keys(newSnapshot)])].sort();
    const result = {
      lockedBreaks: [], shifts: [], increases: [], decreases: [], added: [], removed: [], skipped: []
    };

    const removedCandidates = [];
    const addedCandidates = [];

    allMonths.forEach(month => {
      const oldQty = oldSnapshot[month] || 0;
      const newQty = newSnapshot[month] || 0;
      const isLocked = isForecastLocked(forecasts, sku, month);

      if (oldQty === newQty && oldQty > 0) {
        if (isLocked) result.skipped.push({ month, qty: newQty });
        return;
      }
      if (isLocked && oldQty !== newQty && oldQty > 0) {
        result.lockedBreaks.push({ month, oldQty, newQty, diff: newQty - oldQty });
        return;
      }
      if (oldQty === 0 && newQty > 0) addedCandidates.push({ month, qty: newQty });
      else if (oldQty > 0 && newQty === 0) removedCandidates.push({ month, qty: oldQty });
      else if (newQty > oldQty) result.increases.push({ month, oldQty, newQty, diff: newQty - oldQty });
      else if (newQty < oldQty) result.decreases.push({ month, oldQty, newQty, diff: newQty - oldQty });
    });

    const unmatchedRemoved = [...removedCandidates];
    const unmatchedAdded = [...addedCandidates];

    while (unmatchedRemoved.length > 0 && unmatchedAdded.length > 0) {
      let bestI = -1, bestJ = -1, bestPct = Infinity;
      for (let i = 0; i < unmatchedRemoved.length; i++) {
        for (let j = 0; j < unmatchedAdded.length; j++) {
          const pct = Math.abs(unmatchedRemoved[i].qty - unmatchedAdded[j].qty) / Math.max(unmatchedRemoved[i].qty, 1);
          if (pct < bestPct) { bestPct = pct; bestI = i; bestJ = j; }
        }
      }
      if (bestPct <= 0.5) {
        const rem = unmatchedRemoved.splice(bestI, 1)[0];
        const add = unmatchedAdded.splice(bestJ, 1)[0];
        result.shifts.push({
          fromMonth: rem.month, toMonth: add.month,
          fromQty: rem.qty, toQty: add.qty,
          diff: add.qty - rem.qty,
          diffPct: Math.round(((add.qty - rem.qty) / rem.qty) * 100)
        });
      } else break;
    }

    result.added.push(...unmatchedAdded);
    result.removed.push(...unmatchedRemoved);
    return result;
  };

  // Returns diff between the two most recent FC batches for a SKU,
  // plus cutoff month (latest batch date + 3 months) and which months
  // had FC increase on top of a previously-matched (FC===PO) state.
  const getLatestBatchDiff = (sku) => {
    const batches = getFcBatches(sku);
    if (batches.length < 2) return null;

    const latest = batches[batches.length - 1];
    const prev = batches[batches.length - 2];
    const diff = diffFcBatches(prev.snapshot, latest.snapshot, sku);

    // Months where FC was increased and previously equalled PO (match → discrepancy)
    const addedToMatchedMonths = diff.increases
      .filter(entry => {
        const poQty = pos
          .filter(p => p.productSku === sku && p.deliveryMonth === entry.month)
          .reduce((s, p) => s + p.quantity, 0);
        return poQty > 0 && entry.oldQty === poQty;
      })
      .map(e => e.month);

    // Cutoff: latest batch date + 3 months
    const rawDate = new Date(latest.date);
    const cutoff = new Date(rawDate.getFullYear(), rawDate.getMonth() + 3, 1);
    const cutoffMonth = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}`;

    // Months that did not exist in the snapshot just before this update (new in this batch)
    const brandNewMonths = diff.added.map(a => a.month);

    return {
      added: diff.added,
      increases: diff.increases,
      latestBatchDate: latest.date,
      cutoffMonth,
      addedToMatchedMonths,
      brandNewMonths,
    };
  };

  const generateFcPredictions = (sku, posOverride = null) => {
    const livePos = posOverride || pos;
    const batches = getFcBatches(sku);
    if (batches.length < 2) return;

    const today = new Date();
    const newPredictions = { ...fcPredictions };

    const shiftPatterns = [];
    for (let i = 1; i < batches.length; i++) {
      const diff = diffFcBatches(batches[i - 1].snapshot, batches[i].snapshot, sku);
      diff.shifts.forEach(s => {
        const [fromY, fromM] = s.fromMonth.split('-').map(Number);
        const [toY, toM] = s.toMonth.split('-').map(Number);
        shiftPatterns.push((toY - fromY) * 12 + (toM - fromM));
      });
    }

    const avgShift = shiftPatterns.length > 0
      ? Math.round(shiftPatterns.reduce((a, b) => a + b, 0) / shiftPatterns.length) : 1;

    const latestBatch = batches[batches.length - 1];
    const allMonths = Object.keys(latestBatch.snapshot).sort();

    // simulate cascade: earlier month shift affects later month's qty
    const simulatedSnapshot = { ...latestBatch.snapshot };

    allMonths.forEach(month => {
      const key = `${sku}::${month}`;
      const fcQty = simulatedSnapshot[month] || 0;
      // ไม่เข้าเงื่อนไขคาดการณ์อีกต่อไป → ลบ key เก่าที่ค้างทิ้ง (กันคาดการณ์ stale)
      if (fcQty === 0) { delete newPredictions[key]; return; }
      if (isForecastLocked(forecasts, sku, month)) { delete newPredictions[key]; return; }

      const poQty = livePos.filter(p => p.productSku === sku && p.deliveryMonth === month)
        .reduce((s, p) => s + p.quantity, 0);
      if (poQty > 0) { delete newPredictions[key]; return; } // มี PO แล้ว ไม่ต้องเดาว่าจะเลื่อน

      const monthDate = new Date(month + '-01');
      const daysLeft = Math.max(0, Math.ceil((monthDate - today) / (1000 * 60 * 60 * 24)));

      let urgency = 'low';
      if (daysLeft <= 30) urgency = 'high';
      else if (daysLeft <= 60) urgency = 'medium';

      const [y, m] = month.split('-').map(Number);
      let targetM = m + avgShift;
      let targetY = y;
      while (targetM > 12) { targetM -= 12; targetY += 1; }
      while (targetM < 1) { targetM += 12; targetY -= 1; }
      const targetMonth = `${targetY}-${String(targetM).padStart(2, '0')}`;

      const existing = newPredictions[key];

      // update simulated snapshot for cascade regardless of acknowledged state
      simulatedSnapshot[month] = 0;
      simulatedSnapshot[targetMonth] = (simulatedSnapshot[targetMonth] || 0) + fcQty;

      if (existing && existing.status === 'acknowledged') return;

      newPredictions[key] = {
        sku, fromMonth: month, toMonth: targetMonth,
        status: 'pending', batchDate: latestBatch.date,
        urgency, daysLeft, fcQty,
        pattern: avgShift > 0 ? `+${avgShift} เดือน` : `${avgShift} เดือน`
      };
    });

    setFcPredictions(newPredictions);
  };

  const acknowledgePrediction = (sku, fromMonth) => {
    const key = `${sku}::${fromMonth}`;
    setFcPredictions(prev => ({ ...prev, [key]: { ...prev[key], status: 'acknowledged' } }));
  };

  const clearPredictions = (sku) => {
    setFcPredictions(prev => {
      const next = {};
      Object.entries(prev).forEach(([key, val]) => {
        if (!key.startsWith(sku + '::')) next[key] = val;
      });
      return next;
    });
  };

  const getFcPrediction = (sku, month) => fcPredictions[`${sku}::${month}`] || null;

  // Pre-compute ยอดสรุป + warning ทุก SKU ครั้งเดียวเมื่อ forecasts/pos เปลี่ยน
  // แทนการคำนวณซ้ำทุก render ของแต่ละ component
  const skuWarningCache = useMemo(() => {
    const computeSummary = (sku) => {
      const batches = getFcBatches(sku);
      if (batches.length < 2) return null;

      const latest = batches[batches.length - 1];
      // เดือนที่มี FC > 0 อยู่ในแผนปัจจุบัน — เดือนที่ถูกลดเป็น 0 หรือลบแล้วไม่นับ
      const activeMonths = new Set(
        Object.entries(latest.snapshot).filter(([, qty]) => qty > 0).map(([m]) => m)
      );
      const scopedTotal = (snapshot) =>
        Object.entries(snapshot).reduce((s, [m, q]) => s + (activeMonths.has(m) ? q : 0), 0);

      const newTotal = scopedTotal(latest.snapshot);

      const pastBatches = batches.slice(0, -1);
      let maxBatch = pastBatches[0];
      let maxTotal = scopedTotal(maxBatch.snapshot);

      for (let i = 1; i < pastBatches.length; i++) {
        const b = pastBatches[i];
        const total = scopedTotal(b.snapshot);
        if (total > maxTotal) { maxTotal = total; maxBatch = b; }
      }

      const diff = diffFcBatches(maxBatch.snapshot, latest.snapshot, sku);
      const summary = { oldTotal: maxTotal, newTotal, totalDiff: newTotal - maxTotal, isDecrease: newTotal < maxTotal, diff, batchDate: latest.date };

      if (!summary.isDecrease) return { ...summary, hasWarning: false };

      const breakdown = [];
      diff.decreases.forEach(d => breakdown.push({ type: 'decrease', month: d.month, oldQty: d.oldQty, newQty: d.newQty, change: d.diff }));
      diff.removed.forEach(r => breakdown.push({ type: 'removed', month: r.month, oldQty: r.qty, newQty: 0, change: -r.qty }));
      diff.increases.forEach(inc => breakdown.push({ type: 'increase', month: inc.month, oldQty: inc.oldQty, newQty: inc.newQty, change: inc.diff }));
      diff.added.forEach(a => breakdown.push({ type: 'added', month: a.month, oldQty: 0, newQty: a.qty, change: a.qty }));
      diff.shifts.forEach(s => breakdown.push({ type: 'shift', fromMonth: s.fromMonth, toMonth: s.toMonth, fromQty: s.fromQty, toQty: s.toQty, change: s.diff }));
      diff.lockedBreaks.forEach(lb => breakdown.push({ type: 'lockedBreak', month: lb.month, oldQty: lb.oldQty, newQty: lb.newQty, change: lb.diff }));

      return { ...summary, hasWarning: true, breakdown };
    };

    const cache = {};
    const skus = [...new Set(forecasts.map(f => f.productSku))];
    skus.forEach(sku => { cache[sku] = computeSummary(sku); });
    return cache;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecasts, pos]);

  const getFcBatchTotalSummary = (sku) => skuWarningCache[sku] ?? null;

  const getSkuFcTotalWarning = (sku) => skuWarningCache[sku] ?? null;

  const hasFcHistory = (sku, month) => {
    return forecasts.some(f =>
      f.productSku === sku &&
      (f.month === month || f.effectiveMonth === month) &&
      f.history && f.history.length > 0
    );
  };

  // ===== Reconciliation Status =====

  const getReconciliationStatus = (sku, month) => {
    const fcsEffective = forecasts.filter((f) => f.productSku === sku && f.effectiveMonth === month);
    const baseFcQty = fcsEffective.reduce((sum, f) => sum + f.quantity, 0);
    const originalFcQty = forecasts.filter((f) => f.productSku === sku && f.month === month).reduce((sum, f) => sum + f.quantity, 0);
    const activePosForMonth = pos.filter((p) => p.productSku === sku && p.deliveryMonth === month);
    const poQty = activePosForMonth.reduce((sum, p) => sum + p.quantity, 0);
    const shiftedAwayFcs = forecasts.filter((f) => f.productSku === sku && f.month === month && f.effectiveMonth !== month);
    const confirmedCoverage = getCoverageForSource(sku, month);
    const coveredBy = getCoveredByInfo(sku, month);
    const totalCovered = coveredBy.reduce((sum, c) => sum + c.confirmedQty, 0);

    if (baseFcQty === 0 && poQty === 0 && originalFcQty === 0) {
      if (hasFcHistory(sku, month)) {
        return {
          status: 'cancelled', fcQty: 0, poQty: 0, label: 'ยกเลิกแล้ว',
          pos: [], fcs: forecasts.filter(f => f.productSku === sku && (f.month === month || f.effectiveMonth === month))
        };
      }
      return { status: 'none', fcQty: 0, poQty: 0, pos: [], fcs: [] };
    }

    if (originalFcQty > 0 && baseFcQty === 0 && shiftedAwayFcs.length > 0) {
      if (totalCovered > 0) {
        return {
          status: 'covered', fcQty: originalFcQty, poQty,
          label: '✓ ชดเชย',
          pos: activePosForMonth, fcs: shiftedAwayFcs, coveredBy, shiftedAway: true
        };
      }
      const isForward = shiftedAwayFcs.some(f => f.effectiveMonth > month);
      return {
        status: 'shifted', fcQty: originalFcQty, poQty,
        label: isForward ? '⇀ เลื่อน' : '↼ เลื่อน',
        pos: activePosForMonth, fcs: shiftedAwayFcs, shiftedAway: true
      };
    }

    const netFcQty = baseFcQty;
    const netPoQty = poQty;

    if (netFcQty === netPoQty) {
      return {
        status: 'match', fcQty: baseFcQty, poQty, label: '✓ ครบ',
        pos: activePosForMonth, fcs: fcsEffective,
        confirmedCoverage, coveredBy,
        excess: Math.max(0, poQty - baseFcQty),
        coverageAnalysis: getCoverageAnalysis(sku, month, Math.max(0, poQty - baseFcQty))
      };
    } else if (netPoQty > netFcQty) {
      const excess = netPoQty - netFcQty;
      const coverageAnalysis = getCoverageAnalysis(sku, month, excess);
      let label = '◉ PO เกิน';
      if (baseFcQty === 0) {
        label = coverageAnalysis.length > 0 ? 'PO รวมหลายเดือน' : 'นอก FC';
      } else {
        label = coverageAnalysis.length > 0 ? 'PO รวมหลายเดือน' : '◉ PO เกิน';
      }
      return {
        status: baseFcQty === 0 ? 'unforecasted' : 'over',
        fcQty: baseFcQty, poQty, label,
        pos: activePosForMonth, fcs: fcsEffective,
        excess, coverageAnalysis, confirmedCoverage, coveredBy
      };
    } else {
      let label = '◐ PO ไม่ครบ';
      let status = 'discrepancy';
      if (poQty === 0) { label = '◌ รอ PO'; status = 'pending'; }
      return {
        status, fcQty: baseFcQty, poQty, label,
        pos: activePosForMonth, fcs: fcsEffective,
        confirmedCoverage, coveredBy, excess: 0,
        coverageAnalysis: getCoverageAnalysis(sku, month, 0)
      };
    }
  };

  // useMemo เพื่อไม่ให้ consumer ทุกตัว re-render เมื่อ TrackingProvider render โดยไม่มี state เปลี่ยน
  const contextValue = useMemo(() => ({
    products, forecasts, pos, productTypes, toasts, poCoverage, loading, productionTracking,
    customers, components, productBom, holidays,
    addComponent, editComponent, deleteComponent, saveProductBom, addInventoryMovement, getInventoryMovements, processAutoDeduction,
    addHoliday, editHoliday, deleteHoliday,
    addProduct, editProduct, deleteProduct,
    addCustomer, editCustomer, deleteCustomer,
    addForecast, addPO,
    editForecast, deleteForecast, editPO, deletePO,
    updatePOReconciliation, updateForecastShift,
    importForecastsCSV, importPOsCSV,
    importProducts, importForecasts, importPOs,
    resetToMock, clearAllData,
    getReconciliationStatus,
    confirmCoverage, removeCoverage,
    getCoverageForSource, getCoveredByInfo, getCoverageAnalysis,
    showToast, isForecastLocked,
    getFcVersionChange, getFcBatches, diffFcBatches, getLatestBatchDiff,
    fcPredictions, getFcPrediction,
    acknowledgePrediction, clearPredictions, generateFcPredictions,
    getFcBatchTotalSummary, getSkuFcTotalWarning, hasFcHistory,
    updateProductionTracking, createProductionOrders, splitProductionOrder, deleteProductionTracking, updateForecastBatchDate, resetAllVersionsToV1
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [products, forecasts, pos, productTypes, toasts, poCoverage, loading, fcPredictions, productionTracking, customers, components, productBom, holidays]);

  return (
    <TrackingContext.Provider value={contextValue}>
      {children}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <span className="pulse-dot"></span>
            <span>{t.message}</span>
          </div>
        ))}
      </div>
      {/* ConfirmDialog แทน window.confirm ทุกจุด */}
      {confirmDialog && (
        <ConfirmDialog
          isOpen={true}
          title={confirmDialog.title}
          message={confirmDialog.message}
          confirmLabel="ยืนยัน"
          cancelLabel="ยกเลิก"
          onConfirm={() => { confirmDialog.resolve(true); setConfirmDialog(null); }}
          onCancel={() => { confirmDialog.resolve(false); setConfirmDialog(null); }}
        />
      )}
    </TrackingContext.Provider>
  );
};

export const useTracking = () => useContext(TrackingContext);
